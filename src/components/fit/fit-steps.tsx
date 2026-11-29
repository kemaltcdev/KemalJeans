"use client";

import { useId, useState } from "react";
import type { Brand, SizeMeasurements, StretchClass } from "@/lib/catalog/schema";
import type { FitProfile } from "@/lib/fit/engine";
import { BODY_INSEAM_LABEL, FEEL_LABEL, PREF_LABEL, type FitFeel, type FitPreference } from "@/lib/fit/words";
import { dec } from "@/lib/format";
import { useFit } from "@/lib/store/fit-profile";
import { MeasureGuide } from "@/components/product/garment-drawing";

/**
 * The size advisor as three short steps, one question each: the size the shopper already
 * wears (everyone knows it), measurements for a surer answer (optional), and how they like
 * jeans to sit. Every answer is kept; the engine uses the most precise source for each measure.
 */

export type Step = 1 | 2 | 3;
export type MeasureMode = "sebe" | "farmerke";

export const STEPS: { n: Step; name: string }[] = [
  { n: 1, name: "Vaš broj" },
  { n: 2, name: "Mjere" },
  { n: 3, name: "Kako stoje" },
];

const W_SIZES = ["28", "29", "30", "31", "32", "33", "34", "35", "36", "38", "40"];
const L_SIZES = ["28", "30", "32", "34", "36"];

type Range = { min: number; max: number };
const R = {
  waist: { min: 60, max: 150 },
  hip: { min: 70, max: 170 },
  inseam: { min: 60, max: 100 },
  height: { min: 145, max: 215 },
  weight: { min: 45, max: 180 },
  waistFlat: { min: 30, max: 75 },
  ownInseam: { min: 60, max: 100 },
} satisfies Record<string, Range>;

const OWN_STRETCH: { id: StretchClass; label: string }[] = [
  { id: "rigid", label: "Ne" },
  { id: "comfort", label: "Malo" },
  { id: "stretch", label: "Dosta" },
];

