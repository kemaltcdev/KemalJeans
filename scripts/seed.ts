/** npm run db:seed — fills an empty database with the demo catalog and default settings. */
import { config } from "dotenv";
import { createDb } from "../src/server/db/client";
import { seedDemo } from "../src/server/catalog/seed";

config({ path: ".env.local", quiet: true });

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL nije postavljen (vidi .env.example).");
const db = createDb(url);
const { seeded } = await seedDemo(db);
console.log(seeded ? "Demo katalog je upisan u bazu." : "Baza je već popunjena; ništa nije promijenjeno.");
await db.$client.end();
