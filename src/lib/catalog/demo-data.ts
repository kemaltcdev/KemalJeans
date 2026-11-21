/**
 * DEMO CATALOG. Fictional brands, demo prices and demo stock.
 * Photos: Unsplash License, see public/demo/CREDITS.md.
 *
 * Replace by pointing src/lib/catalog/repository.ts at a real source that
 * returns the same shapes (validated by ./schema.ts). Nothing in the UI
 * imports this file directly.
 */
import type {
  Brand,
  Catalog,
  Color,
  Cut,
  Fabric,
  LengthOption,
  Product,
  ProductImage,
  Rise,
  SizeMeasurements,
  Variant,
} from "./schema";

const IN = 2.54;
const r1 = (n: number) => Math.round(n * 10) / 10;

export const brands: Brand[] = [
  {
    id: "halden",
    name: "Halden",
    origin: "Danska",
    about: "Skandinavski minimalizam: čisti, uži krojevi i tamni denim bez ukrasa.",
    fitNote: "Kroji usko: struk je oko 1 cm uži od broja na etiketi.",
    labelOffsetCm: 0.7,
  },
  {
    id: "moro",
    name: "Moro Denim",
    origin: "Italija",
    about: "Mekan italijanski stretch denim, lagan i udoban od prvog dana.",
    fitNote: "Tačno po etiketi, mekane stretch tkanine koje malo popuste.",
    labelOffsetCm: 2.7,
  },
  {
    id: "ostra",
    name: "Ostra 1971",
    origin: "Japan / Portugal",
    about: "Rigid i selvedge denim, težak i čvrst, za one koji farmerke razgaze godinama.",
    fitNote: "Ozbiljan rigid denim. Etiketa je velikodušna, struk ~5 cm veći od broja.",
    labelOffsetCm: 5.7,
  },
  {
    id: "lenz",
    name: "Lenz",
    origin: "Njemačka",
    about: "Pouzdane farmerke za svaki dan, klasičnih krojeva i izdržljivog pamuka.",
    fitNote: "Svakodnevni kroj, struk ~4 cm veći od broja na etiketi.",
    labelOffsetCm: 4.7,
  },
  {
    id: "kestrel",
    name: "Kestrel",
    origin: "Holandija",
    about: "Široki, opušteni krojevi i isprani, vintage tonovi.",
    fitNote: "Široki i opušteni krojevi, puno mjesta u bedrima.",
    labelOffsetCm: 6.7,
  },
  {
    id: "vardo",
    name: "Vardo",
    origin: "Portugal",
    about: "Chino pantalone od laganih tkanina, za posao i putovanja.",
    fitNote: "Pantalone krojene po W/L sistemu, kao farmerke.",
    labelOffsetCm: 2.7,
  },
  {
    id: "remenar",
    name: "Remenar",
    origin: "Bosna i Hercegovina",
    about: "Domaći kaiševi od pune kože, rezani i šiveni ručno.",
    fitNote: "Veličina kaiša = dužina do srednje rupe, u cm.",
    labelOffsetCm: 0,
  },
];

/* ---------- measurement grading ---------------------------------------- */

type Base = {
  waist: number;
  hip: number;
  thigh: number;
  knee: number;
  legOpening: number;
  frontRise: number;
  backRise: number;
};

/** Grade a size-32 base pattern to every size (per inch of waist). */
function grade(base: Base, sizes: number[]): SizeMeasurements[] {
  return sizes.map((s) => {
    const d = s - 32;
    return {
      size: String(s),
      waist: r1(base.waist + d * IN),
      hip: r1(base.hip + d * 2.5),
      thigh: r1(base.thigh + d * 1.5),
      knee: r1(base.knee + d * 0.9),
      legOpening: r1(base.legOpening + d * 0.6),
      frontRise: r1(base.frontRise + d * 0.3),
      backRise: r1(base.backRise + d * 0.4),
    };
  });
}

function lengths(labels: number[], offset: number): LengthOption[] {
  return labels.map((l) => ({ length: String(l), inseam: r1(l * IN + offset) }));
}

/* ---------- deterministic demo stock ------------------------------------ */

function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function stockFor(sku: string, size: number, center = 32) {
  const r = hash(sku);
  const nearCenter = Math.max(0, 4 - Math.abs(size - center));
  if (r < 0.14) return 0;
  return Math.max(1, Math.round(r * 3 + nearCenter * 0.9));
}

