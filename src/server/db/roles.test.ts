import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, expect, test } from "vitest";
// The same file the production migration step runs (copied into the Docker image).
import { ensureAppRole } from "../../../scripts/db-roles.mjs";

const ownerUrl = process.env.DATABASE_URL!;
const ROLE = "kj_test_app";
const password = randomBytes(18).toString("base64url");
const owner = postgres(ownerUrl, { max: 1, onnotice: () => {} });
let app: postgres.Sql;

beforeAll(async () => {
  await ensureAppRole(owner, { role: ROLE, password });
  // running it twice (every deploy) must be harmless
  await ensureAppRole(owner, { role: ROLE, password });
  const u = new URL(ownerUrl);
  u.username = ROLE;
  u.password = password;
  app = postgres(u.toString(), { max: 1, onnotice: () => {} });
});

afterAll(async () => {
  await app?.end();
  await owner.unsafe(`DROP OWNED BY ${ROLE}`);
  await owner.unsafe(`DROP ROLE IF EXISTS ${ROLE}`);
  await owner.end();
});

test("the shop's role can read and write shop data", async () => {
  await app`select count(*) from products`;
  await app`insert into app_errors (message, kind) values ('test', 'test')`;
  await app`update app_errors set message = 'x' where kind = 'test'`;
  await app`delete from app_errors where kind = 'test'`;
  await app`select nextval('order_number_seq')`;
  await app`insert into admin_audit (action) values ('test')`;
});

test("it cannot change the database structure", async () => {
  await expect(app`create table hack (id int)`).rejects.toThrow(/permission denied/);
  await expect(app`drop table products`).rejects.toThrow(/must be owner|permission denied/);
  await expect(app`alter table orders add column x int`).rejects.toThrow(/must be owner|permission denied/);
  await expect(app`truncate orders`).rejects.toThrow(/permission denied/);
});

test("it cannot rewrite or erase the admin activity log", async () => {
  await expect(app`update admin_audit set action = 'izbrisano'`).rejects.toThrow(/permission denied/);
  await expect(app`delete from admin_audit`).rejects.toThrow(/permission denied/);
});

test("it cannot see the migration history or create roles", async () => {
  await expect(app`select * from drizzle.__drizzle_migrations`).rejects.toThrow(/permission denied/);
  await expect(app.unsafe("create role hacker login")).rejects.toThrow(/permission denied/);
});

test("role names and passwords are never pasted into SQL unchecked", async () => {
  await expect(ensureAppRole(owner, { role: "x; drop table orders", password })).rejects.toThrow(/naziv/);
  await expect(ensureAppRole(owner, { role: ROLE, password: "kratka" })).rejects.toThrow(/16/);
  // a quote in the password is just a character
  await ensureAppRole(owner, { role: ROLE, password: password + "'; drop table orders; --" });
  const [{ n }] = await owner`select count(*)::int as n from information_schema.tables where table_name = 'orders'`;
  expect(n).toBe(1);
});
