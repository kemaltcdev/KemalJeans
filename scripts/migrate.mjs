// Applies pending database migrations; used by the production container on start.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL nije postavljen.");
  process.exit(1);
}
const here = dirname(fileURLToPath(import.meta.url));
const client = postgres(url, { max: 1, onnotice: () => {} });
try {
  await migrate(drizzle(client), { migrationsFolder: join(here, "drizzle") });
  console.log("Migracije baze su primijenjene.");
} finally {
  await client.end();
}
