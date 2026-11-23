"use client";

import { useId, useState, useTransition } from "react";
import { requestStockAlertAction } from "@/app/(shop)/proizvod/actions";
import { IconCheck } from "@/components/icons";

/**
 * "Obavijesti me kada bude dostupno" for one sold-out size: asks for an e-mail and stores
 * the request; one e-mail goes out when the size is back in stock.
 */
export function StockAlert({ productId, colorId, size, length, sizeText }: { productId: string; colorId: string; size: string; length: string | null; sizeText: string }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const id = useId();

  if (done)
    return (
      <p role="status" className="flex items-start gap-2 border border-ink p-4 text-[0.875rem]">
        <IconCheck size={16} className="mt-0.5 shrink-0" />
        <span>
          Javit ćemo Vam na {email} kada {sizeText} bude na stanju. Poruku šaljemo samo jednom.
        </span>
      </p>
    );

  if (!open)
    return (
      <button type="button" className="btn btn-line w-full" onClick={() => setOpen(true)}>
        Obavijesti me kada bude dostupno
      </button>
    );

  return (
    <form
      noValidate
      className="grid gap-3 border border-ink p-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await requestStockAlertAction({ productId, colorId, size, length, email }).catch(() => ({ ok: false as const, error: "Veza nije uspjela. Pokušajte ponovo." }));
          if (r.ok) setDone(true);
          else setError(r.error);
        });
      }}
    >
      <label htmlFor={`${id}-e`} className="label text-ink-2">
        E-mail za obavijest ({sizeText})
      </label>
      <input
        id={`${id}-e`}
        type="email"
        inputMode="email"
        autoComplete="email"
        autoFocus
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-x` : `${id}-h`}
        className="field-input"
      />
      {error ? (
        <p id={`${id}-x`} role="alert" className="text-[0.8125rem] text-red">
          {error}
        </p>
      ) : (
        <p id={`${id}-h`} className="text-[0.75rem] text-ink-3">
          Jedna poruka kada stigne, ništa drugo.
        </p>
      )}
      <button type="submit" disabled={pending} className="btn btn-ink w-full disabled:bg-ink/70">
        {pending ? "Šaljem…" : "Javite mi"}
      </button>
    </form>
  );
}
