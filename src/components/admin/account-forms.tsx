"use client";

import { useState, useTransition } from "react";
import {
  changePasswordAction,
  disableTwoFactorAction,
  enableTwoFactorAction,
  signOutEverywhereAction,
  signOutOthersAction,
  startTwoFactorAction,
} from "@/app/admin/(panel)/admin-actions";

const input = "min-h-11 w-full border border-line bg-paper px-3 text-body-sm outline-none focus:border-ink";

export function PasswordForm() {
  const [v, setV] = useState({ current: "", next: "", repeat: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const field = (k: keyof typeof v, label: string, auto: string) => (
    <div className="grid gap-1.5">
      <label htmlFor={`pw-${k}`} className="label text-ink-3">
        {label}
      </label>
      <input id={`pw-${k}`} type="password" autoComplete={auto} className={input} value={v[k]} onChange={(e) => (setMsg(null), setV({ ...v, [k]: e.target.value }))} />
    </div>
  );
  return (
    <form
      className="grid max-w-md gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await changePasswordAction(v);
          if (r.ok) {
            setV({ current: "", next: "", repeat: "" });
            setMsg({ ok: true, text: "Lozinka je promijenjena. Ostali uređaji su odjavljeni." });
          } else setMsg({ ok: false, text: r.error });
        });
      }}
    >
      {field("current", "Trenutna lozinka", "current-password")}
      {field("next", "Nova lozinka (najmanje 12 znakova)", "new-password")}
      {field("repeat", "Ponovite novu lozinku", "new-password")}
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`text-meta ${msg.ok ? "text-ok" : "text-red"}`}>
          {msg.text}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn btn-ink justify-self-start">
        Promijeni lozinku
      </button>
    </form>
  );
}

export function SessionButtons({ others }: { others: number }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap gap-3">
      <button type="button" disabled={pending || others === 0} className="btn btn-line" onClick={() => start(() => signOutOthersAction())}>
        Odjavi ostale uređaje
      </button>
      <button type="button" disabled={pending} className="btn btn-line" onClick={() => start(() => signOutEverywhereAction())}>
        Odjavi se svuda
      </button>
    </div>
  );
}

const codeInput = `${input} num tracking-[0.3em]`;

/**
 * Two-step login: after the password, a six-digit code from an authenticator app on the
 * owner's phone. Even a leaked password then opens nothing.
 */
export function TwoFactor({ enabled }: { enabled: boolean }) {
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [v, setV] = useState({ password: "", code: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => (setMsg(null), setV({ ...v, [k]: e.target.value }));
  const fields = (
    <>
      <div className="grid gap-1.5">
        <label htmlFor="tf-code" className="label text-ink-3">
          Kod iz aplikacije
        </label>
        <input id="tf-code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} className={codeInput} value={v.code} onChange={set("code")} />
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="tf-pw" className="label text-ink-3">
          Lozinka
        </label>
        <input id="tf-pw" type="password" autoComplete="current-password" className={input} value={v.password} onChange={set("password")} />
      </div>
    </>
  );
  const note = msg && (
    <p role={msg.ok ? "status" : "alert"} className={`text-meta ${msg.ok ? "text-ok" : "text-red"}`}>
      {msg.text}
    </p>
  );

  if (enabled) {
    return (
      <form
        className="grid max-w-md gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await disableTwoFactorAction(v);
            setV({ password: "", code: "" });
            setMsg(r.ok ? { ok: true, text: "Dvostruka provjera je isključena." } : { ok: false, text: r.error });
          });
        }}
      >
        <p className="flex items-center gap-2 text-body-sm">
          <span aria-hidden="true" className="block size-1.5 bg-ok" />
          Uključena. Pri prijavi se traži i kod iz aplikacije na telefonu.
        </p>
        <details className="text-meta text-ink-2">
          <summary className="cursor-pointer">Isključi dvostruku provjeru</summary>
          <div className="mt-4 grid gap-4">
            {fields}
            <button type="submit" disabled={pending} className="btn btn-line justify-self-start">
              Isključi
            </button>
          </div>
        </details>
        {note}
      </form>
    );
  }

  if (!setup) {
    return (
      <div className="grid max-w-md gap-4">
        <p className="text-body-sm text-ink-2">
          Pri prijavi se, uz lozinku, traži i kod iz aplikacije na Vašem telefonu. Ako neko sazna lozinku, bez telefona ne može ući.
        </p>
        <button type="button" disabled={pending} className="btn btn-ink justify-self-start" onClick={() => start(async () => setSetup(await startTwoFactorAction()))}>
          Uključi dvostruku provjeru
        </button>
        {note}
      </div>
    );
  }

  return (
    <form
      className="grid max-w-md gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await enableTwoFactorAction({ ...v, secret: setup.secret });
          if (r.ok) {
            setSetup(null);
            setV({ password: "", code: "" });
            setMsg({ ok: true, text: "Dvostruka provjera je uključena. Ostali uređaji su odjavljeni." });
          } else setMsg({ ok: false, text: r.error });
        });
      }}
    >
      <ol className="grid gap-2 text-body-sm text-ink-2">
        <li>1. Na telefonu instalirajte Google Authenticator ili Microsoft Authenticator.</li>
        <li>2. U aplikaciji dodajte račun i skenirajte ovaj kod.</li>
        <li>3. Upišite šest cifara koje aplikacija pokaže, pa lozinku.</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL generated on the server */}
      <img src={setup.qr} alt="QR kod za aplikaciju za provjeru" width={220} height={220} className="border border-line" />
      <p className="text-meta-sm text-ink-3">
        Ne možete skenirati? Upišite ključ ručno:{" "}
        <span className="num break-all text-ink select-all">{setup.secret.replace(/(.{4})/g, "$1 ").trim()}</span>
      </p>
      {fields}
      {note}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className="btn btn-ink">
          Potvrdi i uključi
        </button>
        <button type="button" disabled={pending} className="btn btn-line" onClick={() => (setSetup(null), setMsg(null))}>
          Odustani
        </button>
      </div>
    </form>
  );
}
