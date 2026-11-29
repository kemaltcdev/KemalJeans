import type { SizeMeasurements } from "@/lib/catalog/schema";
import { dec } from "@/lib/format";
import { MEASURE_LABEL } from "@/lib/fit/words";

/**
 * Technical flat of a five-pocket jean, drawn from the garment's own
 * measurements (cm). One geometry drives the drawing, the comparison overlay
 * and the callouts. Construction hairlines stay finer than the 1px outline at
 * every size (see .flat-hair in globals.css).
 */

export type Geo = {
  W: number; // flat waist
  H: number; // flat hip
  T: number; // flat thigh (one leg)
  K: number; // flat knee
  L: number; // flat opening
  rise: number;
  inseam: number;
};

const FALLBACK = { hip: 104, thigh: 62, knee: 44, legOpening: 38, frontRise: 27 };

export function geometry(m: SizeMeasurements, inseam: number): Geo {
  return {
    W: m.waist / 2,
    H: (m.hip ?? FALLBACK.hip) / 2,
    T: (m.thigh ?? FALLBACK.thigh) / 2,
    K: (m.knee ?? FALLBACK.knee) / 2,
    L: (m.legOpening ?? FALLBACK.legOpening) / 2,
    rise: m.frontRise ?? FALLBACK.frontRise,
    inseam,
  };
}

const P = (x: number, y: number) => `${x.toFixed(2)} ${y.toFixed(2)}`;

export function outline(g: Geo, cx: number, top: number) {
  const hipY = top + Math.min(18, g.rise - 3);
  const crotchY = top + g.rise;
  const thighY = crotchY + 2.5;
  const kneeY = crotchY + 33;
  const hemY = crotchY + g.inseam;
  const a0 = g.T / 2;
  const a1 = a0 + 1.2;
  const a2 = a0 + 2.4;
  // The hip is the widest point of the seat; the side seam runs through it
  // without a kink: waist → hip → thigh as one smooth curve.
  const hipX = Math.max(g.H / 2, g.W / 2 + 0.5);
  const side = (s: 1 | -1) => {
    const wx = cx + s * (g.W / 2);
    const hx = cx + s * hipX;
    const tx = cx + s * (hipX + Math.max(0, g.T - hipX) * 0.2);
    return {
      waist: P(wx, top),
      toHip: `C ${P(wx + s * 0.6, top + (hipY - top) * 0.45)} ${P(hx, hipY - (hipY - top) * 0.35)} ${P(hx, hipY)}`,
      toThigh: `C ${P(hx, hipY + (thighY - hipY) * 0.4)} ${P(tx, thighY - (thighY - hipY) * 0.3)} ${P(tx, thighY)}`,
      thigh: P(tx, thighY),
      knee: P(cx + s * (a1 + g.K / 2), kneeY),
      hemOut: P(cx + s * (a2 + g.L / 2), hemY),
      hemIn: P(cx + s * (a2 - g.L / 2), hemY),
      kneeIn: P(cx + s * (a1 - g.K / 2), kneeY),
    };
  };
  const l = side(-1);
  const r = side(1);
  // Right side is traced bottom-up, so its curves are reversed.
  const rHipX = cx + hipX;
  const rTx = cx + hipX + Math.max(0, g.T - hipX) * 0.2;
  const rWx = cx + g.W / 2;
  const d = [
    `M ${l.waist}`,
    l.toHip,
    l.toThigh,
    `L ${l.knee}`,
    `L ${l.hemOut}`,
    `L ${l.hemIn}`,
    `L ${l.kneeIn}`,
    `L ${P(cx, crotchY)}`,
    `L ${r.kneeIn}`,
    `L ${r.hemIn}`,
    `L ${r.hemOut}`,
    `L ${r.knee}`,
    `L ${r.thigh}`,
    `C ${P(rTx, thighY - (thighY - hipY) * 0.3)} ${P(rHipX, hipY + (thighY - hipY) * 0.4)} ${P(rHipX, hipY)}`,
    `C ${P(rHipX, hipY - (hipY - top) * 0.35)} ${P(rWx + 0.6, top + (hipY - top) * 0.45)} ${r.waist}`,
    "Z",
  ].join(" ");
  return { d, hipY, crotchY, thighY, kneeY, hemY, a0, a1, a2, hipX };
}

const fmt = (n: number) => dec(n);

