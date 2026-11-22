"use server";

import { revalidateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { CheckoutSchema, fieldErrors, type CheckoutField, type CheckoutInput } from "@/lib/checkout/schema";
import { db } from "@/server/db/client";
import { CATALOG_TAG } from "@/server/cache-tags";
import { createOrder, type CreateOrderResult, type OrderLineInput } from "@/server/orders/create";
import { notifyNewOrder } from "@/server/orders/notify";
import { readSettings } from "@/server/settings";

const Lines = z
  .array(
    z.object({
      lineId: z.string().max(200),
      productId: z.string().min(1).max(120),
      colorId: z.string().min(1).max(120),
      size: z.string().min(1).max(10),
      length: z.string().max(10).optional(),
      qty: z.number().int().min(1).max(20),
      unitPrice: z.number().min(0),
    }),
  )
  .max(50);

export type PlaceOrderResult = CreateOrderResult | { ok: false; reason: "invalid"; errors: Partial<Record<CheckoutField, string>> };

/** Checkout submit. Everything the browser sends is re-validated; prices and stock come from the database. */
export async function placeOrderAction(input: { idempotencyKey: string; customer: CheckoutInput; lines: OrderLineInput[]; shippingKM: number }): Promise<PlaceOrderResult> {
  const customer = CheckoutSchema.safeParse(input.customer);
  if (!customer.success) return { ok: false, reason: "invalid", errors: fieldErrors(input.customer) };
  const key = z.uuid().safeParse(input.idempotencyKey);
  const lines = Lines.safeParse(input.lines);
  if (!key.success || !lines.success) return { ok: false, reason: "empty" };

  const shipping = z.number().min(0).max(1000).safeParse(input.shippingKM);
  const result = await createOrder(db, { idempotencyKey: key.data, customer: customer.data, lines: lines.data, shippingKM: shipping.success ? shipping.data : undefined });
  if (result.ok) {
    revalidateTag(CATALOG_TAG, "max"); // stock changed
    const order = result.order;
    after(async () => notifyNewOrder(order, await readSettings(db)));
  }
  return result;
}
