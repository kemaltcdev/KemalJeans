# Vodič za veličine (redesign) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the four-tab size advisor with a three-step guided flow and a visual result, unify the size vocabulary shop-wide, fix the found bugs, and add customer fit feedback after shipping.

**Architecture:** The fit engine stays a pure module; it gains a fit-feel calibration, a feedback signal and plain-language reasons. A new pure `zones.ts` turns advice into Usko·Taman·Široko positions. UI: `fit-steps.tsx` (shared steps), `verdict.tsx` (result), `size-sheet.tsx` (product dialog), `fit-page.tsx` (/mjera). Feedback: new `fit_reports` table, a token-checked server function, a form on the order status page, aggregation in `loadCatalog`.

**Tech Stack:** Next.js 16 (App Router, Server Actions, `"use cache"`), React 19, Zustand persist, Drizzle + PostgreSQL, Vitest, Playwright, Tailwind 4.

**Spec:** `docs/superpowers/specs/2026-11-24-vodic-za-velicine-design.md`

## Global Constraints

- Customer copy in Bosnian, formal „Vi“ capitalised, no exclamation marks, no slang; only the names in spec §3 (Struk, Bokovi, Bedro, Koljeno, Širina nogavice, Dužina nogavice, Dužina noge, Visina sprijeda/straga; stretch: ne rasteže se / malo se rasteže / rasteže se / jako se rasteže; preference: Uz tijelo / Normalno / Komotnije; confidence: Vrlo sigurno / Prilično sigurno / Okvirno).
- DESIGN.md rules: no rounded corners, red only as accent, `.cell` for choices, `.label` for labels, dialogs `glass-strong`.
- Touch targets ≥ 44 px; every choice group keyboard- and screen-reader-operable (`role="radiogroup"`/`aria-pressed`).
- Direct size choice on the product page is never blocked or changed in behaviour.
- Fit signal thresholds: answers ≥ 5, share ≥ 0.3, dominant ≥ 2× the other side.
- Feel calibration: `usko` +1.5 cm, `siroko` −1.5 cm on the label-based waist estimate.
- Commit only when the owner asks (memory rule); tasks end with verification instead of commits.

## Review Focus

- Returning shopper with old v1 storage (`method`, `body.thigh`) opens a product: must see a result, no crash, thigh ignored → `migrateFit` test in Task 3.
- Shopper empties a field (deletes „88“): advice must drop that input, not keep the old number → NumField clears to `undefined` (Task 4) and e2e in Task 10.
- „Obriši moje mjere“ must empty every visible field → `rev` remount test in e2e (Task 10).
- Fit report for a line of another order, a cancelled order, or a belt → refused (Task 8 tests).
- Product with fewer than 5 answers must show no „glas kupaca“ → `fitSignal` test (Task 1).

---

### Task 1: Vocabulary and engine

**Files:**
- Create: `src/lib/fit/words.ts`
- Modify: `src/lib/fit/engine.ts`, `src/lib/catalog/schema.ts` (fitFeedback gets `answers`)
- Test: `src/lib/fit/engine.test.ts`

**Interfaces:**
- Produces: `words.ts`: `STRETCH_LABEL: Record<StretchClass,string>`, `MEASURE_LABEL: Record<"waist"|"hip"|"thigh"|"knee"|"legOpening"|"frontRise"|"backRise"|"inseam", string>`, `PREF_LABEL: Record<FitPreference,{label:string;hint:string}>`, `FEEL_LABEL: Record<FitFeel,string>` (Taman, Malo usko, Malo široko), `REPORT_LABEL: Record<FitFeel,string>` (Taman, Usko, Široko), `CONFIDENCE_LABEL: Record<Confidence,string>`.
- Produces: `engine.ts`: `type FitFeel = "taman"|"usko"|"siroko"`; `FitProfile.label.feel?: FitFeel`; `FEEL_SHIFT`; `fitSignal(fb?: Product["fitFeedback"]): "small"|"large"|null`; `FitProduct` adds `fitFeedback`; exports `HIP_MIN`, `THIGH_MIN`, `PREF_SHIFT` for zones. `STRETCH_LABEL` re-exported from words for existing imports.