export type DrawingProps = {
  m: SizeMeasurements;
  inseam: number;
  /** Wash colour of the variant: tints the body very lightly. */
  wash?: string;
  title: string;
  /** Draw measurement callouts (full circumference values). */
  callouts?: boolean;
  /** Second garment drawn as a dashed outline, deltas labeled in cm. */
  compare?: { m: SizeMeasurements; inseam: number; label: string };
  /** Shopper's body, drawn as red dotted marks at waist and seat. */
  body?: { waist?: number; hip?: number };
  /** Selvedge denim: a turned-up cuff shows the red selvedge thread. */
  selvedge?: boolean;
  className?: string;
  animate?: boolean;
  /** Fixed drawing frame in cm, so several drawings share one scale. */
  frame?: { w: number; h: number };
  /** In a fixed frame, align garments at the waist instead of the floor. */
  alignTop?: boolean;
};

/* ---- wash colour: the drawing wears the variant's real dye ---- */

function rgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mixHex(a: string, b: string, t: number) {
  const x = rgb(a);
  const y = rgb(b);
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}
function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Stable id from content, so server and client agree without hooks. */
function hashId(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `w${(h >>> 0).toString(36)}`;
}
const LOOMSTATE = "#f4f1ea"; // the undyed back of the cloth

/**
 * Indigo wears off where the body moves: the thighs and knees fade lighter,
 * the waistband and hem keep their depth. One vertical gradient, no texture.
 */
function washStops(wash: string) {
  const [r, , b] = rgb(wash);
  // Indigo abrades toward a paler indigo; black and other dyes toward the undyed cotton.
  const target = b - r > 18 ? "#b7c6db" : LOOMSTATE;
  const lift = luminance(wash) < 0.05 ? 0.16 : 0.1;
  return [
    { o: 0, c: mixHex(wash, "#000000", 0.1) },
    { o: 0.2, c: wash },
    { o: 0.4, c: mixHex(wash, target, lift) },
    { o: 0.58, c: mixHex(wash, target, lift * 0.9) },
    { o: 0.8, c: wash },
    { o: 1, c: mixHex(wash, "#000000", 0.06) },
  ];
}

