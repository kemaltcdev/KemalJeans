import "server-only";
import { and, asc, count, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { siteUrl } from "@/lib/shop/config";
import type { DbOrTx } from "./db/client";
import { brands, productColors, products, stockAlerts, variants } from "./db/schema";

export type Mail = { to: string; subject: string; text: string };
export type SendMail = (m: Mail) => Promise<boolean>;

const Email = z.email("Unesite ispravnu e-mail adresu.").max(200);
/** How many open requests one address may hold (keeps the table from being flooded). */
const MAX_PER_EMAIL = 20;

type Target = { productId: string; colorId: string; size: string; length?: string | null };

const lengthIs = (l: string | null | undefined) => (l ? eq(variants.length, l) : isNull(variants.length));

/** "Obavijesti me kada bude dostupno": stores one request per address and size. */
/** Requests one address (device) may send per hour; stops signing up strangers en masse. */
const MAX_PER_IP_HOUR = 10;

export async function subscribeStockAlert(db: DbOrTx, input: Target & { email: string; ip?: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const email = Email.safeParse(input.email.trim().toLowerCase());
  if (!email.success) return { ok: false, error: email.error.issues[0].message };
  const [v] = await db
    .select({ sku: variants.sku })
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .where(
      and(
        eq(variants.productId, input.productId),
        eq(variants.colorId, input.colorId),
        eq(variants.size, input.size),
        lengthIs(input.length),
        eq(products.status, "published"),
      ),
    )
    .limit(1);
  if (!v) return { ok: false, error: "Ta veličina ne postoji za ovaj model." };
  const ip = input.ip?.slice(0, 64);
  if (ip) {
    const [recent] = await db
      .select({ n: count() })
      .from(stockAlerts)
      .where(and(eq(stockAlerts.ip, ip), gt(stockAlerts.createdAt, new Date(Date.now() - 3600_000))));
    if (recent.n >= MAX_PER_IP_HOUR) return { ok: false, error: "Previše zahtjeva u kratkom roku. Pokušajte ponovo za sat vremena." };
  }
  const [open] = await db.select({ n: count() }).from(stockAlerts).where(and(eq(stockAlerts.email, email.data), isNull(stockAlerts.notifiedAt)));
  if (open.n >= MAX_PER_EMAIL) return { ok: false, error: "Na ovu adresu već čeka mnogo obavijesti." };
  await db
    .insert(stockAlerts)
    .values({ productId: input.productId, colorId: input.colorId, size: input.size, length: input.length ?? null, email: email.data, ip: ip ?? null })
    .onConflictDoUpdate({
      // asking again after an earlier notice re-opens the request
      target: [stockAlerts.productId, stockAlerts.colorId, stockAlerts.size, stockAlerts.length, stockAlerts.email],
      set: { notifiedAt: null },
    });
  return { ok: true };
}

/** Requests whose size is back in stock on a published product, with what the e-mail needs. */
async function due(db: DbOrTx) {
  return db
    .select({
      id: stockAlerts.id,
      email: stockAlerts.email,
      size: stockAlerts.size,
      length: stockAlerts.length,
      colorId: stockAlerts.colorId,
      slug: products.slug,
      name: products.name,
      brand: brands.name,
      color: productColors.name,
      sizeSystem: products.sizeSystem,
    })
    .from(stockAlerts)
    .innerJoin(products, eq(products.id, stockAlerts.productId))
    .innerJoin(brands, eq(brands.id, products.brandId))
    .innerJoin(productColors, and(eq(productColors.productId, stockAlerts.productId), eq(productColors.colorId, stockAlerts.colorId)))
    .innerJoin(
      variants,
      and(
        eq(variants.productId, stockAlerts.productId),
        eq(variants.colorId, stockAlerts.colorId),
        eq(variants.size, stockAlerts.size),
        sql`${variants.length} is not distinct from ${stockAlerts.length}`,
      ),
    )
    .where(and(isNull(stockAlerts.notifiedAt), gt(variants.stock, 0), eq(variants.active, true), eq(products.status, "published")))
    .orderBy(asc(stockAlerts.createdAt))
    .limit(200);
}

const sizeText = (r: { sizeSystem: string; size: string; length: string | null }) =>
  r.sizeSystem === "BELT" ? `${r.size} cm` : `W${r.size}${r.length ? ` L${r.length}` : ""}`;

/**
 * E-mails everyone whose size is back. Each request is marked only after its e-mail
 * went out, so a failed send is retried next time. Returns how many were sent.
 */
export async function dispatchStockAlerts(db: DbOrTx, send: SendMail): Promise<number> {
  let sent = 0;
  for (const r of await due(db)) {
    const size = sizeText(r);
    const link = `${siteUrl}/proizvod/${r.slug}?boja=${encodeURIComponent(r.colorId)}${r.sizeSystem === "BELT" ? `&w=${r.size}` : `&w=${r.size}${r.length ? `&l=${r.length}` : ""}`}`;
    const ok = await send({
      to: r.email,
      subject: `${r.brand} ${r.name} ${size} je ponovo dostupno`,
      text: [
        `Dobar dan,`,
        ``,
        `${r.brand} ${r.name} (${r.color}) u veličini ${size} je ponovo na stanju.`,
        `Komada je obično malo, pa Vam ne možemo garantovati da će biti dostupno dugo.`,
        ``,
        `Pogledajte model: ${link}`,
        ``,
        `Ovu poruku ste dobili jer ste na stranici modela tražili obavijest. Poslali smo je samo jednom.`,
        `KEMAL JEANS`,
      ].join("\n"),
    });
    if (!ok) continue;
    await db.update(stockAlerts).set({ notifiedAt: new Date() }).where(eq(stockAlerts.id, r.id));
    sent++;
  }
  return sent;
}

/** For admin: which sizes shoppers wait for, most requested first. */
export async function listWaiting(db: DbOrTx, limit = 30) {
  const waiting = count(stockAlerts.id);
  const rows = await db
    .select({
      productId: stockAlerts.productId,
      colorId: stockAlerts.colorId,
      size: stockAlerts.size,
      length: stockAlerts.length,
      waiting,
      brand: brands.name,
      name: products.name,
      color: productColors.name,
      sizeSystem: products.sizeSystem,
      stock: sql<number>`coalesce(max(${variants.stock}), 0)`.mapWith(Number),
    })
    .from(stockAlerts)
    .innerJoin(products, eq(products.id, stockAlerts.productId))
    .innerJoin(brands, eq(brands.id, products.brandId))
    .innerJoin(productColors, and(eq(productColors.productId, stockAlerts.productId), eq(productColors.colorId, stockAlerts.colorId)))
    .leftJoin(
      variants,
      and(
        eq(variants.productId, stockAlerts.productId),
        eq(variants.colorId, stockAlerts.colorId),
        eq(variants.size, stockAlerts.size),
        sql`${variants.length} is not distinct from ${stockAlerts.length}`,
      ),
    )
    .where(isNull(stockAlerts.notifiedAt))
    .groupBy(stockAlerts.productId, stockAlerts.colorId, stockAlerts.size, stockAlerts.length, brands.name, products.name, productColors.name, products.sizeSystem)
    .orderBy(desc(waiting))
    .limit(limit);
  return rows.map((r) => ({ ...r, label: `${r.brand} ${r.name}, ${r.color}, ${sizeText(r)}` }));
}
