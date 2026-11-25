import "server-only";
import { clientMeta, type CurrentAdmin } from "../auth/current";
import { db } from "../db/client";
import { logAdmin } from "./audit";

/** Writes one activity-log entry for the signed-in admin, with this request's IP and browser. */
export async function audit(admin: CurrentAdmin, action: string, target = "", details = "") {
  const meta = await clientMeta();
  await logAdmin(db, { admin, action, target, details, ...meta });
}