- [ ] Step 1: tests — `label.feel "usko"` raises the label estimate by 1.5 vs taman; own jeans (waistFlat + inseam) → confidence `visoka`, `missing` `[]`; source reason reads `Struk smo računali iz broja koji obično nosite.`; `easeWords` → „uz tijelo (rasteže se)“, „uz tijelo“, „udobno“, „komotno“; `fitSignal` null for 4 answers, `"small"` for {answers 10, tooSmall 4, tooLarge 1}, null for {10, 4, 3}; tight-seat choice text contains „bokovima“; between-sizes with a small signal picks the larger size and adds reason key `feedback`.
- [ ] Step 2: run `npx vitest run src/lib/fit` → new tests fail.
- [ ] Step 3: implement; rewrite every reason text per spec §5.1 using `MEASURE_LABEL` names.
- [ ] Step 4: run `npx vitest run src/lib/fit` → pass.

### Task 2: Fit zones

**Files:** Create `src/lib/fit/zones.ts`, `src/lib/fit/zones.test.ts`

**Interfaces:**
- Produces: `type Zone = { key: "waist"|"hip"|"thigh"|"length"; label: string; pos: number; word: string; estimated: boolean; ends: [string, string] }`; `fitZones(product: FitProduct, advice: OkAdvice, preference: FitPreference): Zone[]`; `type OkAdvice = Extract<Advice,{status:"ok"}>` (export from engine).
- Words: pos < −0.66 „usko“, < −0.2 „uz tijelo“, ≤ 0.2 „taman“, ≤ 0.66 „komotno“, else „široko“; length: < −0.33 „kratko“, > 0.33 „dugo“, else „taman“. Ends: [„Usko“, „Široko“] / [„Kratko“, „Dugo“].
- Waist pos from ideal ± WAIST_EASE range; hip ideal = HIP_MIN+4, scale 4; thigh ideal = THIGH_MIN+5, scale 5; length = diff/4; all clamped to [−1, 1].

- [ ] Step 1: tests — waist at ideal → word „taman“, pos 0; waist ease at max → pos 1; measured hip at HIP_MIN → „usko“; no inseam → no length zone; belt → `[]`.
- [ ] Step 2–4: fail, implement, pass.

### Task 3: Profile store v2

**Files:** Modify `src/lib/store/fit-profile.ts`; Test `src/lib/store/fit-profile.test.ts`; Modify callers `src/components/catalog/catalog-view.tsx`, `src/components/cart/cart-view.tsx`, `src/components/cart/mini-cart.tsx`.

**Interfaces:**
- Produces: state `{ profile, lastAdvice, rev }`, actions `update(patch)`, `setBody(patch)`, `setLabel(patch: Partial<NonNullable<FitProfile["label"]>>)`, `setOwnJeans(patch)`, `remember`, `reset()` (increments `rev`); `migrateFit(state: unknown, version: number)`; persist `version: 2`. `activeProfile` and `FitMethod` removed.

- [ ] Step 1: test `migrateFit({profile:{preference:"true",body:{waist:88,thigh:60}},method:"broj",lastAdvice:null},1)` → profile without thigh, no `method`, `rev` 0.
- [ ] Step 2–4: fail, implement, pass; replace `activeProfile(fit.profile, fit.method)` with `fit.profile` in callers; `npm run typecheck` passes except files rewritten in Tasks 4–6.

### Task 4: Shared steps

**Files:** Create `src/components/fit/fit-steps.tsx`; Delete `src/components/fit/fit-form.tsx`.

**Interfaces:**
- Produces: `type Step = 1 | 2 | 3`; `FitSteps({ brands, step, onStep, measureMode?, onMeasureMode?, showHW?, finishLabel, onFinish })`; `StepProgress({ step })`; `NumField` (clears to `undefined` on empty; remounted via `key={rev}`).
- Copy per spec §5.3. Step 1 headings: „Koji broj farmerki obično nosite?“, „Kod kojeg brenda?“, „Kako Vam taj broj stoji?“; Step 2: „Za sigurniju preporuku, izmjerite“; Step 3: „Kako volite da farmerke stoje?“.

- [ ] Step 1: implement; W cells 28–40, L cells 28–36 (even), tap again to clear; brands exclude belt-only brands (`sizeSystem` BELT products) — pass `brands` already filtered by caller.
- [ ] Step 2: `npm run typecheck`.

### Task 5: Result and product sheet

**Files:** Modify `src/components/fit/verdict.tsx`; Create `src/components/product/size-sheet.tsx`; Modify `src/components/product/product-view.tsx`.

**Interfaces:**
- Consumes: `fitZones`, `CONFIDENCE_LABEL`, `FitSteps`.
- Produces: `Verdict({ product, advice, zones, change, stock, onUse, onPickColor, onImprove, selected, details })`; `FitScale({ zone })`; `SizeSheet` with imperative `open()` via `ref` (`useImperativeHandle`), props `{ product, brand, brands, colorId, swatch, selected, onUse, onPickColor, advice, change, stock, details }`.

