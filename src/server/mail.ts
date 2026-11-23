import "server-only";
import type { Mail } from "./stock-alerts";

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
