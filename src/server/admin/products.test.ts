import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { CheckoutSchema } from "@/lib/checkout/schema";
import { productImages, products, variants } from "../db/schema";
import { seedDemo } from "../catalog/seed";
import { loadCatalog } from "../catalog/load";
import { createOrder } from "../orders/create";
import { resetDb, testDb } from "../test/db";
import { getProductForEdit, removeProduct, saveProduct } from "./products";

const db = testDb();
const LINO = "moro-lino-tapered";

beforeEach(async () => {
  await resetDb(db);
  await seedDemo(db);
});

async function linoVariants() {
  return db.select().from(variants).where(eq(variants.productId, LINO));
}

test("the edit form round-trips without changing anything", async () => {
  const before = (await loadCatalog(db)).products.find((p) => p.id === LINO);
  const input = (await getProductForEdit(db, LINO))!;
  expect(await saveProduct(db, input, { confirmRemovals: false })).toEqual({ ok: true, id: LINO });
  // everything the shop shows is unchanged; only the "last edited" stamp moves
  expect({ ...(await loadCatalog(db)).products.find((p) => p.id === LINO), updatedAt: undefined }).toEqual({ ...before, updatedAt: undefined });
});

test("adding a size creates a variant for every colour and length, with 0 pieces", async () => {
  const input = (await getProductForEdit(db, LINO))!;
  const combos = input.colors.length * input.lengths.length;
  input.sizes.push("38");
  input.measurements.push({ size: "38", waist: 99 });
  expect((await saveProduct(db, input, { confirmRemovals: false })).ok).toBe(true);
  const added = (await linoVariants()).filter((v) => v.size === "38");
  expect(added).toHaveLength(combos);
  expect(added.every((v) => v.stock === 0 && v.active)).toBe(true);
  expect(added.map((v) => v.sku)).toContain(`${LINO}-${input.colors[0].id}-38-${input.lengths[0].length}`);
});

test("removing a size that has stock asks first; confirmed, it deletes unsold variants and disables sold ones", async () => {
  const input = (await getProductForEdit(db, LINO))!;
  const color = input.colors[0].id;
  await db.update(variants).set({ stock: 2 }).where(eq(variants.productId, LINO));
  const customer = CheckoutSchema.parse({ name: "Ana Anić", phone: "061 234 567", email: "", address: "Ulica 1", city: "Tuzla", postal: "75000", note: "" });
  const sold = await createOrder(db, {
    idempotencyKey: randomUUID(),
    customer,
    lines: [{ lineId: "x", productId: LINO, colorId: color, size: "30", length: input.lengths[0].length, qty: 1, unitPrice: input.price }],
  });
  expect(sold.ok).toBe(true);

  input.sizes = input.sizes.filter((s) => s !== "30");
  input.measurements = input.measurements.filter((m) => m.size !== "30");
  const asked = await saveProduct(db, input, { confirmRemovals: false });
  expect(asked.ok).toBe(false);
  if (asked.ok || asked.reason !== "needs_confirm") throw new Error("expected needs_confirm");
  expect(asked.removals.length).toBe(input.colors.length * input.lengths.length);
  expect(asked.removals.filter((r) => r.hasOrders)).toHaveLength(1);
  expect((await linoVariants()).filter((v) => v.size === "30" && v.active)).toHaveLength(asked.removals.length);

  expect((await saveProduct(db, input, { confirmRemovals: true })).ok).toBe(true);
  const left = (await linoVariants()).filter((v) => v.size === "30");
  expect(left).toHaveLength(1);
  expect(left[0]).toMatchObject({ active: false, stock: 0, colorId: color });
  expect((await loadCatalog(db)).products.find((p) => p.id === LINO)!.variants.some((v) => v.size === "30")).toBe(false);
});

test("a slug that belongs to another product is refused", async () => {
  const input = (await getProductForEdit(db, LINO))!;
  input.slug = "halden-aksel-slim";
  expect(await saveProduct(db, input, { confirmRemovals: false })).toEqual({ ok: false, reason: "invalid", errors: { slug: "Ova adresa je već zauzeta." } });
});

test("invalid input explains itself in Bosnian", async () => {
  const input = (await getProductForEdit(db, LINO))!;
  input.price = 0;
  input.name = "";
  const r = await saveProduct(db, input, { confirmRemovals: false });
  expect(r.ok).toBe(false);
  if (r.ok || r.reason !== "invalid") throw new Error("expected invalid");
  expect(r.errors.price).toBe("Cijena mora biti veća od 0.");
  expect(r.errors.name).toBe("Unesite naziv.");
});

test("a new product gets its slug as id and starts as a draft that the shop does not show", async () => {
  const base = (await getProductForEdit(db, LINO))!;
  const input = { ...base, id: undefined, slug: "moro-lino-novi", name: "Lino Novi", status: "draft" as const, images: [] };
  const r = await saveProduct(db, input, { confirmRemovals: false });
  expect(r).toEqual({ ok: true, id: "moro-lino-novi" });
  expect((await loadCatalog(db)).products.some((p) => p.id === "moro-lino-novi")).toBe(false);
  expect((await loadCatalog(db, { includeUnpublished: true })).products.some((p) => p.id === "moro-lino-novi")).toBe(true);
});

