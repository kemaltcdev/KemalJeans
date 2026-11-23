"use client";

/** A failed admin page: nothing was half-saved by the render itself; offer a retry. */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="px-4 py-10 md:px-8">
      <h1 className="text-[1.5rem] font-medium">Stranica se nije učitala</h1>
      <p className="mt-3 max-w-[60ch] text-[0.9375rem] text-ink-2">
        Greška je zabilježena i vidi se na Pregledu. Ako ste upravo nešto spremali, provjerite je li sačuvano prije nego što pokušate ponovo.
      </p>
      {error.digest && <p className="num mt-2 text-[0.8125rem] text-ink-3">Oznaka greške: {error.digest}</p>}
      <button type="button" onClick={() => reset()} className="btn btn-ink mt-6">
        Pokušaj ponovo
      </button>
    </div>
  );
}
