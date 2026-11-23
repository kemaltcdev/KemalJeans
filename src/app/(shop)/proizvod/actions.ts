"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { subscribeStockAlert } from "@/server/stock-alerts";
import { clientMeta } from "@/server/auth/current";

const Input = z.object({
  productId: z.string().min(1).max(120),
  colorId: z.string().min(1).max(120),
  size: z.string().min(1).max(10),
  length: z.string().max(10).nullable().optional(),
  email: z.string().max(200),
});

/** "Obavijesti me kada bude dostupno": one e-mail when this exact size is back. */
export async function requestStockAlertAction(input: z.input<typeof Input>): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Neispravan zahtjev. Osvježite stranicu i pokušajte ponovo." };
  const { ip } = await clientMeta();
  return subscribeStockAlert(db, { ...parsed.data, ip: ip === "nepoznato" ? undefined : ip });
}
