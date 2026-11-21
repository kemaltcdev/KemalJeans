# KEMAL JEANS backend, baza i admin — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the demo storefront into a real shop: PostgreSQL (Docker) holds catalog, stock, settings and orders; checkout writes orders server-side; a hidden, owner-only admin panel controls everything the shop shows.

**Architecture:** One Next.js 16 app. Server-only data modules in `src/server/` (Drizzle over postgres.js) are the only code that touches the database. The storefront keeps its current component contract (`src/lib/catalog/schema.ts`): a cached repository maps DB rows into that shape and admin Server Actions call `updateTag` after writes. Admin lives under `/admin` behind DB sessions; `src/proxy.ts` hides it (404) and maps a secret login path.

**Tech Stack:** Next.js 16.4 (App Router, `cacheComponents`, Server Actions, `proxy.ts`), React 19.3, Tailwind 4.3, Zod 4, Drizzle ORM 0.45 + drizzle-kit 0.31, `postgres` 4.x, `@node-rs/argon2` 2.x, `sharp` 0.35, optional `resend` 6.x and `@aws-sdk/client-s3` 3.x, `tsx` for scripts, Vitest 5, Playwright 1.65, Docker Compose (postgres:17-alpine).

**Spec:** `docs/superpowers/specs/2026-11-21-admin-backend-design.md`

## Global Constraints

