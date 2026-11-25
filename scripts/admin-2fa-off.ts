/**
 * npm run admin:2fa-off -- vlasnik@domena.ba
 * Emergency switch for a lost phone: turns two-step login off for that admin and signs them
 * out everywhere. Needs shell access to the server (the database), which an attacker with only
 * a stolen password does not have. Log in with the password afterwards and switch it on again.
 */
import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { createDb } from "../src/server/db/client";
import { adminUsers } from "../src/server/db/schema";
import { normalizeEmail } from "../src/server/auth/login";
import { revokeAllSessions } from "../src/server/auth/session";

config({ path: ".env.local", quiet: true });

const email = normalizeEmail(process.argv[2] ?? process.env.ADMIN_EMAIL ?? "");
if (!email) {
  console.error("Upotreba: npm run admin:2fa-off -- e-mail@admina");
  process.exit(1);
}
const db = createDb(process.env.DATABASE_URL!);
const [user] = await db.update(adminUsers).set({ totpSecret: null, totpLastStep: null }).where(eq(adminUsers.email, email)).returning({ id: adminUsers.id });
if (!user) {
  console.error(`Admin ${email} ne postoji.`);
  process.exit(1);
}
await revokeAllSessions(db, user.id);
console.log(`Dvostruka provjera je isključena za ${email}; svi uređaji su odjavljeni.`);
process.exit(0);
