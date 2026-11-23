import "server-only";
import { and, count, desc, eq, gt, lt } from "drizzle-orm";
import type { DbOrTx } from "./db/client";
import { appErrors } from "./db/schema";
import type { SendMail } from "./stock-alerts";

const HOUR = 3600_000;
/** Above this many errors a day, more are not stored (a loop must not fill the disk). */
const DAILY_CAP = 200;

export type ErrorReport = { message: string; path?: string | null; kind: string; digest?: string | null };

/**
 * Keeps a server error for the admin dashboard and, for the first error in an hour,
 * e-mails the owner. Never throws: reporting an error must not cause another one.
 */
export async function recordError(
  db: DbOrTx,
  e: ErrorReport,
  opts: { notifyEmail?: string | null; send?: SendMail; now?: Date } = {},
): Promise<void> {
  const now = opts.now ?? new Date();
  try {
    const [day] = await db.select({ n: count() }).from(appErrors).where(gt(appErrors.at, new Date(now.getTime() - 24 * HOUR)));
    if (day.n >= DAILY_CAP) return;
    const [mailed] = await db
      .select({ n: count() })
      .from(appErrors)
      .where(and(eq(appErrors.emailed, true), gt(appErrors.at, new Date(now.getTime() - HOUR))));
    const mail = mailed.n === 0 && Boolean(opts.notifyEmail && opts.send);
    await db.insert(appErrors).values({
      at: now,
      message: e.message.slice(0, 1000),
      path: e.path?.slice(0, 300) ?? null,
      kind: e.kind.slice(0, 40),
      digest: e.digest ?? null,
      emailed: mail,
    });
    if (mail) {
      await opts.send!({
        to: opts.notifyEmail!,
        subject: "KEMAL JEANS: greška na stranici",
        text: [
          `Na stranici se desila greška (${e.kind}) na adresi ${e.path ?? "nepoznato"}:`,
          e.message.slice(0, 500),
          "",
          "Sve greške vidite na admin Pregledu. Ova poruka stiže najviše jednom na sat.",
        ].join("\n"),
      });
    }
    // keep a month
    await db.delete(appErrors).where(lt(appErrors.at, new Date(now.getTime() - 30 * 24 * HOUR)));
  } catch (err) {
    console.error("[greske] nije zabilježeno:", err instanceof Error ? err.message : err);
  }
}

export async function errorSummary(db: DbOrTx, now = new Date()) {
  const since = new Date(now.getTime() - 24 * HOUR);
  const [c] = await db.select({ n: count() }).from(appErrors).where(gt(appErrors.at, since));
  const recent = await db.select().from(appErrors).orderBy(desc(appErrors.at)).limit(5);
  return { last24h: c.n, recent };
}
