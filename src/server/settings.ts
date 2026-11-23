import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { DEFAULT_SETTINGS, Settings } from "@/lib/settings/schema";
import { db as appDb, type DbOrTx } from "./db/client";
import { settings } from "./db/schema";
import { SETTINGS_TAG } from "./cache-tags";

/** Current settings; defaults fill in anything missing (e.g. a field added after the row was written). */
export async function readSettings(db: DbOrTx): Promise<Settings> {
  const [row] = await db.select().from(settings).limit(1);
  if (!row) return DEFAULT_SETTINGS;
  const merged = { ...DEFAULT_SETTINGS, ...(row.data as Partial<Settings>) };
  const parsed = Settings.safeParse(merged);
  if (parsed.success) return parsed.data;
  // Never silent: a broken row would quietly put demo delivery prices and contact data in the shop.
  console.error("[podesavanja] spremljena podešavanja nisu ispravna, koriste se zadana:", parsed.error.issues.map((i) => i.path.join(".")).join(", "));
  return DEFAULT_SETTINGS;
}

/** Validates and stores settings (throws a ZodError on invalid input). */
export async function saveSettings(db: DbOrTx, input: Settings): Promise<void> {
  const data = Settings.parse(input);
  await db
    .insert(settings)
    .values({ id: 1, data })
    .onConflictDoUpdate({ target: settings.id, set: { data, updatedAt: new Date() } });
}

/** Cached for storefront rendering; admin saves call revalidateTag(SETTINGS_TAG, "max"). */
export async function getSettings(): Promise<Settings> {
  "use cache";
  cacheTag(SETTINGS_TAG);
  cacheLife("hours");
  return readSettings(appDb);
}
