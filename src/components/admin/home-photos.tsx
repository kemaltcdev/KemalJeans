"use client";

import { useId, useState, useTransition } from "react";
import type { HomePhoto, HomeSlot, Settings } from "@/lib/settings/schema";
import { uploadHomePhotoAction } from "@/app/admin/(panel)/admin-actions";

const SLOTS: { key: HomeSlot; label: string; hint: string; demo: string }[] = [
  { key: "heroLeft", label: "Velika fotografija (lijevo)", hint: "Prvo što kupac vidi. Na mobitelu je jedina. Uspravna, bar 1600 px visine.", demo: "/demo/photos/ed-seated.jpg" },
  { key: "heroRight", label: "Velika fotografija (desno)", hint: "Samo na računaru, pored lijeve.", demo: "/demo/photos/ed-standing.jpg" },
  { key: "farmerke", label: "Kategorija Farmerke", hint: "Uspravna, format 4:5.", demo: "/demo/photos/ed-hanger.jpg" },
  { key: "pantalone", label: "Kategorija Pantalone", hint: "Uspravna, format 4:5.", demo: "/demo/photos/ed-trousers.jpg" },
  { key: "kaisevi", label: "Kategorija Kaiševi", hint: "Uspravna, format 4:5.", demo: "/demo/photos/belt-woven.jpg" },
];

/**
 * Home page photos inside Podešavanja: upload replaces the built-in demo photo once the
 * settings are saved; "Vrati demo" clears it. Also picks the model shown in the hero.
 */
export function HomePhotos({
  value,
  heroProductId,
  products,
  onChange,
  onHeroProduct,
  errorFor,
}: {
  value: Settings["homePhotos"];
  heroProductId: string | null;
  products: { id: string; label: string }[];
  onChange: (next: Settings["homePhotos"]) => void;
  onHeroProduct: (id: string | null) => void;
  errorFor: (key: string) => string | undefined;
}) {
  return (
    <section className="grid gap-6 border-t border-ink pt-5">
      <div>
        <h2 className="text-[1.125rem] font-medium">Fotografije na početnoj</h2>
        <p className="mt-1 max-w-[64ch] text-[0.875rem] text-ink-3">Dok ne postavite svoju, prikazuje se demo fotografija. Nova fotografija se vidi u shopu kad sačuvate podešavanja.</p>
      </div>
      <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {SLOTS.map((slot) => (
          <Slot
            key={slot.key}
            slot={slot}
            photo={value[slot.key]}
            error={errorFor(`homePhotos.${slot.key}.alt`) ?? errorFor(`homePhotos.${slot.key}.src`)}
            onChange={(p) => onChange({ ...value, [slot.key]: p })}
          />
        ))}
      </ul>
      <div className="grid max-w-xl gap-1.5">
        <label htmlFor="hero-product" className="label text-ink-3">
          Model na velikoj fotografiji
        </label>
        <select id="hero-product" value={heroProductId ?? ""} onChange={(e) => onHeroProduct(e.target.value || null)} className="min-h-11 border border-line bg-paper px-3 text-[0.9375rem]">
          <option value="">Bez natpisa s mjerama</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <p className="text-[0.75rem] text-ink-3">Uz fotografiju se ispišu stvarne mjere tog modela (struk, bedro, nogavica). Važi kad postavite svoju fotografiju.</p>
      </div>
    </section>
  );
}

function Slot({
  slot,
  photo,
  error,
  onChange,
}: {
  slot: (typeof SLOTS)[number];
  photo: HomePhoto | null;
  error?: string;
  onChange: (p: HomePhoto | null) => void;
}) {
  const id = useId();
  const [pending, start] = useTransition();
  const [upErr, setUpErr] = useState<string | null>(null);

  function upload(file: File) {
    setUpErr(null);
    if (file.size > 15 * 1024 * 1024) return setUpErr(`${file.name}: fotografija je veća od 15 MB.`);
    const form = new FormData();
    form.set("file", file);
    start(async () => {
      const r = await uploadHomePhotoAction(form).catch(() => ({ ok: false as const, error: "Veza nije uspjela. Pokušajte ponovo." }));
      if (r.ok) onChange({ src: r.src, alt: photo?.alt ?? "" });
      else setUpErr(`${file.name}: ${r.error}`);
    });
  }

  return (
    <li className="grid content-start gap-2">
      <p className="text-[0.9375rem] font-medium">{slot.label}</p>
      <div className="relative aspect-[4/5] overflow-hidden bg-plate">
        {/* eslint-disable-next-line @next/next/no-img-element -- admin preview of a just-uploaded file */}
        <img src={photo?.src ?? slot.demo} alt="" className="h-full w-full object-cover" />
        {!photo && <span className="label absolute top-2 left-2 bg-paper px-2 py-1 text-ink-3">Demo</span>}
        {pending && <span className="absolute inset-0 grid place-items-center bg-paper/70 text-[0.875rem]">Obrađujem…</span>}
      </div>
      <p className="text-[0.75rem] text-ink-3">{slot.hint}</p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="btn btn-line min-h-10 cursor-pointer px-3">
          {photo ? "Zamijeni" : "Postavi fotografiju"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) upload(f);
            }}
          />
        </label>
        {photo && (
          <button type="button" className="label link text-ink-3" onClick={() => onChange(null)}>
            Vrati demo
          </button>
        )}
      </div>
      {photo && (
        <div className="grid gap-1">
          <label htmlFor={`${id}-alt`} className="text-[0.75rem] text-ink-3">
            Opis fotografije
          </label>
          <input
            id={`${id}-alt`}
            value={photo.alt}
            onChange={(e) => onChange({ ...photo, alt: e.target.value })}
            aria-invalid={Boolean(error)}
            placeholder=""
            className="min-h-10 border border-line bg-paper px-3 text-[0.875rem] outline-none focus:border-ink aria-[invalid=true]:border-red"
          />
        </div>
      )}
      {(upErr || error) && (
        <p role="alert" className="text-[0.8125rem] text-red">
          {upErr ?? error}
        </p>
      )}
    </li>
  );
}
