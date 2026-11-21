import { beforeEach, expect, test } from "vitest";
import { seedDemo } from "../catalog/seed";
import { loadCatalog } from "../catalog/load";
import { resetDb, testDb } from "../test/db";
import { deleteBrand, listBrandsAdmin, saveBrand } from "./brands";

const db = testDb();

beforeEach(async () => {
  await resetDb(db);
  await seedDemo(db);
});

test("a brand with products cannot be deleted", async () => {
  expect(await deleteBrand(db, "halden")).toEqual({ ok: false, error: "Brend ima proizvode i ne može se obrisati." });
});

test("a new brand is created, edited, and deleted when it has no products", async () => {
  const input = { name: "Nova Marka", origin: "Italija", about: "Kratak opis.", fitNote: "Tačno po etiketi.", labelOffsetCm: 2.5 };
  const created = await saveBrand(db, { ...input });
  expect(created).toEqual({ ok: true, id: "nova-marka" });
  expect(await saveBrand(db, { ...input, id: "nova-marka", origin: "Španija" })).toEqual({ ok: true, id: "nova-marka" });
  const brand = (await loadCatalog(db)).brands.find((b) => b.id === "nova-marka")!;
  expect(brand.origin).toBe("Španija");
  expect((await listBrandsAdmin(db)).find((b) => b.id === "nova-marka")!.products).toBe(0);
  expect(await deleteBrand(db, "nova-marka")).toEqual({ ok: true });
});

test("a brand needs a name and a sensible label offset", async () => {
  const r = await saveBrand(db, { name: "", origin: "", about: "", fitNote: "", labelOffsetCm: 40 });
  expect(r.ok).toBe(false);
  if (r.ok) return;
  expect(r.errors.name).toBe("Unesite naziv brenda.");
  expect(r.errors.labelOffsetCm).toBe("Odstupanje mora biti između −10 i 20 cm.");
});

test("a second brand with the same name is refused", async () => {
  expect(await saveBrand(db, { name: "Halden", origin: "X", about: "", fitNote: "", labelOffsetCm: 0 })).toEqual({ ok: false, errors: { name: "Brend s ovim nazivom već postoji." } });
});