- Read `node_modules/next/dist/docs/` before using any Next.js API; it overrides older habits (`proxy.ts` not `middleware.ts`; `updateTag` only inside Server Actions; reading `cookies()` must sit behind `<Suspense>` with Cache Components).
- Every module that imports the DB starts with `import "server-only"`; components never import `src/server/db/*` directly.
- Dev database: Docker service `db`, `postgres:17-alpine`, host port **5433** (owner's own PostgreSQL on 5432 is never touched). Databases `kemal_jeans` and `kemal_jeans_test`.
- Money: `numeric(10,2)` in DB, `number` in KM rounded to 2 decimals in code. Time zone for "danas"/"ova sedmica": `Europe/Sarajevo`.
- Storefront component contract stays `src/lib/catalog/schema.ts`; storefront shows only `status = 'published'` products.
- The server never trusts client prices or stock; order totals are computed from DB values.
- Admin is invisible: no link anywhere, not in `sitemap.xml` or `robots.txt`; unauthenticated `/admin/*` and the internal login route answer the shop's normal 404; all admin responses carry `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store`.
- Login error copy is always exactly `Pogrešan e-mail ili lozinka.`; lockout copy `Previše pokušaja. Pokušajte ponovo za 15 minuta.`; lockout after **5** failures per IP or per e-mail within **15 min**, for **15 min**.
- Passwords: argon2id, minimum **12** characters. Session token: 32 random bytes, only its SHA-256 stored; lifetime **12 h** sliding, absolute max **7 days**. Cookie `kj_admin` in development, `__Host-kj_admin` in production; `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production.
- Order statuses (DB values): `nova`, `potvrdjena`, `poslana`, `isporucena`, `otkazana`, `vracena`; labels Nova, Potvrđena, Poslana, Isporučena, Otkazana, Vraćena. Order number shown as `KJ-<seq>`, sequence starts at 1001.
- Exchange reasons: `premalo`, `preveliko`, `drugo`. Product status: `draft`, `published`, `archived`.
- Uploads: JPEG, PNG, WebP, AVIF only; max **15 MB**; output WebP, longest side **2400 px**, EXIF rotation applied.
- All UI copy Bosnian, formal "Vi"; admin follows DESIGN.md (Host Grotesk, 0 radius, ink/stone/paper, red only as small marks) in Operate mode. Load the `impeccable` skill before building admin UI.
- Commit only after the owner has agreed to commits (the repo has no commits yet); commit steps below assume that agreement.

## Review Focus

1. **Price changed between add-to-cart and order** (admin edited the price meanwhile): the order must not silently charge a different amount; the customer sees the new prices and confirms again. Test: Task 4 `rejects stale client prices`.
2. **Customer opens the URL of a draft or archived product** (bookmark, old link): normal 404, never the draft. Test: Task 2 `excludes unpublished products`, Task 8 e2e `archived product URL is 404`.
3. **Owner runs `npm run setup` twice**: seeding must not duplicate or crash, and must never overwrite real data. Test: Task 2 `seed is idempotent`.
4. **Owner uploads a phone photo in HEIC, or a 20 MB file**: a clear Bosnian error, nothing half-saved. Test: Task 9 `rejects unsupported and oversized uploads`.
5. **Admin cookie over plain http on localhost**: login must work in dev (no `__Host-`/`Secure` there) and be strict in production. Test: Task 5 `cookie options depend on environment`.

---

## File Structure

```
compose.yaml                         Docker: db (dev), app+db (profile prod)
docker/initdb/01-test-db.sql         creates kemal_jeans_test
Dockerfile, .dockerignore            production image (standalone)
.env.example                         every env var with dev values
drizzle.config.ts, drizzle/          migrations (generated SQL, committed)
scripts/seed.ts                      npm run db:seed
scripts/admin-create.ts              npm run admin:create
scripts/e2e-server.mjs               builds+starts an isolated server for Playwright
src/proxy.ts                         hide /admin, map ADMIN_LOGIN_PATH
src/server/db/{client,schema}.ts     Drizzle client + tables
src/server/cache-tags.ts             CATALOG_TAG, SETTINGS_TAG
src/server/catalog/{load,seed}.ts    DB → Catalog mapping; demo seed
src/server/settings.ts               read/save/get (cached) settings
src/server/orders/{create,notify}.ts order placement; e-mail notice
src/server/auth/*.ts                 password, session, rate-limit, login, current admin
src/server/admin/*.ts                orders, products, stock, brands, dashboard queries/mutations
src/server/media/{process,storage}.ts upload processing; local / S3 storage
src/server/test/{global-setup,db}.ts test DB migrate/reset helpers
src/lib/settings/schema.ts           Settings Zod + defaults (client-safe)
src/lib/admin/*.ts                   client-safe Zod inputs for admin forms, status labels
src/app/(shop)/...                   all current storefront routes, moved (URLs unchanged)
src/app/(shop)/layout.tsx            Header, Footer, MiniCart, SettingsProvider
src/app/layout.tsx                   html/body/fonts only
src/app/admin/prijava/page.tsx       internal login (reachable only via proxy rewrite)
src/app/admin/(panel)/...            dashboard, narudzbe, proizvodi, zalihe, brendovi, podesavanja, racun
src/app/media/[...key]/route.ts      serves local uploads
src/components/admin/*               admin UI pieces
```

---

### Task 1: Docker database, Drizzle schema and migrations

**Files:**
- Create: `compose.yaml`, `docker/initdb/01-test-db.sql`, `.env.example`, `drizzle.config.ts`, `src/server/db/client.ts`, `src/server/db/schema.ts`, `src/server/test/global-setup.ts`, `src/server/test/db.ts`, `drizzle/*` (generated)
- Modify: `package.json` (deps + scripts), `vitest.config.ts`, `.gitignore` (`.env.local`, `storage/`, `.next-e2e/`), `.env.local` (create with dev values from `.env.example`)
- Test: `src/server/db/schema.test.ts`

**Interfaces:**
- Produces: `db: DB` and `createDb(url: string): DB` from `src/server/db/client.ts`; all tables from `src/server/db/schema.ts` (names exactly as spec §5.2: `brands, products, productColors, productImages, productMeasurements, productLengths, variants, orders, orderLines, orderEvents, orderExchanges, settings, adminUsers, adminSessions, loginAttempts`); test helpers `testDb(): DB`, `resetDb(db: DB): Promise<void>` (truncate all, restart identities and the order-number sequence).
- Scripts: `db:up` (`docker compose up -d --wait db`), `db:down`, `db:generate`, `db:migrate`, `db:seed`, `admin:create`, `setup` (`db:up && db:migrate && db:seed`), `test` (Vitest).

- [ ] **Step 1: Add dependencies** — `drizzle-orm postgres @node-rs/argon2 sharp resend @aws-sdk/client-s3 server-only`; dev: `drizzle-kit tsx dotenv`. Run `npm install`; expect no errors.
- [ ] **Step 2: Compose + env** — `compose.yaml` service `db`: image `postgres:17-alpine`, env `POSTGRES_USER=kemal POSTGRES_PASSWORD=kemal_dev POSTGRES_DB=kemal_jeans`, ports `5433:5432`, named volume `kj_pgdata`, healthcheck `pg_isready -U kemal`, mount `docker/initdb` to `/docker-entrypoint-initdb.d`. `.env.example`: `DATABASE_URL=postgres://kemal:kemal_dev@localhost:5433/kemal_jeans`, `DATABASE_URL_TEST=postgres://kemal:kemal_dev@localhost:5433/kemal_jeans_test`, `ADMIN_LOGIN_PATH=/ulaz-<random>` (generate 10 random lowercase alphanumerics into `.env.local`), `NEXT_PUBLIC_SITE_URL`, commented `RESEND_API_KEY`, `S3_*`. Run `npm run db:up`; expect container healthy.
- [ ] **Step 3: Write the failing test** `src/server/db/schema.test.ts`:

```ts
test("variants.stock cannot go negative", async () => {
  const db = testDb(); await resetDb(db); await insertMinimalProduct(db); // helper in src/server/test/db.ts
  await expect(db.update(variants).set({ stock: -1 })).rejects.toThrow();
});
test("order numbers start at 1001 and increase", async () => {
  const db = testDb(); await resetDb(db);
  const [a] = await insertBareOrder(db); const [b] = await insertBareOrder(db);
  expect(a.number).toBe(1001); expect(b.number).toBe(1002);
});
test("orders.idempotency_key is unique", async () => { /* second insert with same key rejects */ });
```

- [ ] **Step 4: Run** `npm test -- schema` → FAIL (modules missing).
- [ ] **Step 5: Implement schema + client.** Constraints the tests and spec pin: `CHECK (stock >= 0)` on `variants`; `orders.number` from sequence `order_number_seq START 1001`; `orders.idempotency_key uuid UNIQUE`; `products.slug UNIQUE`; `variants.sku UNIQUE`; FK `order_lines.product_id` nullable `ON DELETE SET NULL` (snapshots survive); enums via `pgEnum` with the Global Constraints values; `settings` single row (`id smallint PK default 1 CHECK (id = 1)`, `data jsonb`); `admin_sessions.token_hash` unique, index on `expires_at`; `login_attempts` index on `(at)`. `vitest.config.ts`: `globalSetup: "src/server/test/global-setup.ts"` (loads `.env.local` via dotenv, runs drizzle `migrate` on `DATABASE_URL_TEST`), `fileParallelism: false`. Then `npm run db:generate` and `npm run db:migrate`.
- [ ] **Step 6: Run** `npm test` → all pass (18 existing + 3 new).
- [ ] **Step 7: Commit** `feat(db): postgres in docker, drizzle schema and migrations`.

---

### Task 2: Seed demo data and serve the storefront catalog from the database

**Files:**
- Create: `src/server/catalog/load.ts`, `src/server/catalog/seed.ts`, `src/server/cache-tags.ts`, `scripts/seed.ts`
- Modify: `src/lib/catalog/repository.ts` (callers, including `generateStaticParams` and `sitemap.ts`, keep working unchanged)
- Test: `src/server/catalog/load.test.ts`

**Interfaces:**
- Consumes: `testDb`, `resetDb`, tables (Task 1).
- Produces: `loadCatalog(db: DB, opts?: { includeUnpublished?: boolean }): Promise<Catalog>` (validated with `Catalog.parse`); `seedDemo(db: DB): Promise<{ seeded: boolean }>` (seeds the catalog; Task 3 extends it to also write `DEFAULT_SETTINGS`); `CATALOG_TAG = "catalog"`, `SETTINGS_TAG = "settings"`. `repository.ts` keeps `getCatalog()`, `getProducts(category?)`, `getProduct(slug)`, `getBrands()` with unchanged signatures, now `"use cache"` + `cacheTag(CATALOG_TAG)` over `loadCatalog(db)`.

- [ ] **Step 1: Write the failing tests**

```ts
test("seeded database maps back to the demo catalog", async () => {
  await resetDb(db); await seedDemo(db);
  const c = await loadCatalog(db);
  expect(c.products.map(p => p.id).sort()).toEqual(demoCatalog.products.map(p => p.id).sort());
  const lino = c.products.find(p => p.id === "moro-lino-tapered")!;
  expect(lino).toEqual(Product.parse(demoCatalog.products.find(p => p.id === "moro-lino-tapered")));
});
test("excludes unpublished products", async () => {
  await resetDb(db); await seedDemo(db);
  await db.update(products).set({ status: "draft" }).where(eq(products.id, "halden-tor-skinny"));
  expect((await loadCatalog(db)).products.some(p => p.id === "halden-tor-skinny")).toBe(false);
  expect((await loadCatalog(db, { includeUnpublished: true })).products.some(p => p.id === "halden-tor-skinny")).toBe(true);
});
test("seed is idempotent", async () => {
  await resetDb(db);
  expect(await seedDemo(db)).toEqual({ seeded: true });
  expect(await seedDemo(db)).toEqual({ seeded: false });
  expect((await loadCatalog(db)).products).toHaveLength(demoCatalog.products.length);
});
```

- [ ] **Step 2: Run** `npm test -- load` → FAIL.
- [ ] **Step 3: Implement.** `seedDemo` skips when `brands` already has rows (never overwrites). Preserve array order via `sort` columns; images keep `demo: true`; `sku` from demo variants. `loadCatalog` loads all tables in a fixed number of queries (no per-product query loop) and assembles `Catalog`. `scripts/seed.ts` prints `Baza je već popunjena; ništa nije promijenjeno.` when `seeded: false`.
- [ ] **Step 4: Run** `npm test` → pass. Run `npm run db:seed`, then open `/`, `/katalog`, `/proizvod/moro-lino-tapered` in the dev server: identical to before.
- [ ] **Step 5: Run** `npx playwright test` (still on the dev server/dev DB) → 22 pass.
- [ ] **Step 6: Commit** `feat(catalog): serve catalog from postgres with cache tags`.

---

### Task 3: Settings in the database

**Files:**
- Create: `src/lib/settings/schema.ts`, `src/server/settings.ts`, `src/components/site/settings-context.tsx`
- Modify: every importer of `checkoutConfig` / `shopInfo` (cart-view, mini-cart, product-view, checkout-view, footer, info-page, the 6 info pages); `src/lib/shop/config.ts` keeps only `siteUrl`; delete `src/lib/checkout/config.ts`
- Test: `src/server/settings.test.ts`

**Interfaces:**
- Produces: `Settings` Zod schema and type `{ shippingKM: number; deliveryDays: string; exchange: { days: number; short: string; condition: string } | null; shopInfo: { legalName; address; idNumber; phone; email; hours: string }; notifyEmail: string | null }`; `DEFAULT_SETTINGS: Settings` (current demo values); `PublicSettings = Omit<Settings, "notifyEmail">`; `isShopInfoComplete(s: Settings | PublicSettings): boolean` (false while any field contains `(unijeti)`); server: `readSettings(db): Promise<Settings>`, `saveSettings(db, s: Settings): Promise<void>`, `getSettings(): Promise<Settings>` (`"use cache"`, `cacheTag(SETTINGS_TAG)`); client: `<SettingsProvider value={PublicSettings}>`, `useSettings(): PublicSettings`.

- [ ] **Step 1: Failing tests:** `readSettings` on empty DB returns `DEFAULT_SETTINGS`; `saveSettings` then `readSettings` round-trips; `saveSettings` with `shippingKM: -1` rejects; `isShopInfoComplete(DEFAULT_SETTINGS) === false`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** `seedDemo` also writes `DEFAULT_SETTINGS` when the settings row is missing. Client components read `useSettings()`; server components call `getSettings()`. The demo notices on info pages now show when `!isShopInfoComplete(settings)`.
- [ ] **Step 4: Run** `npm test` and `npx playwright test` → pass. `npx tsc --noEmit` → 0.
- [ ] **Step 5: Commit** `feat(settings): shop settings stored in the database`.

---

### Task 4: Orders written by the server

**Files:**
- Create: `src/server/orders/create.ts`, `src/server/orders/notify.ts`, `src/app/(shop)/narudzba/actions.ts`
- Modify: `src/components/checkout/checkout-view.tsx` (`submit`), `src/lib/store/cart.ts` (add `applyPrices(changes: { id: string; unitPrice: number }[])`)
- Test: `src/server/orders/create.test.ts`

**Interfaces:**
- Consumes: `CheckoutSchema` (output type `CheckoutData = z.output<typeof CheckoutSchema>`), `readSettings`, tables.
- Produces:
  - `type OrderLineInput = { lineId: string; productId: string; colorId: string; size: string; length?: string; qty: number; unitPrice: number }` (`lineId` = cart `CartLine.id`; `unitPrice` is only used to detect price changes).
  - `createOrder(db: DB, input: { idempotencyKey: string; customer: CheckoutData; lines: OrderLineInput[] }): Promise<CreateOrderResult>`
  - `type CreateOrderResult = { ok: true; order: PlacedOrder } | { ok: false; reason: "stock"; issues: { lineId: string; available: number }[] } | { ok: false; reason: "price"; changes: { lineId: string; unitPrice: number }[] } | { ok: false; reason: "empty" }` (`PlacedOrder` is the existing type in `src/lib/store/cart.ts`, `number` = `"KJ-" + seq`).
  - Server Action `placeOrderAction(input: { idempotencyKey: string; customer: CheckoutInput; lines: OrderLineInput[] }): Promise<CreateOrderResult | { ok: false; reason: "invalid"; errors: Partial<Record<CheckoutField, string>> }>`; on success calls `updateTag(CATALOG_TAG)` and schedules `notifyNewOrder` with `after()`.
  - `notifyNewOrder(order: PlacedOrder, settings: Settings): Promise<void>` — no-op without `RESEND_API_KEY` or `settings.notifyEmail`; never throws.

- [ ] **Step 1: Failing tests** (seeded test DB):

```ts
test("places an order with DB prices and decrements stock", async () => {
  const r = await createOrder(db, { idempotencyKey: uuid(), customer, lines: [line("halden-aksel-slim","tamni-rinse","32","32",1, 139)] });
  expect(r.ok && r.order.number).toBe("KJ-1001");
  expect(r.ok && r.order.total).toBe(139 + DEFAULT_SETTINGS.shippingKM);
  expect(await stockOf("halden-aksel-slim","tamni-rinse","32","32")).toBe(before - 1);
});
test("rejects stale client prices", async () => {
  await db.update(products).set({ price: "149.00" }).where(eq(products.id, "halden-aksel-slim"));
  const r = await createOrder(db, { idempotencyKey: uuid(), customer, lines: [line(..., 1, 139)] });
  expect(r).toEqual({ ok: false, reason: "price", changes: [{ lineId: expect.any(String), unitPrice: 149 }] });
  expect(await orderCount()).toBe(0);
});
test("out of stock writes nothing", async () => { /* qty > stock → reason "stock", available = stock, no order, stock unchanged */ });
test("same idempotency key returns the same order", async () => { /* two calls, one row, same number */ });
test("two concurrent orders for the last piece: exactly one succeeds", async () => {
  await setStock(sku, 1);
  const [a, b] = await Promise.all([createOrder(db, o1), createOrder(db, o2)]);
  expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
  expect(await stockBySku(sku)).toBe(0);
});
test("unknown or unpublished variant is reported as unavailable", async () => { /* reason "stock", available 0 */ });
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement `createOrder`** — one transaction: resolve variants by `(productId,colorId,size,length)` with `SELECT … FOR UPDATE` ordered by `sku` (deadlock-safe), only `published` products; collect stock issues, then price changes (compare to `round2(price)`); return the first non-empty problem list with no writes; else decrement, insert order (shipping from `readSettings`), lines with snapshots (brand, name, color name, size, length, unit price), event `{ type: "status", to: "nova" }`. Idempotency: insert with `ON CONFLICT (idempotency_key) DO NOTHING`; on conflict return the existing order.
- [ ] **Step 4: Wire checkout** — `submit` keeps client-side validation, creates `idempotencyKey` once per form mount (`crypto.randomUUID()` in a ref), calls `placeOrderAction`. `price` → `applyPrices(changes)` and show `Cijena se u međuvremenu promijenila. Provjerite iznos i potvrdite ponovo.` above the summary; `stock` → `Neki artikli više nisu dostupni u traženoj količini.` with a link back to the cart (cart line issues already render). Success → existing `placeOrder(result.order)` + redirect. Remove the fake delay and random number.
- [ ] **Step 5: Run** `npm test` → pass; `npx playwright test -g "confirmed demo order"` → pass (confirmation shows `KJ-…`).
- [ ] **Step 6: Commit** `feat(orders): server-side order placement with stock locking`.

