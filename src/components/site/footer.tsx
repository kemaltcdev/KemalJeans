import Link from "next/link";
import { Wordmark } from "./header";
import { getSettings } from "@/server/settings";
import { getCatalog } from "@/lib/catalog/repository";
import { isShopInfoComplete } from "@/lib/settings/schema";

const COLS = [
  {
    title: "Kupovina",
    links: [
      { href: "/farmerke", label: "Farmerke" },
      { href: "/pantalone", label: "Pantalone" },
      { href: "/kaisevi", label: "Kaiševi" },
      { href: "/katalog", label: "Svi artikli" },
      { href: "/sacuvano", label: "Sačuvano" },
    ],
  },
  {
    title: "Pomoć",
    links: [
      { href: "/mjera", label: "Vodič za veličine" },
      { href: "/kako-mjerimo", label: "Kako mjerimo" },
      { href: "/dostava-i-placanje", label: "Dostava i plaćanje" },
      { href: "/zamjena-i-povrat", label: "Zamjena i povrat" },
      { href: "/cesta-pitanja", label: "Česta pitanja" },
      { href: "/kontakt", label: "Kontakt" },
    ],
  },
] as const;

export async function Footer() {
  const [settings, { products }] = await Promise.all([getSettings(), getCatalog()]);
  // The demo note disappears by itself once no demo photos are left in the catalog.
  const demo = products.some((p) => p.images.some((i) => i.demo));
  const info = settings.shopInfo;
  return (
    <footer className="on-dark selvedge-edge mt-32 bg-ink text-paper">
      <div className="mx-auto grid max-w-[1600px] gap-12 px-4 pt-16 pb-12 md:grid-cols-12 md:px-8">
        <div className="md:col-span-12 lg:col-span-5">
          <Wordmark tone="dark" className="h-14 lg:h-20" />
          <p className="mt-6 max-w-[40ch] text-[0.875rem] leading-relaxed text-paper/70">
            Brendovi u ponudi: Halden, Moro Denim, Ostra 1971, Lenz, Kestrel, Vardo i Remenar.
          </p>
        </div>
        {COLS.map((c) => (
          <nav key={c.title} aria-label={c.title} className="md:col-span-4 lg:col-span-2">
            <p className="label text-paper/55">{c.title}</p>
            <ul className="mt-4 grid gap-0.5 text-[0.875rem]">
              {c.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="inline-block py-1.5 transition-opacity hover:opacity-60">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
        <div className="md:col-span-4 lg:col-span-3">
          <p className="label text-paper/55">Dostava i plaćanje</p>
          <ul className="mt-5 grid gap-3 text-[0.875rem] text-paper/80">
            <li>Plaćanje pouzećem, gotovinom kuriru</li>
            <li>Dostava kurirskom službom širom Bosne i Hercegovine</li>
            {settings.exchange && (
              <li>
                {settings.exchange.short}. {settings.exchange.condition}
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="border-t border-paper/15">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-3 px-4 py-6 text-[0.75rem] text-paper/55 md:flex-row md:items-center md:justify-between md:px-8">
          <p>
            {demo
              ? "Demo katalog: brendovi i proizvodi su izmišljeni, fotografije su sa Unsplasha."
              : isShopInfoComplete(settings)
                ? `${info.legalName} · JIB ${info.idNumber} · ${info.address}`
                : "KEMAL JEANS"}
          </p>
          <ul className="flex gap-6">
            <li>
              <Link href="/uslovi-kupovine" className="inline-block py-1.5 transition-opacity hover:opacity-60">
                Uslovi kupovine
              </Link>
            </li>
            <li>
              <Link href="/privatnost" className="inline-block py-1.5 transition-opacity hover:opacity-60">
                Privatnost
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
