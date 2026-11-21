/**
 * Shop identity and service facts shown on the help, contact and legal pages.
 *
 * DEMO: every value marked "unijeti" is a placeholder. The owner must replace
 * them with the real company data before launch; while `demo` is true the
 * pages that show them carry a visible notice.
 */
export const shopInfo = {
  demo: true,
  name: "KEMAL JEANS",
  /** Registered company name, as on the business registration. */
  legalName: "Naziv firme d.o.o. (unijeti)",
  address: "Ulica i broj, poštanski broj i grad (unijeti)",
  /** JIB / ID number shown on the terms of sale. */
  idNumber: "JIB (unijeti)",
  phone: "+387 XX XXX XXX (unijeti)",
  email: "info@domena.ba (unijeti)",
  hours: "Ponedjeljak–petak, 9–17 h (unijeti)",
  /** Courier delivery time after the order is confirmed (demo value). */
  deliveryDays: "1–3 radna dana",
} as const;

/** Public origin for canonical URLs, the sitemap and social previews. */
export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