function wlVariants(
  productId: string,
  colors: Color[],
  sizes: number[],
  lens: number[],
  overrides: Record<string, number> = {},
): Variant[] {
  const out: Variant[] = [];
  for (const c of colors)
    for (const s of sizes)
      for (const l of lens) {
        const sku = `${productId}-${c.id}-${s}-${l}`;
        const key = `${c.id}/${s}/${l}`;
        out.push({
          sku,
          colorId: c.id,
          size: String(s),
          length: String(l),
          stock: key in overrides ? overrides[key] : stockFor(sku, s),
        });
      }
  return out;
}

/* ---------- colours ------------------------------------------------------ */

const C = {
  rinse: { id: "tamni-rinse", name: "Tamni rinse", swatch: "#1f2a44", family: "tamno-plava" },
  mid: { id: "srednje-plava", name: "Srednje plava", swatch: "#4a6a96", family: "srednje-plava" },
  midStone: { id: "stone-wash", name: "Stone wash", swatch: "#5f7ea8", family: "srednje-plava" },
  dark: { id: "tamno-plava", name: "Tamno plava", swatch: "#26355a", family: "tamno-plava" },
  black: { id: "crna", name: "Crna", swatch: "#151515", family: "crna" },
  washedBlack: { id: "crna-isprana", name: "Crna isprana", swatch: "#2e2e31", family: "crna" },
  raw: { id: "raw-indigo", name: "Raw indigo", swatch: "#1a2140", family: "tamno-plava" },
  vintage: { id: "svijetla-vintage", name: "Svijetla vintage", swatch: "#8fa9c8", family: "svijetlo-plava" },
  light: { id: "svijetlo-plava", name: "Svijetlo plava", swatch: "#9db5d3", family: "svijetlo-plava" },
  beige: { id: "bez", name: "Bež", swatch: "#c9b48f", family: "bez" },
  navy: { id: "teget", name: "Teget", swatch: "#1e2638", family: "tamno-plava" },
  olive: { id: "maslinasta", name: "Maslinasta", swatch: "#5b5a3c", family: "maslinasta" },
  tan: { id: "konjak", name: "Konjak", swatch: "#9a5b2e", family: "smeda" },
  brown: { id: "tamno-smeda", name: "Tamno smeđa", swatch: "#4a2f1f", family: "smeda" },
  beltBlack: { id: "crna", name: "Crna", swatch: "#141414", family: "crna" },
} satisfies Record<string, Color>;

const P = "/demo/photos/";
function img(
  file: string,
  alt: string,
  kind: ProductImage["kind"],
  w: number,
  h: number,
  colorId?: string,
): ProductImage {
  return { src: P + file, alt, width: w, height: h, kind, colorId, demo: true };
}

/* ---------- fabrics ------------------------------------------------------ */

