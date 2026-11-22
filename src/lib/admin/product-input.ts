import { z } from "zod";
import { CategoryId, Color, Cut, Fabric, LengthOption, ProductImage, Rise, SizeMeasurements } from "@/lib/catalog/schema";

/** What the admin product form sends. Client-safe; validated again on the server. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SIZE = /^\d{2,3}$/;

export const ImageInput = ProductImage.extend({ id: z.uuid() });

export const ProductInput = z
  .object({
    id: z.string().optional(),
    slug: z
      .string()
      .trim()
      .min(3, "Adresa mora imati najmanje 3 znaka.")
      .max(80, "Adresa može imati najviše 80 znakova.")
      .regex(SLUG, "Adresa smije imati samo mala slova bez kvačica, brojeve i crtice, npr. halden-aksel-slim."),
    brandId: z.string().min(1, "Izaberite brend."),
    category: CategoryId,
    name: z.string().trim().min(1, "Unesite naziv.").max(80, "Naziv može imati najviše 80 znakova."),
    tagline: z.string().trim().max(140, "Najviše 140 znakova."),
    description: z.string().trim().max(2000, "Najviše 2000 znakova."),
    cut: Cut.nullable().optional(),
    rise: Rise.nullable().optional(),
    sizeSystem: z.enum(["WL", "BELT"]),
    price: z.number("Unesite cijenu.").gt(0, "Cijena mora biti veća od 0.").max(100000, "Cijena je prevelika."),
    compareAtPrice: z.number().positive("Stara cijena mora biti veća od 0.").nullable().optional(),
    isNew: z.boolean(),
    status: z.enum(["draft", "published", "archived"]),
    fabric: Fabric,
    care: z.string().trim().max(500, "Najviše 500 znakova.").nullable().optional(),
    colors: z.array(Color).min(1, "Dodajte bar jednu boju."),
    sizes: z.array(z.string().regex(SIZE, "Veličina je broj, npr. 32 ili 95.")).min(1, "Dodajte bar jednu veličinu."),
    measurements: z.array(SizeMeasurements),
    lengths: z.array(LengthOption),
    /** Stock as loaded (display baseline); saving never writes it back. */
    stock: z.array(z.object({ colorId: z.string(), size: z.string(), length: z.string().optional(), stock: z.number().int("Količina mora biti cijeli broj.").min(0, "Količina ne može biti negativna.") })),
    /** Only the cells the owner changed: `expected` is what the form showed (null for a new variant). */
    stockChanges: z
      .array(
        z.object({
          colorId: z.string(),
          size: z.string(),
          length: z.string().optional(),
          expected: z.number().int().min(0).nullable(),
          next: z.number().int("Količina mora biti cijeli broj.").min(0, "Količina ne može biti negativna."),
        }),
      )
      .default([]),
    images: z.array(ImageInput),
  })
  .superRefine((p, ctx) => {
    if (p.compareAtPrice != null && p.compareAtPrice <= p.price)
      ctx.addIssue({ code: "custom", path: ["compareAtPrice"], message: "Stara cijena mora biti veća od nove." });
    const dup = (xs: string[]) => xs.find((x, i) => xs.indexOf(x) !== i);
    const c = dup(p.colors.map((x) => x.id));
    if (c) ctx.addIssue({ code: "custom", path: ["colors"], message: `Boja „${c}“ je dodana dvaput.` });
    const s = dup(p.sizes);
    if (s) ctx.addIssue({ code: "custom", path: ["sizes"], message: `Veličina ${s} je dodana dvaput.` });
    const l = dup(p.lengths.map((x) => x.length));
    if (l) ctx.addIssue({ code: "custom", path: ["lengths"], message: `Dužina L${l} je dodana dvaput.` });
    const stray = p.measurements.find((m) => !p.sizes.includes(m.size));
    if (stray) ctx.addIssue({ code: "custom", path: ["measurements"], message: `Mjere za veličinu ${stray.size} postoje, ali te veličine nema u listi.` });
    if (p.sizeSystem === "WL" && p.lengths.length === 0) ctx.addIssue({ code: "custom", path: ["lengths"], message: "Dodajte bar jednu dužinu (L)." });
    if (p.sizeSystem === "BELT" && p.lengths.length > 0) ctx.addIssue({ code: "custom", path: ["lengths"], message: "Kaiševi nemaju L dužinu." });
  });

export type ProductInput = z.infer<typeof ProductInput>;
export type ProductInputRaw = z.input<typeof ProductInput>;

/** First message per field, keyed by the field path ("price", "colors", "fabric.stretch"). */
export function productErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of error.issues) {
    const k = i.path.join(".") || "_";
    if (!out[k]) out[k] = i.message;
  }
  return out;
}

export const variantSku = (productId: string, colorId: string, size: string, length?: string | null) => `${productId}-${colorId}-${size}-${length ?? "x"}`;
