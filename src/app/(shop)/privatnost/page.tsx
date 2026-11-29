import { getSettings } from "@/server/settings";
import type { Metadata } from "next";
import Link from "next/link";
import { analyticsConfig } from "@/lib/shop/analytics";
import { InfoPage, InfoSection, DRAFT_NOTICE } from "@/components/site/info-page";

export const metadata: Metadata = {
  title: "Privatnost",
  description: "Koje podatke prikupljamo pri narudžbi, zašto, koliko ih čuvamo i šta ostaje samo u Vašem pregledniku.",
};

export default async function PrivacyPage() {
  const s = await getSettings();
  return (
    <InfoPage
      current="/privatnost"
      title="Privatnost"
      lead="Uzimamo samo podatke koji su potrebni da Vam paket stigne. Mjere koje upišete u Vodič za veličine ostaju u Vašem pregledniku."
      notice={DRAFT_NOTICE}
    >
      <InfoSection title="Ko obrađuje podatke" id="ko">
        <p>
          {s.shopInfo.legalName}, {s.shopInfo.address}. Za sva pitanja o podacima: {s.shopInfo.email}.
        </p>
      </InfoSection>

      <InfoSection title="Podaci iz narudžbe" id="narudzba">
        <p>
          Za narudžbu tražimo <strong>ime i prezime, broj telefona, adresu, grad i poštanski broj</strong>, a po želji e-mail i napomenu za kurira. Koristimo ih samo da obradimo narudžbu, isporučimo paket i riješimo zamjenu ili reklamaciju.
        </p>
        <p>
          Ime, telefon i adresu dajemo kurirskoj službi, jer bez njih paket ne može stići. Podatke ne prodajemo i ne koristimo ih za oglašavanje bez Vaše saglasnosti. Čuvamo ih onoliko koliko to traže računovodstveni i poreski propisi (rok: unijeti prije lansiranja).
        </p>
      </InfoSection>

      <InfoSection title="Šta ostaje samo u Vašem pregledniku" id="preglednik">
        <p>
          Korpa, sačuvani i nedavno pregledani modeli, te mjere iz <Link href="/mjera">Vodiča za veličine</Link> čuvaju se u pregledniku na Vašem uređaju (localStorage). Ne šaljemo ih nama ni bilo kome drugom. Brišete ih dugmetom „Obriši moje mjere“ ili brisanjem podataka stranice u pregledniku.
        </p>
        <p>
          Ako na stranici statusa narudžbe javite kako Vam stoji veličina (usko, taman ili široko), taj odgovor čuvamo uz narudžbu. Koristimo ga samo zbirno, da preporuka veličine za taj model bude tačnija.
        </p>
      </InfoSection>

      <InfoSection title="Kolačići i analitika" id="kolacici">
        <p>
          Stranica ne koristi kolačiće za praćenje ni alate za oglašavanje.{" "}
          {analyticsConfig()
            ? "Za statistiku posjeta (koje se stranice otvaraju, s kojeg uređaja i odakle je posjeta došla) koristimo alat koji ne postavlja kolačiće, ne prati Vas na drugim stranicama i ne čuva Vašu IP adresu, pa nije potrebna saglasnost."
            : "Ako uvedemo statistiku posjeta, koristit ćemo alat bez kolačića i dopuniti ovu stranicu."}
        </p>
      </InfoSection>

      <InfoSection title="Vaša prava" id="prava">
        <p>
          Možete tražiti uvid u svoje podatke, njihov ispravak ili brisanje, u skladu sa propisima o zaštiti ličnih podataka u Bosni i Hercegovini. Zahtjev pošaljite preko stranice <Link href="/kontakt">Kontakt</Link>.
        </p>
      </InfoSection>
    </InfoPage>
  );
}
