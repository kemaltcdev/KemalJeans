import { NextRequest } from "next/server";
import { beforeEach, expect, test } from "vitest";
import { adminUsers } from "./server/db/schema";
import { resetDb, testDb } from "./server/test/db";
import { hashPassword } from "./server/auth/password";
import { createSession } from "./server/auth/session";
import { adminCookie } from "./server/auth/cookie";
import { proxy } from "./proxy";

const db = testDb();
const COOKIE = adminCookie().name;
let token = "";

beforeEach(async () => {
  await resetDb(db);
  const [u] = await db.insert(adminUsers).values({ email: "p@kemal.test", name: "P", passwordHash: await hashPassword("lozinka-proxy-12") }).returning();
  token = (await createSession(db, u.id, { ip: "1.1.1.1", userAgent: "t" })).token;
});

const req = (path: string, cookie?: string) =>
  new NextRequest(new URL(path, "http://localhost:3000"), { headers: cookie ? { cookie: `${COOKIE}=${cookie}` } : {} });

const rewrittenTo = (res: Response) => res.headers.get("x-middleware-rewrite");

test("/admin without a cookie is the shop's 404", async () => {
  expect(rewrittenTo(await proxy(req("/admin")))).toContain("/__kj-nepostojeca-stranica");
});

test("/admin with a made-up cookie is also the 404, and the cookie is cleared", async () => {
  const res = await proxy(req("/admin/brendovi", "izmisljen-token"));
  expect(rewrittenTo(res)).toContain("/__kj-nepostojeca-stranica");
  expect(res.headers.get("set-cookie") ?? "").toMatch(new RegExp(`${COOKIE}=;`));
});

test("/admin with a valid session passes through, never indexed or cached", async () => {
  const res = await proxy(req("/admin/brendovi", token));
  expect(rewrittenTo(res)).toBeNull();
  expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
});

test("old catalog category links move permanently to the new paths, filters kept", async () => {
  const res = await proxy(req("/katalog?kategorija=farmerke&w=32&l=32"));
  expect(res.status).toBe(308);
  expect(res.headers.get("location")).toBe("http://localhost:3000/farmerke?w=32&l=32");
  expect((await proxy(req("/katalog?q=lino"))).headers.get("location")).toBeNull();
});
