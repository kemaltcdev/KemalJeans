import "server-only";
import type { Settings } from "@/lib/settings/schema";
import type { PlacedOrder } from "@/lib/store/cart";
import { formatKM } from "@/lib/format";

/**
 * Sends the owner a short e-mail about a new order, when RESEND_API_KEY and a
 * recipient in settings are set. Never throws: a failed notice must not fail an order.
 */
export async function notifyNewOrder(order: PlacedOrder, settings: Pick<Settings, "notifyEmail">): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key || !settings.notifyEmail) return;
  try {
    const { Resend } = await import("resend");
    const items = order.lines.reduce((n, l) => n + l.qty, 0);
    await new Resend(key).emails.send({
      from: process.env.RESEND_FROM ?? "Kemal Jeans <onboarding@resend.dev>",
      to: settings.notifyEmail,
      subject: `Nova narudžba ${order.number}`,
      text: [
        `Nova narudžba ${order.number}: ${items} ${items === 1 ? "artikal" : "artikla"}, ukupno ${formatKM(order.total)}.`,
        `Kupac: ${order.customer.name}, ${order.customer.city}, ${order.customer.phone}.`,
        "Detalji su u admin panelu.",
      ].join("\n"),
    });
  } catch (e) {
    console.error("[narudzba] e-mail obavijest nije poslana:", e instanceof Error ? e.message : e);
  }
}