---

### Task 5: Hidden admin login, sessions and route split

**Files:**
- Move: all storefront routes and `not-found.tsx`, `error.tsx` stay; storefront pages move into `src/app/(shop)/` (URLs unchanged); new `src/app/(shop)/layout.tsx` takes Header, Footer, MiniCart, StoreHydrator, SettingsProvider from `src/app/layout.tsx`.
- Create: `src/proxy.ts`, `src/server/auth/{password,session,rate-limit,login,current,cookie}.ts`, `src/app/admin/prijava/page.tsx`, `src/app/admin/prijava/actions.ts`, `scripts/admin-create.ts`, `src/app/admin/layout.tsx` (bare html chrome for admin: no shop header/footer, `robots: { index: false }`)
- Modify: `next.config.ts` (`headers()` adds `X-Robots-Tag` + `Cache-Control: no-store` for `/admin/:path*`)
- Test: `src/server/auth/auth.test.ts`, `tests/e2e/admin.spec.ts` (first cases)

**Interfaces:**
- Produces: `hashPassword(pw: string): Promise<string>`; `verifyPassword(hash: string, pw: string): Promise<boolean>`; `createSession(db, userId: string, meta: { ip: string; userAgent: string }, now?: Date): Promise<{ token: string; expiresAt: Date }>`; `validateSessionToken(db, token: string, now?: Date): Promise<{ user: AdminUser; sessionId: string } | null>` (sliding renewal when `last_seen_at` older than 1 h: `expires_at = min(now + 12h, created_at + 7d)`); `revokeSession(db, id)`, `revokeAllSessions(db, userId, exceptSessionId?)`; `loginAllowed(db, { ip, email }, now?): Promise<boolean>`; `recordAttempt(db, { ip, email, ok })`; `attemptLogin(db, { email, password, ip, userAgent }, now?): Promise<{ ok: true; token: string; expiresAt: Date } | { ok: false; error: string }>`; `adminCookie(env = process.env.NODE_ENV): { name: string; options: { httpOnly: true; sameSite: "lax"; path: "/"; secure: boolean } }`; `requireAdmin(): Promise<AdminUser>` (reads cookie, validates, calls `notFound()` when invalid); `type AdminUser = { id: string; email: string; name: string }`.
- Proxy contract: header `x-kj-admin-entry: 1` is **deleted** from every incoming request, then set only when rewriting `ADMIN_LOGIN_PATH` → `/admin/prijava`. `/admin/prijava` renders `notFound()` without that header. Any other `/admin/*` without the session cookie is rewritten to a non-existent path so the shop's 404 renders with status 404.

