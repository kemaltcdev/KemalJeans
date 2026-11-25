import { z } from "zod";

/**
 * Catalog data contract.
 *
 * Every screen reads the catalog through these shapes only. A real backend
 * (ERP export, headless CMS, own API) must produce the same shapes; the
 * repository in ./repository.ts is the single place that changes.
 *
 * Measurement conventions (all centimetres, garment laid flat, relaxed):
 * - circumference values are FULL circumference (flat width x 2)
 * - waist: top edge of waistband, buttoned
 * - hip: 18 cm below top of waistband on the front (seat)
 * - thigh: 2.5 cm below the crotch seam
 * - knee: 33 cm below the crotch seam
 * - legOpening: at the hem
 * - frontRise / backRise: crotch seam to top of waistband
 * - inseam: crotch seam to hem, per length label
 */

export const categoryIds = ["farmerke", "pantalone", "kaisevi"] as const;
export const CategoryId = z.enum(categoryIds);
export type CategoryId = z.infer<typeof CategoryId>;

export const cutIds = [
  "skinny",
  "slim",
  "tapered",
  "straight",
  "regular",
  "relaxed",
  "loose",
] as const;
export const Cut = z.enum(cutIds);
export type Cut = z.infer<typeof Cut>;

export const Rise = z.enum(["niski", "srednji", "visoki"]);
export type Rise = z.infer<typeof Rise>;

/** How much the fabric gives. Drives ease targets in the fit engine. */
export const StretchClass = z.enum(["rigid", "comfort", "stretch", "super"]);
export type StretchClass = z.infer<typeof StretchClass>;

export const Fabric = z.object({
  composition: z.array(z.object({ fiber: z.string(), pct: z.number().min(0).max(100) })),
  /** Denim weight in ounces per square yard; omitted for non-denim. */
  weightOz: z.number().positive().optional(),
  stretch: StretchClass,
  /** Expected waist relaxation after the first wears, cm (rigid cotton ~1–2). */
  relaxCm: z.number().min(0).max(4),
  sanforized: z.boolean().default(true),
  /** Selvedge denim (self-finished edge with the coloured ID thread). */
  selvedge: z.boolean().optional(),
  note: z.string().optional(),
});
export type Fabric = z.infer<typeof Fabric>;

export const SizeMeasurements = z.object({
  /** Label size as printed: "32" for W32, "90" for a 90 cm belt. */
  size: z.string(),
  waist: z.number().positive(),
  hip: z.number().positive().optional(),
  thigh: z.number().positive().optional(),
  knee: z.number().positive().optional(),
  legOpening: z.number().positive().optional(),
  frontRise: z.number().positive().optional(),
  backRise: z.number().positive().optional(),
});
export type SizeMeasurements = z.infer<typeof SizeMeasurements>;

export const LengthOption = z.object({
  /** Label length as printed: "32" for L32. */
  length: z.string(),
  inseam: z.number().positive(),
});
export type LengthOption = z.infer<typeof LengthOption>;

export const Color = z.object({
  id: z.string(),
  name: z.string(),
  /** Swatch colour for the picker. */
  swatch: z.string(),
  /** Wash family, used for filtering. */
  family: z.enum(["tamno-plava", "srednje-plava", "svijetlo-plava", "crna", "siva", "bez", "smeda", "maslinasta"]),
});
export type Color = z.infer<typeof Color>;

export const ProductImage = z.object({
  src: z.string(),
  alt: z.string(),
  width: z.number(),
  height: z.number(),
  /** Which colour this image shows; omitted = all colours. */
  colorId: z.string().optional(),
  kind: z.enum(["packshot", "on-body", "detail"]),
  /** Demo-only images are labeled in the UI. */
  demo: z.boolean().default(true),
});
export type ProductImage = z.infer<typeof ProductImage>;

export const Variant = z.object({
  sku: z.string(),
  colorId: z.string(),
  size: z.string(),
  /** Absent for belts and one-length items. */
  length: z.string().optional(),
  stock: z.number().int().min(0),
});
export type Variant = z.infer<typeof Variant>;

export const Brand = z.object({
  id: z.string(),
  name: z.string(),
  origin: z.string(),
  /** One short line on what sets the label apart (style, cloth, character), shown in the home brand list. */
  about: z.string(),
  /** Shop's own note on how this label sizes, shown to shoppers. */
  fitNote: z.string(),
  /**
   * Typical garment waist minus the nominal label (inches x 2.54), cm.
   * Lets the engine translate "I wear W32 in this brand" into centimetres.
   */
  labelOffsetCm: z.number(),
});
export type Brand = z.infer<typeof Brand>;

export const Product = z.object({
  id: z.string(),
  slug: z.string(),
  brandId: z.string(),
  category: CategoryId,
  name: z.string(),
  /** One line, shown on cards. */
  tagline: z.string(),
  description: z.string(),
  cut: Cut.optional(),
  rise: Rise.optional(),
  fabric: Fabric,
  sizeSystem: z.enum(["WL", "BELT"]),
  /** Price in KM (BAM), integer feninga avoided: stored in KM with 2 decimals. */
  price: z.number().positive(),
  compareAtPrice: z.number().positive().optional(),
  colors: z.array(Color).min(1),
  images: z.array(ProductImage),
  /** Empty when the shop has not measured this model yet. */
  measurements: z.array(SizeMeasurements),
  lengths: z.array(LengthOption),
  variants: z.array(Variant).min(1),
  isNew: z.boolean().default(false),
  /** Last change in admin (ISO), for the sitemap. */
  updatedAt: z.string().optional(),
  /**
   * What customers report about the size, filled after launch: sold lines, lines whose fit is
   * known (a size exchange or a "Kako Vam stoji?" answer), and how many were too small or large.
   */
  fitFeedback: z
    .object({
      orders: z.number().int(),
      answers: z.number().int(),
      tooSmall: z.number().int(),
      tooLarge: z.number().int(),
    })
    .optional(),
  care: z.string().optional(),
});
export type Product = z.infer<typeof Product>;

export const Catalog = z.object({
  brands: z.array(Brand),
  products: z.array(Product),
});
export type Catalog = z.infer<typeof Catalog>;
