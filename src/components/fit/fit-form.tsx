"use client";

import { useId, useState } from "react";
import type { Brand, StretchClass } from "@/lib/catalog/schema";
import type { FitPreference } from "@/lib/fit/engine";
import { STRETCH_LABEL } from "@/lib/fit/engine";
import { useFit, type FitMethod } from "@/lib/store/fit-profile";
import { useHydrated } from "@/components/site/hydrate";

const METHODS: { id: FitMethod; label: string; hint: string }[] = [
  { id: "mjere", label: "Mjere tijela", hint: "Najtačniji način. Potreban je krojački metar." },
  { id: "farmerke", label: "Vaše farmerke", hint: "Izmjerite par koji Vam dobro stoji." },
  { id: "broj", label: "Vaš broj", hint: "Broj koji obično nosite." },
  { id: "visina", label: "Visina i težina", hint: "Najbrže, ali samo okvirno." },
];

const PREFS: { id: FitPreference; label: string }[] = [
  { id: "snug", label: "Uže" },
  { id: "true", label: "Kako je krojeno" },
  { id: "relaxed", label: "Opuštenije" },
];

type Range = { min: number; max: number };
const R: Record<string, Range> = {
  waist: { min: 60, max: 150 },
  hip: { min: 70, max: 170 },
  thigh: { min: 38, max: 95 },
  inseam: { min: 60, max: 100 },
  height: { min: 145, max: 215 },
  weight: { min: 45, max: 180 },
  waistFlat: { min: 30, max: 75 },
  ownInseam: { min: 60, max: 100 },
  labelW: { min: 26, max: 46 },
  labelL: { min: 28, max: 38 },
};

const num = (v: string) => {
  const n = Number(v.replace(",", "."));
  return v.trim() === "" || Number.isNaN(n) ? undefined : n;
};
const inRange = (n: number | undefined, r: Range) => n === undefined || (n >= r.min && n <= r.max);

