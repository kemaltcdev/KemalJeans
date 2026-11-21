import { expect, test } from "vitest";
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

test("does nothing and does not throw without an API key or recipient", async () => {
  delete process.env.RESEND_API_KEY;
  await expect(notifyNewOrder(order, { notifyEmail: "vlasnik@primjer.ba" })).resolves.toBeUndefined();
  process.env.RESEND_API_KEY = "re_test_invalid";
  await expect(notifyNewOrder(order, { notifyEmail: null })).resolves.toBeUndefined();
  delete process.env.RESEND_API_KEY;
});
