import "server-only";
import { and, desc, eq, gt, lt } from "drizzle-orm";
import { device } from "@/lib/admin/device";
import type { DbOrTx } from "../db/client";
import { adminAudit } from "../db/schema";
import type { SendMail } from "../stock-alerts";

/**
 * Admin activity log and the owner's security e-mails.
 * Every change that matters (prices, stock, settings, order statuses, exports, blocks) and
 * every login or security change is written here with who, when and from where.
 */
export type AuditAdmin = { id: string; email: string };
export type AuditEntry = { admin: AuditAdmin | null; action: string; target?: string; details?: string; ip?: string; userAgent?: string };

/** One line of plain text: no line breaks (a forged "second entry"), no control characters, bounded. */
const clean = (s: string | undefined, max: number) =>
  (s ?? "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .trim()
    .slice(0, max);

export async function logAdmin(db: DbOrTx, e: AuditEntry, now = new Date()) {
  await db.insert(adminAudit).values({
    at: now,
    adminId: e.admin?.id ?? null,
    actor: clean(e.admin?.email, 200),
    action: clean(e.action, 60),
    target: clean(e.target, 300),
    details: clean(e.details, 1000),
    ip: e.ip ? clean(e.ip, 64) : null,
    userAgent: e.userAgent ? clean(e.userAgent, 300) : null,
  });
}

export async function listAudit(db: DbOrTx, opts: { limit: number; before?: Date }) {
  return db
    .select()
    .from(adminAudit)
    .where(opts.before ? lt(adminAudit.at, opts.before) : undefined)
    .orderBy(desc(adminAudit.at))
    .limit(Math.min(Math.max(opts.limit, 1), 500));
}

const stamp = (d: Date) => new Intl.DateTimeFormat("bs-BA", { timeZone: "Europe/Sarajevo", dateStyle: "short", timeStyle: "short" }).format(d);
const WHAT_TO_DO =
  "Ako to niste bili Vi: odmah promijenite lozinku u admin panelu (Račun), kliknite „Odjavi se svuda“ i uključite dvostruku provjeru.";

/**
 * Logs a successful admin login and e-mails the owner when it comes from a device (IP and
 * browser) not seen in the last 90 days, so a stolen password does not go unnoticed.
 */
export async function recordLogin(db: DbOrTx, admin: AuditAdmin, meta: { ip: string; userAgent: string }, send: SendMail, now = new Date()) {
  const since = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
  const [seen] = await db
    .select({ id: adminAudit.id })
    .from(adminAudit)
    .where(
      and(eq(adminAudit.adminId, admin.id), eq(adminAudit.action, "prijava"), eq(adminAudit.ip, clean(meta.ip, 64)), eq(adminAudit.userAgent, clean(meta.userAgent, 300)), gt(adminAudit.at, since)),
    )
    .limit(1);
  await logAdmin(db, { admin, action: "prijava", ip: meta.ip, userAgent: meta.userAgent }, now);
  if (seen) return;
  await send({
    to: admin.email,
    subject: "Nova prijava u admin KEMAL JEANS",
    text: [
      `Neko se upravo prijavio u admin panel s Vašim računom (${admin.email}).`,
      `Vrijeme: ${stamp(now)}`,
      `Uređaj: ${device(meta.userAgent)}`,
      `IP adresa: ${meta.ip}`,
      "",
      "Ako ste to bili Vi, ništa ne trebate raditi.",
      WHAT_TO_DO,
    ].join("\n"),
  });
}

/**
 * A wrong authenticator code after the right password means someone knows the password.
 * Every such attempt is logged; the owner gets one e-mail per 15 minutes (the login lock
 * window), so a burst of guesses does not flood the inbox.
 */
export async function recordWrongCode(db: DbOrTx, admin: AuditAdmin, meta: { ip: string; userAgent: string }, send: SendMail, now = new Date()) {
  const since = new Date(now.getTime() - 15 * 60 * 1000);
  const [recent] = await db
    .select({ id: adminAudit.id })
    .from(adminAudit)
    .where(and(eq(adminAudit.adminId, admin.id), eq(adminAudit.action, "pogresan-kod"), gt(adminAudit.at, since)))
    .limit(1);
  await logAdmin(db, { admin, action: "pogresan-kod", ip: meta.ip, userAgent: meta.userAgent }, now);
  if (recent) return;
  await send({
    to: admin.email,
    subject: "Neko zna Vašu lozinku za admin KEMAL JEANS",
    text: [
      `Pri prijavi na Vaš račun (${admin.email}) upisana je tačna lozinka, ali pogrešan kod iz aplikacije.`,
      `Vrijeme: ${stamp(now)}`,
      `Uređaj: ${device(meta.userAgent)}`,
      `IP adresa: ${meta.ip}`,
      "",
      "Ako to niste bili Vi, neko zna Vašu lozinku: odmah je promijenite u admin panelu (Račun) i kliknite „Odjavi se svuda“.",
      "Nakon nekoliko pogrešnih kodova prijava se zaključa na 15 minuta, i za Vas. Sačekajte i prijavite se ponovo.",
    ].join("\n"),
  });
}

const NOTICE: Record<string, string> = {
  "lozinka-promijenjena": "Promijenjena je lozinka admin računa. Ostali uređaji su odjavljeni.",
  "2fa-ukljucena": "Uključena je dvostruka provjera (kod iz aplikacije pri prijavi).",
  "2fa-iskljucena": "Isključena je dvostruka provjera. Prijava sada traži samo lozinku.",
  "odjava-svuda": "Svi uređaji su odjavljeni iz admin panela.",
};

/** Security changes are always logged and always e-mailed to the owner. */
export async function securityNotice(
  db: DbOrTx,
  admin: AuditAdmin,
  e: { action: keyof typeof NOTICE | string; ip: string; userAgent: string },
  send: SendMail,
  now = new Date(),
) {
  await logAdmin(db, { admin, action: e.action, ip: e.ip, userAgent: e.userAgent }, now);
  await send({
    to: admin.email,
    subject: "Sigurnosna promjena u admin KEMAL JEANS",
    text: [NOTICE[e.action] ?? e.action, `Vrijeme: ${stamp(now)}`, `Uređaj: ${device(e.userAgent)}`, `IP adresa: ${e.ip}`, "", WHAT_TO_DO].join("\n"),
  });
}
