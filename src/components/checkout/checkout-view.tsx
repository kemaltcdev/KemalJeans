"use client";

import Link from "next/link";
import { trackGoal } from "@/lib/shop/analytics";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import type { Brand, Product } from "@/lib/catalog/schema";
import { CheckoutSchema, fieldErrors, type CheckoutField, type CheckoutInput } from "@/lib/checkout/schema";
import { useSettings } from "@/components/site/settings-context";
import { formatKM, sizeLabel } from "@/lib/format";
import { postalWarning } from "@/lib/checkout/postal";
import { useCart } from "@/lib/store/cart";
import { useHydrated } from "@/components/site/hydrate";
import { lineIssue } from "@/components/cart/cart-view";
import { orderQtyIssue } from "@/lib/checkout/limits";
import { IconBack, IconCash } from "@/components/icons";
import { placeOrderAction, type PlaceOrderResult } from "@/app/(shop)/narudzba/actions";

const LABELS: Record<CheckoutField, string> = {
  name: "Ime i prezime",
  phone: "Broj telefona",
  email: "E-mail adresa",
  address: "Ulica i broj",
  city: "Grad",
  postal: "Poštanski broj",
  note: "Napomena za kurira",
};
const ORDER: CheckoutField[] = ["name", "phone", "email", "address", "city", "postal", "note"];

