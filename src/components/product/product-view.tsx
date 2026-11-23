"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, ViewTransition } from "react";
import type { Brand, Product } from "@/lib/catalog/schema";
import { adviseSize, cm, explainChange, stockOutcome, STRETCH_LABEL, type AdviceMemo, type SizePick } from "@/lib/fit/engine";
import { CUT_HINT, CUT_LABEL, dec, formatKM, RISE_LABEL, sizeLabel } from "@/lib/format";
import { lineId, useCart } from "@/lib/store/cart";
import { activeProfile, useFit } from "@/lib/store/fit-profile";
import { useUI } from "@/lib/store/ui";
import { useSettings } from "@/components/site/settings-context";
import { useHydrated } from "@/components/site/hydrate";
import { SaveButton } from "@/components/site/save-button";
import { FitForm } from "@/components/fit/fit-form";
import { Verdict } from "@/components/fit/verdict";
import { IconBack, IconCash, IconCheck, IconClose, IconPlus, IconSwap, IconTape, IconTruck } from "@/components/icons";
import { GarmentDrawing } from "./garment-drawing";
import { midSize } from "./product-visual";
import { MeasureTable } from "./measure-table";
import { CompareDrawing } from "./compare-drawing";
import { StockAlert } from "./stock-alert";
import { ChatAsk } from "@/components/site/chat-ask";