/** Five-pocket construction details, all as hairlines. */
function JeanDetails({
  g,
  o,
  cx,
  top,
  selvedge,
  thread = "var(--color-ink)",
  threadOpacity = 0.42,
}: {
  g: Geo;
  o: ReturnType<typeof outline>;
  cx: number;
  top: number;
  selvedge?: boolean;
  /** Stitch colour: ink on light grounds, the cloth's own light thread on dyed indigo. */
  thread?: string;
  threadOpacity?: number;
}) {
  const band = 4;
  const pocketIn = g.W / 2 - 7.5; // pocket mouth starts this far from centre
  const pocketY = top + 11.5; // pocket meets the side seam here
  const sideAt = (y: number) => {
    // x of the side seam at height y (between waist and hip), for pocket ends
    const t = Math.min(1, Math.max(0, (y - top) / (o.hipY - top)));
    return g.W / 2 + (o.hipX - g.W / 2) * Math.sin((t * Math.PI) / 2) - 0.5;
  };
  const sx = Math.round(sideAt(pocketY) * 100) / 100;
  const legInner = (s: 1 | -1, inset: number) =>
    `M ${P(cx + s * 2.2, o.crotchY + 2)} L ${P(cx + s * (o.a1 - g.K / 2 + inset), o.kneeY)} L ${P(cx + s * (o.a2 - g.L / 2 + inset), o.hemY - 0.4)}`;
  return (
    <>
      <g className="flat-hair" fill="none" stroke={thread} strokeOpacity={threadOpacity} strokeWidth={0.6} strokeDasharray="2.5 2">
        {/* waistband topstitch */}
        <line x1={cx - g.W / 2 + 0.5} y1={top + 0.8} x2={cx + g.W / 2 - 0.5} y2={top + 0.8} />
        <line x1={cx - g.W / 2 + 0.5} y1={top + band - 0.8} x2={cx + g.W / 2 - 0.5} y2={top + band - 0.8} />
        {/* fly J-stitch, double needle */}
        {[0, 0.8].map((k) => (
          <path
            key={`fly-${k}`}
            d={`M ${P(cx + 1.4 + k, top + band)} L ${P(cx + 1.4 + k, o.crotchY - 5.5)} Q ${P(cx + 1.4 + k, o.crotchY - 2.4 - k)} ${P(cx - 0.4, o.crotchY - 1.4 - k * 0.6)}`}
          />
        ))}
        {/* front pocket mouths, double needle */}
        {([-1, 1] as const).map((s) =>
          [0, 0.8].map((k) => (
            <path
              key={`pk-${s}-${k}`}
              d={`M ${P(cx + s * (pocketIn - k), top + band)} Q ${P(cx + s * (pocketIn + 0.2 - k), pocketY - 1 + k)} ${P(cx + s * (sx - k * 0.2), pocketY + k)}`}
            />
          )),
        )}
        {/* coin pocket (right) */}
        <path d={`M ${P(cx + pocketIn + 1.2, top + band)} L ${P(cx + pocketIn + 1.2, top + band + 4.6)} L ${P(cx + pocketIn + 5.2, top + band + 4.6)} L ${P(cx + pocketIn + 5.2, top + band + 1.6)}`} />
        {/* inseam topstitch */}
        <path d={legInner(-1, 0.8)} />
        <path d={legInner(1, -0.8)} />
        {/* hem: chain stitch */}
        {([-1, 1] as const).map((s) => (
          <line
            key={`hem-${s}`}
            x1={cx + s * (o.a2 - g.L / 2) + s * 0.4}
            y1={o.hemY - 1.8}
            x2={cx + s * (o.a2 + g.L / 2) - s * 0.4}
            y2={o.hemY - 1.8}
          />
        ))}
      </g>
      <g className="flat-hair" fill="none" stroke={thread} strokeOpacity={Math.min(1, threadOpacity + 0.18)} strokeWidth={0.6}>
        {/* waistband edge */}
        <line x1={cx - g.W / 2 + 0.2} y1={top + band} x2={cx + g.W / 2 - 0.2} y2={top + band} />
        {/* belt loops */}
        {[-1, 1].map((s) => (
          <rect key={`loop-${s}`} x={cx + s * (g.W / 2 - 4.2) - 0.45} y={top - 0.3} width={0.9} height={band + 1.1} />
        ))}
        {[-1, 1].map((s) => (
          <rect key={`loop2-${s}`} x={cx + s * (g.W / 2 - 0.9) - 0.45} y={top - 0.3} width={0.9} height={band + 1.1} />
        ))}
        {/* shank button, squared to the house rule */}
        <rect x={cx + 1.2} y={top + 1.2} width={1.6} height={1.6} />
        {/* turned-up cuff on selvedge denim */}
        {selvedge &&
          ([-1, 1] as const).map((s) => (
            <line
              key={`cuff-${s}`}
              x1={cx + s * (o.a2 - g.L / 2) + s * 0.1}
              y1={o.hemY - 4}
              x2={cx + s * (o.a2 + g.L / 2) - s * 0.1}
              y2={o.hemY - 4}
            />
          ))}
      </g>
      {/* rivets: small ink squares at pocket corners */}
      <g fill={thread} fillOpacity={Math.min(1, threadOpacity + 0.28)}>
        {([-1, 1] as const).map((s) => (
          <rect key={`rv-${s}`} x={cx + s * sx - 0.35} y={pocketY - 0.35} width={0.7} height={0.7} />
        ))}
        {([-1, 1] as const).map((s) => (
          <rect key={`rv2-${s}`} x={cx + s * pocketIn - 0.35} y={top + band + 0.15} width={0.7} height={0.7} />
        ))}
      </g>
      {/* selvedge: the red thread along the outseam of the cuff */}
      {selvedge && (
        <g className="flat-hair" stroke="var(--color-red)" strokeWidth={1.2}>
          {([-1, 1] as const).map((s) => (
            <line
              key={`sv-${s}`}
              x1={cx + s * (o.a2 + g.L / 2) - s * 0.6}
              y1={o.hemY - 4}
              x2={cx + s * (o.a2 + g.L / 2) - s * 0.6}
              y2={o.hemY - 0.2}
            />
          ))}
        </g>
      )}
    </>
  );
}

/** Light tint for analytic drawings (callouts, comparisons, body marks), where lines must read first. */
export function washFill(wash?: string) {
  return wash ? `color-mix(in srgb, ${wash} 11%, var(--color-paper))` : "rgb(255 255 255 / 0.6)";
}

