import type { Metadata } from "next";
import Link from "next/link";
import { shopInfo } from "@/lib/shop/config";
import { InfoPage, InfoSection, DEMO_DATA_NOTICE } from "@/components/site/info-page";

export const metadata: Metadata = {
  title: "Kontakt",
  description: "Telefon, e-mail i adresa Kemal Jeans; pomoć oko veličine, narudžbe i zamjene.",
};

export default function ContactPage() {
  const rows: [string, string][] = [
    ["Telefon", shopInfo.phone],
    ["E-mail", shopInfo.email],
    ["Radno vrijeme", shopInfo.hours],
    ["Adresa", shopInfo.address],
  ];
  return (
    <InfoPage
      current="/kontakt"
      title="Kontakt"
      lead="Pomoći ćemo Vam oko veličine, narudžbe, dostave ili zamjene. Za brži odgovor navedite broj narudžbe, ako ga imate."
      notice={DEMO_DATA_NOTICE}
    >
      <dl className="border-t border-ink">
        {rows.map(([k, v]) => (
          <div key={k} className="grid gap-1 border-b border-rule py-5 sm:grid-cols-[11rem_1fr] sm:gap-6">
            <dt className="text-[0.875rem] text-ink-3">{k}</dt>
            <dd className="num text-[1.125rem]">{v}</dd>
          </div>
        ))}
      </dl>

      <InfoSection title="Pitanje o veličini" id="velicina">
        <p>
          Recite nam model koji Vas zanima i Vaš obim struka, ili mjere farmerki koje Vam dobro stoje. Odgovor dajemo u centimetrima, kao i <Link href="/mjera">Vodič za veličine</Link>, koji možete koristiti odmah.
        </p>
      </InfoSection>

      <InfoSection title="Podaci o prodavcu" id="prodavac">
        <p>
          {shopInfo.legalName}
          <br />
          {shopInfo.address}
          <br />
          {shopInfo.idNumber}
        </p>
      </InfoSection>
    </InfoPage>
  );
}