test("a product with orders is archived, one without is deleted", async () => {
  const input = (await getProductForEdit(db, LINO))!;
  const customer = CheckoutSchema.parse({ name: "Ana Anić", phone: "061 234 567", email: "", address: "Ulica 1", city: "Tuzla", postal: "75000", note: "" });
  await db.update(variants).set({ stock: 1 }).where(eq(variants.productId, LINO));
  await createOrder(db, {
    idempotencyKey: randomUUID(),
    customer,
    lines: [{ lineId: "x", productId: LINO, colorId: input.colors[0].id, size: input.sizes[0], length: input.lengths[0].length, qty: 1, unitPrice: input.price }],
  });
  expect(await removeProduct(db, LINO)).toBe("archived");
  expect((await db.select({ s: products.status }).from(products).where(eq(products.id, LINO)))[0].s).toBe("archived");
  expect(await removeProduct(db, "halden-tor-skinny")).toBe("deleted");
  expect(await db.select().from(products).where(eq(products.id, "halden-tor-skinny"))).toHaveLength(0);
});

test("an image left out of the form is removed, the rest keep their new order", async () => {
  const input = (await getProductForEdit(db, LINO))!;
  expect(input.images.length).toBeGreaterThan(1);
  const [first, ...rest] = input.images;
  input.images = [...rest.reverse()];
  expect((await saveProduct(db, input, { confirmRemovals: false })).ok).toBe(true);
  const after = (await getProductForEdit(db, LINO))!;
  expect(after.images.map((i) => i.id)).toEqual(input.images.map((i) => i.id));
  expect(after.images.some((i) => i.id === first.id)).toBe(false);
});

test("saving a product does not put back stock that was sold while the form was open", async () => {
  const input = (await getProductForEdit(db, LINO))!; // the owner opens the form
  const color = input.colors[0].id;
  const length = input.lengths[0].length;
  const sku = `${LINO}-${color}-32-${length}`;
  await db.update(variants).set({ stock: 1 }).where(eq(variants.sku, sku));
  const opened = (await getProductForEdit(db, LINO))!;
  const customer = CheckoutSchema.parse({ name: "Ana Anić", phone: "061 234 567", email: "", address: "Ulica 1", city: "Tuzla", postal: "75000", note: "" });
  const sold = await createOrder(db, { idempotencyKey: randomUUID(), customer, lines: [{ lineId: "x", productId: LINO, colorId: color, size: "32", length, qty: 1, unitPrice: opened.price }] });
  expect(sold.ok).toBe(true); // stock 1 → 0 while the form is open
  opened.price = opened.price + 10; // the owner only changes the price
  expect((await saveProduct(db, opened, { confirmRemovals: false })).ok).toBe(true);
  expect((await db.select({ s: variants.stock }).from(variants).where(eq(variants.sku, sku)))[0].s).toBe(0);
});

test("a stock cell edited from a stale value is refused instead of overwriting a sale", async () => {
  const input = (await getProductForEdit(db, LINO))!;
  const color = input.colors[0].id;
  const length = input.lengths[0].length;
  const sku = `${LINO}-${color}-32-${length}`;
  await db.update(variants).set({ stock: 3 }).where(eq(variants.sku, sku));
  const opened = (await getProductForEdit(db, LINO))!;
  await db.update(variants).set({ stock: 2 }).where(eq(variants.sku, sku)); // a sale meanwhile
  opened.stockChanges = [{ colorId: color, size: "32", length, expected: 3, next: 10 }];
  const r = await saveProduct(db, opened, { confirmRemovals: false });
  expect(r.ok).toBe(false);
  if (r.ok || r.reason !== "invalid") throw new Error("expected invalid");
  expect(r.errors.stock).toMatch(/u međuvremenu promijenile/);
  expect((await db.select({ s: variants.stock }).from(variants).where(eq(variants.sku, sku)))[0].s).toBe(2);
  opened.stockChanges = [{ colorId: color, size: "32", length, expected: 2, next: 10 }];
  expect((await saveProduct(db, opened, { confirmRemovals: false })).ok).toBe(true);
  expect((await db.select({ s: variants.stock }).from(variants).where(eq(variants.sku, sku)))[0].s).toBe(10);
});

test("an uploaded photo stays out of the shop until the product is saved with it", async () => {
  const [img] = await db
    .insert(productImages)
    .values({ productId: LINO, kind: "packshot", src: "/media/products/x.webp", alt: "x", width: 10, height: 10, pending: true, sort: 99 })
    .returning();
  const shopHas = async () => (await loadCatalog(db)).products.find((p) => p.id === LINO)!.images.some((i) => i.src === img.src);
  expect(await shopHas()).toBe(false);
  const form = (await getProductForEdit(db, LINO))!;
  expect(form.images.some((i) => i.id === img.id)).toBe(true); // the editor shows it at once
  expect((await saveProduct(db, form, { confirmRemovals: false })).ok).toBe(true);
  expect(await shopHas()).toBe(true);
});