- [ ] **Step 1: Failing unit tests:** correct login returns a token and stores only `sha256(token)`; wrong password returns exactly `Pogrešan e-mail ili lozinka.`; unknown e-mail returns the same message; after 5 failures the 6th (even with the correct password) returns the lockout copy, and 15 min later succeeds; `validateSessionToken` null after 7 days even with activity; `revokeAllSessions(db, u, keep)` leaves only `keep`; `adminCookie("development")` → `{ name: "kj_admin", secure: false }`, `adminCookie("production")` → `{ name: "__Host-kj_admin", secure: true }`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** auth modules, proxy, route split, login page (e-mail + password fields, one submit `Prijava`, error region with `role="alert"`), login action (sets cookie from `adminCookie()`, `redirect("/admin")`), and `admin:create` (prompts e-mail, name, password twice with hidden input; refuses < 12 chars; creates or resets that admin and revokes their sessions).
- [ ] **Step 4: Failing e2e** `tests/e2e/admin.spec.ts`: `GET /admin` → status 404 and shop 404 text; `GET /admin/prijava` → 404; `GET ADMIN_LOGIN_PATH` → login form; wrong password → `Pogrešan e-mail ili lozinka.`; correct → lands on `/admin`. `robots.txt` and `sitemap.xml` contain no `admin` or the login path.
- [ ] **Step 5: E2E isolation** — `scripts/e2e-server.mjs`: loads `.env.local`, sets `DATABASE_URL=$DATABASE_URL_TEST`, `ADMIN_LOGIN_PATH=/ulaz-e2e`, `NEXT_DIST_DIR=.next-e2e`, runs migrate → reset → seed → create admin `e2e@kemal.test` / `e2e-lozinka-1234`, then `next build` and `next start -p 3100`. `next.config.ts`: `distDir: process.env.NEXT_DIST_DIR ?? ".next"`. `playwright.config.ts`: `webServer.command = "node scripts/e2e-server.mjs"`, port 3100, `reuseExistingServer: false`; expose the e2e credentials to specs via `process.env`.
- [ ] **Step 6: Run** `npm test` and `npx playwright test` → all pass.
- [ ] **Step 7: Commit** `feat(auth): hidden admin login with db sessions and lockout`.

