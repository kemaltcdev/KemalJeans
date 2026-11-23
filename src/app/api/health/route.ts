import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { db } from "@/server/db/client";

/** For uptime monitors and the container healthcheck: 200 when the shop can reach its database. */
export async function GET() {
  await connection();
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
