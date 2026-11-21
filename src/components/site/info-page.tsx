import Link from "next/link";
import { isShopInfoComplete, type Settings } from "@/lib/settings/schema";
import { ScrollCurrentIntoView } from "./scroll-current";

/** Help and policy pages, in the order they appear in the side nav and the footer. */
export const HELP_PAGES = [
  { href: "/kako-mjerimo", label: "Kako mjerimo" },
  { href: "/dostava-i-placanje", label: "Dostava i plaćanje" },
  { href: "/zamjena-i-povrat", label: "Zamjena i povrat" },
  { href: "/cesta-pitanja", label: "Česta pitanja" },
  { href: "/kontakt", label: "Kontakt" },
  { href: "/uslovi-kupovine", label: "Uslovi kupovine" },
  { href: "/privatnost", label: "Privatnost" },
] as const;

export type HelpHref = (typeof HELP_PAGES)[number]["href"];

/**
 * Shared frame for help and policy pages: title and lead on one hairline,
 * a side list of the other pages, and a prose column capped for reading.
 */
export function InfoPage({
  current,
  title,
  lead,
  notice,
  children,
}: {
  current: HelpHref;
  title: string;
  lead?: React.ReactNode;
  /** A visible note above the content, e.g. that a text is a draft or uses demo values. */
  notice?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-10 md:px-8 md:pt-14">
      <div className="seam grid gap-6 border-b border-ink pb-8 md:grid-cols-12">
        <h1 className="display t-page md:col-span-6">{title}</h1>
        {lead && <p className="max-w-[56ch] text-[0.9375rem] text-ink-2 md:col-span-5 md:col-start-8 md:self-end">{lead}</p>}
      </div>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-10 md:mt-12 lg:grid-cols-12 lg:gap-12">
        <nav aria-label="Stranice pomoći" className="min-w-0 lg:col-span-3">
          <ScrollCurrentIntoView className="no-scrollbar -mx-4 flex gap-6 overflow-x-auto border-b border-rule px-4 lg:sticky lg:top-28 lg:mx-0 lg:grid lg:gap-0 lg:overflow-visible lg:border-0 lg:px-0">
            {HELP_PAGES.map((p) => {
              const on = p.href === current;
              return (
                <li key={p.href} className="shrink-0">
                  <Link
                    href={p.href}
                    aria-current={on ? "page" : undefined}
                    className={`block py-3 text-[0.9375rem] whitespace-nowrap transition-colors lg:border-b lg:border-rule lg:py-3.5 ${
                      on ? "border-b-2 border-ink text-ink lg:border-b lg:border-rule lg:font-medium" : "text-ink-3 hover:text-ink"
                    }`}
                  >
                    {on && <span aria-hidden="true" className="mr-2.5 hidden size-1.5 translate-y-[-2px] bg-red align-middle lg:inline-block" />}
                    {p.label}
                  </Link>
                </li>
              );
            })}
            <li className="shrink-0 lg:pt-6">
              <Link href="/mjera" className="label link inline-block py-3 whitespace-nowrap">
                Vodič za veličine
              </Link>
            </li>
          </ScrollCurrentIntoView>
        </nav>

        <div className="min-w-0 max-w-[44rem] lg:col-span-8 lg:col-start-5">
          {notice && <p className="mb-10 border border-rule bg-stone px-4 py-3 text-[0.875rem] text-ink-2">{notice}</p>}
          <div className="grid gap-12">{children}</div>
        </div>
      </div>
    </div>
  );
}

/** One titled block of an info page. */
export function InfoSection({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-4">
      <h2 id={id} className="text-[1.375rem] leading-tight font-medium tracking-[-0.02em]">
        {title}
      </h2>
      <div className="grid gap-4 text-[1rem] leading-relaxed text-ink-2 [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-[0.3em] [&_strong]:font-medium [&_strong]:text-ink">
        {children}
      </div>
    </section>
  );
}

/** Notice used while shop identity values are still placeholders. */
export function demoDataNotice(s: Pick<Settings, "shopInfo">): string | null {
  return isShopInfoComplete(s) ? null : "Demo podaci: kontakt i podaci o firmi su privremeni i moraju se zamijeniti stvarnim prije lansiranja.";
}

/** Notice for policy texts that need legal review. */
export const DRAFT_NOTICE = "Nacrt teksta. Prije lansiranja ga mora pregledati pravnik i uskladiti sa stvarnim uslovima poslovanja.";
