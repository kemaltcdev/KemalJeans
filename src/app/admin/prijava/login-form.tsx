"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { loginAction, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, { error: null, email: "" });
  // Kept in state: a form action resets its fields, and the code step needs the password again.
  const [password, setPassword] = useState("");
  const codeRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (state.needCode) codeRef.current?.focus();
  }, [state]);
  return (
    <form action={action} className="grid gap-6" noValidate>
      {state.error && (
        <p role="alert" className="flex items-center gap-2 border border-red/40 bg-stone px-4 py-3 text-meta">
          <span aria-hidden="true" className="block size-1.5 shrink-0 bg-red" />
          {state.error}
        </p>
      )}
      <div className="field">
        <label htmlFor="email" className="label text-ink-3">
          E-mail
        </label>
        <input id="email" name="email" type="email" autoComplete="username" required defaultValue={state.email} className="field-input" />
      </div>
      <div className="field">
        <label htmlFor="password" className="label text-ink-3">
          Lozinka
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="field-input"
        />
      </div>
      {state.needCode && (
        <div className="field">
          <label htmlFor="code" className="label text-ink-3">
            Kod iz aplikacije
          </label>
          <input
            ref={codeRef}
            id="code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]*"
            maxLength={7}
            required
            className="field-input num tracking-[0.3em]"
          />
          <p className="mt-2 text-meta-sm text-ink-3">Šest cifara iz aplikacije za provjeru (Google ili Microsoft Authenticator). Kod se mijenja svakih 30 sekundi.</p>
        </div>
      )}
      <button type="submit" disabled={pending} className="btn btn-ink mt-2 w-full">
        {pending ? "Prijava…" : state.needCode ? "Potvrdi kod" : "Prijava"}
      </button>
    </form>
  );
}
