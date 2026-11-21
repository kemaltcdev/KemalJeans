/**
 * DEMO commercial settings. Replace with real values from the business
 * (or load them from the backend) before launch.
 */
export const checkoutConfig = {
  /** Courier delivery price in KM (demo value). */
  shippingKM: 8,
  paymentMethod: "pouzecem" as const,
  /**
   * Size exchange policy (demo value: confirm with the owner before launch).
   * Set `exchange` to null to hide every mention of it in the shop.
   */
  exchange: {
    days: 14,
    /** One line, shown on the product page, in the cart and in the footer. */
    short: "Zamjena veličine u roku od 14 dana",
    /** Condition, shown where there is room for it. */
    condition: "Artikal mora biti nenošen i s originalnim etiketama.",
  } as { days: number; short: string; condition: string } | null,
};
