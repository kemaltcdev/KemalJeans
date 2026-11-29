/**
 * npm run admin:create — creates the admin account, or resets the password of an existing one.
 * Asks in the terminal; for automation, ADMIN_EMAIL, ADMIN_NAME and ADMIN_PASSWORD can be set instead.
 * Resetting a password signs that admin out everywhere.
 */
import { config } from "dotenv";
import { createInterface } from "node:readline";
import { createDb } from "../src/server/db/client";
import { adminUsers } from "../src/server/db/schema";
import { hashPassword, MIN_PASSWORD_LENGTH } from "../src/server/auth/password";
import { BREACHED_PASSWORD, breachedCount } from "../src/server/auth/breached";
import { normalizeEmail } from "../src/server/auth/login";
import { revokeAllSessions } from "../src/server/auth/session";

config({ path: ".env.local", quiet: true });

function ask(question: string, hidden = false): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (hidden) {
    // Echo nothing while the password is typed.
    const out = rl as unknown as { _writeToOutput: (s: string) => void };
    const write = out._writeToOutput.bind(rl);
    out._writeToOutput = (s: string) => {
      if (s.startsWith(question) || s === "\r\n" || s === "\n") write(s);
    };
  }
  return new Promise((resolve) =>
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer.trim());
    }),
  );
}

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL nije postavljen (vidi .env.example).");

const email = normalizeEmail(process.env.ADMIN_EMAIL ?? (await ask("E-mail: ")));
const name = process.env.ADMIN_NAME ?? ((await ask("Ime (prikazuje se u panelu): ")) || "Vlasnik");
let password = process.env.ADMIN_PASSWORD ?? "";
if (!password) {
  password = await ask(`Lozinka (najmanje ${MIN_PASSWORD_LENGTH} znakova): `, true);
  const again = await ask("Ponovite lozinku: ", true);
  if (password !== again) {
    console.error("Lozinke se ne poklapaju. Ništa nije promijenjeno.");
    process.exit(1);
  }
}
if (!email.includes("@")) {
  console.error("E-mail nije ispravan. Ništa nije promijenjeno.");
  process.exit(1);
}
if (password.length < MIN_PASSWORD_LENGTH) {
  console.error(`Lozinka mora imati najmanje ${MIN_PASSWORD_LENGTH} znakova. Ništa nije promijenjeno.`);
  process.exit(1);
}
const seen = await breachedCount(password);
if (seen) {
  console.error(`${BREACHED_PASSWORD(seen)} Ništa nije promijenjeno.`);
  process.exit(1);
}
if (seen === null && process.env.PWNED_PASSWORDS !== "off") console.warn("Provjera procurjelih lozinki nije uspjela (nema interneta?); lozinka je prihvaćena bez nje.");

const db = createDb(url);
const passwordHash = await hashPassword(password);
const [user] = await db
  .insert(adminUsers)
  .values({ email, name, passwordHash })
  .onConflictDoUpdate({ target: adminUsers.email, set: { name, passwordHash } })
  .returning();
await revokeAllSessions(db, user.id);
console.log(`Admin ${email} je spreman. Prijava: ${process.env.ADMIN_LOGIN_PATH ?? "(postavite ADMIN_LOGIN_PATH u .env.local)"}`);
await db.$client.end();
