// Applies pending database migrations, then (when APP_DB_PASSWORD is set) makes sure the shop's
// own least-privilege role exists with the right rights (scripts/db-roles.mjs).
// Production runs this as a one-shot `migrate` service with the OWNER connection
// (MIGRATE_DATABASE_URL); the shop itself only ever gets the limited role's DATABASE_URL.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { ensureAppRole } from "./db-roles.mjs";

const url = process.env.MIGRATE_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) {
  console.error("MIGRATE_DATABASE_URL (ili DATABASE_URL) nije postavljen.");
  process.exit(1);
}
// The development password must never reach a real deployment.
if (/:kemal_dev@/.test(url) && process.env.ALLOW_DEV_DB_PASSWORD !== "1") {
  console.error("Baza koristi razvojnu lozinku (kemal_dev). Postavite POSTGRES_PASSWORD u .env.production.");
  process.exit(1);
}
if (process.env.REQUIRE_APP_DB_ROLE === "1" && !process.env.APP_DB_PASSWORD) {
  console.error("APP_DB_PASSWORD nije postavljen: shop ne smije raditi kao vlasnik baze. Postavite ga u .env.production (najmanje 16 znakova).");
  process.exit(1);
}
const here = dirname(fileURLToPath(import.meta.url));
const client = postgres(url, { max: 1, onnotice: () => {} });
try {
  await migrate(drizzle(client), { migrationsFolder: join(here, "drizzle") });
  console.log("Migracije baze su primijenjene.");
  if (process.env.APP_DB_PASSWORD) {
    await ensureAppRole(client, { role: process.env.APP_DB_USER ?? "kemal_app", password: process.env.APP_DB_PASSWORD });
    console.log("Uloga baze za shop je spremna (samo čitanje i pisanje podataka).");
  }
} finally {
  await client.end();
}
