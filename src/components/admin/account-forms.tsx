"use client";

import { useState, useTransition } from "react";
import { changePasswordAction, signOutEverywhereAction, signOutOthersAction } from "@/app/admin/(panel)/admin-actions";

const input = "min-h-11 w-full border border-line bg-paper px-3 text-[0.9375rem] outline-none focus:border-ink";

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
        <p role={msg.ok ? "status" : "alert"} className={`text-[0.875rem] ${msg.ok ? "text-ok" : "text-red"}`}>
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