---

### Task 6: Admin shell and dashboard (Pregled)

**Files:**
- Create: `src/app/admin/(panel)/layout.tsx`, `src/app/admin/(panel)/page.tsx`, `src/components/admin/{shell,nav,stat}.tsx`, `src/server/admin/dashboard.ts`, `src/app/admin/(panel)/odjava/actions.ts`
- Test: `src/server/admin/dashboard.test.ts`

**Interfaces:**
- Consumes: `requireAdmin` (Task 5), orders from Task 4.
- Produces: `dashboard(db, now: Date): Promise<{ newOrders: number; ordersToday: number; revenueWeek: number; lowStock: { sku: string; productId: string; name: string; color: string; size: string; length?: string; stock: number }[]; recent: OrderRow[] }>`; `type OrderRow = { id: string; number: string; status: OrderStatus; customerName: string; city: string; items: number; total: number; createdAt: Date }`; `newOrdersCount(db): Promise<number>` (nav badge); `logoutAction()`.
- Nav items and paths: Pregled `/admin`, Narudžbe `/admin/narudzbe` (badge = new orders), Proizvodi `/admin/proizvodi`, Zalihe `/admin/zalihe`, Brendovi `/admin/brendovi`, Podešavanja `/admin/podesavanja`, Račun `/admin/racun`, Odjava.