/** "Korak 1 od 3" with the three step names; each name jumps to its step. */
export function StepProgress({ step, onStep }: { step: Step; onStep: (s: Step) => void }) {
  return (
    <nav aria-label="Koraci vodiča">
      <p className="text-meta-sm text-ink-3">
        Korak <span className="num">{step}</span> od <span className="num">3</span>
      </p>
      <ol className="mt-2 grid grid-cols-3 gap-1.5">
        {STEPS.map((s) => (
          <li key={s.n}>
            <button
              type="button"
              onClick={() => onStep(s.n)}
              aria-current={s.n === step ? "step" : undefined}
              className="group block min-h-11 w-full text-left"
            >
              <span aria-hidden="true" className={`block h-[3px] transition-colors ${s.n <= step ? "bg-ink" : "bg-ink/15 group-hover:bg-ink/40"}`} />
              <span className={`label mt-2 block text-micro ${s.n === step ? "text-ink" : "text-ink-3"}`}>{s.name}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function FitSteps({
  brands,
  step,
  mode,
  onMode,
  showHW,
  onShowHW,
  guide,
}: {
  /** Brands a shopper can name for "Kod kojeg brenda?" (those with W/L sizes). */
  brands: Brand[];
  step: Step;
  mode: MeasureMode;
  onMode: (m: MeasureMode) => void;
  showHW: boolean;
  onShowHW: (v: boolean) => void;
  /** A measured size for the "where to measure" drawing. */
  guide?: { m: SizeMeasurements; inseam: number };
}) {
  const rev = useFit((s) => s.rev);
  return (
    <div key={rev}>
      {step === 1 && <StepSize brands={brands} showHW={showHW} onShowHW={onShowHW} />}
      {step === 2 && <StepMeasure mode={mode} onMode={onMode} guide={guide} />}
      {step === 3 && <StepPreference />}
    </div>
  );
}

/* ---------- step 1: the size they wear ---------- */

function StepSize({ brands, showHW, onShowHW }: { brands: Brand[]; showHW: boolean; onShowHW: (v: boolean) => void }) {
  const { profile, setLabel, setBody } = useFit();
  const label = profile.label;
  const b = profile.body ?? {};
  const id = useId();
  const hasW = Boolean(label?.waist);

  return (
    <div className="grid gap-7">
      <div>
        <h3 className="heading text-[1.25rem] leading-snug">Koji broj farmerki obično nosite?</h3>
        <p className="mt-1.5 text-meta text-ink-2">Broj sa etikete, na primjer W32 L32. Ako znate i brend, izaberite ga ispod: preporuka je tada tačnija.</p>
        <details className="group mt-2 text-meta-sm text-ink-3">
          <summary className="link inline-flex min-h-10 cursor-pointer list-none items-center">Šta znače W i L?</summary>
          <p className="max-w-[52ch] pb-1 leading-relaxed text-ink-2">
            W je obim struka, a L dužina nogavice, oboje u inčima (1 inč = 2,54 cm). Isti broj različito sjeda kod različitih brendova, zato svaki model mjerimo u centimetrima.
          </p>
        </details>
      </div>

      <ChoiceGroup
        label="Struk (W)"
        options={W_SIZES.map((w) => ({ id: w, label: w, aria: `W${w}` }))}
        value={label?.waist ? String(label.waist) : null}
        onChange={(v) => setLabel({ waist: v ? Number(v) : 0 })}
        grid
      />
      <ChoiceGroup
        label="Dužina (L)"
        note="neobavezno"
        options={L_SIZES.map((l) => ({ id: l, label: l, aria: `L${l}` }))}
        value={label?.length ? String(label.length) : null}
        onChange={(v) => setLabel({ length: v ? Number(v) : undefined })}
        grid
      />

      <label className="field max-w-sm">
        <span className="label text-ink-3">Kod kojeg brenda?</span>
        <select className="field-input" value={label?.brandId ?? ""} onChange={(e) => setLabel({ brandId: e.target.value || null })}>
          <option value="">Drugi brend</option>
          {brands.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>

      <ChoiceGroup
        label="Kako Vam taj broj stoji?"
        options={(Object.keys(FEEL_LABEL) as FitFeel[]).map((f) => ({ id: f, label: FEEL_LABEL[f] }))}
        value={hasW ? (label?.feel ?? "taman") : null}
        onChange={(v) => setLabel({ feel: (v ?? "taman") as FitFeel })}
        columns
      />

      <div className="border-t border-ink/10 pt-5">
        {!showHW ? (
          <button type="button" className="link text-meta text-ink-2" onClick={() => onShowHW(true)} aria-controls={`${id}-hw`} aria-expanded={false}>
            Ne znate broj? Procijenite iz visine i težine
          </button>
        ) : (
          <div id={`${id}-hw`}>
            <p className="label text-ink-3">Visina i težina</p>
            <p className="mt-1 text-meta-sm text-ink-3">Najmanje tačno, ali dovoljno za okvirnu preporuku.</p>
            <div className="mt-4 grid max-w-sm grid-cols-2 gap-x-5 gap-y-6">
              <NumField label="Visina" unit="cm" value={b.height} range={R.height} onChange={(v) => setBody({ height: v })} />
              <NumField label="Težina" unit="kg" value={b.weight} range={R.weight} onChange={(v) => setBody({ weight: v })} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- step 2: measurements ---------- */

function StepMeasure({ mode, onMode, guide }: { mode: MeasureMode; onMode: (m: MeasureMode) => void; guide?: { m: SizeMeasurements; inseam: number } }) {
  const { profile, setBody, setOwnJeans } = useFit();
  const b = profile.body ?? {};
  const own = profile.ownJeans;

  return (
    <div className="grid gap-6">
      <div>
        <h3 className="heading text-[1.25rem] leading-snug">Za sigurniju preporuku, izmjerite</h3>
        <p className="mt-1.5 max-w-[54ch] text-meta text-ink-2">
          Neobavezno. Nemate metar pri ruci? Preskočite ovaj korak, preporuka radi i samo iz broja.
        </p>
      </div>

      <ChoiceGroup
        label="Mjerim"
        options={[
          { id: "sebe", label: "Sebe" },
          { id: "farmerke", label: "Svoje farmerke" },
        ]}
        value={mode}
        onChange={(v) => v && onMode(v as MeasureMode)}
        columns
        required
      />

      <div className="grid items-start gap-6 sm:grid-cols-[7.5rem_1fr]">
        {guide && (
          <MeasureGuide
            m={guide.m}
            inseam={guide.inseam}
            marks={mode === "sebe" ? { waist: "1", hip: "2", inseam: "3" } : { waist: "1", inseam: "2" }}
            label={mode === "sebe" ? "Gdje se mjeri: 1 struk, 2 bokovi, 3 dužina noge" : "Gdje se mjeri: 1 širina pojasa, 2 dužina nogavice"}
            numberSize={8}
            className="mx-auto h-40 w-auto sm:h-[220px]"
          />
        )}
        {mode === "sebe" ? (
          <div className="grid grid-cols-2 gap-x-5 gap-y-6">
            <NumField n="1" label="Struk" unit="cm" value={b.waist} range={R.waist} onChange={(v) => setBody({ waist: v })} help="Metar ravno oko struka, gdje nosite farmerke. Ne stežite." />
            <NumField n="2" label="Bokovi" unit="cm" value={b.hip} range={R.hip} onChange={(v) => setBody({ hip: v })} help="Preko najšireg dijela, stopala skupljena." />
            <NumField n="3" label={BODY_INSEAM_LABEL} unit="cm" value={b.inseam} range={R.inseam} onChange={(v) => setBody({ inseam: v })} help="Od međunožja do poda, bez obuće." />
          </div>
        ) : (
          <div className="grid gap-6">
            <p className="text-meta-sm text-ink-3">Uzmite farmerke koje Vam dobro stoje i položite ih na sto.</p>
            <div className="grid grid-cols-2 gap-x-5 gap-y-6">
              <NumField n="1" label="Širina pojasa" unit="cm" value={own?.waistFlat} range={R.waistFlat} onChange={(v) => setOwnJeans({ waistFlat: v })} help="Zakopčajte i izmjerite gornju ivicu pojasa s kraja na kraj." />
              <NumField n="2" label="Dužina nogavice" unit="cm" value={own?.inseam} range={R.ownInseam} onChange={(v) => setOwnJeans({ inseam: v })} help="Od šava u međunožju do dna nogavice." />
            </div>
            <ChoiceGroup
              label="Da li se rastežu?"
              options={OWN_STRETCH}
              value={own?.stretch === "super" ? "stretch" : (own?.stretch ?? "comfort")}
              onChange={(v) => v && setOwnJeans({ stretch: v as StretchClass })}
              columns
              required
              hint="Piše na unutrašnjoj etiketi: elastan 0 % je ne, 1–2 % malo, 3 % i više dosta."
            />
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- step 3: how they like jeans to sit ---------- */

function StepPreference() {
  const { profile, update } = useFit();
  return (
    <div className="grid gap-6">
      <h3 className="heading text-[1.25rem] leading-snug">Kako volite da farmerke stoje?</h3>
      <div role="radiogroup" aria-label="Kako volite da farmerke stoje" className="grid gap-1.5">
        {(Object.keys(PREF_LABEL) as FitPreference[]).map((p) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={profile.preference === p}
            onClick={() => update({ preference: p })}
            className="cell min-h-16 flex-col items-start justify-center gap-1 px-4 text-left"
          >
            <span className="label">{PREF_LABEL[p].label}</span>
            <span className="text-meta-sm font-normal opacity-75">{PREF_LABEL[p].hint}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------- pieces ---------- */

function ChoiceGroup({
  label,
  note,
  hint,
  options,
  value,
  onChange,
  grid = false,
  columns = false,
  required = false,
}: {
  label: string;
  note?: string;
  hint?: string;
  options: { id: string; label: string; aria?: string }[];
  value: string | null;
  /** null when the shopper taps the chosen cell again (only when not required). */
  onChange: (v: string | null) => void;
  grid?: boolean;
  columns?: boolean;
  required?: boolean;
}) {
  const id = useId();
  return (
    <div>
      <p id={id} className="label text-ink-3">
        {label} {note && <span className="normal-case tracking-normal">({note})</span>}
      </p>
      <div
        role="radiogroup"
        aria-labelledby={id}
        className={`mt-3 ${grid ? "size-grid" : columns ? "grid gap-1.5" : "flex flex-wrap gap-1.5"}`}
        style={columns ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined}
      >
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={value === o.id}
            aria-label={o.aria}
            onClick={() => onChange(value === o.id && !required ? null : o.id)}
            className={`cell ${columns ? "px-2 text-meta" : ""}`}
          >
            {o.label}
          </button>
        ))}
      </div>
      {hint && <p className="mt-2 text-meta-sm text-ink-3">{hint}</p>}
    </div>
  );
}

const num = (v: string) => {
  const n = Number(v.replace(",", "."));
  return v.trim() === "" || Number.isNaN(n) ? undefined : n;
};
const inRange = (n: number | undefined, r: Range) => n === undefined || (n >= r.min && n <= r.max);

export function NumField({
  n,
  label,
  unit,
  value,
  range,
  onChange,
  help,
}: {
  /** The number beside the field that matches the drawing. */
  n?: string;
  label: string;
  unit: string;
  value: number | undefined;
  range: Range;
  /** undefined when the field is empty or out of range. */
  onChange: (v: number | undefined) => void;
  help?: string;
}) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="field content-start">
      <label htmlFor={id} className="label flex items-baseline gap-2 text-ink-3">
        {n && (
          <span aria-hidden="true" className="num text-red">
            {n}
          </span>
        )}
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="next"
          defaultValue={value === undefined ? "" : dec(value)}
          onChange={(e) => {
            const v = num(e.target.value);
            const ok = v !== undefined && inRange(v, range);
            onChange(ok ? v : undefined);
            if (ok || e.target.value.trim() === "") setError(null);
          }}
          onBlur={(e) => {
            const raw = e.target.value.trim();
            const v = num(raw);
            if (raw && v === undefined) setError("Upišite broj, na primjer 84 ili 84,5.");
            else if (v !== undefined && !inRange(v, range)) setError(`Očekujemo između ${range.min} i ${range.max} ${unit}. Provjerite mjeru.`);
            else setError(null);
          }}
          aria-describedby={`${help ? `${id}-h ` : ""}${id}-e`}
          aria-invalid={Boolean(error)}
          className="field-input num pr-9"
        />
        <span className="pointer-events-none absolute right-0 bottom-3 text-meta text-ink-3">{unit}</span>
      </div>
      {help && (
        <p id={`${id}-h`} className="text-caption leading-snug text-ink-3">
          {help}
        </p>
      )}
      <p id={`${id}-e`} className="text-caption text-red empty:hidden" aria-live="polite">
        {error}
      </p>
    </div>
  );
}

/** One line of what the advice rests on: "W32 L32 kod Lenz, taman · struk 88 cm". */
export function profileSummary(profile: FitProfile, brands: Brand[]): string {
  const parts: string[] = [];
  const l = profile.label;
  if (l?.waist) {
    const brand = brands.find((b) => b.id === l.brandId)?.name;
    parts.push(`W${l.waist}${l.length ? ` L${l.length}` : ""}${brand ? ` kod ${brand}` : ""}, ${FEEL_LABEL[l.feel ?? "taman"].toLowerCase()}`);
  }
  const b = profile.body ?? {};
  const tape = [b.waist && `struk ${dec(b.waist)} cm`, b.hip && `bokovi ${dec(b.hip)} cm`, b.inseam && `dužina noge ${dec(b.inseam)} cm`].filter(Boolean);
  if (tape.length) parts.push(tape.join(", "));
  const own = profile.ownJeans;
  if (own?.waistFlat) parts.push(`Vaše farmerke: pojas ${dec(own.waistFlat)} cm${own.inseam ? `, nogavica ${dec(own.inseam)} cm` : ""}`);
  if (b.height && b.weight) parts.push(`${dec(b.height)} cm, ${dec(b.weight)} kg`);
  if (profile.preference !== "true") parts.push(PREF_LABEL[profile.preference].label.toLowerCase());
  return parts.join(" · ");
}
