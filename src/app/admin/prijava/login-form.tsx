"use client";

import { useActionState } from "react";
import { loginAction, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, { error: null, email: "" });
  return (
    <form action={action} className="grid gap-6" noValidate>
      {state.error && (
        <p role="alert" className="flex items-center gap-2 border border-red/40 bg-stone px-4 py-3 text-[0.875rem]">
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
        <input id="password" name="password" type="password" autoComplete="current-password" required className="field-input" />
      </div>
      <button type="submit" disabled={pending} className="btn btn-ink mt-2 w-full">
        {pending ? "Prijava…" : "Prijava"}
      </button>
    </form>
  );
}