- [ ] **Step 1: Failing tests:** an order at `2026-11-21T23:30:00Z` counts in `ordersToday` for `now = 2026-11-22T10:00:00Z` (Sarajevo midnight); `revenueWeek` excludes `otkazana`; `lowStock` lists stock 0–2 sorted ascending, only published products.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** queries, then the UI via the `impeccable` skill (Operate): left rail on ≥1024px, top bar + menu sheet on phones; session read in a `<Suspense>` child, never at the layout's top level; stat strip in light tabular figures; recent orders table; low-stock list linking to `/admin/zalihe?filter=malo`.
- [ ] **Step 4: Run** `npm test`; e2e: after login `/admin` shows `Pregled` and the seeded order count.
- [ ] **Step 5: Commit** `feat(admin): shell and dashboard`.

---

### Task 7: Orders in admin (Narudžbe)

**Files:**
- Create: `src/lib/admin/order-status.ts`, `src/server/admin/orders.ts`, `src/app/admin/(panel)/narudzbe/page.tsx`, `src/app/admin/(panel)/narudzbe/[id]/page.tsx`, `src/app/admin/(panel)/narudzbe/actions.ts`, `src/components/admin/order-*.tsx`
- Test: `src/server/admin/orders.test.ts`

**Interfaces:**
- Produces: `ORDER_STATUS_LABEL: Record<OrderStatus, string>`; `NEXT_STATUS: Record<OrderStatus, OrderStatus[]>` = `nova→[potvrdjena, otkazana]`, `potvrdjena→[poslana, otkazana]`, `poslana→[isporucena, vracena]`, `isporucena→[vracena]`, `otkazana→[]`, `vracena→[]`; `listOrders(db, { status?: OrderStatus; q?: string; page: number; pageSize?: 25 }): Promise<{ rows: OrderRow[]; total: number }>` (`q` matches number digits, name, phone digits); `getOrderDetail(db, id): Promise<OrderDetail | null>` (customer, lines with snapshots, events, exchanges, adminNote); `changeStatus(db, { orderId, to, restock: boolean }, now?): Promise<{ ok: true } | { ok: false; error: string }>`; `saveAdminNote(db, { orderId, text })`; `recordExchange(db, { orderLineId, toSize, toLength?, reason: ExchangeReason, note?, adjustStock: boolean })`. Actions re-check `requireAdmin()` and call `updateTag(CATALOG_TAG)` when stock changed.

