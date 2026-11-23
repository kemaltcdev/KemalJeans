import type { Instrumentation } from "next";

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