export function ProductView({
  product,
  brand,
  brands,
  compareWith,
}: {
  product: Product;
  brand: Brand;
  brands: Brand[];
  compareWith: Product[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const hydrated = useHydrated();
  const settings = useSettings();
  const fit = useFit();
  const addToCart = useCart((s) => s.add);
  const openCart = useUI((s) => s.openCart);
  const isWL = product.sizeSystem === "WL";

  /* ---------- selection, mirrored in the URL ---------- */
  const firstColor =
    product.colors.find((c) => c.id === sp.get("boja"))?.id ??
    product.colors.find((c) => product.variants.some((v) => v.colorId === c.id && v.stock > 0))?.id ??
    product.colors[0].id;
  const [colorId, setColorId] = useState(firstColor);
  const [size, setSize] = useState<string | null>(sp.get("w"));
  const [length, setLength] = useState<string | null>(isWL ? sp.get("l") : null);
  const [sizeError, setSizeError] = useState<string | null>(null);

  useEffect(() => {
    const next = new URLSearchParams(sp.toString());
    const set = (k: string, v: string | null) => (v ? next.set(k, v) : next.delete(k));
    set("boja", colorId === product.colors[0].id ? null : colorId);
    set("w", size);
    set("l", length);
    const qs = next.toString();
    if (qs !== sp.toString()) router.replace(`${pathname}${qs ? `?${qs}` : ""}` as never, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colorId, size, length]);

  const color = product.colors.find((c) => c.id === colorId)!;
  const variantsHere = product.variants.filter((v) => v.colorId === colorId);
  const sizes = useMemo(() => [...new Set(product.variants.map((v) => v.size))].sort((a, b) => Number(a) - Number(b)), [product]);
  const lengths = product.lengths.map((l) => l.length);
  const stockOf = (s: string, l?: string | null) =>
    variantsHere.filter((v) => v.size === s && (!l || !v.length || v.length === l)).reduce((n, v) => n + v.stock, 0);
  const selectedStock = size && (!isWL || length) ? stockOf(size, length) : null;

  /* ---------- fit advice ---------- */
  const profile = hydrated ? activeProfile(fit.profile, fit.method) : null;
  const advice = useMemo(() => (profile ? adviseSize(product, profile, brands) : null), [product, profile, brands]);
  const prevMemo = useRef<AdviceMemo | null | undefined>(undefined);
  if (hydrated && prevMemo.current === undefined) prevMemo.current = fit.lastAdvice;
  const change = advice ? explainChange(prevMemo.current ?? null, product, advice) : null;
  const stock = advice?.status === "ok" ? stockOutcome(product, colorId, advice) : null;
  const rec = advice?.status === "ok" ? advice.pick : null;

  useEffect(() => {
    if (advice?.status === "ok" && product.sizeSystem === "WL") {
      fit.remember({
        productId: product.id,
        productName: `${brand.name} ${product.name}`,
        size: advice.pick.size,
        length: advice.pick.length,
        garmentWaist: advice.garment.waist,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [advice?.status === "ok" ? `${advice.pick.size}-${advice.pick.length}` : null]);

  /* ---------- size sheet ---------- */
  const dlg = useRef<HTMLDialogElement>(null);
  const openAdvisor = () => dlg.current?.showModal();
  const applyPick = (p: SizePick) => {
    setSize(p.size);
    if (p.length) setLength(p.length);
    setSizeError(null);
    dlg.current?.close();
  };

  /* ---------- add to cart ---------- */
  const addBtn = useRef<HTMLButtonElement>(null);
  const [barVisible, setBarVisible] = useState(false);
  useEffect(() => {
    // Mobile: the buy bar appears once the main button has scrolled up out of view.
    // A scroll check (not an observer) also catches jumps straight to the top.
    let raf = 0;
    const check = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = addBtn.current;
        setBarVisible(Boolean(el && el.getBoundingClientRect().bottom < 0));
      });
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, []);

  function add() {
    if (!size || (isWL && !length)) {
      setSizeError(isWL ? (!size ? "Izaberite struk (W) i dužinu (L)." : "Izaberite dužinu (L).") : "Izaberite dužinu kaiša.");
      document.getElementById("velicina")?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    if (!selectedStock) {
      setSizeError("Ova kombinacija nije dostupna. Izaberite drugu veličinu ili boju.");
      return;
    }
    const line = { productId: product.id, colorId, size, length: length ?? undefined, unitPrice: product.price };
    addToCart(line);
    openCart(lineId(line));
  }

  const mismatch =
    rec && size && (rec.size !== size || (isWL && length && rec.length && rec.length !== length))
      ? (() => {
          const a = product.measurements.find((m) => m.size === size);
          const b = product.measurements.find((m) => m.size === rec.size);
          const d = a && b ? a.waist - b.waist : 0;
          return `Za Vas preporučujemo ${sizeLabel(rec.size, rec.length, product.sizeSystem)}.${
            d ? ` Izabrana veličina je ${cm(Math.abs(d))} ${d > 0 ? "šira" : "uža"} u struku.` : ""
          }`;
        })()
      : null;

  /* ---------- gallery ---------- */
  const images = product.images.filter((i) => !i.colorId || i.colorId === colorId);
  const drawSize =
    product.measurements.find((m) => m.size === size) ?? product.measurements.find((m) => m.size === rec?.size) ?? midSize(product);
  const drawLen =
    product.lengths.find((l) => l.length === length) ??
    product.lengths.find((l) => l.length === rec?.length) ??
    product.lengths[Math.min(1, product.lengths.length - 1)];
  const bodyMarks =
    advice?.status === "ok" && advice.body.waist?.level === 3
      ? { waist: advice.body.waist.value, hip: advice.body.hip?.level === 3 ? advice.body.hip.value : undefined }
      : undefined;
  const hasDrawing = Boolean(isWL && drawSize && drawLen);
  const [slide, setSlide] = useState(0);
  type Slide = { kind: "img"; img: (typeof images)[number] } | { kind: "draw" };
  const gallery: Slide[] = [
    ...images.filter((i) => i.kind === "packshot").map((img) => ({ kind: "img" as const, img })),
    ...(hasDrawing ? [{ kind: "draw" as const }] : []),
    ...images.filter((i) => i.kind !== "packshot").map((img) => ({ kind: "img" as const, img })),
  ];

  const fallbackBack = `/katalog?kategorija=${product.category}`;
  const [back, setBack] = useState<{ href: string; history: boolean }>({ href: fallbackBack, history: false });
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("kj-catalog");
      const fromCatalog = sessionStorage.getItem("kj-from-catalog") === "1";
      sessionStorage.removeItem("kj-from-catalog");
      if (saved) setBack({ href: saved, history: fromCatalog && history.length > 1 });
    } catch {
      /* storage unavailable: keep the category link */
    }
  }, []);
  function goBack(e: React.MouseEvent) {
    if (back.history) {
      e.preventDefault();
      router.back();
      return;
    }
    try {
      const saved = sessionStorage.getItem("kj-catalog");
      if (saved && saved !== back.href) {
        e.preventDefault();
        router.push(saved as never);
      }
    } catch {
      /* fall through to the link */
    }
  }

  const facts: [string, string][] = [
    ...(product.cut ? ([["Kroj", `${CUT_LABEL[product.cut]}. ${CUT_HINT[product.cut]}.`]] as [string, string][]) : []),
    ...(product.rise ? ([["Visina struka", RISE_LABEL[product.rise]]] as [string, string][]) : []),
    [
      "Sastav",
      `${product.fabric.composition.map((c) => `${dec(c.pct)} % ${c.fiber}`).join(", ")}${
        product.fabric.weightOz ? `, ${dec(product.fabric.weightOz)} oz` : ""
      }`,
    ],
    ["Rastezljivost", STRETCH_LABEL[product.fabric.stretch].charAt(0).toUpperCase() + STRETCH_LABEL[product.fabric.stretch].slice(1)],
    ...(product.care ? ([["Održavanje", product.care]] as [string, string][]) : []),
  ];

  const drawing = hasDrawing ? (
    <GarmentDrawing
      key={`${drawSize.size}-${drawLen.length}`}
      m={drawSize}
      inseam={drawLen.inseam}
      wash={color.swatch}
      selvedge={product.fabric.selvedge}
      title={`Tehnički crtež ${product.name}, ${sizeLabel(drawSize.size, drawLen.length)}`}
      callouts
      body={bodyMarks}
      className="h-full w-auto max-w-full"
    />
  ) : null;

  const brandShort = brand.fitNote.charAt(0).toLowerCase() + brand.fitNote.slice(1);

  // The size sheet's signature: the flat of the recommended size, with the shopper's marks.
  const sheetDrawing =
    advice?.status === "ok" && isWL ? (
      <figure className="flex items-center gap-6 bg-white/45 p-4">
        <div className="h-[200px] w-[110px] shrink-0">
          <GarmentDrawing
            key={`sheet-${advice.garment.size}-${advice.pick.length ?? ""}`}
            m={advice.garment}
            wash={color.swatch}
            selvedge={product.fabric.selvedge}
            inseam={(product.lengths.find((l) => l.length === advice.pick.length) ?? drawLen).inseam}
            title={`Tehnički crtež, ${sizeLabel(advice.pick.size, advice.pick.length)}, sa Vašim mjerama`}
            body={bodyMarks}
            className="h-full w-full"
          />
        </div>
        <figcaption className="num grid gap-1.5 text-[0.75rem] text-ink-2">
          <span className="label text-ink">{sizeLabel(advice.pick.size, advice.pick.length)}</span>
          <span>Struk {cm(advice.garment.waist)}{bodyMarks?.waist ? <span className="text-red"> · Vi {cm(bodyMarks.waist)}</span> : null}</span>
          {advice.garment.hip && (
            <span>Sjedalo {cm(advice.garment.hip)}{bodyMarks?.hip ? <span className="text-red"> · Vi {cm(bodyMarks.hip)}</span> : null}</span>
          )}
          {advice.garment.thigh && <span>Bedro {cm(advice.garment.thigh)}</span>}
          {advice.garment.legOpening && <span>Nogavica {cm(advice.garment.legOpening)}</span>}
          <span>Unutrašnja dužina {cm((product.lengths.find((l) => l.length === advice.pick.length) ?? drawLen).inseam)}</span>
        </figcaption>
      </figure>
    ) : null;

  return (
    <div className="mx-auto max-w-[1600px] md:px-8">
      <div className="hidden pt-6 pb-3 md:block">
        <Link href={back.href as never} onClick={goBack} className="label inline-flex min-h-10 items-center gap-2 text-ink-3 transition-colors hover:text-ink">
          <IconBack size={16} /> {product.category === "kaisevi" ? "Kaiševi" : product.category === "pantalone" ? "Pantalone" : "Farmerke"}
        </Link>
      </div>

      <div className="grid lg:grid-cols-12 lg:gap-12">
        {/* ---------- gallery: packshot first, then the measured flat, then on-body and details ---------- */}
        <section aria-label="Fotografije i tehnički crtež" className="relative lg:col-span-7">
          <Link
            href={back.href as never}
            onClick={goBack}
            aria-label={`Nazad: ${product.category === "kaisevi" ? "Kaiševi" : product.category === "pantalone" ? "Pantalone" : "Farmerke"}`}
            className="glass absolute top-3 left-3 z-10 inline-grid size-11 place-items-center md:hidden"
          >
            <IconBack size={16} />
          </Link>
          <div
            onScroll={(e) => {
              const el = e.currentTarget;
              setSlide(Math.round(el.scrollLeft / el.clientWidth));
            }}
            className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto lg:grid lg:grid-cols-2 lg:gap-1.5 lg:overflow-visible"
          >
            {gallery.map((g, i) => {
              const first = i === 0;
              const cls = `relative w-full shrink-0 snap-center aspect-square lg:aspect-[4/5] ${first ? "lg:col-span-2" : ""} ${g.kind === "draw" ? "bg-stone" : "bg-plate"}`;
              const body =
                g.kind === "draw" ? (
                  <div className="absolute inset-0 grid place-items-center px-6 pt-10 pb-6 md:p-12">{drawing}</div>
                ) : (
                  <Image
                    src={g.img.src}
                    alt={g.img.alt}
                    fill
                    loading={first ? "eager" : "lazy"}
                    fetchPriority={first ? "high" : undefined}
                    sizes={first ? "(min-width: 1024px) 56vw, 100vw" : "(min-width: 1024px) 28vw, 100vw"}
                    quality={first ? 85 : 75}
                    className="object-cover"
                  />
                );
              return (
                <figure key={g.kind === "draw" ? "draw" : g.img.src} className={cls}>
                  {first ? (
                    <ViewTransition name={`p-${product.id}`} share="morph" default="none">
                      {g.kind === "draw" ? body : <div className="absolute inset-0">{body}</div>}
                    </ViewTransition>
                  ) : (
                    body
                  )}
                  {g.kind === "draw" && (
                    <figcaption className="num absolute top-4 right-4 left-16 text-right text-[0.6875rem] text-ink-3 md:left-4 md:text-left">
                      Tehnički crtež · {sizeLabel(drawSize.size, drawLen.length)} · cm · {color.name}
                      {bodyMarks ? " · crveno: Vaše mjere" : ""}
                    </figcaption>
                  )}
                </figure>
              );
            })}
          </div>
          {gallery.length > 1 && (
            <div className="flex items-center justify-center gap-1.5 py-3 lg:hidden" aria-hidden="true">
              {gallery.map((_, i) => (
                <span key={i} className={`block h-px w-8 transition-colors ${i === slide ? "bg-ink" : "bg-ink/20"}`} />
              ))}
            </div>
          )}
          {images.some((i) => i.demo) && <p className="hidden pt-2 text-[0.6875rem] text-ink-3 lg:block">Demo fotografije · Unsplash</p>}
        </section>

        {/* ---------- product panel ---------- */}
        <section aria-labelledby="naziv" className="px-4 pt-6 md:px-0 lg:col-span-5 lg:pt-0">
          <div className="lg:sticky lg:top-28">
            <h1 id="naziv">
              <span className="label block text-ink-3">{brand.name}</span>
              <span className="display t-page mt-3 block">{product.name}</span>
            </h1>
            <p className="mt-2 text-[0.9375rem] text-ink-2">{product.tagline}</p>
            <div className="mt-4 flex items-center justify-between gap-4">
              <p className="num text-[1.5rem] font-semibold tracking-[-0.01em]">
                {product.compareAtPrice ? (
                  <>
                    <span className="text-red">{formatKM(product.price)}</span>
                    <s className="ml-3 text-[1rem] font-normal text-ink-3">{formatKM(product.compareAtPrice)}</s>
                  </>
                ) : (
                  formatKM(product.price)
                )}
              </p>
              <SaveButton productId={product.id} name={`${brand.name} ${product.name}`} variant="inline" />
            </div>

            {/* the picker: one block holds every choice and the action, so the order reads as a single step */}
            <div className="-mx-4 mt-7 bg-stone px-4 py-6 md:mx-0 md:px-6">
            {/* colour */}
            <fieldset className="min-w-0">
              <legend className="sr-only">Boja</legend>
              <p className="flex items-baseline gap-3">
                <span className="label text-ink-3">Boja</span> <span className="text-[0.875rem]">{color.name}</span>
              </p>
              <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Boja">
                {product.colors.map((c) => {
                  const any = product.variants.some((v) => v.colorId === c.id && v.stock > 0);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={c.id === colorId}
                      aria-label={`${c.name}${any ? "" : ", nije dostupno"}`}
                      onClick={() => setColorId(c.id)}
                      className={`grid size-12 place-items-center border bg-paper transition-colors ${c.id === colorId ? "border-ink shadow-[inset_0_0_0_1px_var(--color-ink)]" : "border-line hover:border-ink"}`}
                    >
                      <span className={`block size-8 ${any ? "" : "opacity-40"}`} style={{ background: c.swatch }} />
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* size */}
            <div id="velicina" className="mt-6 scroll-mt-32 border-t border-ink/10 pt-5">
              <div className="flex items-center justify-between gap-4">
                <p className="label text-ink-3">{isWL ? "Struk (W)" : "Dužina kaiša"}</p>
                <button type="button" onClick={openAdvisor} aria-haspopup="dialog" className="label link inline-flex min-h-11 items-center gap-2">
                  <IconTape size={15} /> Vodič za veličine
                </button>
              </div>

              {hydrated && advice?.status === "ok" ? (
                <button
                  type="button"
                  onClick={openAdvisor}
                  className="mt-4 flex w-full items-center justify-between gap-3 border border-red/40 bg-paper px-4 py-3 text-left text-[0.875rem] transition-colors hover:border-red"
                >
                  <span className="flex items-center gap-3">
                    <span aria-hidden="true" className="block size-2 shrink-0 bg-red" />
                    <span>
                      Vaša veličina: <span className="num">{sizeLabel(advice.pick.size, advice.pick.length, product.sizeSystem)}</span>
                      {advice.between && <span className="text-ink-3"> · između dvije</span>}
                      {stock?.kind === "unavailable" && <span className="text-ink-3"> · nije dostupna u ovoj boji</span>}
                    </span>
                  </span>
                  <span className="label shrink-0 text-ink-3">Obrazloženje</span>
                </button>
              ) : hydrated && advice && advice.status !== "no-profile" ? (
                <button type="button" onClick={openAdvisor} className="mt-4 w-full border border-ink/10 bg-paper px-4 py-3 text-left text-[0.875rem]">
                  {advice.status === "no-product-data" ? "Mjere ovog modela su u pripremi." : "Ovaj kroj nije dostupan u Vašoj veličini."}{" "}
                  <span className="link">Detalji</span>
                </button>
              ) : (
                <p className="mt-3 max-w-[60ch] text-[0.8125rem] text-ink-3">{brand.name}: {brandShort}</p>
              )}

              <div className="mt-4 flex flex-wrap gap-1.5" role="radiogroup" aria-label={isWL ? "Struk" : "Dužina kaiša"}>
                {sizes.map((s) => {
                  const ghost = stockOf(s, isWL ? length : null) === 0;
                  return (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={size === s}
                      data-ghost={ghost}
                      data-rec={hydrated && rec?.size === s}
                      aria-label={`${isWL ? "W" : ""}${s}${isWL ? "" : " cm"}${ghost ? ", nije dostupno" : ""}${rec?.size === s ? ", preporuka" : ""}`}
                      onClick={() => {
                        setSize(s);
                        setSizeError(null);
                      }}
                      className="cell"
                    >
                      {s}
                    </button>
                  );
                })}
              </div>

              {isWL && (
                <>
                  <p className="label mt-6 text-ink-3">Dužina (L)</p>
                  <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Dužina">
                    {lengths.map((l) => {
                      const st = size ? stockOf(size, l) : variantsHere.filter((v) => v.length === l).reduce((n, v) => n + v.stock, 0);
                      const inseam = product.lengths.find((x) => x.length === l)!.inseam;
                      return (
                        <button
                          key={l}
                          type="button"
                          role="radio"
                          aria-checked={length === l}
                          data-ghost={st === 0}
                          data-rec={hydrated && rec?.length === l}
                          aria-label={`L${l}, unutrašnja dužina ${cm(inseam)}${st === 0 ? ", nije dostupno" : ""}`}
                          onClick={() => {
                            setLength(l);
                            setSizeError(null);
                          }}
                          className="cell min-w-[4.25rem] flex-col gap-0.5 leading-none"
                        >
                          {l}
                          <span className="text-[0.6875rem] opacity-60">{dec(inseam)} cm</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {size && (
                <p className="num mt-5 text-[0.8125rem] leading-relaxed text-ink-2" aria-live="polite">
                  {(() => {
                    const m = product.measurements.find((x) => x.size === size);
                    if (!m) return "Mjere ove veličine su u pripremi.";
                    const li = product.lengths.find((x) => x.length === length);
                    const bits = isWL
                      ? [
                          `struk ${cm(m.waist)}`,
                          m.hip && `sjedalo ${cm(m.hip)}`,
                          m.thigh && `bedro ${cm(m.thigh)}`,
                          m.legOpening && `nogavica ${cm(m.legOpening)}`,
                          li && `unutrašnja dužina ${cm(li.inseam)}`,
                        ]
                      : [`srednja rupa na ${cm(m.waist)}`, "pet rupa na razmaku od 2,5 cm"];
                    return (
                      <>
                        <span className="text-ink">{sizeLabel(size, length ?? undefined, product.sizeSystem)}</span> · {bits.filter(Boolean).join(" · ")}
                      </>
                    );
                  })()}
                </p>
              )}

              <p className="mt-3 min-h-5 text-[0.8125rem]" aria-live="polite">
                {selectedStock === null ? null : selectedStock === 0 ? (
                  <span className="text-ink-3">Nije dostupno u ovoj boji.</span>
                ) : selectedStock <= 2 ? (
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className="block size-1.5 bg-red" />
                    {selectedStock === 1 ? "Posljednji komad" : "Još samo 2 komada"}
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className="block size-1.5 bg-ok" />
                    Dostupno
                  </span>
                )}
              </p>
            </div>

            {mismatch && hydrated && (
              <p className="mt-2 flex gap-3 border-l border-red pl-3 text-[0.8125rem] leading-relaxed text-ink-2">
                <span>
                  {mismatch}{" "}
                  <button type="button" className="link text-ink" onClick={() => rec && applyPick(rec)}>
                    Izaberi preporuku
                  </button>
                </span>
              </p>
            )}

            {sizeError && (
              <p role="alert" className="mt-3 text-[0.8125rem] text-red">
                {sizeError}
              </p>
            )}

            <div className="mt-5">
              {selectedStock === 0 ? (
                <StockAlert
                  key={`${colorId}|${size}|${length ?? ""}`}
                  productId={product.id}
                  colorId={colorId}
                  size={size!}
                  length={isWL ? length : null}
                  sizeText={sizeLabel(size!, length ?? undefined, product.sizeSystem)}
                />
              ) : (
                <button ref={addBtn} type="button" className="btn btn-red w-full" onClick={add}>
                  Dodaj u korpu
                </button>
              )}
            </div>
            </div>

            <ChatAsk
              about={`${brand.name} ${product.name}${size ? ` ${sizeLabel(size, length ?? undefined, product.sizeSystem)}` : ""}`}
              className="mt-5"
            />
            <ul className="mt-6 grid gap-2.5 text-[0.8125rem] text-ink-2">
              <li className="flex items-center gap-3">
                <IconCash size={17} className="shrink-0" /> Plaćanje pouzećem, gotovinom kuriru
              </li>
              <li className="flex items-center gap-3">
                <IconTruck size={17} className="shrink-0" /> Dostava kurirskom službom širom BiH
              </li>
              {settings.exchange && (
                <li className="flex items-start gap-3">
                  <IconSwap size={17} className="mt-0.5 shrink-0" />
                  <span>
                    {settings.exchange.short}. <span className="text-ink-3">{settings.exchange.condition}</span>
                  </span>
                </li>
              )}
            </ul>

            <div className="mt-8 border-t border-rule">
              <details className="group border-b border-rule" open>
                <summary className="label flex min-h-14 cursor-pointer list-none items-center justify-between">
                  Opis <IconPlus size={16} className="transition-transform duration-300 group-open:rotate-45" />
                </summary>
                <p className="max-w-[60ch] pb-6 text-[1rem] leading-relaxed text-ink-2">{product.description}</p>
              </details>
              <details className="group border-b border-rule">
                <summary className="label flex min-h-14 cursor-pointer list-none items-center justify-between">
                  Detalji i materijal <IconPlus size={16} className="transition-transform duration-300 group-open:rotate-45" />
                </summary>
                <dl className="pb-6">
                  {facts.map(([k, v]) => (
                    <div key={k} className="grid grid-cols-[8rem_1fr] gap-3 py-1.5 text-[0.8125rem]">
                      <dt className="text-ink-3">{k}</dt>
                      <dd className="text-ink-2">{v}</dd>
                    </div>
                  ))}
                  {product.fabric.note && <p className="mt-3 text-[0.8125rem] text-ink-3">{product.fabric.note}</p>}
                </dl>
              </details>
              <details className="group border-b border-rule">
                <summary className="label flex min-h-14 cursor-pointer list-none items-center justify-between">
                  O brendu {brand.name} <IconPlus size={16} className="transition-transform duration-300 group-open:rotate-45" />
                </summary>
                <p className="pb-6 text-[0.875rem] text-ink-2">
                  {brand.about} {brand.fitNote}{" "}
                  <span className="text-ink-3">Porijeklo: {brand.origin}.</span>{" "}
                  <Link href={`/katalog?brend=${brand.id}` as never} className="link text-ink">
                    Svi modeli {brand.name}
                  </Link>
                </p>
              </details>
            </div>
          </div>
        </section>
      </div>

      {/* ---------- measurements + comparison ---------- */}
      {product.measurements.length > 0 && isWL && (
        <section aria-labelledby="mjere" className="mt-28 px-4 md:px-0">
          <div className="grid gap-6 border-b border-ink pb-6 md:grid-cols-12">
            <h2 id="mjere" className="display t-section md:col-span-5">
              Mjere po veličini
            </h2>
            <p className="max-w-[60ch] text-[0.875rem] text-ink-2 md:col-span-6 md:col-start-7">
              Izmjereno na položenom komadu, u centimetrima. Ako uporedite sa farmerkama koje Vam dobro stoje, izmjerite ih ravno i prebacite prikaz na „Ravno“.
            </p>
          </div>
          <MeasureTable product={product} selected={size} recommended={hydrated ? (rec?.size ?? null) : null} onPick={(s) => setSize(s)} />
        </section>
      )}
      {product.measurements.length === 0 && isWL && (
        <section className="mt-28 border-y border-rule px-4 py-10 md:px-0">
          <h2 className="heading text-[1.25rem]">Mjere ovog modela su u pripremi</h2>
          <p className="mt-3 max-w-[64ch] text-[0.875rem] text-ink-2">
            Model {product.name} je nov u ponudi. Dok ga ne izmjerimo, ne dajemo preporuku iz centimetara. Ako već nosite {brand.name}, izaberite svoj uobičajeni broj.
          </p>
        </section>
      )}

      {isWL && product.measurements.length > 0 && compareWith.length > 0 && (
        <section aria-labelledby="uporedi" className="mt-24 px-4 md:px-0">
          <h2 id="uporedi" className="seam display t-section border-b border-ink pb-6">
            Poređenje kroja
          </h2>
          <CompareDrawing
            product={product}
            others={compareWith}
            brands={brands}
            size={size ?? rec?.size ?? midSize(product).size}
            wash={color.swatch}
            body={bodyMarks}
          />
        </section>
      )}

      {/* ---------- size sheet (frosted) ---------- */}
      <dialog
        ref={dlg}
        aria-labelledby="savjet-naslov"
        className="glass-strong m-0 mt-auto h-[92dvh] max-h-none w-full max-w-none p-0 text-ink open:animate-[sheet-up_480ms_var(--ease-out-expo)] md:m-auto md:h-auto md:max-h-[88dvh] md:w-[min(1040px,94vw)]"
        onClick={(e) => e.target === dlg.current && dlg.current?.close()}
      >
        <div className="flex h-full max-h-[inherit] flex-col">
          <div className="flex items-center justify-between border-b border-ink/10 px-5 py-4 md:px-8">
            <h2 id="savjet-naslov" className="text-[1.0625rem]">
              Veličina · {brand.name} {product.name}
            </h2>
            <button type="button" className="-mr-2 inline-grid size-11 place-items-center" aria-label="Zatvori" onClick={() => dlg.current?.close()}>
              <IconClose size={20} />
            </button>
          </div>
          <div className="grid flex-1 gap-10 overflow-y-auto px-5 py-7 md:grid-cols-[1.1fr_1fr] md:px-8">
            <div>
              <FitForm brands={brands} compact />
              {sheetDrawing && <div className="mt-8 mb-2 hidden md:block">{sheetDrawing}</div>}
            </div>
            <div className="md:border-l md:border-ink/10 md:pl-10" aria-live="polite">
              {advice && (
                <Verdict
                  product={product}
                  advice={advice}
                  change={change}
                  stock={stock}
                  onUse={applyPick}
                  onPickColor={(c) => setColorId(c)}
                  onAskMore={() => fit.setMethod("mjere")}
                  selected={size ? { size, length: length ?? undefined } : null}
                />
              )}
              {sheetDrawing && <div className="mt-8 md:hidden">{sheetDrawing}</div>}
            </div>
          </div>
        </div>
      </dialog>

      {/* ---------- sticky bar (mobile), frosted ---------- */}
      <div
        className={`fixed inset-x-0 bottom-0 z-30 border-t border-ink/10 bg-paper/75 px-4 py-3 backdrop-blur-[22px] backdrop-saturate-[1.6] transition-transform duration-500 ease-[var(--ease-out-expo)] lg:hidden ${barVisible ? "translate-y-0" : "translate-y-full"}`}
        aria-hidden={!barVisible}
      >
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="num flex justify-between gap-2 text-[0.8125rem]">
              <span className="truncate">{product.name}</span>
              <span className="shrink-0 font-medium">{formatKM(product.price)}</span>
            </p>
            <p className="num truncate text-[0.75rem] text-ink-3">
              {size
                ? sizeLabel(size, length ?? undefined, product.sizeSystem)
                : hydrated && rec
                  ? `Vaša veličina: ${sizeLabel(rec.size, rec.length, product.sizeSystem)}`
                  : "Izaberite veličinu"}
            </p>
          </div>
          <button type="button" tabIndex={barVisible ? 0 : -1} className="btn btn-red shrink-0 px-5" onClick={add}>
            Dodaj u korpu
          </button>
        </div>
      </div>
    </div>
  );
}
