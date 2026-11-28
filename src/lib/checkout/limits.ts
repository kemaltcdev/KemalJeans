/**
 * One cash-on-delivery order reserves stock until someone confirms or cancels it, so a single
 * fake order must not be able to empty a size: at most 5 of one kind and 10 pieces in all.
 * Bigger orders go by phone. The server enforces it (src/server/orders/create.ts); the cart
 * shows the same limits so nobody meets them only at checkout.
 */
export const QTY_LIMITS = { perLine: 5, perOrder: 10 } as const;

/** The whole-order limit in words, or null when the cart is within it. */
export function orderQtyIssue(lines: { qty: number }[]): string | null {
  const total = lines.reduce((n, l) => n + l.qty, 0);
  if (total <= QTY_LIMITS.perOrder) return null;
  return `Najviše ${QTY_LIMITS.perOrder} komada po narudžbi, a u korpi ih je ${total}. Smanjite količinu ili nas nazovite.`;
}
