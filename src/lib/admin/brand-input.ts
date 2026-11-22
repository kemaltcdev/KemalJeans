import { z } from "zod";

/** Admin brand form. Client-safe; validated again on the server. */
export const BrandInput = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Unesite naziv brenda.").max(60, "Najviše 60 znakova."),
  origin: z.string().trim().max(60, "Najviše 60 znakova."),
  about: z.string().trim().max(300, "Najviše 300 znakova."),
  fitNote: z.string().trim().max(300, "Najviše 300 znakova."),
  labelOffsetCm: z.number("Unesite broj u cm.").min(-10, "Odstupanje mora biti između −10 i 20 cm.").max(20, "Odstupanje mora biti između −10 i 20 cm."),
});
export type BrandInput = z.infer<typeof BrandInput>;
