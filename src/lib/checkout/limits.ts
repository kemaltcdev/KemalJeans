/**
 * One cash-on-delivery order reserves stock until someone confirms or cancels it, so a single
 * fake order must not be able to empty a size: at most 5 of one kind and 10 pieces in all.
 * Bigger orders go by phone. The server enforces it (src/server/orders/create.ts); the cart
 * shows the same limits so nobody meets them only at checkout.
 */
export const QTY_LIMITS = { perLine: 5, perOrder: 10 } as const;
