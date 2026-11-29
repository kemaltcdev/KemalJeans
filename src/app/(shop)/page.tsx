import Image from "next/image";
import Link from "next/link";
import { getCatalog } from "@/lib/catalog/repository";
import { getSettings } from "@/server/settings";
import type { Cut, Product } from "@/lib/catalog/schema";
import { CUT_HINT, CUT_LABEL, dec, formatKM, plural } from "@/lib/format";
import { QuickFit } from "@/components/fit/quick-fit";
import { toFitProduct } from "@/lib/fit/engine";
import { BODY_INSEAM_LABEL, MEASURE_LABEL } from "@/lib/fit/words";
import { ProductCard } from "@/components/catalog/product-card";
import { DrawOnView } from "@/components/site/draw-on-view";
import { GarmentDrawing, MeasureGuide } from "@/components/product/garment-drawing";
import { IconArrow } from "@/components/icons";

const fmt = (n: number) => dec(n);

// The four ways into the size advisor, in the same order and words as its tabs.
const SIZE_WAYS = [
  { id: "mjere", label: "Mjere tijela", hint: "Struk, bokovi i dužina noge. Najtačnije, uz krojački metar." },
  { id: "farmerke", label: "Vaše farmerke", hint: "Izmjerite par koji Vam dobro stoji." },
  { id: "broj", label: "Vaš broj", hint: "Broj koji obično nosite i kako Vam stoji." },
  { id: "visina", label: "Visina i težina", hint: "Najbrže, ali samo okvirno." },
] as const;

