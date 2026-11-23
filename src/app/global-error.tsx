"use client";

import "./globals.css";

/**
 * Last resort when even the root layout fails. Replaces the whole document, so it carries
 * its own <html>; plain links instead of client navigation, since the app shell is broken.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="bs">
      <body className="min-h-dvh bg-paper text-ink">
        <main className="mx-auto grid max-w-[1600px] gap-6 px-4 py-24 md:px-8 md:py-32">
          <p className="label">KEMAL JEANS</p>
          <h1 className="display t-page max-w-[16ch]">Stranica se nije učitala.</h1>
          <p className="max-w-[52ch] text-ink-2">Došlo je do greške na našoj strani i već smo obaviješteni. Korpa je sačuvana. Pokušajte ponovo za trenutak.</p>
          <div className="mt-2 flex flex-wrap gap-3">
            <button type="button" onClick={() => reset()} className="btn btn-ink">
              Pokušaj ponovo
            </button>
            <a href="/" className="btn btn-line">
              Početna stranica
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
