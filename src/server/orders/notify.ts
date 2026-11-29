import "server-only";
import type { Settings } from "@/lib/settings/schema";
import type { PlacedOrder } from "@/lib/store/cart";
import { formatKM } from "@/lib/format";
import { siteUrl } from "@/lib/shop/config";
import { eq } from "drizzle-orm";
import type { DbOrTx } from "../db/client";
import { orders } from "../db/schema";
import type { SendMail } from "../stock-alerts";

/** Link to the customer's order status page. */
export const statusUrl = (token: string) => `${siteUrl}/narudzba/status/${token}`;

/** The owner's short notice about a new order (when a recipient is set in settings). */
export async function notifyNewOrder(order: PlacedOrder, settings: Pick<Settings, "notifyEmail">, send: SendMail): Promise<void> {
  if (!settings.notifyEmail) return;
  const items = order.lines.reduce((n, l) => n + l.qty, 0);
  await send({
    to: settings.notifyEmail,
    subject: `Nova narudžba ${order.number}`,
    text: [
      `Nova narudžba ${order.number}: ${items} ${items === 1 ? "artikal" : "artikla"}, ukupno ${formatKM(order.total)}.`,
      `Kupac: ${order.customer.name}, ${order.customer.city}, ${order.customer.phone}.`,
      "Detalji su u admin panelu.",
    ].join("\n"),
  });
}

/** Line descriptions as the customer chose them, for the confirmation e-mail. */
export type ConfirmationLine = { title: string; size: string; qty: number; amount: number };

/** The customer's confirmation, when they left an e-mail address. */
export async function notifyCustomer(
  order: PlacedOrder,
  lines: ConfirmationLine[],
  settings: Pick<Settings, "exchange" | "deliveryDays" | "shopInfo">,
  send: SendMail,
): Promise<void> {
  const to = order.customer.email;
  if (!to) return;
  const c = order.customer;
  await send({
    to,
    subject: `Primili smo Vašu narudžbu ${order.number}`,
    text: [
      `Poštovani/a ${c.name},`,
      ``,
      `hvala na narudžbi. Ovo je potvrda da smo je primili.`,
      ``,
      ...lines.map((l) => `• ${l.title}, ${l.size}, ${l.qty} kom. — ${formatKM(l.amount)}`),
      ``,
      `Dostava: ${formatKM(order.shipping)}`,
      `Ukupno za plaćanje kuriru: ${formatKM(order.total)}`,
      ``,
      `Adresa: ${c.address}, ${c.postal} ${c.city}`,
      `Telefon: ${c.phone}`,
      ``,
      `Prije slanja Vas kontaktiramo radi potvrde. Rok dostave: ${settings.deliveryDays}.`,
      settings.exchange ? `${settings.exchange.short}. ${settings.exchange.condition}` : ``,
      ``,
      order.token ? `Status narudžbe: ${statusUrl(order.token)}` : ``,
      ``,
      `Pitanja: ${settings.shopInfo.phone} · ${settings.shopInfo.email}`,
      `KEMAL JEANS`,
    ]
      .filter((x, i, a) => !(x === `` && a[i - 1] === ``))
      .join("\n"),
  });
}

/** "Paket je poslan": once the order is Poslana, a short note so the customer expects the courier's call. */
export async function notifyShipped(
  db: DbOrTx,
  orderId: string,
  settings: Pick<Settings, "deliveryDays" | "shopInfo">,
  send: SendMail,
): Promise<void> {
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o || o.status !== "poslana" || !o.email) return;
  const number = `KJ-${o.number}`;
  await send({
    to: o.email,
    subject: `Narudžba ${number} je poslana`,
    text: [
      `Poštovani/a ${o.customerName},`,
      ``,
      `Vaša narudžba ${number} je predata kuriru. Kurir će Vas nazvati na ${o.phone} prije dostave.`,
      `Za plaćanje kuriru: ${formatKM(o.total)}`,
      ``,
      `Status narudžbe: ${statusUrl(o.publicToken)}`,
      `Kad paket stigne, na istoj stranici nam možete javiti kako Vam stoji veličina. To pomaže drugim kupcima da odmah izaberu pravu.`,
      ``,
      `Pitanja: ${settings.shopInfo.phone} · ${settings.shopInfo.email}`,
      `KEMAL JEANS`,
    ].join("\n"),
  });
}