- [ ] **Step 1: Failing tests:** `nova → isporucena` returns `{ ok: false }` and nothing changes; `nova → otkazana` with `restock: true` returns each line's qty to stock and writes one event; a second cancel attempt is rejected (terminal state) so stock is never restored twice; `recordExchange` with `adjustStock` does `old +1`, `new −1` and fails with `Nova veličina nije na stanju.` when new stock is 0; `listOrders({ q: "061 234" })` finds the phone `+387 61 234 567`; after `recordExchange` with reason `premalo` on an Aksel line, `loadCatalog(db)` gives Aksel `fitFeedback = { orders: 1, tooSmall: 1, tooLarge: 0 }`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** module and UI (and extend `loadCatalog` to fill `fitFeedback` per product from non-cancelled order lines and their exchanges): list with status chips (counts), search, pagination; detail with customer block (`tel:` link, copy address), lines, totals, status buttons limited to `NEXT_STATUS`, restock checkbox for cancel/return (checked by default), event timeline, note, exchange form per line.
- [ ] **Step 4: Run** `npm test`; e2e: place an order in the shop → appears first in `/admin/narudzbe` as `Nova` → mark `Potvrđena` → `Otkazana` with restock → product page stock indicator back to previous.
- [ ] **Step 5: Commit** `feat(admin): order management`.

---

### Task 8: Products in admin (Proizvodi)

**Files:**
- Create: `src/lib/admin/product-input.ts`, `src/server/admin/products.ts`, `src/app/admin/(panel)/proizvodi/page.tsx`, `.../proizvodi/novi/page.tsx`, `.../proizvodi/[id]/page.tsx`, `.../proizvodi/actions.ts`, `src/components/admin/product-form/*.tsx`
- Test: `src/server/admin/products.test.ts`

**Interfaces:**
- Produces: `ProductInput` Zod (client-safe) = storefront `Product` fields minus `variants`/`images`/`fitFeedback`, plus `status`, `slug`, `stock: { colorId; size; length?; stock }[]`, `imageIds: { id; colorId?; kind; alt; sort }[]`; `saveProduct(db, input: ProductInput, opts: { confirmRemovals: boolean }): Promise<{ ok: true; id: string } | { ok: false; reason: "needs_confirm"; removals: { sku: string; stock: number; hasOrders: boolean }[] } | { ok: false; reason: "invalid"; errors: Record<string, string> }>`; `removeProduct(db, id): Promise<"deleted" | "archived">`; `listProductsAdmin(db, { q?, category?, status? })`. SKU for new variants: `` `${productId}-${colorId}-${size}-${length ?? "x"}` ``. New product `id` = slug at creation, immutable afterwards.

- [ ] **Step 1: Failing tests:** adding size `38` creates variants for every color × length with stock 0; removing a size whose variants have stock returns `needs_confirm` listing them, and with `confirmRemovals` deletes those without orders and disables (stock 0, kept) those with orders; `slug` collision returns `invalid` with `slug: "Ova adresa je već zauzeta."`; `removeProduct` returns `archived` when order lines reference it, `deleted` otherwise; a `draft` product is absent from `loadCatalog`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** module and UI: list with thumbnail, brand, category, price, total stock, status filter and search; editor sections per spec §5.7 with inline Zod errors in Bosnian, sticky save bar, `Pogledaj u shopu` link (published only), measurements as a W × measure grid, lengths as L → inseam rows, stock matrix per color (W rows × L columns). Every successful save calls `updateTag(CATALOG_TAG)`.
- [ ] **Step 4: Run** `npm test`; e2e: change Aksel price to 149 in admin → product page shows `149,00 KM`; set Tor to `Arhiviran` → `/proizvod/halden-tor-skinny` is 404 (`archived product URL is 404`).
- [ ] **Step 5: Commit** `feat(admin): product editor with variants and measurements`.

---

### Task 9: Photo upload and storage

**Files:**
- Create: `src/server/media/process.ts`, `src/server/media/storage.ts`, `src/app/media/[...key]/route.ts`, `src/components/admin/product-form/images.tsx` (upload + sort), upload Server Action in `.../proizvodi/actions.ts`
- Modify: `next.config.ts` (`images.localPatterns` for `/media/**`, `/demo/**`, `/brand/**` — check the Next 16 images docs first)
- Test: `src/server/media/process.test.ts`, `src/app/media/route.test.ts`