export default async function HomePage() {
  const [{ products, brands }, settings] = await Promise.all([getCatalog(), getSettings()]);
  const photos = settings.homePhotos;
  const brandOf = (id: string) => brands.find((b) => b.id === id)!;
  const byId = (id: string) => products.find((p) => p.id === id);

  /** A product's W32 L32 (or nearest) measurements, when it has been measured. */
  const measured = (p: Product | undefined) => {
    if (!p || p.sizeSystem !== "WL" || p.measurements.length === 0 || p.lengths.length === 0) return null;
    const m = p.measurements.find((x) => x.size === "32") ?? p.measurements[Math.floor(p.measurements.length / 2)];
    const len = p.lengths.find((l) => l.length === "32") ?? p.lengths[Math.floor(p.lengths.length / 2)];
    return { p, m, len };
  };
  /** The preferred product if it is still on sale and measured, otherwise the first measured one that matches. */
  const pick = (id: string, match: (p: Product) => boolean = () => true) =>
    measured(byId(id)) ?? measured(products.find((p) => match(p) && measured(p)));

  // Cut ladder: one measured pair per cut; a cut with nothing on sale drops out (the shop keeps working when the owner archives a model).
  const lineup = (
    [
      ["skinny", "halden-tor-skinny"],
      ["slim", "halden-aksel-slim"],
      ["tapered", "moro-lino-tapered"],
      ["straight", "ostra-model-47-straight"],
      ["regular", "lenz-classic-regular"],
      ["relaxed", "kestrel-loop-relaxed"],
    ] as [Cut, string][]
  )
    .map(([cut, id]) => ({ cut, hit: pick(id, (p) => p.cut === cut && p.category === "farmerke") }))
    .filter((x): x is { cut: Cut; hit: NonNullable<ReturnType<typeof measured>> } => x.hit !== null);

  // The edit: one lead pair and four beside it, jeans only (belts have their own category).
  const edit = ["moro-lino-tapered", "halden-aksel-slim", "lenz-classic-regular", "halden-tor-skinny", "kestrel-loop-relaxed"]
    .map(byId)
    .filter((p): p is Product => Boolean(p));

  /** "W30–W36 na stanju · bedro 56 cm": what is buyable and one measured fact. Each half keeps together (no-break spaces), so a narrow card wraps only between them. */
  const cardNote = (p: Product) => {
    const keep = (s: string) => s.replaceAll(" ", "\u00a0");
    const inStock = [...new Set(p.variants.filter((v) => v.stock > 0).map((v) => Number(v.size)))].sort((a, b) => a - b);
    const range = inStock.length === 0 ? "trenutno rasprodano" : `W${inStock[0]}${inStock.length > 1 ? `–W${inStock[inStock.length - 1]}` : ""} na stanju`;
    const m = measured(p)?.m;
    return m?.thigh ? `${keep(range)} · ${keep(`bedro ${fmt(m.thigh)} cm`)}` : keep(range);
  };

  /** "10 modela · od 99 KM" for a category, from the live catalog. */
  const categoryFacts = (id: Product["category"]) => {
    const list = products.filter((p) => p.category === id);
    if (list.length === 0) return null;
    const from = Math.min(...list.map((p) => p.price));
    return `${list.length} ${plural(list.length, "model", "modela", "modela")} · od ${formatKM(from)}`;
  };
  const jeans = products.filter((p) => p.category === "farmerke" && p.sizeSystem === "WL" && p.measurements.length > 0);

  // The caption names the model in the hero photo: the demo pair until the owner sets a photo,
  // then whichever model the owner picked in Podešavanja (or none).
  const demoHero = !photos.heroLeft;
  const hero = demoHero ? pick("kestrel-loop-relaxed") : settings.heroProductId ? measured(byId(settings.heroProductId)) : null;
  const guide = pick("moro-lino-tapered");

  const categoriesDemo = [
    { id: "farmerke" as const, href: "/farmerke", label: "Farmerke", src: "/demo/photos/ed-hanger.jpg", w: 1600, h: 2400, alt: "Tamne farmerke ravnog kroja na drvenoj vješalici", pos: "50% 40%" },
    { id: "pantalone" as const, href: "/pantalone", label: "Pantalone", src: "/demo/photos/ed-trousers.jpg", w: 1600, h: 2000, alt: "Muškarac u bijeloj košulji i sivim pantalonama u studiju", pos: "50% 30%" },
    { id: "kaisevi" as const, href: "/kaisevi", label: "Kaiševi", src: "/demo/photos/belt-woven.jpg", w: 1400, h: 1750, alt: "Pleteni kožni kaiševi na bijeloj podlozi", pos: "50% 50%" },
  ];
  // an uploaded photo replaces the demo one for that category
  const categories = categoriesDemo.map((c) => {
    const own = photos[c.id];
    return own ? { ...c, src: own.src, alt: own.alt, pos: "50% 50%" } : c;
  });

  return (
    <>
      {/* ---------- hero: one quiet diptych ---------- */}
      <section aria-labelledby="hero-naslov" data-hero className="on-dark relative h-[calc(100svh-2rem)] min-h-[560px] overflow-hidden bg-ink text-paper">
        <div className="absolute inset-0 grid md:grid-cols-2">
          <div className="relative">
            <Image
              src={photos.heroLeft?.src ?? "/demo/photos/ed-seated.jpg"}
              alt={photos.heroLeft?.alt ?? "Muškarac u denim jakni i širokim farmerkama sjedi na podu studija"}
              fill
              preload
              quality={85}
              sizes="(min-width: 768px) 50vw, 100vw"
              className={photos.heroLeft ? "object-cover" : "object-cover object-[50%_35%]"}
            />
          </div>
          <div className="relative hidden md:block">
            <Image
              src={photos.heroRight?.src ?? "/demo/photos/ed-standing.jpg"}
              alt={photos.heroRight?.alt ?? "Muškarac u denim jakni i farmerkama stoji u studiju"}
              fill
              quality={85}
              sizes="50vw"
              className={photos.heroRight ? "object-cover" : "object-cover object-[50%_30%]"}
            />
          </div>
        </div>
        {/* scrims only where type sits: the photographs keep their daylight */}
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-ink/60 via-ink/25 to-transparent" />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[48%] bg-gradient-to-t from-ink/60 via-ink/15 to-transparent" />
        <div className="relative mx-auto flex h-full max-w-[1600px] flex-col justify-end px-4 pb-10 md:px-8 md:pb-14">
          <div className="rise-in max-w-[820px]">
            <h1 id="hero-naslov" className="display t-hero">
              Denim, izmjeren.
            </h1>
            <p className="mt-6 max-w-[42ch] text-[1rem] leading-relaxed text-paper md:mt-7 md:text-[1.125rem]">
              Farmerke izabranih brendova. Svaku veličinu mjerimo u centimetrima, kako biste prvi put naručili pravu.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4 sm:gap-x-8">
              <Link href="/farmerke" className="btn btn-light group px-5 sm:px-7">
                Pogledajte farmerke
                <IconArrow size={18} className="transition-[transform,color] duration-300 ease-[var(--ease-out-expo)] group-hover:translate-x-1" />
              </Link>
              <Link href="/pantalone" className="label link inline-block py-3 text-meta-sm">
                Pantalone
              </Link>
            </div>
            {/* on phones the measured caption sits here: the proof, not only the promise */}
            {hero && (
              <p className="num mt-6 text-meta-sm text-paper/85 md:hidden">
                {brandOf(hero.p.brandId).name} {hero.p.name}, W{hero.m.size}: struk {dec(hero.m.waist)} cm · bedro {dec(hero.m.thigh ?? 0)} cm · nogavica {dec(hero.m.legOpening ?? 0)} cm
              </p>
            )}
          </div>
          {/* the caption states a measured fact, like a museum label */}
          {hero && (
          <Link
            href={`/proizvod/${hero.p.slug}?w=${hero.m.size}` as never}
            className="num absolute right-4 bottom-4 hidden text-right text-caption leading-relaxed text-paper/85 transition-opacity hover:opacity-70 md:right-8 md:block"
          >
            <span className="block">
              {brandOf(hero.p.brandId).name} {hero.p.name} · {hero.p.cut ? CUT_LABEL[hero.p.cut] : ""} · {dec(hero.p.fabric.weightOz ?? 0)} oz
            </span>
            <span className="block">
              W{hero.m.size} · struk {dec(hero.m.waist)} cm · bedro {dec(hero.m.thigh ?? 0)} cm · nogavica {dec(hero.m.legOpening ?? 0)} cm
            </span>
            {demoHero && <span className="block text-paper/60">Demo fotografija · Unsplash</span>}
          </Link>
          )}
        </div>
      </section>

      {/* ---------- categories ---------- */}
      <section aria-label="Kategorije" className="mx-auto max-w-[1600px] px-4 pt-20 md:px-8 md:pt-28">
        <ul className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0">
          {categories.map((c) => (
            <li key={c.href} className="w-[78vw] max-w-[340px] shrink-0 snap-start md:w-auto md:max-w-none">
              <Link href={c.href as never} className="group block">
                <div className="relative aspect-[4/5] overflow-hidden bg-plate">
                  <Image
                    src={c.src}
                    alt={c.alt}
                    fill
                    sizes="(min-width: 768px) 33vw, 80vw"
                    quality={75}
                    className="object-cover transition-transform duration-[1200ms] ease-[var(--ease-out-expo)] group-hover:scale-[1.03]"
                    style={{ objectPosition: c.pos }}
                  />
                </div>
                <div className="mt-4 flex items-end justify-between border-b border-ink pb-3">
                  <span className="display text-[clamp(1.875rem,1.3rem+1.4vw,2.75rem)]">{c.label}</span>
                  <IconArrow size={24} className="mb-1 transition-[transform,color] duration-300 ease-[var(--ease-out-expo)] group-hover:translate-x-1.5" />
                </div>
                {categoryFacts(c.id) && <p className="num mt-2 text-meta-sm text-ink-3">{categoryFacts(c.id)}</p>}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ---------- cuts: a ladder from narrow to wide, hung at the waist ---------- */}
      <section aria-labelledby="krojevi" className="mx-auto max-w-[1600px] px-4 pt-20 md:px-8 md:pt-28">
        <div className="seam flex flex-wrap items-end justify-between gap-4 border-b border-ink pb-5">
          <h2 id="krojevi" className="display t-section">
            Krojevi
          </h2>
          <p className="num text-meta-sm text-ink-3">Izmjereno na veličini W32 L32</p>
        </div>
        <DrawOnView>
        <ul className="no-scrollbar -mx-4 mt-2 flex snap-x overflow-x-auto pr-12 pl-4 [mask-image:linear-gradient(to_right,#000_calc(100%-3rem),transparent)] md:mx-0 md:grid md:grid-cols-3 md:gap-y-4 md:overflow-visible md:px-0 md:[mask-image:none] lg:grid-cols-6 lg:gap-y-0 [&:hover>li]:opacity-55 [&>li]:transition-opacity [&>li]:duration-300 [&>li:hover]:opacity-100 [&>li:focus-within]:opacity-100">
          {lineup.map(({ cut, hit: { p, m, len } }, i) => {
            return (
              <li key={cut} className="w-[44vw] shrink-0 snap-start md:w-auto">
                <Link href={`/farmerke?kroj=${cut}` as never} className="group block px-3 pt-8 pb-6 transition-colors hover:bg-stone md:px-5">
                  <div className="mx-auto aspect-[3/5] max-w-[150px]">
                    <GarmentDrawing
                      m={m}
                      inseam={len.inseam}
                      wash={p.colors[0].swatch}
                      selvedge={p.fabric.selvedge}
                      title={`${CUT_LABEL[cut]} kroj, bedro ${fmt(m.thigh!)} cm, nogavica ${fmt(m.legOpening!)} cm`}
                      className="h-full w-full"
                      frame={{ w: 76, h: 122 }}
                      alignTop
                      animate={false}
                    />
                  </div>
                  {/* the opening, drawn to scale: narrow to wide reads across the row */}
                  <div
                    className="draw-x mt-6 h-[2px] bg-ink"
                    style={{ width: `${(m.legOpening! / 56) * 100}%`, "--i": i } as React.CSSProperties}
                    aria-hidden="true"
                  />
                  <p className="mt-4 text-[1.0625rem] font-medium">{CUT_LABEL[cut]}</p>
                  <dl className="num mt-3 grid grid-cols-2 gap-x-3">
                    {(
                      [
                        ["Bedro", m.thigh!],
                        ["Nogavica", m.legOpening!],
                      ] as const
                    ).map(([label, v]) => (
                      <div key={label}>
                        <dt className="text-caption text-ink-3">{label}</dt>
                        <dd className="mt-1 text-[clamp(1.75rem,1.15rem+1.5vw,2.625rem)] leading-none font-light tracking-[-0.035em]">
                          {fmt(v)}
                          <span className="ml-1 text-meta-sm tracking-normal text-ink-3">cm</span>
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-4 text-meta-sm text-ink-3">{CUT_HINT[cut]}</p>
                </Link>
              </li>
            );
          })}
        </ul>
        </DrawOnView>
      </section>

      {/* ---------- selected pairs: one lead, four beside it ---------- */}
      <section aria-labelledby="izdvojeno" className="mx-auto max-w-[1600px] px-4 pt-16 md:px-8 md:pt-24">
        <div className="seam flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-ink pb-5">
          <h2 id="izdvojeno" className="display t-section">
            Izdvojeno
          </h2>
          <p className="num flex items-baseline gap-4 text-meta-sm text-ink-3">
            {categoryFacts("farmerke")}
            <Link href="/farmerke" className="label link text-ink">
              Sve farmerke
            </Link>
          </p>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-10 md:mt-10 md:grid-cols-4 md:gap-x-5 md:gap-y-12">
          {edit.map((p, i) => (
            <div key={p.id} className={i === 0 ? "col-span-2 md:row-span-2" : ""}>
              <ProductCard
                product={p}
                brand={brandOf(p.brandId)}
                href={`/proizvod/${p.slug}`}
                note={cardNote(p)}
                sizes={i === 0 ? "(min-width: 768px) 50vw, 100vw" : undefined}
                fill={i === 0}
              />
            </div>
          ))}
        </div>
      </section>

      {/* ---------- size: the one dark band, where the measuring happens ---------- */}
      <section aria-labelledby="velicina" className="on-dark mt-28 bg-ink text-paper md:mt-40">
        <div className="mx-auto grid max-w-[1600px] items-start gap-12 px-4 py-20 md:grid-cols-12 md:gap-10 md:px-8 md:py-32">
          <div className="md:col-span-6 lg:col-span-4">
            <h2 id="velicina" className="display text-[clamp(2.375rem,1.3rem+3.6vw,4.5rem)] leading-[1.02] tracking-[-0.035em]">
              Pronađite svoju veličinu.
            </h2>
            <p className="mt-6 max-w-[44ch] text-paper/80">
              Isti broj na etiketi ne znači istu veličinu kod svakog brenda. Upišite struk i odmah vidite koji W Vam treba kod kojeg brenda.
            </p>
            <div className="mt-10">
              <QuickFit products={jeans.map((p) => ({ ...toFitProduct(p), name: p.name }))} brands={brands} />
            </div>
            <p className="mt-6 text-meta-sm text-paper/65">Mjere ostaju samo u Vašem pregledniku.</p>
          </div>
          {guide && (
            <DrawOnView className="md:col-span-6 md:self-center lg:col-span-3 lg:col-start-6">
              <MeasureGuide m={guide.m} inseam={guide.len.inseam} tone="dark" numberSize={4} className="mx-auto h-[300px] w-auto md:h-[380px] lg:h-[440px]" />
              {/* the key to the drawing's numbers */}
              <p className="num mt-5 flex flex-wrap justify-center gap-x-5 gap-y-1 text-meta-sm text-paper/80" aria-hidden="true">
                {[MEASURE_LABEL.waist, MEASURE_LABEL.hip, BODY_INSEAM_LABEL].map((w, i) => (
                  <span key={w}>
                    <span className="mr-1.5 font-medium text-paper">{i + 1}</span>
                    {w}
                  </span>
                ))}
              </p>
            </DrawOnView>
          )}
          <div className="md:col-span-12 lg:col-span-4 lg:col-start-9">
            <p className="text-body-sm text-paper/80">Za precizniju preporuku izaberite način:</p>
            <ul className="mt-4 border-t border-paper/70">
              {SIZE_WAYS.map((w) => (
                <li key={w.id} className="border-b border-paper/15">
                  <Link href={`/mjera?nacin=${w.id}` as never} className="group flex items-center justify-between gap-4 py-5">
                    <span>
                      <span className="block text-[1.0625rem] font-medium">{w.label}</span>
                      <span className="mt-0.5 block text-meta text-paper/65">{w.hint}</span>
                    </span>
                    <IconArrow size={18} className="shrink-0 transition-transform duration-300 ease-[var(--ease-out-expo)] group-hover:translate-x-1" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ---------- brands: a heading column beside an open list (no row rules) ---------- */}
      <section aria-labelledby="brendovi" className="mx-auto grid max-w-[1600px] gap-8 px-4 pt-24 md:px-8 md:pt-36 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-4">
          <div className="lg:sticky lg:top-28">
            <h2 id="brendovi" className="display t-section">
              Brendovi
            </h2>
            <p className="mt-3 text-ink-3">Po čemu se razlikuju</p>
          </div>
        </div>
        <ul className="border-t border-ink lg:col-span-8">
          {brands.map((b) => (
            <li key={b.id}>
              <Link
                href={`/brend/${b.id}` as never}
                className="group grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-1.5 py-5 transition-colors hover:bg-stone md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] md:px-3"
              >
                <span>
                  <span className="block w-fit text-[clamp(1.375rem,1.1rem+0.8vw,1.875rem)] leading-tight font-medium tracking-[-0.025em] underline decoration-transparent decoration-2 underline-offset-[0.2em] transition-[text-decoration-color] duration-300 group-hover:decoration-red">{b.name}</span>
                  <span className="text-meta-sm text-ink-3">{b.origin}</span>
                </span>
                <span className="col-span-2 max-w-[56ch] text-ink-2 md:col-span-1">{b.about}</span>
                <IconArrow size={18} className="col-start-2 row-start-1 self-center transition-transform duration-300 ease-[var(--ease-out-expo)] group-hover:translate-x-1 md:col-start-auto md:row-start-auto" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