export function CheckoutView({ products, brands }: { products: Product[]; brands: Brand[] }) {
  const hydrated = useHydrated();
  const settings = useSettings();
  const router = useRouter();
  const { lines, placeOrder } = useCart();
  const [values, setValues] = useState<CheckoutInput>({
    name: "",
    phone: "",
    email: "",
    address: "",
    city: "",
    postal: "",
    note: "",
  });
  const [touched, setTouched] = useState<Partial<Record<CheckoutField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);
  const [serverMsg, setServerMsg] = useState<{ text: string; toCart: boolean } | null>(null);
  // The server reported a delivery price newer than this page (the owner changed it meanwhile).
  const [shippingOverride, setShippingOverride] = useState<number | null>(null);
  // One key per checkout visit: a double submit or a retry after a network error never creates a second order.
  // Created on the first submit (not during render) and reused for retries.
  const idempotencyKey = useRef<string | null>(null);
  const applyPrices = useCart((s) => s.applyPrices);
  const summaryRef = useRef<HTMLDivElement>(null);
  const serverRef = useRef<HTMLDivElement>(null);

  if (!hydrated) return <div className="mx-auto min-h-[70vh] max-w-[1600px]" aria-busy="true" />;

  const rows = lines.map((l) => ({ l, p: products.find((p) => p.id === l.productId) }));
  const subtotal = rows.reduce((n, { l }) => n + l.unitPrice * l.qty, 0);
  const shipping = shippingOverride ?? settings.shippingKM;
  const total = subtotal + shipping;
  const orderIssue = orderQtyIssue(lines);
  const cartBlocked = rows.some(({ l, p }) => lineIssue(l, p)) || Boolean(orderIssue);
  const postalHint = postalWarning(values.city, values.postal);

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-[1600px] px-4 pt-14 md:px-8">
        <h1 className="display t-page">Narudžba</h1>
        <p className="mt-5 text-ink-2">Korpa je prazna.</p>
        <Link href="/farmerke" className="btn btn-ink mt-8">
          Pogledajte farmerke
        </Link>
      </div>
    );
  }

  const errors = fieldErrors(values);
  const shown = (k: CheckoutField) => (submitted || touched[k] ? errors[k] : undefined);
  const set = (k: CheckoutField, v: string | boolean) => setValues((s) => ({ ...s, [k]: v }));
  const blur = (k: CheckoutField) => setTouched((t) => ({ ...t, [k]: true }));
  const errorList = ORDER.filter((k) => errors[k]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitted(true);
    const parsed = CheckoutSchema.safeParse(values);
    if (!parsed.success || cartBlocked) {
      requestAnimationFrame(() => summaryRef.current?.focus());
      return;
    }
    setSending(true);
    setServerMsg(null);
    const show = (text: string, toCart = false) => {
      setServerMsg({ text, toCart });
      setSending(false);
      requestAnimationFrame(() => serverRef.current?.focus());
    };
    let result: PlaceOrderResult;
    try {
      result = await placeOrderAction({
        idempotencyKey: (idempotencyKey.current ??= crypto.randomUUID()),
        customer: values,
        lines: lines.map((l) => ({ lineId: l.id, productId: l.productId, colorId: l.colorId, size: l.size, length: l.length, qty: l.qty, unitPrice: l.unitPrice })),
        shippingKM: shipping,
        trap: String(new FormData(e.currentTarget).get("website") ?? ""),
      });
    } catch {
      show("Narudžba nije poslana zbog greške u vezi. Provjerite internet i pokušajte ponovo; narudžba neće biti poslana dvaput.");
      return;
    }
    if (result.ok) {
      trackGoal("Narudžba", { iznos: result.order.total });
      placeOrder(result.order);
      router.push("/narudzba/potvrda");
      return;
    }
    if (result.reason === "shipping") {
      setShippingOverride(result.shippingKM);
      show(`Cijena dostave se u međuvremenu promijenila na ${formatKM(result.shippingKM)}. Provjerite iznos i potvrdite ponovo.`);
    } else if (result.reason === "price") {
      applyPrices(result.changes.map((c) => ({ id: c.lineId, unitPrice: c.unitPrice })));
      show("Cijena se u međuvremenu promijenila. Provjerite iznos i potvrdite ponovo.");
    } else if (result.reason === "stock") {
      router.refresh();
      show("Neki artikli više nisu dostupni u traženoj količini.", true);
    } else if (result.reason === "limit") {
      show(`Sa ovog broja ili uređaja već imamo nekoliko narudžbi koje čekaju potvrdu. Nazovite nas na ${settings.shopInfo.phone} i primit ćemo narudžbu telefonom.`);
    } else if (result.reason === "blocked") {
      show(`Narudžbu s ovim brojem telefona ne možemo primiti preko interneta. Nazovite nas na ${settings.shopInfo.phone}.`);
    } else if (result.reason === "quantity") {
      show(`Preko interneta primamo najviše ${result.perLine} kom. istog artikla i ${result.perOrder} kom. ukupno. Smanjite količinu u korpi ili nas nazovite na ${settings.shopInfo.phone}.`, true);
    } else if (result.reason === "invalid") {
      setSending(false);
      requestAnimationFrame(() => summaryRef.current?.focus());
    } else {
      show("Korpa je prazna ili neispravna. Otvorite korpu i pokušajte ponovo.", true);
    }
  }

  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-6 md:px-8 md:pt-10">
      <Link href="/korpa" className="label inline-flex min-h-10 items-center gap-2 text-ink-3 hover:text-ink">
        <IconBack size={16} /> Korpa
      </Link>
      <h1 className="seam display t-page mt-4 border-b border-ink pb-6">Narudžba</h1>
      {/* phones: the summary comes after the whole form, so the amount is named up front */}
      {hydrated && rows.length > 0 && (
        <p className="num mt-4 flex items-baseline justify-between gap-4 text-meta lg:hidden">
          <span className="text-ink-2">
            Ukupno za plaćanje, s dostavom: <span className="font-medium text-ink">{formatKM(total)}</span>
          </span>
          <a href="#nar-sazetak" className="link shrink-0 text-meta-sm">
            Pregled
          </a>
        </p>
      )}

      <form noValidate onSubmit={submit} className="mt-10 grid gap-12 lg:grid-cols-12 lg:gap-16">
        {/* Bots fill every field; people never see this one. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label>
            Web stranica
            <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
          </label>
        </div>
        <div className="lg:col-span-7">
          {serverMsg && (
            <div ref={serverRef} tabIndex={-1} role="alert" className="mb-10 border border-red/40 bg-stone p-5 text-body-sm outline-none">
              <p className="flex items-center gap-2">
                <span aria-hidden="true" className="block size-1.5 shrink-0 bg-red" />
                {serverMsg.text}
              </p>
              {serverMsg.toCart && (
                <Link href="/korpa" className="link mt-3 inline-block text-meta-sm">
                  Otvorite korpu i izmijenite artikle
                </Link>
              )}
            </div>
          )}
          {submitted && (errorList.length > 0 || cartBlocked) && (
            <div ref={summaryRef} tabIndex={-1} role="alert" className="mb-10 border border-red/40 bg-stone p-5 outline-none">
              <p className="flex items-center gap-2 text-body-sm">
                <span aria-hidden="true" className="block size-1.5 bg-red" />
                {errorList.length === 1 ? "Jedno polje treba ispraviti" : errorList.length > 1 ? `Polja koja treba ispraviti: ${errorList.length}` : "Korpa zahtijeva izmjenu"}
              </p>
              <ul className="mt-3 grid gap-1.5 text-meta-sm text-ink-2">
                {errorList.map((k) => (
                  <li key={k}>
                    <a href={`#f-${k}`} className="link">
                      {LABELS[k]}: {errors[k]}
                    </a>
                  </li>
                ))}
                {cartBlocked && (
                  <li>
                    <Link href="/korpa" className="link">
                      {orderIssue ?? "U korpi je artikal koji više nije dostupan u izabranoj količini."}
                    </Link>
                  </li>
                )}
              </ul>
            </div>
          )}

          <fieldset className="min-w-0">
            <legend className="label mb-6">Kontakt</legend>
            <div className="grid gap-7 md:grid-cols-2">
              <Field k="name" label={LABELS.name} value={values.name} error={shown("name")} onChange={set} onBlur={blur} autoComplete="name" />
              <Field k="phone" label={LABELS.phone} value={values.phone} error={shown("phone")} onChange={set} onBlur={blur} autoComplete="tel" inputMode="tel" help="Npr. 061 234 567. Kurir Vas zove prije dostave." />
              <Field k="email" label={LABELS.email} optional value={values.email ?? ""} error={shown("email")} onChange={set} onBlur={blur} autoComplete="email" inputMode="email" help="Za potvrdu narudžbe." />
            </div>
          </fieldset>

          <fieldset className="mt-14 min-w-0">
            <legend className="label mb-6">Adresa za dostavu</legend>
            <div className="grid gap-7 md:grid-cols-2">
              <div className="md:col-span-2">
                <Field k="address" label={LABELS.address} value={values.address} error={shown("address")} onChange={set} onBlur={blur} autoComplete="street-address" />
              </div>
              <Field k="city" label={LABELS.city} value={values.city} error={shown("city")} onChange={set} onBlur={blur} autoComplete="address-level2" />
              <Field k="postal" label={LABELS.postal} value={values.postal} error={shown("postal")} onChange={set} onBlur={blur} autoComplete="postal-code" inputMode="numeric" help="Npr. 71000." />
              {/* a hint, never a block: small places have their own codes */}
              {postalHint && !shown("postal") && !shown("city") && (
                <p role="status" className="flex items-start gap-2 text-meta-sm text-ink-2 md:col-span-2">
                  <span aria-hidden="true" className="mt-1.5 block size-1.5 shrink-0 bg-red" />
                  {postalHint}
                </p>
              )}
              <div className="md:col-span-2">
                <Field k="note" label={LABELS.note} optional value={values.note ?? ""} error={shown("note")} onChange={set} onBlur={blur} textarea />
              </div>
            </div>
          </fieldset>

          <fieldset className="mt-14 min-w-0">
            <legend className="label mb-6">Način plaćanja</legend>
            <div className="flex gap-4 border border-ink p-5">
              <IconCash className="mt-0.5 shrink-0" size={20} />
              <div>
                <p className="text-body-sm">Plaćanje pouzećem</p>
                <p className="mt-1 text-meta-sm text-ink-2">Iznos od {formatKM(total)} plaćate gotovinom kuriru prilikom preuzimanja paketa.</p>
              </div>
            </div>
          </fieldset>
        </div>

        <aside className="lg:col-span-5" aria-labelledby="nar-sazetak">
          <div className="bg-stone p-6 lg:sticky lg:top-28 md:p-8">
            <h2 id="nar-sazetak" className="label">
              Pregled narudžbe
            </h2>
            <ul className="mt-6 grid gap-4">
              {rows.map(({ l, p }) =>
                p ? (
                  <li key={l.id} className="num flex items-baseline justify-between gap-4 text-meta">
                    <span className="min-w-0">
                      <span>
                        {brands.find((b) => b.id === p.brandId)?.name} {p.name}
                      </span>
                      <span className="block text-caption text-ink-3">
                        {sizeLabel(l.size, l.length, p.sizeSystem)} · {p.colors.find((c) => c.id === l.colorId)?.name} · {l.qty} kom.
                      </span>
                    </span>
                    <span className="shrink-0">{formatKM(l.unitPrice * l.qty)}</span>
                  </li>
                ) : null,
              )}
            </ul>
            <dl className="num mt-6 grid gap-3 border-t border-ink/15 pt-5 text-meta">
              <div className="flex justify-between">
                <dt className="text-ink-2">Međuzbir</dt>
                <dd>{formatKM(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-2">Dostava kurirom</dt>
                <dd>{formatKM(shipping)}</dd>
              </div>
              <div className="mt-2 flex items-baseline justify-between border-t border-ink/15 pt-4">
                <dt>Ukupno za plaćanje</dt>
                <dd className="text-[1.25rem]">{formatKM(total)}</dd>
              </div>
            </dl>
            {settings.exchange && (
              <p className="mt-5 text-meta-sm leading-relaxed text-ink-2">
                {settings.exchange.short}. {settings.exchange.condition}
              </p>
            )}
            <button type="submit" disabled={sending} className="btn btn-red mt-6 w-full disabled:bg-ink/70">
              {sending ? "Narudžba se šalje…" : "Potvrdi narudžbu"}
            </button>
            <p className="mt-4 text-caption leading-relaxed text-ink-3">
              Potvrdom narudžbe prihvatate{" "}
              <Link href="/uslovi-kupovine" className="underline underline-offset-[0.3em] hover:text-ink">
                Uslove kupovine
              </Link>{" "}
              i{" "}
              <Link href="/privatnost" className="underline underline-offset-[0.3em] hover:text-ink">
                Privatnost
              </Link>
              . Plaćate kuriru pri preuzimanju.
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}

function Field({
  k,
  label,
  value,
  error,
  onChange,
  onBlur,
  help,
  textarea = false,
  optional = false,
  ...rest
}: {
  k: CheckoutField;
  label: string;
  value: string;
  error?: string;
  onChange: (k: CheckoutField, v: string) => void;
  onBlur: (k: CheckoutField) => void;
  help?: string;
  textarea?: boolean;
  autoComplete?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  optional?: boolean;
}) {
  const id = useId();
  const describedBy = [help && `${id}-h`, error && `${id}-e`].filter(Boolean).join(" ") || undefined;
  const common = {
    id: `f-${k}`,
    name: k,
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(k, e.target.value),
    onBlur: () => onBlur(k),
    "aria-invalid": Boolean(error),
    "aria-describedby": describedBy,
    className: "field-input",
    ...rest,
  };
  return (
    <div className="field content-start">
      <label htmlFor={`f-${k}`} className="label text-ink-2">
        {label}
        {optional && <span className="ml-1.5 text-ink-3 normal-case tracking-normal">(neobavezno)</span>}
      </label>
      {textarea ? <textarea rows={2} {...(common as React.TextareaHTMLAttributes<HTMLTextAreaElement>)} /> : <input type="text" {...common} />}
      {help && !error && (
        <p id={`${id}-h`} className="text-caption text-ink-3">
          {help}
        </p>
      )}
      {error && (
        <p id={`${id}-e`} className="text-meta-sm text-red">
          {error}
        </p>
      )}
    </div>
  );
}
