/**
 * Prepares the isolated end-to-end database (DATABASE_URL_TEST): latest migrations,
 * emptied tables, demo catalog and settings, and the e2e admin account.
 */
import { config } from "dotenv";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDb } from "../src/server/db/client";
import { adminUsers } from "../src/server/db/schema";
import { seedDemo } from "../src/server/catalog/seed";
import { hashPassword } from "../src/server/auth/password";
import { resetDb } from "../src/server/test/db";

config({ path: ".env.local", quiet: true });

const url = process.env.DATABASE_URL_TEST;
if (!url) throw new Error("DATABASE_URL_TEST nije postavljen u .env.local.");
const db = createDb(url);
await migrate(db, { migrationsFolder: "drizzle" });
await resetDb(db);
await seedDemo(db);
await db.insert(adminUsers).values({
  email: process.env.E2E_ADMIN_EMAIL ?? "e2e@kemal.test",
  name: "E2E Admin",
  passwordHash: await hashPassword(process.env.E2E_ADMIN_PASSWORD ?? "e2e-lozinka-1234"),
});
console.log("E2E baza je spremna.");
await db.$client.end();
