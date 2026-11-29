import { sql } from "drizzle-orm";
import { expect, test } from "vitest";
import { createDb } from "./client";

test("every connection carries the query and idle-transaction time limits", async () => {
  const db = createDb(process.env.DATABASE_URL!);
  const [r] = await db.execute<{ s: string; i: string }>(sql`select current_setting('statement_timeout') as s, current_setting('idle_in_transaction_session_timeout') as i`);
  expect(r).toEqual({ s: "15s", i: "30s" });
  await expect(db.execute(sql`select pg_sleep(16)`)).rejects.toThrow();
}, 30_000);