export function FitForm({ brands, compact = false }: { brands: Brand[]; compact?: boolean }) {
  const { profile, method, setMethod, update, setBody } = useFit();
  const hydrated = useHydrated();
  const b = profile.body ?? {};
  const tabId = useId();

  if (!hydrated) return <div className="h-72 animate-pulse bg-stone" aria-busy="true" />;

  return (
    <div>
      <div role="tablist" aria-label="Kako da izračunamo veličinu" className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {METHODS.map((m) => (
          <button
            key={m.id}
            id={`${tabId}-${m.id}`}
            role="tab"
            type="button"
            aria-selected={method === m.id}
            aria-controls={`${tabId}-panel`}
            onClick={() => setMethod(m.id)}
            className={`flex min-h-12 flex-col justify-center border px-3 py-2 text-left transition-colors ${
              method === m.id ? "border-ink bg-ink text-paper" : "border-ink/15 bg-white/40 hover:border-ink"
            }`}
          >
            <span className="label text-[0.625rem]">
              {m.label}
            </span>
          </button>
        ))}
      </div>
      <p className="mt-3 text-[0.8125rem] text-ink-3">{METHODS.find((m) => m.id === method)?.hint}</p>

      <div id={`${tabId}-panel`} role="tabpanel" aria-labelledby={`${tabId}-${method}`} className="mt-5">
        {method === "mjere" && (
          <div className={`grid gap-x-5 gap-y-6 ${compact ? "grid-cols-2" : "grid-cols-2 md:grid-cols-4"}`}>
            <NumField label="Struk" unit="cm" value={b.waist} range={R.waist} onChange={(v) => setBody({ waist: v })} help="Obim na mjestu gdje nosite farmerke, metar ravno, bez stezanja." />
            <NumField label="Bokovi" unit="cm" value={b.hip} range={R.hip} onChange={(v) => setBody({ hip: v })} help="Najširi dio sjedala, stopala skupljena." optional />
            <NumField label="Unutrašnja dužina noge" unit="cm" value={b.inseam} range={R.inseam} onChange={(v) => setBody({ inseam: v })} help="Od međunožja do poda, bez obuće." optional />
            <NumField label="Bedro" unit="cm" value={b.thigh} range={R.thigh} onChange={(v) => setBody({ thigh: v })} help="Najširi dio bedra, odmah ispod međunožja." optional />
          </div>
        )}

        {method === "farmerke" && (
          <div className="grid gap-6">
            <div className={`grid gap-x-5 gap-y-6 ${compact ? "grid-cols-2" : "grid-cols-2 md:grid-cols-3"}`}>
              <NumField
                label="Struk ravno"
                unit="cm"
                value={profile.ownJeans?.waistFlat}
                range={R.waistFlat}
                onChange={(v) => update({ ownJeans: { stretch: profile.ownJeans?.stretch ?? "comfort", ...profile.ownJeans, waistFlat: v } })}
                help="Zakopčajte, položite ravno i izmjerite gornju ivicu pojasa s kraja na kraj."
              />
              <NumField
                label="Unutrašnja dužina"
                unit="cm"
                value={profile.ownJeans?.inseam}
                range={R.ownInseam}
                onChange={(v) => update({ ownJeans: { stretch: profile.ownJeans?.stretch ?? "comfort", ...profile.ownJeans, inseam: v } })}
                help="Od šava u međunožju do dna nogavice."
                optional
              />
            </div>
            <fieldset className="min-w-0">
              <legend className="label mb-3 text-ink-3">Rastezljivost</legend>
              <div className="flex flex-wrap gap-1.5">
                {(["rigid", "comfort", "stretch", "super"] as StretchClass[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={(profile.ownJeans?.stretch ?? "comfort") === s}
                    onClick={() => update({ ownJeans: { ...profile.ownJeans, stretch: s } })}
                    className="cell px-3 text-[0.875rem]"
                  >
                    {STRETCH_LABEL[s]}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[0.8125rem] text-ink-3">Sastav je na unutrašnjoj etiketi: elastan 0 % je bez elastana, 1–2 % blagi stretch, 3 % i više power stretch.</p>
            </fieldset>
          </div>
        )}

        {method === "broj" && (
          <div className="grid gap-6">
            <div className="grid grid-cols-2 gap-x-5 gap-y-6 md:grid-cols-3">
              <NumField label="Obično nosim W" unit="" value={profile.label?.waist} range={R.labelW} onChange={(v) => update({ label: { brandId: profile.label?.brandId ?? null, ...profile.label, waist: v as number } })} />
              <NumField label="i L" unit="" value={profile.label?.length} range={R.labelL} onChange={(v) => update({ label: { brandId: profile.label?.brandId ?? null, waist: profile.label?.waist ?? 0, length: v } })} optional />
            </div>
            <label className="field max-w-sm">
              <span className="label text-ink-3">Kod brenda</span>
              <select
                className="field-input"
                value={profile.label?.brandId ?? ""}
                onChange={(e) => update({ label: { waist: profile.label?.waist ?? 0, length: profile.label?.length, brandId: e.target.value || null } })}
              >
                <option value="">Drugi brend</option>
                {brands
                  .filter((x) => x.id !== "remenar")
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
        )}

        {method === "visina" && (
          <div className="grid grid-cols-2 gap-x-5 gap-y-6 md:max-w-md">
            <NumField label="Visina" unit="cm" value={b.height} range={R.height} onChange={(v) => setBody({ height: v })} />
            <NumField label="Težina" unit="kg" value={b.weight} range={R.weight} onChange={(v) => setBody({ weight: v })} />
          </div>
        )}
      </div>

      <fieldset className="mt-7 min-w-0">
        <legend className="label mb-3 text-ink-3">Željeni kroj</legend>
        <div className="grid grid-cols-3 gap-1.5">
          {PREFS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={profile.preference === p.id}
              onClick={() => update({ preference: p.id })}
              className="cell label min-h-11 px-2 text-[0.625rem]"
            >
              {p.label}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

function NumField({
  label,
  unit,
  value,
  range,
  onChange,
  help,
  optional = false,
}: {
  label: string;
  unit: string;
  value: number | undefined;
  range: Range;
  onChange: (v: number | undefined) => void;
  help?: string;
  optional?: boolean;
}) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="field content-start">
      <label htmlFor={id} className="label text-ink-3">
        {label} {optional && <span className="normal-case tracking-normal text-ink-3">(neobavezno)</span>}
      </label>
      <div className="relative">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          defaultValue={value ?? ""}
          onChange={(e) => {
            const n = num(e.target.value);
            const ok = n !== undefined && inRange(n, range);
            onChange(ok ? n : undefined);
            if (ok || e.target.value.trim() === "") setError(null);
          }}
          onBlur={(e) => {
            const raw = e.target.value.trim();
            const n = num(raw);
            if (raw && n === undefined) setError("Unesite broj, npr. 84 ili 84,5.");
            else if (n !== undefined && !inRange(n, range))
              setError(`Očekujemo između ${range.min} i ${range.max}${unit ? ` ${unit}` : ""}. Provjerite mjeru.`);
            else setError(null);
          }}
          aria-describedby={`${help ? `${id}-h ` : ""}${id}-e`}
          aria-invalid={Boolean(error)}
          placeholder={`${range.min}–${range.max}`}
          className="field-input num pr-9"
        />
        {unit && <span className="pointer-events-none absolute right-0 bottom-3 text-[0.875rem] text-ink-3">{unit}</span>}
      </div>
      {help && (
        <p id={`${id}-h`} className="text-[0.75rem] leading-snug text-ink-3">
          {help}
        </p>
      )}
      <p id={`${id}-e`} className="text-[0.75rem] text-red empty:hidden" aria-live="polite">
        {error}
      </p>
    </div>
  );
}
