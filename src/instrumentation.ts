import type { Instrumentation } from "next";

/**
 * Once per server process: old personal and technical data is pruned a minute after start and
 * then every day (src/server/retention.ts). Timers are unref'd so they never keep a process alive.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const prune = async () => {
    try {
      const [{ db }, { pruneOldData }] = await Promise.all([import("./server/db/client"), import("./server/retention")]);
      const r = await pruneOldData(db);
      const n = Object.values(r).reduce((a, b) => a + b, 0);
      if (n > 0) console.log("[čišćenje] obrisano starih zapisa:", JSON.stringify(r));
    } catch (e) {
      console.error("[čišćenje] nije uspjelo:", e instanceof Error ? e.message : e);
    }
  };
  setTimeout(prune, 60_000).unref();
  setInterval(prune, 24 * 60 * 60 * 1000).unref();
}

/**
 * Every server error (page render, Server Action, route handler) is kept for the admin
 * dashboard, and the owner gets an e-mail at most once an hour.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const err = error as Error & { digest?: string };
  // notFound()/redirect() travel as errors too; they are not failures.
  if (err.digest?.startsWith("NEXT_")) return;
  try {
    const [{ db }, { recordError }, { readSettings }, { sendMail }] = await Promise.all([
      import("./server/db/client"),
      import("./server/errors"),
      import("./server/settings"),
      import("./server/mail"),
    ]);
    const settings = await readSettings(db).catch(() => null);
    await recordError(
      db,
      { message: err.message || String(error), digest: err.digest, path: request.path, kind: context.routeType },
      { notifyEmail: settings?.notifyEmail, send: sendMail },
    );
  } catch (e) {
    console.error("[greske] nije zabilježeno:", e instanceof Error ? e.message : e);
  }
};