- [ ] Step 1: implement result per spec §5.4 (answer bar, between cards, zones, „Zašto ova veličina?“ `<details>`, „Na osnovu: …“ + „Izmijeni podatke“).
- [ ] Step 2: product page: strip right label „Zašto?“; no-profile note adds fit signal line „Kupci javljaju da ovaj model kroji uže/šire od očekivanog.“; facts use new STRETCH_LABEL.
- [ ] Step 3: `npm run typecheck`.

### Task 6: /mjera page and home band

**Files:** Modify `src/components/fit/fit-page.tsx`, `src/app/(shop)/mjera/page.tsx` (title „Vodič za veličine“), `src/components/fit/quick-fit.tsx`, `src/app/(shop)/page.tsx` (SIZE_WAYS hints only).

- [ ] Step 1: page per spec §5.5 (steps left, list right, `?nacin=` mapping, reset).
- [ ] Step 2: quick-fit: brand listed with model name when the brand occurs in more than one size group; remove `setMethod`.
- [ ] Step 3: `npm run typecheck`.

### Task 7: Vocabulary everywhere

**Files:** `src/components/product/measure-table.tsx`, `compare-drawing.tsx`, `garment-drawing.tsx` (callout labels), `src/app/(shop)/kako-mjerimo/page.tsx`, `src/app/(shop)/cesta-pitanja/page.tsx`.

- [ ] Step 1: labels from `MEASURE_LABEL`; table toggle „Puni obim“ / „Položeno ravno“ + legend line for Visina sprijeda/straga; FAQ answer describes the new flow.
- [ ] Step 2: `npm run typecheck`.

### Task 8: Fit reports backend

**Files:** Modify `src/server/db/schema.ts` (`fitFeelEnum`, `fitReports`), generate `drizzle/0005_*.sql`; Create `src/server/orders/fit-report.ts`, `src/server/orders/fit-report.test.ts`; Modify `src/server/orders/status.ts`, `src/server/catalog/load.ts`, `src/server/test/db.ts` (TABLES), `src/server/admin/orders.test.ts`.

**Interfaces:**
- Produces: `saveFitReport(db, { token, lineId, feel }): Promise<{ ok: true } | { ok: false; error: string }>`; `CustomerOrderView.lines[i]` gains `id: string`, `wl: boolean`, `feel: FitFeel | null`; `CustomerOrderView.canReportFit: boolean` (status poslana/isporucena); `fitFeedback = { orders, answers, tooSmall, tooLarge }`; `getFitReports(db, lineIds): Map<string, FitFeel>` for admin.

- [ ] Step 1: tests — report saved and changed (upsert); refused for status `nova`, a line of another order, a belt line, a bad token; aggregation: report „usko“ → tooSmall 1, answers 1; exchange „preveliko“ + report „usko“ on the same line → tooLarge 1, tooSmall 0; cancelled order not counted.
- [ ] Step 2: `npm run db:generate`, `npm run db:migrate`; run tests → fail; implement; pass (`npx vitest run src/server`).

### Task 9: Feedback UI, e-mail, admin, privacy

**Files:** Create `src/app/(shop)/narudzba/status/[token]/actions.ts`; Modify the status page, `src/server/orders/notify.ts` (shipped text), `src/app/admin/(panel)/narudzbe/[id]/page.tsx` + `src/server/admin/orders.ts` (reports per line), `src/app/(shop)/privatnost/page.tsx`.

- [ ] Step 1: action `reportFit(formData)` (zod: token 64 hex, lineId uuid, feel enum) → `saveFitReport` → `revalidateTag(CATALOG_TAG)` pattern used by admin actions + `revalidatePath` of the status page.
- [ ] Step 2: status page section „Kako Vam stoji?“ per spec §5.7; shipped e-mail line „Kad paket stigne, na istoj stranici nam možete javiti kako Vam stoji veličina.“; admin line „Kupac javlja: usko“.
- [ ] Step 3: `npm run typecheck`, `npx vitest run src/server/orders`.

### Task 10: End-to-end, docs, verification

**Files:** `tests/e2e/shop.spec.ts`, `DESIGN.md` (Verdict, Measure Guide, Size Section → Size Advisor).

- [ ] Step 1: update fit e2e tests to the step flow (broj → result, measurements → „Vrlo sigurno“, height/weight → „Okvirno“, model without measurements, out-of-range field message, reset empties fields).
- [ ] Step 2: `npm run typecheck && npm test && npm run test:e2e` → all green.
- [ ] Step 3: phone + desktop screenshots of sheet steps, result, /mjera, status page; fix what looks wrong.
