import { beforeEach, expect, test } from "vitest";
import { adminUsers } from "../db/schema";
import { hashPassword } from "../auth/password";
import { resetDb, testDb } from "../test/db";
import type { Mail } from "../stock-alerts";
import { listAudit, logAdmin, recordLogin, recordWrongCode, securityNotice } from "./audit";

const db = testDb();
let admin = { id: "", email: "vlasnik@kemal.test", name: "Vlasnik" };
const t0 = new Date("2026-11-25T10:00:00Z");

beforeEach(async () => {
  await resetDb(db);
  const [u] = await db.insert(adminUsers).values({ email: admin.email, name: admin.name, passwordHash: await hashPassword("tacna-lozinka-123") }).returning();
  admin = { id: u.id, email: u.email, name: u.name };
});

test("entries are kept with who, what and from where, newest first", async () => {
  await logAdmin(db, { admin, action: "cijena", target: "halden-aksel-slim", details: "139,00 → 129,00 KM", ip: "1.2.3.4" }, t0);
  await logAdmin(db, { admin, action: "zalihe", target: "SKU-1", details: "4 → 10" }, new Date(t0.getTime() + 1000));
  const rows = await listAudit(db, { limit: 10 });
  expect(rows.map((r) => r.action)).toEqual(["zalihe", "cijena"]);
  expect(rows[1]).toMatchObject({ actor: admin.email, target: "halden-aksel-slim", details: "139,00 → 129,00 KM", ip: "1.2.3.4" });
});

test("log lines cannot be forged with line breaks, and long text is cut", async () => {
  await logAdmin(db, { admin, action: "napomena", target: "x\nLAŽNI UNOS", details: "a".repeat(5000) });
  const [r] = await listAudit(db, { limit: 1 });
  expect(r.target).toBe("x LAŽNI UNOS");
  expect(r.details.length).toBeLessThanOrEqual(1000);
});

test("a login from a new device sends the owner a warning; the same device again does not", async () => {
  const sent: Mail[] = [];
  const send = async (m: Mail) => (sent.push(m), true);
  const meta = { ip: "5.6.7.8", userAgent: "Mozilla/5.0 (iPhone) Safari/604.1" };
  await recordLogin(db, admin, meta, send, t0);
  expect(sent).toHaveLength(1);
  expect(sent[0].to).toBe(admin.email);
  expect(sent[0].subject).toBe("Nova prijava u admin KEMAL JEANS");
  expect(sent[0].text).toContain("5.6.7.8");
  expect(sent[0].text).toContain("Safari na iPhoneu");
  await recordLogin(db, admin, meta, send, new Date(t0.getTime() + 3600_000));
  expect(sent).toHaveLength(1);
  await recordLogin(db, admin, { ip: "9.9.9.9", userAgent: meta.userAgent }, send, new Date(t0.getTime() + 7200_000));
  expect(sent).toHaveLength(2);
  expect((await listAudit(db, { limit: 10 })).filter((r) => r.action === "prijava")).toHaveLength(3);
});

test("security changes (password, two-step) always e-mail the owner", async () => {
  const sent: Mail[] = [];
  await securityNotice(db, admin, { action: "2fa-ukljucena", ip: "5.6.7.8", userAgent: "x" }, async (m) => (sent.push(m), true), t0);
  expect(sent[0].subject).toBe("Sigurnosna promjena u admin KEMAL JEANS");
  expect(sent[0].text).toContain("Uključena je dvostruka provjera");
  expect((await listAudit(db, { limit: 1 }))[0].action).toBe("2fa-ukljucena");
});

test("a wrong code after the right password warns the owner once per lock window", async () => {
  const sent: Mail[] = [];
  const send = async (m: Mail) => (sent.push(m), true);
  const meta = { ip: "5.6.7.8", userAgent: "x" };
  for (let i = 0; i < 5; i++) await recordWrongCode(db, admin, meta, send, new Date(t0.getTime() + i * 1000));
  expect(sent).toHaveLength(1);
  expect(sent[0].subject).toBe("Neko zna Vašu lozinku za admin KEMAL JEANS");
  expect(sent[0].text).toContain("5.6.7.8");
  expect(sent[0].text).toContain("odmah je promijenite");
  expect((await listAudit(db, { limit: 10 })).filter((r) => r.action === "pogresan-kod")).toHaveLength(5);
  await recordWrongCode(db, admin, meta, send, new Date(t0.getTime() + 16 * 60_000));
  expect(sent).toHaveLength(2);
});
