import { z } from "zod";
import { normalizeChatPhone } from "@/lib/shop/chat";

/** Shop settings the owner edits in admin. Client-safe: no secrets live here. */
const text = (max: number, msg: string) => z.string().trim().min(1, msg).max(max, `Najviše ${max} znakova.`);

export const ShopInfo = z.object({
  legalName: text(120, "Unesite naziv firme."),
  address: text(160, "Unesite adresu."),
  idNumber: text(60, "Unesite JIB / ID broj."),
  phone: text(60, "Unesite broj telefona."),
  email: text(120, "Unesite e-mail."),
  hours: text(120, "Unesite radno vrijeme."),
});

export const Exchange = z.object({
  days: z.number().int("Broj dana mora biti cijeli broj.").min(1, "Najmanje 1 dan.").max(365, "Najviše 365 dana."),
  short: text(120, "Unesite kratak opis zamjene."),
  condition: text(240, "Unesite uslov zamjene."),
});

/** A photo uploaded in admin for the home page (only our own upload paths, never an arbitrary URL). */
export const HomePhoto = z.object({
  src: z.string().regex(/^(\/media\/home\/[\w.-]+\.webp|https:\/\/[^\s"']+\/home\/[\w.-]+\.webp)$/, "Fotografija nije ispravna."),
  alt: text(160, "Opišite fotografiju (za slabovide i Google)."),
});
export type HomePhoto = z.infer<typeof HomePhoto>;
export const HOME_SLOTS = ["heroLeft", "heroRight", "farmerke", "pantalone", "kaisevi"] as const;
export type HomeSlot = (typeof HOME_SLOTS)[number];

export const Settings = z.object({
  shippingKM: z.number("Unesite cijenu dostave.").min(0, "Cijena dostave ne može biti negativna.").max(1000, "Cijena dostave je prevelika."),
  deliveryDays: text(60, "Unesite rok dostave."),
  exchange: Exchange.nullable(),
  shopInfo: ShopInfo,
  notifyEmail: z.email("E-mail nije ispravan.").nullable(),
  /** Home page photos; null = the built-in demo photo. */
  homePhotos: z
    .object({
      heroLeft: HomePhoto.nullable(),
      heroRight: HomePhoto.nullable(),
      farmerke: HomePhoto.nullable(),
      pantalone: HomePhoto.nullable(),
      kaisevi: HomePhoto.nullable(),
    })
    .default({ heroLeft: null, heroRight: null, farmerke: null, pantalone: null, kaisevi: null }),
  /** The model shown in the hero photo; its measurements appear as the caption. Null = no caption. */
  heroProductId: z.string().max(120).nullable().default(null),
  /** Viber/WhatsApp number for "Pitajte nas"; null hides the buttons. */
  chatPhone: z
    .string()
    .trim()
    .refine((v) => normalizeChatPhone(v) !== null, "Unesite broj telefona, npr. 061 234 567.")
    .nullable()
    .default(null),
});
export type Settings = z.infer<typeof Settings>;
export type PublicSettings = Omit<Settings, "notifyEmail">;

/** Starting values (demo); the owner replaces them in admin. */
export const DEFAULT_SETTINGS: Settings = {
  chatPhone: null,
  homePhotos: { heroLeft: null, heroRight: null, farmerke: null, pantalone: null, kaisevi: null },
  heroProductId: null,
  shippingKM: 8,
  deliveryDays: "1–3 radna dana",
  exchange: {
    days: 14,
    short: "Zamjena veličine u roku od 14 dana",
    condition: "Artikal mora biti nenošen i s originalnim etiketama.",
  },
  shopInfo: {
    legalName: "Naziv firme d.o.o. (unijeti)",
    address: "Ulica i broj, poštanski broj i grad (unijeti)",
    idNumber: "JIB (unijeti)",
    phone: "+387 XX XXX XXX (unijeti)",
    email: "info@domena.ba (unijeti)",
    hours: "Ponedjeljak–petak, 9–17 h (unijeti)",
  },
  notifyEmail: null,
};

const PLACEHOLDER = "(unijeti)";

/** False while any company or contact field still holds a placeholder. */
export function isShopInfoComplete(s: Pick<Settings, "shopInfo">): boolean {
  return Object.values(s.shopInfo).every((v) => !v.includes(PLACEHOLDER));
}

export function toPublicSettings(s: Settings): PublicSettings {
  const { notifyEmail: _hidden, ...pub } = s;
  return pub;
}