const fabric = {
  comfort115: {
    composition: [
      { fiber: "pamuk", pct: 98.5 },
      { fiber: "elastan", pct: 1.5 },
    ],
    weightOz: 11.5,
    stretch: "comfort",
    relaxCm: 1,
    sanforized: true,
    note: "Lagano popusti u struku nakon prvih nošenja.",
  },
  super10: {
    composition: [
      { fiber: "pamuk", pct: 76 },
      { fiber: "poliester", pct: 20 },
      { fiber: "elastan", pct: 4 },
    ],
    weightOz: 10,
    stretch: "super",
    relaxCm: 0.5,
    sanforized: true,
    note: "Power stretch: prati tijelo i vraća oblik.",
  },
  stretch11: {
    composition: [
      { fiber: "pamuk", pct: 92 },
      { fiber: "lyocell", pct: 5.5 },
      { fiber: "elastan", pct: 2.5 },
    ],
    weightOz: 11,
    stretch: "stretch",
    relaxCm: 1,
    sanforized: true,
    note: "Mekan pad, primjetno rastezljiv.",
  },
  rigid14: {
    composition: [{ fiber: "pamuk", pct: 100 }],
    weightOz: 14,
    stretch: "rigid",
    relaxCm: 2,
    sanforized: true,
    selvedge: true,
    note: "Selvedge, sanforiziran. Struk popusti 1–2 cm, dužina se ne skuplja.",
  },
  rigid13: {
    composition: [{ fiber: "pamuk", pct: 100 }],
    weightOz: 13,
    stretch: "rigid",
    relaxCm: 1.5,
    sanforized: true,
    note: "Ispran rigid denim, mekan od prvog dana.",
  },
  comfort12: {
    composition: [
      { fiber: "pamuk", pct: 99 },
      { fiber: "elastan", pct: 1 },
    ],
    weightOz: 12,
    stretch: "comfort",
    relaxCm: 1,
    sanforized: true,
  },
  comfort12b: {
    composition: [
      { fiber: "pamuk", pct: 98 },
      { fiber: "elastan", pct: 2 },
    ],
    weightOz: 12.5,
    stretch: "comfort",
    relaxCm: 1,
    sanforized: true,
    note: "Viši struk i više mjesta za sjedenje.",
  },
  rigid125: {
    composition: [{ fiber: "pamuk", pct: 100 }],
    weightOz: 12.5,
    stretch: "rigid",
    relaxCm: 1.5,
    sanforized: true,
  },
  chinoTwill: {
    composition: [
      { fiber: "pamuk", pct: 97 },
      { fiber: "elastan", pct: 3 },
    ],
    stretch: "stretch",
    relaxCm: 0.5,
    sanforized: true,
    note: "Gusti keper (twill), mat površina.",
  },
  travel: {
    composition: [
      { fiber: "pamuk", pct: 64 },
      { fiber: "poliamid", pct: 32 },
      { fiber: "elastan", pct: 4 },
    ],
    stretch: "super",
    relaxCm: 0,
    sanforized: true,
    note: "Ne gužva se, brzo se suši.",
  },
  leather: {
    composition: [{ fiber: "goveđa koža", pct: 100 }],
    stretch: "rigid",
    relaxCm: 0,
    sanforized: false,
  },
  woven: {
    composition: [{ fiber: "pletena koža", pct: 100 }],
    stretch: "comfort",
    relaxCm: 0,
    sanforized: false,
    note: "Pleteni kaiš: kopča ulazi bilo gdje, nema rupa.",
  },
} satisfies Record<string, Fabric>;

/* ---------- product builders -------------------------------------------- */

type JeansSpec = {
  id: string;
  brandId: string;
  category?: "farmerke" | "pantalone";
  name: string;
  tagline: string;
  description: string;
  cut: Cut;
  rise: Rise;
  fabric: Fabric;
  price: number;
  compareAtPrice?: number;
  colors: Color[];
  images: ProductImage[];
  base: Base | null;
  sizes: number[];
  lens: number[];
  inseamOffset: number;
  overrides?: Record<string, number>;
  isNew?: boolean;
  care?: string;
};

function wl(spec: JeansSpec): Product {
  return {
    id: spec.id,
    slug: spec.id,
    brandId: spec.brandId,
    category: spec.category ?? "farmerke",
    name: spec.name,
    tagline: spec.tagline,
    description: spec.description,
    cut: spec.cut,
    rise: spec.rise,
    fabric: spec.fabric,
    sizeSystem: "WL",
    price: spec.price,
    compareAtPrice: spec.compareAtPrice,
    colors: spec.colors,
    images: spec.images,
    measurements: spec.base ? grade(spec.base, spec.sizes) : [],
    lengths: lengths(spec.lens, spec.inseamOffset),
    variants: wlVariants(spec.id, spec.colors, spec.sizes, spec.lens, spec.overrides),
    isNew: spec.isNew ?? false,
    care: spec.care ?? "Prati naopako na 30 °C, sušiti na zraku.",
  };
}

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

