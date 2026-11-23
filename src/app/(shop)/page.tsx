import Image from "next/image";
import Link from "next/link";
import { getCatalog } from "@/lib/catalog/repository";
import type { Cut, Product } from "@/lib/catalog/schema";
import { CUT_HINT, CUT_LABEL, dec } from "@/lib/format";
import { ProductCard } from "@/components/catalog/product-card";
import { DrawOnView } from "@/components/site/draw-on-view";
import { GarmentDrawing, MeasureGuide } from "@/components/product/garment-drawing";
import { IconArrow, IconTape } from "@/components/icons";

const fmt = (n: number) => dec(n);

// The four ways into the size advisor, in the same order and words as its tabs.
const SIZE_WAYS = [
  { id: "mjere", label: "Mjere tijela", hint: "Struk, bokovi i dužina noge. Najtačnije, uz krojački metar." },
  { id: "farmerke", label: "Vaše farmerke", hint: "Izmjerite par koji Vam dobro stoji." },
  { id: "broj", label: "Vaš broj", hint: "Broj koji obično nosite i u kojem brendu." },
  { id: "visina", label: "Visina i težina", hint: "Najbrže, ali samo okvirno." },
] as const;

export default async function HomePage() {
  const { products, brands } = await getCatalog();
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

  // The edit: packshots interleaved with on-body frames, each frame sitting beside the pair it shows.
  type Slot = { kind: "product"; id: string } | { kind: "look"; id: string; src: string; alt: string; pos: string };
  const edit = (
    [
      { kind: "look", id: "lenz-classic-regular", src: "/demo/photos/onbody-brick.jpg", alt: "Lenz Classic na figuri, ispred zida od cigle", pos: "50% 45%" },
      { kind: "product", id: "lenz-classic-regular" },
      { kind: "product", id: "moro-lino-tapered" },
      { kind: "product", id: "halden-aksel-slim" },
      { kind: "product", id: "halden-tor-skinny" },
      { kind: "product", id: "remenar-35-konjak" },
      { kind: "look", id: "kestrel-loop-relaxed", src: "/demo/photos/onbody-stool.jpg", alt: "Kestrel Loop na figuri, noga oslonjena na barsku stolicu", pos: "38% 50%" },
      { kind: "product", id: "kestrel-loop-relaxed" },
    ] as Slot[]
  ).filter((s) => byId(s.id));
  const hero = pick("kestrel-loop-relaxed");
  const guide = pick("moro-lino-tapered");

  const categories = [
    { href: "/katalog?kategorija=farmerke", label: "Farmerke", src: "/demo/photos/ed-hanger.jpg", w: 1600, h: 2400, alt: "Tamne farmerke ravnog kroja na drvenoj vješalici", pos: "50% 40%" },
    { href: "/katalog?kategorija=pantalone", label: "Pantalone", src: "/demo/photos/ed-trousers.jpg", w: 1600, h: 2000, alt: "Muškarac u bijeloj košulji i sivim pantalonama u studiju", pos: "50% 30%" },
    { href: "/katalog?kategorija=kaisevi", label: "Kaiševi", src: "/demo/photos/belt-woven.jpg", w: 1400, h: 1750, alt: "Pleteni kožni kaiševi na bijeloj podlozi", pos: "50% 50%" },
  ];

  return (
    <>
      {/* ---------- hero: one quiet diptych ---------- */}
      <section aria-labelledby="hero-naslov" className="on-dark relative h-[calc(100svh-2rem)] min-h-[560px] overflow-hidden bg-ink text-paper">
        <div className="absolute inset-0 grid md:grid-cols-2">
          <div className="relative">
            <Image
              src="/demo/photos/ed-seated.jpg"
              alt="Muškarac u denim jakni i širokim farmerkama sjedi na podu studija"
              fill
              preload
              quality={85}
              sizes="(min-width: 768px) 50vw, 100vw"
              className="object-cover object-[50%_35%]"
            />
          </div>
          <div className="relative hidden md:block">
            <Image
              src="/demo/photos/ed-standing.jpg"
              alt="Muškarac u denim jakni i farmerkama stoji u studiju"
              fill
              quality={85}
              sizes="50vw"
              className="object-cover object-[50%_30%]"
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
            <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-4">
              <Link href="/katalog?kategorija=farmerke" className="btn btn-light group">
                Pogledajte farmerke
                <IconArrow size={18} className="transition-[transform,color] duration-300 ease-[var(--ease-out-expo)] group-hover:translate-x-1" />
              </Link>
              <Link href="/katalog?kategorija=pantalone" className="label link inline-block py-3 text-[0.8125rem]">
                Pantalone
              </Link>
            </div>
            {/* on phones the measured caption sits here: the proof, not only the promise */}
            {hero && (
              <p className="num mt-6 text-[0.8125rem] text-paper/85 md:hidden">
                {brandOf(hero.p.brandId).name} {hero.p.name}, W{hero.m.size}: struk {dec(hero.m.waist)} cm · bedro {dec(hero.m.thigh ?? 0)} cm · nogavica {dec(hero.m.legOpening ?? 0)} cm
              </p>
            )}
          </div>
          {/* the caption states a measured fact, like a museum label */}
          {hero && (
          <Link
            href={`/proizvod/${hero.p.slug}?w=${hero.m.size}` as never}
            className="num absolute right-4 bottom-4 hidden text-right text-[0.75rem] leading-relaxed text-paper/85 transition-opacity hover:opacity-70 md:right-8 md:block"
          >
            <span className="block">
              {brandOf(hero.p.brandId).name} {hero.p.name} · {hero.p.cut ? CUT_LABEL[hero.p.cut] : ""} · {dec(hero.p.fabric.weightOz ?? 0)} oz
            </span>
            <span className="block">
              W{hero.m.size} · struk {dec(hero.m.waist)} cm · bedro {dec(hero.m.thigh ?? 0)} cm · nogavica {dec(hero.m.legOpening ?? 0)} cm
            </span>
            <span className="block text-paper/60">Demo fotografija · Unsplash</span>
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
          <p className="num text-[0.8125rem] text-ink-3">Izmjereno na veličini W32 L32</p>
        </div>
        <DrawOnView>
        <ul className="no-scrollbar -mx-4 mt-2 flex snap-x overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-6 md:overflow-visible md:px-0">
          {lineup.map(({ cut, hit: { p, m, len } }, i) => {
            return (
              <li key={cut} className="w-[44vw] shrink-0 snap-start md:w-auto">
                <Link href={`/katalog?kategorija=farmerke&kroj=${cut}` as never} className="group block px-3 pt-8 pb-6 transition-colors hover:bg-stone md:px-5">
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
                        <dt className="text-[0.75rem] text-ink-3">{label}</dt>
                        <dd className="mt-1 text-[clamp(1.75rem,1.15rem+1.5vw,2.625rem)] leading-none font-light tracking-[-0.035em]">
                          {fmt(v)}
                          <span className="ml-1 text-[0.8125rem] tracking-normal text-ink-3">cm</span>
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-4 text-[0.8125rem] text-ink-3">{CUT_HINT[cut]}</p>
                </Link>
              </li>
            );
          })}
        </ul>
        </DrawOnView>
      </section>

      {/* ---------- selected pairs ---------- */}
      <section aria-labelledby="izdvojeno" className="mx-auto max-w-[1600px] px-4 pt-20 md:px-8 md:pt-28">
        <div className="seam flex items-end justify-between gap-4 border-b border-ink pb-5">
          <h2 id="izdvojeno" className="display t-section">
            Izdvojeno
          </h2>
          <Link href="/katalog?kategorija=farmerke" className="label link hidden sm:inline">
            Pogledajte sve
          </Link>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-12 md:grid-cols-4 md:gap-x-5">
          {edit.map((s) => {
            const p = byId(s.id)!;
            if (s.kind === "product") {
              return <ProductCard key={`p-${p.id}`} product={p} brand={brandOf(p.brandId)} href={`/proizvod/${p.slug}`} />;
            }
            return (
              <Link key={`l-${p.id}`} href={`/proizvod/${p.slug}` as never} className="group block">
                <div className="relative aspect-[4/5] overflow-hidden bg-plate">
                  <Image
                    src={s.src}
                    alt={s.alt}
                    fill
                    sizes="(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 50vw"
                    quality={75}
                    className="object-cover transition-transform duration-[1200ms] ease-[var(--ease-out-expo)] group-hover:scale-[1.03]"
                    style={{ objectPosition: s.pos }}
                  />
                </div>
                <div className="pt-3">
                  <p className="label text-ink-3">Na figuri</p>
                  <p className="mt-1 text-[1rem] leading-snug">
                    {brandOf(p.brandId).name} {p.name}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
        <div className="mt-16 flex justify-center md:mt-20">
          <Link
            href="/katalog?kategorija=farmerke"
            className="display link text-[clamp(1.5rem,1.1rem+1.2vw,2.25rem)] decoration-[1.5px] underline-offset-[0.22em]"
          >
            Sve farmerke
          </Link>
        </div>
      </section>

      {/* ---------- size: the one dark band, where the measuring happens ---------- */}
      <section aria-labelledby="velicina" className="on-dark mt-24 bg-ink text-paper md:mt-32">
        <div className="mx-auto grid max-w-[1600px] items-center gap-12 px-4 py-20 md:grid-cols-12 md:gap-10 md:px-8 md:py-28">
          <div className="md:col-span-6 lg:col-span-4">
            <h2 id="velicina" className="display t-section">
              Pronađite svoju veličinu.
            </h2>
            <p className="mt-6 max-w-[44ch] text-paper/80">
              Isti broj na etiketi ne znači istu veličinu kod svakog brenda. Recite nam jednom kako ste građeni i uz svaki model u ponudi vidjet ćete koju veličinu da uzmete, s obrazloženjem u centimetrima.
            </p>
            <Link href="/mjera" className="btn btn-light mt-10">
              <IconTape size={18} /> Izračunajte veličinu
            </Link>
            <p className="mt-4 text-[0.8125rem] text-paper/65">Mjere ostaju samo u Vašem pregledniku.</p>
          </div>
          {guide && (
            <DrawOnView className="md:col-span-6 lg:col-span-3 lg:col-start-6">
              <MeasureGuide m={guide.m} inseam={guide.len.inseam} tone="dark" className="mx-auto h-[300px] w-auto md:h-[380px] lg:h-[440px]" />
            </DrawOnView>
          )}
          <div className="md:col-span-12 lg:col-span-4 lg:col-start-9">
            <p className="text-[0.9375rem] text-paper/80">Izaberite način koji Vam odgovara:</p>
            <ul className="mt-4 border-t border-paper/70">
              {SIZE_WAYS.map((w) => (
                <li key={w.id} className="border-b border-paper/15">
                  <Link href={`/mjera?nacin=${w.id}` as never} className="group flex items-center justify-between gap-4 py-5">
                    <span>
                      <span className="block text-[1.0625rem] font-medium">{w.label}</span>
                      <span className="mt-0.5 block text-[0.875rem] text-paper/65">{w.hint}</span>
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
      <section aria-labelledby="brendovi" className="mx-auto grid max-w-[1600px] gap-8 px-4 pt-20 md:px-8 md:pt-28 lg:grid-cols-12 lg:gap-10">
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
                href={`/katalog?brend=${b.id}` as never}
                className="group grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-1.5 py-6 transition-colors hover:bg-stone md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] md:px-3 md:py-7"
              >
                <span>
                  <span className="block text-[clamp(1.375rem,1.1rem+0.8vw,1.875rem)] leading-tight font-medium tracking-[-0.025em]">{b.name}</span>
                  <span className="text-[0.8125rem] text-ink-3">{b.origin}</span>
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
