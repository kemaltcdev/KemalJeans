"use client";

import Link from "next/link";

/** Shown when a page fails to render; offers a retry and a way back into the shop. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto grid max-w-[1600px] gap-6 px-4 py-24 md:px-8 md:py-32">
      <h1 className="display t-page max-w-[16ch]">Stranica se nije učitala.</h1>
      <p className="max-w-[52ch] text-ink-2">
        Došlo je do greške na našoj strani. Korpa i Vaše mjere su sačuvani. Pokušajte ponovo ili se vratite u katalog.
      </p>
      <div className="mt-2 flex flex-wrap gap-3">
        <button type="button" onClick={() => reset()} className="btn btn-ink">
          Pokušaj ponovo
        </button>
        <Link href="/katalog?kategorija=farmerke" className="btn btn-line">
          Katalog
        </Link>
      </div>
    </div>
  );
}
