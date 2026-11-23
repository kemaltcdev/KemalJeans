import { expect, test } from "vitest";
import { sendMail } from "../mail";
import type { Mail } from "../stock-alerts";
import { notifyNewOrder } from "./notify";

const order = {
  number: "KJ-1001",
  placedAt: new Date().toISOString(),
  lines: [{ id: "a", productId: "a", colorId: "c", size: "32", qty: 1, unitPrice: 100 }],
  subtotal: 100,
  shipping: 8,
  total: 108,
  customer: { name: "A B", phone: "061 234 567", city: "Sarajevo", address: "Ulica 1", postal: "71000" },
};

test("the owner's notice goes to the address from settings, and only when one is set", async () => {
  const sent: Mail[] = [];
  const send = async (m: Mail) => (sent.push(m), true);
  await notifyNewOrder(order, { notifyEmail: null }, send);
  await notifyNewOrder(order, { notifyEmail: "vlasnik@primjer.ba" }, send);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ to: "vlasnik@primjer.ba", subject: "Nova narudžba KJ-1001" });
});

test("without an API key nothing is sent and nothing throws", async () => {
  delete process.env.RESEND_API_KEY;
  await expect(sendMail({ to: "a@b.ba", subject: "x", text: "y" })).resolves.toBe(false);
});

test("the dashboard is told when e-mail cannot reach customers", async () => {
  const { mailStatus } = await import("../mail");
  expect(mailStatus({})).toEqual({ ok: false, problem: expect.stringMatching(/RESEND_API_KEY/) });
  expect(mailStatus({ RESEND_API_KEY: "re_x" })).toEqual({ ok: false, problem: expect.stringMatching(/probne adrese/) });
  expect(mailStatus({ RESEND_API_KEY: "re_x", RESEND_FROM: "Kemal Jeans <onboarding@resend.dev>" })).toEqual({ ok: false, problem: expect.stringMatching(/probne adrese/) });
  expect(mailStatus({ RESEND_API_KEY: "re_x", RESEND_FROM: "Kemal Jeans <narudzbe@kemaljeans.ba>" })).toEqual({ ok: true });
});
