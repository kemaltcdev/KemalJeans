import { z } from "zod";

/** BiH phone: +387 / 00387 / 0, then 6x (mobile) or 3x–5x (landline) and 6–7 digits. */
const PHONE = /^(?:\+387|00387|0)\s*(?:6[0-7]|3[0-9]|4[0-9]|5[0-9])[\s/-]*\d{3}[\s-]*\d{3,4}$/;

export const CheckoutSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Unesite ime i prezime.")
    .refine((v) => v.split(/\s+/).length >= 2, "Unesite i ime i prezime; potrebni su kuriru.")
    .refine((v) => v.length <= 80, "Ime je predugo."),
  phone: z
    .string()
    .trim()
    .min(1, "Unesite broj telefona; kurir Vas kontaktira prije dostave.")
    .regex(PHONE, "Broj nije prepoznat. Primjer: 061 234 567 ili +387 61 234 567."),
  email: z
    .string()
    .trim()
    .max(120, "E-mail je predug.")
    .refine((v) => v === "" || z.email().safeParse(v).success, "E-mail nije ispravan. Primjer: ime@primjer.ba.")
    .optional(),
  address: z
    .string()
    .trim()
    .min(1, "Unesite ulicu i broj.")
    .max(120, "Adresa može imati najviše 120 znakova.")
    .refine((v) => /\d/.test(v), "Dodajte kućni broj, npr. Ferhadija 12."),
  city: z.string().trim().min(2, "Unesite grad ili mjesto.").max(60, "Naziv mjesta može imati najviše 60 znakova."),
  postal: z
    .string()
    .trim()
    .min(1, "Unesite poštanski broj.")
    .regex(/^[78]\d{4}$/, "Poštanski broj u BiH ima 5 cifara i počinje sa 7 ili 8, npr. 71000."),
  note: z.string().trim().max(300, "Napomena može imati najviše 300 znakova.").optional(),
});

export type CheckoutInput = z.input<typeof CheckoutSchema>;
export type CheckoutField = keyof CheckoutInput;

export function fieldErrors(input: unknown): Partial<Record<CheckoutField, string>> {
  const r = CheckoutSchema.safeParse(input);
  if (r.success) return {};
  const out: Partial<Record<CheckoutField, string>> = {};
  for (const issue of r.error.issues) {
    const k = issue.path[0] as CheckoutField;
    if (!out[k]) out[k] = issue.message;
  }
  return out;
}
