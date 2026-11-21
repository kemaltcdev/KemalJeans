import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-[1600px] px-4 py-24 md:px-8 md:py-36">
      <h1 className="display t-page">Stranica nije pronađena</h1>
      <p className="mt-5 max-w-[48ch] text-ink-2">Stranica ne postoji ili je model uklonjen iz ponude.</p>
      <div className="mt-10 flex flex-wrap gap-3">
        <Link href="/katalog?kategorija=farmerke" className="btn btn-ink">
          Pogledajte farmerke
        </Link>
        <Link href="/" className="btn btn-line">
          Početna stranica
        </Link>
      </div>
    </div>
  );
}
