import { beforeEach, expect, test } from "vitest";
import { DEFAULT_SETTINGS, isShopInfoComplete, type Settings } from "@/lib/settings/schema";
import { resetDb, testDb } from "./test/db";
import { readSettings, saveSettings } from "./settings";
import { seedDemo } from "./catalog/seed";

const db = testDb();

beforeEach(async () => {
  await resetDb(db);
});

test("an empty database reads the default settings", async () => {
  expect(await readSettings(db)).toEqual(DEFAULT_SETTINGS);
});

test("saved settings round-trip", async () => {
  const next: Settings = { ...DEFAULT_SETTINGS, shippingKM: 10, deliveryDays: "2–4 radna dana", notifyEmail: "vlasnik@primjer.ba" };
  await saveSettings(db, next);
  expect(await readSettings(db)).toEqual(next);
});

test("invalid settings are rejected", async () => {
  await expect(saveSettings(db, { ...DEFAULT_SETTINGS, shippingKM: -1 })).rejects.toThrow();
  expect(await readSettings(db)).toEqual(DEFAULT_SETTINGS);
});

test("placeholder shop info is not complete until filled in", () => {
  expect(isShopInfoComplete(DEFAULT_SETTINGS)).toBe(false);
  const filled = Object.fromEntries(Object.keys(DEFAULT_SETTINGS.shopInfo).map((k) => [k, "Stvarna vrijednost"]));
  expect(isShopInfoComplete({ ...DEFAULT_SETTINGS, shopInfo: filled as Settings["shopInfo"] })).toBe(true);
});

test("seedDemo writes the default settings row", async () => {
  await seedDemo(db);
  expect(await db.$count((await import("./db/schema")).settings)).toBe(1);
});
