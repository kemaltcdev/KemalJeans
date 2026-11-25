import { getSettings } from "@/server/settings";
import type { Metadata } from "next";
import Link from "next/link";
import { formatKM } from "@/lib/format";
import { InfoPage } from "@/components/site/info-page";
import type { Settings } from "@/lib/settings/schema";
import { IconPlus } from "@/components/icons";

export const metadata: Metadata = {
  title: "Česta pitanja",
  description: "Veličine, W i L oznake, rastezljivost denima, dostava, plaćanje pouzećem i zamjena.",
};

type QA = { q: string; a: React.ReactNode; plain: string };

function groups(s: Settings): { title: string; items: QA[] }[] {
  const ex = s.exchange;
  return [
  {
    title: "Veličina",
    items: [
      {
        q: "Kako da znam koju veličinu da uzmem?",
        plain: "Otvorite Vodič za veličine i izaberite broj koji obično nosite. Ako imate metar, dodajte struk, bokove i dužinu noge ili izmjerite farmerke koje Vam dobro stoje. Uz svaki model dobijate veličinu i kako će stajati.",
        a: (
          <>
            Otvorite <Link href="/mjera">Vodič za veličine</Link> i izaberite broj koji obično nosite. Ako imate metar, dodajte struk, bokove i dužinu noge ili izmjerite farmerke koje Vam dobro stoje: preporuka je tada sigurnija. Uz svaki model dobijate veličinu, kako će stajati u struku, bokovima i dužini, i razlog u centimetrima.
          </>
        ),
      },
      {
        q: "Zašto isti broj različito pada kod različitih brendova?",
        plain: "Broj na etiketi nije mjera. Svaki brend kroji po svojoj tablici, pa W32 kod jednog može imati struk nekoliko centimetara uži ili širi nego kod drugog.",
        a: (
          <>
            Broj na etiketi nije mjera. Svaki brend kroji po svojoj tablici, pa W32 kod jednog brenda može imati struk nekoliko centimetara uži ili širi nego kod drugog. Zato svaki model mjerimo sami i preporuku dajemo iz centimetara. Više na stranici <Link href="/kako-mjerimo">Kako mjerimo</Link>.
          </>
        ),
      },
      {
        q: "Šta znače oznake W i L?",
        plain: "W je obim struka, a L dužina nogavice, oboje u inčima. Jedan inč je 2,54 cm, pa je L32 oko 81 cm.",
        a: (
          <>
            W (waist) je obim struka, a L (length) dužina nogavice, od šava u međunožju do dna. Oboje su u inčima; jedan inč je 2,54 cm. Tako je L30 oko 76 cm, L32 oko 81 cm i L34 oko 86 cm. Stvarni struk modela često odstupa od broja na etiketi, pa uz svaki model navodimo izmjerene centimetre.
          </>
        ),
      },
      {
        q: "Šta znače rigid, stretch i slične oznake?",
        plain: "To je koliko se tkanina rasteže. Rigid denim je čist pamuk bez elastana i u struku popusti oko 1 do 2 cm nakon nošenja. Stretch denim ima elastan i od prvog dana je mekši. Kod nas to piše kao rastezljivost: ne rasteže se, malo se rasteže, rasteže se ili jako se rasteže.",
        a: (
          <>
            To je koliko se tkanina rasteže. <strong>Rigid</strong> denim je čist pamuk bez elastana: u početku je čvrst, a u struku popusti oko 1 do 2 cm nakon nošenja. Denim sa malo elastana se blago rasteže, a <strong>stretch</strong> denim je mekan od prvog dana. Uz svaki model to piše jednostavno, kao rastezljivost: ne rasteže se, malo se rasteže, rasteže se ili jako se rasteže. Preporuka veličine to uzima u obzir, pa za model koji se ne rasteže ponekad preporuči drugi broj.
          </>
        ),
      },
      {
        q: "Gdje se čuvaju mjere koje upišem?",
        plain: "Samo u Vašem pregledniku, na ovom uređaju. Ne šaljemo ih nigdje i možete ih obrisati u Vodiču za veličine.",
        a: (
          <>
            Samo u Vašem pregledniku, na ovom uređaju. Ne šaljemo ih nigdje, a obrisati ih možete u <Link href="/mjera">Vodiču za veličine</Link> dugmetom „Obriši moje mjere“.
          </>
        ),
      },
    ],
  },
  {
    title: "Narudžba i dostava",
    items: [
      {
        q: "Moram li napraviti korisnički račun?",
        plain: "Ne. Narudžbu šaljete samo sa imenom, telefonom i adresom za dostavu.",
        a: <>Ne. Narudžbu šaljete samo sa imenom, brojem telefona i adresom za dostavu. E-mail nije obavezan.</>,
      },
      {
        q: "Kako se plaća?",
        plain: "Pouzećem: gotovinom kuriru kada preuzmete paket. Ništa ne plaćate unaprijed.",
        a: (
          <>
            Pouzećem: gotovinom kuriru kada preuzmete paket. Ništa ne plaćate unaprijed. Detalji su na stranici <Link href="/dostava-i-placanje">Dostava i plaćanje</Link>.
          </>
        ),
      },
      {
        q: "Koliko traje i koliko košta dostava?",
        plain: `Dostava kurirskom službom širom BiH košta ${formatKM(s.shippingKM)} po narudžbi i traje ${s.deliveryDays}.`,
        a: (
          <>
            Dostava kurirskom službom širom BiH košta {formatKM(s.shippingKM)} po narudžbi i traje {s.deliveryDays} od potvrde narudžbe. Kurir Vas zove prije dostave.
          </>
        ),
      },
      {
        q: "Šta ako veličina ne odgovara?",
        plain: ex ? `${ex.short}. ${ex.condition}` : "Uslove zamjene ćemo uskoro objaviti.",
        a: ex ? (
          <>
            {ex.short}. {ex.condition} Postupak je opisan na stranici <Link href="/zamjena-i-povrat">Zamjena i povrat</Link>.
          </>
        ) : (
          <>Uslove zamjene ćemo uskoro objaviti.</>
        ),
      },
    ],
  },
];
}

export default async function FaqPage() {
  const GROUPS = groups(await getSettings());
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: GROUPS.flatMap((g) => g.items).map((i) => ({
      "@type": "Question",
      name: i.q,
      acceptedAnswer: { "@type": "Answer", text: i.plain },
    })),
  };
  return (
    <InfoPage
      current="/cesta-pitanja"
      title="Česta pitanja"
      lead="Odgovori o veličinama, oznakama i tkaninama, i o tome kako narudžba stiže do Vas."
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      {GROUPS.map((g) => (
        <section key={g.title} aria-label={g.title}>
          <h2 className="text-[1.375rem] leading-tight font-medium tracking-[-0.02em]">{g.title}</h2>
          <div className="mt-4 border-t border-ink">
            {g.items.map((i) => (
              <details key={i.q} className="group border-b border-rule">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-6 py-3 text-[1.0625rem] [&::-webkit-details-marker]:hidden">
                  {i.q}
                  <IconPlus size={16} className="shrink-0 transition-transform duration-300 group-open:rotate-45" />
                </summary>
                <p className="pb-6 leading-relaxed text-ink-2 [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-[0.3em] [&_strong]:font-medium [&_strong]:text-ink">{i.a}</p>
              </details>
            ))}
          </div>
        </section>
      ))}
      <p className="text-ink-2">
        Niste našli odgovor? <Link href="/kontakt" className="link text-ink">Pišite nam ili nas pozovite</Link>.
      </p>
    </InfoPage>
  );
}
