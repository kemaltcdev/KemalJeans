"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { ProductInput } from "@/lib/admin/product-input";
import { uploadImageAction } from "@/app/admin/(panel)/proizvodi/actions";
import { IconBack, IconMinus } from "@/components/icons";

type Img = ProductInput["images"][number];

const KIND: Record<Img["kind"], string> = { packshot: "Packshot", "on-body": "Na figuri", detail: "Detalj" };

/** Order, colour, kind and alt text of a product's photos; the first one is the card and product image. */
export function ImagesEditor({
  images,
  colors,
  onChange,
  upload,
}: {
  productId?: string;
  images: Img[];
  colors: ProductInput["colors"];
  onChange: (images: Img[]) => void;
  upload?: React.ReactNode;
}) {
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= images.length) return;
    const next = [...images];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const patch = (i: number, v: Partial<Img>) => onChange(images.map((im, k) => (k === i ? { ...im, ...v } : im)));

  return (
    <section className="grid gap-5 border-t border-ink pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-[1.125rem] font-medium">Fotografije</h2>
        <p className="text-[0.8125rem] text-ink-3">Prva fotografija je na kartici i na vrhu stranice proizvoda.</p>
      </div>
      {upload}
      {images.length === 0 ? (
        <p className="text-[0.875rem] text-ink-3">Nema fotografija. Bez njih shop prikazuje tehnički crtež modela.</p>
      ) : (
        <ul className="grid gap-3">
          {images.map((im, i) => (
            <li key={im.id} className="grid grid-cols-[5rem_minmax(0,1fr)] gap-4 border-b border-rule pb-3 sm:grid-cols-[5rem_minmax(0,1fr)_auto]">
              <span className="relative block aspect-[4/5] w-20 bg-plate">
                <Image src={im.src} alt="" fill sizes="80px" className="object-cover" />
                {i === 0 && <span className="label absolute top-1 left-1 bg-ink px-1.5 py-0.5 text-[0.5625rem] text-paper">Glavna</span>}
              </span>
              <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                <input
                  aria-label={`Opis fotografije ${i + 1} (za čitače ekrana i Google)`}
                  placeholder="Opis: šta se vidi na fotografiji"
                  className="min-h-11 w-full border border-line bg-paper px-3 text-[0.875rem] outline-none focus:border-ink sm:col-span-2"
                  value={im.alt}
                  onChange={(e) => patch(i, { alt: e.target.value })}
                />
                <select aria-label={`Boja na fotografiji ${i + 1}`} className="min-h-11 border border-line bg-paper px-2 text-[0.875rem]" value={im.colorId ?? ""} onChange={(e) => patch(i, { colorId: e.target.value || undefined })}>
                  <option value="">Sve boje</option>
                  {colors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select aria-label={`Vrsta fotografije ${i + 1}`} className="min-h-11 border border-line bg-paper px-2 text-[0.875rem]" value={im.kind} onChange={(e) => patch(i, { kind: e.target.value as Img["kind"] })}>
                  {Object.entries(KIND).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2 flex gap-1.5 sm:col-span-1 sm:flex-col">
                <button type="button" aria-label={`Pomjeri fotografiju ${i + 1} naprijed`} disabled={i === 0} className="inline-grid size-11 place-items-center border border-line hover:border-ink disabled:opacity-30" onClick={() => move(i, -1)}>
                  <IconBack size={16} className="rotate-90" />
                </button>
                <button type="button" aria-label={`Pomjeri fotografiju ${i + 1} nazad`} disabled={i === images.length - 1} className="inline-grid size-11 place-items-center border border-line hover:border-ink disabled:opacity-30" onClick={() => move(i, 1)}>
                  <IconBack size={16} className="-rotate-90" />
                </button>
                <button type="button" aria-label={`Ukloni fotografiju ${i + 1}`} className="inline-grid size-11 place-items-center border border-line hover:border-red" onClick={() => onChange(images.filter((_, k) => k !== i))}>
                  <IconMinus size={16} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const MAX_MB = 15;
const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";

/** Adds photos to a saved product, one after another, reporting each failure by file name. */
export function UploadButton({ productId, onUploaded }: { productId: string; onUploaded: (image: Img) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  async function upload(files: FileList) {
    setErrors([]);
    const problems: string[] = [];
    const list = Array.from(files);
    for (const [i, f] of list.entries()) {
      setBusy(`Šaljem ${i + 1} od ${list.length}…`);
      if (f.size > MAX_MB * 1024 * 1024) {
        problems.push(`${f.name}: fotografija je veća od ${MAX_MB} MB.`);
        continue;
      }
      const form = new FormData();
      form.set("file", f);
      try {
        const r = await uploadImageAction(productId, form);
        if (r.ok) onUploaded(r.image);
        else problems.push(`${f.name}: ${r.error}`);
      } catch {
        problems.push(`${f.name}: slanje nije uspjelo. Provjerite vezu i pokušajte ponovo.`);
      }
    }
    setBusy(null);
    setErrors(problems);
    if (input.current) input.current.value = "";
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-4">
        <label className={`btn btn-line cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
          Dodaj fotografije
          <input
            ref={input}
            type="file"
            accept={ACCEPT}
            multiple
            className="sr-only"
            disabled={!!busy}
            onChange={(e) => e.target.files?.length && upload(e.target.files)}
          />
        </label>
        <p className="text-[0.8125rem] text-ink-3" aria-live="polite">
          {busy ?? "JPG, PNG, WebP ili AVIF, do 15 MB. Fotografija se smanji i pretvori u WebP."}
        </p>
      </div>
      {errors.length > 0 && (
        <ul role="alert" className="grid gap-1 text-[0.8125rem] text-red">
          {errors.map((e) => (
            <li key={e} className="flex items-center gap-2">
              <span aria-hidden="true" className="block size-1.5 shrink-0 bg-red" />
              {e}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