const products: Product[] = [
  wl({
    id: "halden-aksel-slim",
    brandId: "halden",
    name: "Aksel",
    tagline: "Slim, srednji struk, 1,5 % elastan",
    description:
      "Čist slim kroj od skandinavskog denima srednje težine. Uži kroz bedra, ravna linija do koljena i umjereno sužena nogavica koja ne pravi nabore na patici.",
    cut: "slim",
    rise: "srednji",
    fabric: fabric.comfort115,
    price: 139,
    colors: [C.rinse, C.mid],
    images: [
      img("jeans-dark-rinse-flat.jpg", "Farmerke Aksel u tamnom rinse pranju, složene na svijetloj podlozi", "packshot", 1600, 1600, "tamni-rinse"),
      img("jeans-blue-tagged.jpg", "Farmerke Aksel u srednje plavoj boji sa etiketom", "packshot", 1600, 1600, "srednje-plava"),
    ],
    base: { waist: 82, hip: 98, thigh: 56, knee: 39, legOpening: 33, frontRise: 25.5, backRise: 37 },
    sizes: range(28, 36),
    lens: [30, 32, 34],
    inseamOffset: -1,
    overrides: {
      "tamni-rinse/31/30": 0,
      "tamni-rinse/31/32": 0,
      "tamni-rinse/31/34": 0,
      "tamni-rinse/32/32": 4,
      "tamni-rinse/33/32": 3,
    },
  }),
  wl({
    id: "halden-tor-skinny",
    brandId: "halden",
    name: "Tor",
    tagline: "Skinny, power stretch, 4 % elastan",
    description:
      "Najuži kroj u radnji. Tkanina sa 4 % elastana prati nogu od struka do članka i vraća oblik nakon cijelog dana nošenja.",
    cut: "skinny",
    rise: "srednji",
    fabric: fabric.super10,
    price: 119,
    colors: [C.black],
    images: [img("jeans-black-flat.jpg", "Crne skinny farmerke Tor, presavijena nogavica", "packshot", 1600, 1600)],
    base: { waist: 80, hip: 92, thigh: 50, knee: 34, legOpening: 28, frontRise: 24, backRise: 35 },
    sizes: range(28, 36),
    lens: [30, 32, 34],
    inseamOffset: -1,
  }),
  wl({
    id: "moro-lino-tapered",
    brandId: "moro",
    name: "Lino",
    tagline: "Tapered, više mjesta u bedrima, 2,5 % elastan",
    description:
      "Udobno gore, usko dolje. Lino daje prostor kroz sjedalo i bedra pa se sužava prema članku. Mekana mješavina pamuka i lyocella.",
    cut: "tapered",
    rise: "srednji",
    fabric: fabric.stretch11,
    price: 149,
    colors: [C.mid, C.dark],
    images: [
      img("jeans-mid-blue-flat.jpg", "Farmerke Lino srednje plave, prednja strana", "packshot", 1600, 1600, "srednje-plava"),
      img("jeans-mid-blue-back.jpg", "Farmerke Lino srednje plave, zadnja strana i džepovi", "packshot", 1600, 1600, "srednje-plava"),
    ],
    base: { waist: 84, hip: 100, thigh: 60, knee: 40, legOpening: 31, frontRise: 26, backRise: 37.5 },
    sizes: range(29, 36),
    lens: [30, 32, 34],
    inseamOffset: 0,
    overrides: { "srednje-plava/32/32": 0, "srednje-plava/32/30": 0, "tamno-plava/32/32": 3 },
  }),
  wl({
    id: "moro-sesto-slim-tapered",
    brandId: "moro",
    name: "Sesto",
    tagline: "Slim tapered, isprana crna",
    description:
      "Isprana crna sa blagim sivim tonom. Kroj između Aksela i Lina: uzak kroz bedra, sužen ispod koljena.",
    cut: "tapered",
    rise: "srednji",
    fabric: fabric.stretch11,
    price: 145,
    compareAtPrice: 169,
    colors: [C.washedBlack],
    images: [
      img("onbody-crosswalk.jpg", "Isprane farmerke na nogama, pješački prelaz", "on-body", 1400, 2100),
    ],
    base: { waist: 83, hip: 98, thigh: 57, knee: 38, legOpening: 30, frontRise: 25, backRise: 36.5 },
    sizes: range(29, 36),
    lens: [30, 32, 34],
    inseamOffset: 0,
  }),
  wl({
    id: "ostra-model-47-straight",
    brandId: "ostra",
    name: "Model 47",
    tagline: "Straight, 14 oz selvedge, 100 % pamuk",
    description:
      "Raw selvedge denim od 14 unci, ravan kroj od bedra do poruba. Krut na početku, nakon nekoliko sedmica se oblikuje po Vama. Struk popusti 1–2 cm.",
    cut: "straight",
    rise: "srednji",
    fabric: fabric.rigid14,
    price: 229,
    colors: [C.raw],
    images: [img("denim-twill.jpg", "Detalj teškog indigo denima, dijagonalni keper", "detail", 1400, 2100)],
    base: { waist: 87, hip: 104, thigh: 64, knee: 46, legOpening: 40, frontRise: 28, backRise: 39 },
    sizes: [28, 29, 30, 31, 32, 33, 34, 36, 38],
    lens: [32, 34],
    inseamOffset: 1,
    overrides: { "raw-indigo/34/34": 1, "raw-indigo/33/34": 0, "raw-indigo/32/32": 2 },
    care: "Što rjeđe prati. Prvo pranje naopako, hladno.",
  }),
  wl({
    id: "ostra-model-52-regular",
    brandId: "ostra",
    name: "Model 52",
    tagline: "Regular, svijetla vintage, 100 % pamuk",
    description:
      "Kroj iz devedesetih: ravno sjedalo, pune nogavice, svijetlo vintage pranje. Rigid pamuk, ali mekan od prvog dana.",
    cut: "regular",
    rise: "srednji",
    fabric: fabric.rigid13,
    price: 189,
    colors: [C.vintage],
    images: [img("jeans-light-pile.jpg", "Svijetlo vintage pranje, više pari složenih jedan na drugi", "detail", 1400, 2100)],
    base: { waist: 87, hip: 106, thigh: 66, knee: 48, legOpening: 43, frontRise: 29, backRise: 40 },
    sizes: [29, 30, 31, 32, 33, 34, 36, 38],
    lens: [32, 34],
    inseamOffset: 1,
  }),
  wl({
    id: "lenz-classic-regular",
    brandId: "lenz",
    name: "Classic",
    tagline: "Regular, svakodnevni, 1 % elastan",
    description:
      "Farmerke za svaki dan. Regular kroj sa dovoljno mjesta, ravna nogavica koja lijepo pada preko patike ili cipele.",
    cut: "regular",
    rise: "srednji",
    fabric: fabric.comfort12,
    price: 99,
    colors: [C.midStone],
    images: [
      img("onbody-brick.jpg", "Muškarac u svijetloplavim farmerkama ispred zida od cigle", "on-body", 1600, 2400),
      img("jeans-pocket.jpg", "Detalj zadnjeg džepa i šava na farmerkama", "detail", 1400, 933),
    ],
    base: { waist: 86, hip: 104, thigh: 63, knee: 45, legOpening: 40, frontRise: 27.5, backRise: 39 },
    sizes: range(30, 40),
    lens: [30, 32, 34, 36],
    inseamOffset: 0,
  }),
  wl({
    id: "lenz-comfort-straight",
    brandId: "lenz",
    name: "Comfort",
    tagline: "Straight, viši struk, 2 % elastan",
    description:
      "Viši struk koji ostaje na mjestu i kad sjedite, ravna nogavica i više mjesta kroz sjedalo. Do veličine 40.",
    cut: "straight",
    rise: "visoki",
    fabric: fabric.comfort12b,
    price: 109,
    colors: [C.mid, C.black],
    images: [],
    base: { waist: 87, hip: 106, thigh: 64, knee: 46, legOpening: 41, frontRise: 30, backRise: 41 },
    sizes: range(30, 40),
    lens: [30, 32, 34, 36],
    inseamOffset: 0,
  }),
  wl({
    id: "kestrel-loop-relaxed",
    brandId: "kestrel",
    name: "Loop",
    tagline: "Relaxed tapered, 100 % pamuk",
    description:
      "Široko kroz bedra, blago suženo prema članku. Opušten kroj od čvrstog pamuka, nosi se uz kaiš.",
    cut: "relaxed",
    rise: "srednji",
    fabric: fabric.rigid125,
    price: 129,
    colors: [C.light],
    images: [
      img("jeans-light-pile-2.jpg", "Svijetloplavo pranje, detalj pojasa", "detail", 1400, 2100),
      img("onbody-stool.jpg", "Farmerke na nogama, oslonjen na barsku stolicu", "on-body", 1600, 1067),
    ],
    base: { waist: 88, hip: 110, thigh: 70, knee: 50, legOpening: 40, frontRise: 29, backRise: 41 },
    sizes: range(28, 36),
    lens: [30, 32],
    inseamOffset: 0.5,
  }),
  wl({
    id: "kestrel-wide-90",
    brandId: "kestrel",
    name: "Wide 90",
    tagline: "Loose, široka nogavica, novo",
    description:
      "Široke farmerke inspirisane devedesetim. Novi model: mjere svih veličina još unosimo u sistem.",
    cut: "loose",
    rise: "visoki",
    fabric: fabric.rigid125,
    price: 139,
    colors: [C.light],
    images: [],
    base: null,
    sizes: range(29, 36),
    lens: [30, 32],
    inseamOffset: 1,
    isNew: true,
  }),
  wl({
    id: "vardo-chino-slim",
    brandId: "vardo",
    category: "pantalone",
    name: "Chino Slim",
    tagline: "Pantalone, slim, keper sa 3 % elastana",
    description:
      "Chino pantalone krojene kao farmerke: W/L veličine, slim kroj, gusti pamučni keper. Za posao i za vikend.",
    cut: "slim",
    rise: "srednji",
    fabric: fabric.chinoTwill,
    price: 89,
    colors: [C.beige, C.navy, C.olive],
    images: [],
    base: { waist: 84, hip: 99, thigh: 58, knee: 39, legOpening: 33, frontRise: 25.5, backRise: 37 },
    sizes: range(29, 38),
    lens: [32, 34],
    inseamOffset: 0,
  }),
  wl({
    id: "lenz-travel-chino",
    brandId: "lenz",
    category: "pantalone",
    name: "Travel Chino",
    tagline: "Pantalone, regular, ne gužvaju se",
    description:
      "Regular pantalone od tehničkog pamuka sa 4 % elastana. Ne gužvaju se u autu ni u avionu, brzo se suše.",
    cut: "regular",
    rise: "srednji",
    fabric: fabric.travel,
    price: 119,
    colors: [C.navy, C.black],
    images: [],
    base: { waist: 86, hip: 103, thigh: 62, knee: 43, legOpening: 37, frontRise: 27, backRise: 39 },
    sizes: range(30, 40),
    lens: [32, 34],
    inseamOffset: 0,
  }),
];

