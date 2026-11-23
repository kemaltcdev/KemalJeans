import "server-only";
import type { Mail } from "./stock-alerts";

/**
 * Whether e-mail can reach customers. Resend's test sender (onboarding@resend.dev) only delivers
 * to the account owner, so customer e-mails would vanish until a verified domain is the sender.
 */
export function mailStatus(env: Record<string, string | undefined> = process.env): { ok: true } | { ok: false; problem: string } {
  if (!env.RESEND_API_KEY)
    return { ok: false, problem: "E-mail nije uključen (nema RESEND_API_KEY na serveru): kupci ne dobijaju potvrde ni obavijesti „stiglo je“, a Vi ne dobijate obavijest o narudžbi." };
  if (!env.RESEND_FROM || /@resend\.dev>?$/i.test(env.RESEND_FROM.trim()))
    return { ok: false, problem: "E-mail se šalje s probne adrese Resenda, pa ga kupci ne dobijaju. Potvrdite svoju domenu u Resendu i postavite RESEND_FROM, npr. „Kemal Jeans <narudzbe@vasa-domena.ba>“." };
  return { ok: true };
}

/** True when e-mail can go out (RESEND_API_KEY set). Without it the shop works, just silently. */
export const mailEnabled = () => Boolean(process.env.RESEND_API_KEY);

/**
 * Sends one plain-text e-mail through Resend. Never throws: a failed e-mail must
 * never fail an order or an admin save. Returns whether it was accepted.
 */
export async function sendMail(m: Mail): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const { Resend } = await import("resend");
    const r = await new Resend(key).emails.send({
      from: process.env.RESEND_FROM ?? "Kemal Jeans <onboarding@resend.dev>",
      to: m.to,
      subject: m.subject,
      text: m.text,
    });
    if (r.error) {
      console.error("[email] nije poslan:", r.error.message);
      return false;
    }
    return true;
  } catch (e) {
    console.error("[email] nije poslan:", e instanceof Error ? e.message : e);
    return false;
  }
}