export function GarmentDrawing({
  m,
  inseam,
  wash,
  title,
  callouts = false,
  compare,
  body,
  selvedge = false,
  className = "",
  animate = true,
  frame,
  alignTop = false,
}: DrawingProps) {
  const g = geometry(m, inseam);
  const gc = compare ? geometry(compare.m, compare.inseam) : null;
  const span = Math.max(g.T * 2 + 6, (g.T / 2 + 2.4 + g.L / 2) * 2, gc ? (gc.T / 2 + 2.4 + gc.L / 2) * 2 : 0, gc ? gc.T * 2 + 6 : 0);
  const pad = callouts || compare ? 24 : 4;
  const width = frame?.w ?? span + pad * 2;
  const natural = Math.max(g.rise + g.inseam, gc ? gc.rise + gc.inseam : 0);
  const height = frame?.h ?? (callouts || compare ? 9 : 2) + natural + (callouts || compare ? 8 : 2);
  // With a fixed frame, stand the garment on the frame's floor (or hang it at the waist).
  const top = frame ? (alignTop ? 3 : height - natural - 2) : callouts || compare ? 9 : 2;
  const cx = width / 2;
  const o = outline(g, cx, top);
  const oc = gc ? outline(gc, cx, top) : null;
  const red = "var(--color-red)";
  const hair = "var(--color-ink-3)";
  // A plain flat wears its real dye; analytic views keep the light tint so the lines lead.
  const dyed = Boolean(wash) && !callouts && !compare && !body;
  const darkCloth = dyed && luminance(wash!) < 0.18;
  const gid = dyed ? hashId(`${o.d}|${wash}`) : "";

  const rows: [string, number, number | undefined, number | undefined][] = [
    [MEASURE_LABEL.waist, top, m.waist, compare?.m.waist],
    [MEASURE_LABEL.hip, o.hipY, m.hip, compare?.m.hip],
    [MEASURE_LABEL.thigh, o.thighY, m.thigh, compare?.m.thigh],
    [MEASURE_LABEL.knee, o.kneeY, m.knee, compare?.m.knee],
    [MEASURE_LABEL.legOpening, o.hemY, m.legOpening, compare?.m.legOpening],
  ];

  return (
    <svg
      viewBox={`0 0 ${width.toFixed(1)} ${height.toFixed(1)}`}
      className={`${animate ? "reveal-down" : ""} ${className}`}
      role="img"
      aria-label={title}
      style={{ ["--len" as string]: 1 }}
    >
      {title && <title>{title}</title>}
      {dyed && (
        <defs>
          <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1={0} y1={top} x2={0} y2={o.hemY}>
            {washStops(wash!).map((s) => (
              <stop key={s.o} offset={s.o} stopColor={s.c} />
            ))}
          </linearGradient>
          {/* outseams keep their dye: a faint darkening toward the sides */}
          <linearGradient id={`${gid}s`} gradientUnits="userSpaceOnUse" x1={cx - o.hipX - 2} y1={0} x2={cx + o.hipX + 2} y2={0}>
            <stop offset={0} stopColor="#000" stopOpacity={0.16} />
            <stop offset={0.22} stopColor="#000" stopOpacity={0} />
            <stop offset={0.78} stopColor="#000" stopOpacity={0} />
            <stop offset={1} stopColor="#000" stopOpacity={0.16} />
          </linearGradient>
        </defs>
      )}
      <path
        d={o.d}
        style={{ fill: dyed ? `url(#${gid})` : washFill(wash) }}
        stroke="var(--color-ink)"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="miter"
      />
      {dyed && <path d={o.d} fill={`url(#${gid}s)`} stroke="none" />}
      {/* selvedge cuff turned up: the undyed back of the cloth shows */}
      {dyed &&
        selvedge &&
        ([-1, 1] as const).map((s) => {
          const x0 = cx + s * (o.a2 - g.L / 2);
          const x1 = cx + s * (o.a2 + g.L / 2);
          return (
            <rect
              key={`cf-${s}`}
              x={Math.min(x0, x1)}
              y={o.hemY - 4}
              width={Math.abs(x1 - x0)}
              height={4}
              fill={mixHex(wash!, LOOMSTATE, 0.78)}
              stroke="var(--color-ink)"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      <JeanDetails
        g={g}
        o={o}
        cx={cx}
        top={top}
        selvedge={selvedge}
        thread={darkCloth ? LOOMSTATE : "var(--color-ink)"}
        threadOpacity={darkCloth ? 0.5 : 0.42}
      />

      {oc && <path d={oc.d} fill="none" stroke={red} strokeWidth={1} vectorEffect="non-scaling-stroke" strokeDasharray="4 3" />}

      {body?.waist && <BodyMark cx={cx} y={top} half={body.waist / 4} label={`Vi ${fmt(body.waist)}`} />}
      {body?.hip && <BodyMark cx={cx} y={o.hipY} half={body.hip / 4} label={`Vi ${fmt(body.hip)}`} />}

      {(callouts || compare) && (
        <g fontFamily="var(--font-sans)" fontSize={2.6} style={{ fontVariantNumeric: "tabular-nums" }}>
          {rows.map(([label, y, value, cmp]) => {
            if (value === undefined) return null;
            const delta = cmp !== undefined ? value - cmp : undefined;
            return (
              <g key={label}>
                <line x1={4} x2={width - 4} y1={y} y2={y} stroke={hair} strokeWidth={0.12} strokeDasharray="0.6 0.6" opacity={0.7} />
                <text x={2} y={y - 0.9} fill="var(--color-ink-3)" fontSize={1.9} fontWeight={500} letterSpacing={0.25}>
                  {label.toUpperCase()}
                </text>
                <text x={width - 2} y={y - 0.9} textAnchor="end" fill="var(--color-ink)" fontWeight={400}>
                  {fmt(value)}
                  {delta !== undefined && Math.abs(delta) >= 0.1 && (
                    <tspan fill={red} fontWeight={500}>
                      {" "}
                      {delta > 0 ? "+" : "−"}
                      {fmt(Math.abs(delta))}
                    </tspan>
                  )}
                </text>
              </g>
            );
          })}
          {/* Vertical dimensions. The rise is drawn only when it was measured: the
              outline falls back to an average rise, but that number is never printed. */}
          {m.frontRise !== undefined && (
            <>
              <line x1={cx + g.T + 3} x2={cx + g.T + 3} y1={top} y2={o.crotchY} stroke="var(--color-ink)" strokeWidth={0.16} />
              {/* centred between the waist and hip rows, so it never reads as part of either */}
              <DimLabel x={cx + g.T + 4} y={top + (o.hipY - top) / 2 - 2.2} name={MEASURE_LABEL.frontRise} value={m.frontRise} />
            </>
          )}
          <line x1={cx + o.a2 + g.L / 2 + 3} x2={cx + o.a2 + g.L / 2 + 3} y1={o.crotchY} y2={o.hemY} stroke="var(--color-ink)" strokeWidth={0.16} />
          <DimLabel
            x={cx + o.a2 + g.L / 2 + 4}
            y={Math.max(o.crotchY + g.inseam / 2 - 2, o.kneeY + 3.4)}
            name={MEASURE_LABEL.inseam}
            value={g.inseam}
          />
        </g>
      )}
    </svg>
  );
}

/**
 * Name and value of a vertical dimension, beside its line: the name in small capitals,
 * one word per line so it stays narrow, the value under it. `y` is the first line's baseline.
 */
function DimLabel({ x, y, name, value }: { x: number; y: number; name: string; value: number }) {
  return (
    <>
      <text x={x} y={y} fill="var(--color-ink-3)" fontSize={1.9} fontWeight={500} letterSpacing={0.25}>
        {name
          .toUpperCase()
          .split(" ")
          .map((w, i) => (
            <tspan key={w} x={x} dy={i === 0 ? 0 : 2.3}>
              {w}
            </tspan>
          ))}
      </text>
      <text x={x} y={y + 5.8} fill="var(--color-ink)" fontWeight={400} fontSize={2.2}>
        {fmt(value)}
      </text>
    </>
  );
}

function BodyMark({ cx, y, half, label }: { cx: number; y: number; half: number; label: string }) {
  return (
    <g>
      <line
        x1={cx - half}
        x2={cx + half}
        y1={y + 1.4}
        y2={y + 1.4}
        stroke="var(--color-red)"
        strokeWidth={1.25}
        vectorEffect="non-scaling-stroke"
        strokeDasharray="1 3"
      />
      <rect x={cx - half - 0.35} y={y + 1.05} width={0.7} height={0.7} fill="var(--color-red)" />
      <rect x={cx + half - 0.35} y={y + 1.05} width={0.7} height={0.7} fill="var(--color-red)" />
      <text x={cx} y={y + 4.6} textAnchor="middle" fontSize={1.9} fontWeight={500} fill="var(--color-red)">
        {label}
      </text>
    </g>
  );
}

/**
 * Where to measure: a jean flat with the three body measurements marked
 * (waist, seat, inside leg). Used by the size guide and the home close.
 */
export function MeasureGuide({
  m,
  inseam,
  className = "",
  tone = "light",
  marks: shown = { waist: "1", hip: "2", inseam: "3" },
  label = "Gdje se mjeri: 1 struk, 2 bokovi, 3 dužina noge",
  numbers = true,
  numberSize = 3,
}: {
  m: SizeMeasurements;
  inseam: number;
  className?: string;
  /** "dark": drawn in paper on an ink ground; the red marks use the brighter red. */
  tone?: "light" | "dark";
  /** Which lines to draw and the number beside each; a missing key is not drawn. */
  marks?: { waist?: string; hip?: string; inseam?: string };
  label?: string;
  /** false: lines only, where 1-2-3 next to the drawing already means something else. */
  numbers?: boolean;
  /** Number height in drawing units (the drawing is 80 wide): raise it when the drawing is shown small. */
  numberSize?: number;
}) {
  const dark = tone === "dark";
  const red = dark ? "var(--color-red-bright)" : "var(--color-red)";
  const g = geometry(m, inseam);
  const width = 80;
  const top = 6;
  const height = top + g.rise + g.inseam + 4;
  const cx = width / 2;
  const o = outline(g, cx, top);
  const marks: { n: string; y: number }[] = [
    ...(shown.waist ? [{ n: shown.waist, y: top + 2 }] : []),
    ...(shown.hip ? [{ n: shown.hip, y: o.hipY }] : []),
  ];
  // The leg line runs down the inside of the left leg; its number sits three quarters of
  // the way down, in the gap between the legs, clear of the line and of the cloth.
  const leg = { x0: cx - 0.8, y0: o.crotchY + 1, x1: cx - o.a2 + g.L / 2 - 0.6, y1: o.hemY };
  const legAt = 0.75;
  const legNum = {
    x: leg.x0 + (leg.x1 - leg.x0) * legAt + 1.4,
    y: leg.y0 + (leg.y1 - leg.y0) * legAt + numberSize * 0.35,
  };
  const markX = Math.min(cx + o.hipX + 4.5, width - numberSize * 0.8);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={className} role="img" aria-label={label}>
      <path
        d={o.d}
        fill={dark ? "none" : "rgb(255 255 255 / 0.7)"}
        stroke={dark ? "rgb(255 255 255 / 0.85)" : "var(--color-ink)"}
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      <JeanDetails g={g} o={o} cx={cx} top={top} {...(dark ? { thread: "var(--color-paper)", threadOpacity: 0.35 } : {})} />
      <g className="flat-hair" stroke={red} strokeWidth={dark ? 1.6 : 1.2} strokeDasharray={dark ? "5 3" : "3 3"} fill="none">
        {marks.map((mk, i) => (
          <line key={mk.n} className="draw-x" style={{ "--i": i } as React.CSSProperties} x1={cx - o.hipX - 3} x2={cx + o.hipX + 3} y1={mk.y} y2={mk.y} />
        ))}
        {shown.inseam && (
          <line className="draw-from-start" style={{ "--i": marks.length } as React.CSSProperties} x1={leg.x0} y1={leg.y0} x2={leg.x1} y2={leg.y1} />
        )}
      </g>
      {numbers && (
        <g fontFamily="var(--font-sans)" fontSize={numberSize} fill={dark ? "var(--color-paper)" : "var(--color-red)"} fontWeight={500}>
          {marks.map((mk, i) => (
            <text key={`t-${mk.n}`} className="draw-label" style={{ "--i": i } as React.CSSProperties} x={markX} y={mk.y + numberSize * 0.35}>
              {mk.n}
            </text>
          ))}
          {shown.inseam && (
            <text className="draw-label" style={{ "--i": marks.length } as React.CSSProperties} x={legNum.x} y={legNum.y}>
              {shown.inseam}
            </text>
          )}
        </g>
      )}
    </svg>
  );
}