/* ---------- belts -------------------------------------------------------- */

function belt(spec: {
  id: string;
  name: string;
  tagline: string;
  description: string;
  price: number;
  colors: Color[];
  images: ProductImage[];
  sizes: number[];
  fabric: Fabric;
}): Product {
  const variants: Variant[] = [];
  for (const c of spec.colors)
    for (const s of spec.sizes) {
      const sku = `${spec.id}-${c.id}-${s}`;
      variants.push({ sku, colorId: c.id, size: String(s), stock: stockFor(sku, s / 2.8, 34) });
    }
  return {
    id: spec.id,
    slug: spec.id,
    brandId: "remenar",
    category: "kaisevi",
    name: spec.name,
    tagline: spec.tagline,
    description: spec.description,
    fabric: spec.fabric,
    sizeSystem: "BELT",
    price: spec.price,
    colors: spec.colors,
    images: spec.images,
    measurements: spec.sizes.map((s) => ({ size: String(s), waist: s })),
    lengths: [],
    variants,
    isNew: false,
    care: "Povremeno namazati kremom za kožu.",
  };
}

products.push(
  belt({
    id: "remenar-35-konjak",
    name: "Kaiš 35 mm",
    tagline: "Goveđa koža, 35 mm, za farmerke",
    description:
      "Kaiš širine 35 mm, prolazi kroz petlje svih farmerki u radnji. Puna goveđa koža, kopča od brušenog čelika, pet rupa na 2,5 cm.",
    price: 59,
    colors: [C.tan, C.brown],
    images: [
      img("belt-tan-buckle.jpg", "Kaiš konjak boje sa čeličnom kopčom", "packshot", 1400, 933, "konjak"),
      img("belt-dark-brown.jpg", "Tamno smeđi kožni kaiš na tamnoj podlozi", "packshot", 1400, 933, "tamno-smeda"),
    ],
    sizes: [85, 90, 95, 100, 105, 110],
    fabric: fabric.leather,
  }),
  belt({
    id: "remenar-40-crni",
    name: "Kaiš 40 mm",
    tagline: "Crna koža, 40 mm, široka kopča",
    description:
      "Širi kaiš od 40 mm za farmerke sa većim petljama i rigid denim. Crna goveđa koža, mat kopča.",
    price: 65,
    colors: [C.beltBlack],
    images: [img("belt-black-detail.jpg", "Detalj crnog kaiša i kopče", "detail", 1400, 933)],
    sizes: [85, 90, 95, 100, 105, 110, 115],
    fabric: fabric.leather,
  }),
  belt({
    id: "remenar-pleteni",
    name: "Pleteni kaiš",
    tagline: "Pletena koža, bez rupa",
    description: "Pleteni kožni kaiš: kopča ulazi bilo gdje, pa uvijek stoji tačno koliko treba.",
    price: 69,
    colors: [C.brown],
    images: [img("belt-woven.jpg", "Pleteni smeđi kožni kaiševi", "packshot", 1400, 1750)],
    sizes: [90, 100, 110],
    fabric: fabric.woven,
  }),
);

export const demoCatalog: Catalog = { brands, products };