**Interfaces:**
- Produces: `processUpload(file: { bytes: Uint8Array; type: string; size: number }): Promise<{ data: Buffer; width: number; height: number }>` throws `UploadError` with messages `Format nije podržan. Pošaljite JPG, PNG, WebP ili AVIF.` / `Fotografija je veća od 15 MB.`; `getStorage(): { put(key: string, data: Buffer, contentType: string): Promise<{ src: string }> }` — local (`storage/uploads/<key>`, `src = /media/<key>`) unless `S3_BUCKET`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL` are set; keys `products/<productId>/<uuid>.webp`.

- [ ] **Step 1: Failing tests:** a 4000×3000 JPEG becomes WebP with longest side 2400; a rotated-EXIF image comes out upright (width < height for a portrait shot); `rejects unsupported and oversized uploads` (HEIC mime and 16 MB buffer → the exact messages); `/media/../../.env.local` and `/media/products/%2e%2e/x` → 404; an existing key → 200 with `Cache-Control: public, max-age=31536000, immutable`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement**; upload action requires admin, processes, stores, inserts `product_images` row, `updateTag(CATALOG_TAG)`.
- [ ] **Step 4: Run** `npm test`; manual: upload a photo to a product, set it first, see it on the product page and card.
- [ ] **Step 5: Commit** `feat(media): image upload with processing and pluggable storage`.

---

### Task 10: Stock, brands, settings and account screens

**Files:**
- Create: `src/server/admin/{stock,brands}.ts`, `src/app/admin/(panel)/{zalihe,brendovi,podesavanja,racun}/page.tsx` (+ `actions.ts` each), `src/components/admin/*` as needed
- Test: `src/server/admin/stock.test.ts`, `src/server/admin/brands.test.ts`, `src/server/auth/account.test.ts`

**Interfaces:**
- Produces: `listStock(db, { filter?: "nula" | "malo"; q?: string })`; `setStock(db, updates: { sku: string; stock: number }[]): Promise<{ ok: true } | { ok: false; error: string }>` (rejects non-integers and negatives with `Količina mora biti cijeli broj 0 ili veći.`, all-or-nothing); `saveBrand(db, input: BrandInput)`, `deleteBrand(db, id): Promise<{ ok: true } | { ok: false; error: "Brend ima proizvode i ne može se obrisati." }>`; settings form uses `Settings` (Task 3) + `saveSettings` + `updateTag(SETTINGS_TAG)`; `changePassword(db, { userId, current, next, keepSessionId }): Promise<{ ok: true } | { ok: false; error: string }>` (min 12, revokes all other sessions); sessions list + `revokeAllSessions`.

- [ ] **Step 1: Failing tests:** `setStock` with one negative value changes nothing; `deleteBrand("halden")` refused; changing the password with a wrong current one fails with `Trenutna lozinka nije tačna.`; success leaves only the current session.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** modules and screens (stock: table with inline number inputs, `Sačuvaj izmjene` saves the dirty rows in one action; settings: grouped form with the info-page demo notice disappearing once `isShopInfoComplete`).
- [ ] **Step 4: Run** `npm test`; e2e: set delivery price to 10 in Podešavanja → cart shows `10,00 KM` delivery; set a variant to 0 in Zalihe → product shows it as a ghost cell.
- [ ] **Step 5: Commit** `feat(admin): stock, brands, settings and account`.

---

### Task 11: Production image, docs and final verification

**Files:**
- Create: `Dockerfile`, `.dockerignore`
- Modify: `compose.yaml` (profile `prod`: service `app` built from `Dockerfile`, env from `.env.production`, volume `kj_uploads` → `/app/storage/uploads`, depends on healthy `db`), `next.config.ts` (`output: "standalone"`), `README.md` (setup: Docker Desktop → `npm install` → `npm run setup` → `npm run admin:create` → `npm run dev`; where the login lives; env reference; deploy with `docker compose --profile prod up -d`), `PRODUCT.md` (Capabilities and Constraints: phase now includes database, server actions, admin auth; still no online payment), `DESIGN.md` (Admin section: Operate rules actually shipped)

- [ ] **Step 1: Write the image** — multi-stage (`node:22-alpine` deps → build → runner), non-root user, copies `.next/standalone`, `.next/static`, `public`, `drizzle/`; entrypoint runs migrations then `node server.js`.
- [ ] **Step 2: Verify** `docker compose --profile prod build` succeeds; `docker compose --profile prod up -d` serves `/` on port 3000 against the compose DB; stop it.
- [ ] **Step 3: Full verification** — `npx tsc --noEmit` → 0; `npm test` → all pass; `npx playwright test` → all pass; `npx next build` → succeeds with `DATABASE_URL` set.
- [ ] **Step 4: Commit** `chore: production docker image and docs`.
