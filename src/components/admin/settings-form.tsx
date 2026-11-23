"use client";

import { useState, useTransition } from "react";
import { isShopInfoComplete, type Settings } from "@/lib/settings/schema";
import { saveSettingsAction } from "@/app/admin/(panel)/admin-actions";
import { HomePhotos } from "./home-photos";

const input = "min-h-11 w-full border border-line bg-paper px-3 text-[0.9375rem] outline-none focus:border-ink aria-[invalid=true]:border-red";

const SHOP: [keyof Settings["shopInfo"], string, string?][] = [
  ["legalName", "Naziv firme", "Kako piše u registraciji, npr. Kemal Jeans d.o.o."],
  ["address", "Adresa", "Ulica i broj, poštanski broj i grad"],
  ["idNumber", "JIB / ID broj"],
  ["phone", "Telefon za kupce"],
  ["email", "E-mail za kupce"],
  ["hours", "Radno vrijeme", "npr. Ponedjeljak–petak, 9–17 h"],
];

export function SettingsForm({ initial, products = [] }: { initial: Settings; products?: { id: string; label: string }[] }) {
  const [s, setS] = useState<Settings>(initial);
  const [shipping, setShipping] = useState(String(initial.shippingKM));
  const [days, setDays] = useState(String(initial.exchange?.days ?? 14));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const e = (k: string) => errors[k];
  const touch = () => setSaved(false);

  const Err = ({ k }: { k: string }) => (e(k) ? <p className="text-[0.8125rem] text-red">{e(k)}</p> : null);

  function submit() {
    const payload: Settings = {
      ...s,
      shippingKM: shipping.trim() === "" ? NaN : Number(shipping.replace(",", ".")),
      exchange: s.exchange ? { ...s.exchange, days: days.trim() === "" ? NaN : Number(days) } : null,
      notifyEmail: s.notifyEmail?.trim() ? s.notifyEmail.trim() : null,
      chatPhone: s.chatPhone?.trim() ? s.chatPhone.trim() : null,
    };
    start(async () => {
      const r = await saveSettingsAction(payload);
      if (r.ok) {
        setErrors({});
        setSaved(true);
      } else setErrors(r.errors);
    });
  }

  return (
    <form
      className="grid gap-10 pb-24"
      noValidate
      onSubmit={(ev) => {
        ev.preventDefault();
        submit();
      }}
    >
      <section className="grid gap-5 border-t border-ink pt-5">
        <h2 className="text-[1.125rem] font-medium">Dostava</h2>
        <div className="grid gap-5 md:grid-cols-3">
          <div className="grid gap-1.5">
            <label htmlFor="ship" className="label text-ink-3">
              Cijena dostave (KM)
            </label>
            <input id="ship" inputMode="decimal" className={`${input} num`} value={shipping} aria-invalid={!!e("shippingKM")} onChange={(ev) => (touch(), setShipping(ev.target.value))} />
            <Err k="shippingKM" />
          </div>
          <div className="grid gap-1.5 md:col-span-2">
            <label htmlFor="days" className="label text-ink-3">
              Rok dostave
            </label>
            <input id="days" className={input} value={s.deliveryDays} aria-invalid={!!e("deliveryDays")} onChange={(ev) => (touch(), setS({ ...s, deliveryDays: ev.target.value }))} />
            <Err k="deliveryDays" />
          </div>
        </div>
      </section>

      <section className="grid gap-5 border-t border-ink pt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-[1.125rem] font-medium">Zamjena veličine</h2>
          <label className="flex items-center gap-3 text-[0.9375rem]">
            <input
              type="checkbox"
              className="size-4 accent-ink"
              checked={s.exchange !== null}
              onChange={(ev) => {
                touch();
                setS({ ...s, exchange: ev.target.checked ? (initial.exchange ?? { days: 14, short: "Zamjena veličine u roku od 14 dana", condition: "Artikal mora biti nenošen i s originalnim etiketama." }) : null });
              }}
            />
            Nudimo zamjenu veličine
          </label>
        </div>
        {s.exchange ? (
          <div className="grid gap-5 md:grid-cols-[8rem_minmax(0,1fr)]">
            <div className="grid gap-1.5">
              <label htmlFor="exd" className="label text-ink-3">
                Rok (dana)
              </label>
              <input id="exd" inputMode="numeric" className={`${input} num`} value={days} onChange={(ev) => (touch(), setDays(ev.target.value))} />
              <Err k="exchange.days" />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="exs" className="label text-ink-3">
                Kratko (proizvod, korpa, footer)
              </label>
              <input id="exs" className={input} value={s.exchange.short} onChange={(ev) => (touch(), setS({ ...s, exchange: { ...s.exchange!, short: ev.target.value } }))} />
              <Err k="exchange.short" />
            </div>
            <div className="grid gap-1.5 md:col-span-2">
              <label htmlFor="exc" className="label text-ink-3">
                Uslov
              </label>
              <input id="exc" className={input} value={s.exchange.condition} onChange={(ev) => (touch(), setS({ ...s, exchange: { ...s.exchange!, condition: ev.target.value } }))} />
              <Err k="exchange.condition" />
            </div>
          </div>
        ) : (
          <p className="text-[0.875rem] text-ink-3">Shop tada nigdje ne spominje zamjenu veličine.</p>
        )}
      </section>

      <section className="grid gap-5 border-t border-ink pt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-[1.125rem] font-medium">Firma i kontakt</h2>
          {!isShopInfoComplete(s) && <p className="text-[0.8125rem] text-ink-3">Dok neko polje sadrži „(unijeti)“, stranice Kontakt i Uslovi prikazuju napomenu da su podaci privremeni.</p>}
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          {SHOP.map(([k, label, hint]) => (
            <div key={k} className="grid gap-1.5">
              <label htmlFor={`si-${k}`} className="label text-ink-3">
                {label}
              </label>
              <input id={`si-${k}`} className={input} value={s.shopInfo[k]} aria-invalid={!!e(`shopInfo.${k}`)} onChange={(ev) => (touch(), setS({ ...s, shopInfo: { ...s.shopInfo, [k]: ev.target.value } }))} />
              {e(`shopInfo.${k}`) ? <Err k={`shopInfo.${k}`} /> : hint && <p className="text-[0.75rem] text-ink-3">{hint}</p>}
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-5 border-t border-ink pt-5">
        <h2 className="text-[1.125rem] font-medium">Obavijest o novoj narudžbi</h2>
        <div className="grid max-w-xl gap-1.5">
          <label htmlFor="notify" className="label text-ink-3">
            E-mail za obavijesti
          </label>
          <input id="notify" type="email" className={input} value={s.notifyEmail ?? ""} aria-invalid={!!e("notifyEmail")} onChange={(ev) => (touch(), setS({ ...s, notifyEmail: ev.target.value }))} />
          {e("notifyEmail") ? <Err k="notifyEmail" /> : <p className="text-[0.75rem] text-ink-3">Prazno = bez e-maila. Za slanje je potreban i RESEND_API_KEY na serveru.</p>}
        </div>
      </section>

      <HomePhotos
        value={s.homePhotos}
        heroProductId={s.heroProductId}
        products={products}
        onChange={(homePhotos) => (touch(), setS({ ...s, homePhotos }))}
        onHeroProduct={(heroProductId) => (touch(), setS({ ...s, heroProductId }))}
        errorFor={e}
      />

      <section className="grid gap-5 border-t border-ink pt-5">
        <h2 className="text-[1.125rem] font-medium">Viber i WhatsApp</h2>
        <div className="grid max-w-xl gap-1.5">
          <label htmlFor="chat" className="label text-ink-3">
            Broj za poruke kupaca
          </label>
          <input id="chat" type="tel" inputMode="tel" className={input} value={s.chatPhone ?? ""} aria-invalid={!!e("chatPhone")} onChange={(ev) => (touch(), setS({ ...s, chatPhone: ev.target.value }))} />
          {e("chatPhone") ? (
            <Err k="chatPhone" />
          ) : (
            <p className="text-[0.75rem] text-ink-3">Na stranici proizvoda i u korpi pojavljuje se „Pitajte nas na Viberu / WhatsAppu". Prazno = dugmad se ne prikazuju.</p>
          )}
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/10 bg-paper/85 px-4 py-3 backdrop-blur-[18px] lg:left-60 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[0.875rem]" aria-live="polite">
            {pending ? "Čuvanje…" : Object.keys(errors).length ? <span className="text-red">Provjerite označena polja.</span> : saved ? <span className="text-ok">Sačuvano. Kupci vide nove podatke pri sljedećem otvaranju stranice.</span> : <span className="text-ink-3">Izmjene se primjenjuju kad sačuvate.</span>}
          </p>
          <button type="submit" disabled={pending} className="btn btn-ink">
            Sačuvaj podešavanja
          </button>
        </div>
      </div>
    </form>
  );
}
