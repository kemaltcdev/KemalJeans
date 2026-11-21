import { getSettings } from "@/server/settings";
import type { Metadata } from "next";
import Link from "next/link";
import { formatKM } from "@/lib/format";
import { InfoPage, InfoSection, DRAFT_NOTICE } from "@/components/site/info-page";
import { isShopInfoComplete } from "@/lib/settings/schema";

export const metadata: Metadata = {
  title: "Uslovi kupovine",
  description: "Uslovi kupovine u web prodavnici Kemal Jeans: narudžba, cijene, dostava, plaćanje pouzećem, zamjena i reklamacije.",
};

export default async function TermsPage() {
  const s = await getSettings();
  const ex = s.exchange;
  return (
    <InfoPage current="/uslovi-kupovine" title="Uslovi kupovine" notice={isShopInfoComplete(s) ? DRAFT_NOTICE : `${DRAFT_NOTICE} Podaci o prodavcu su privremeni.`}>
      <InfoSection title="1. Prodavac" id="prodavac">
        <p>
          {s.shopInfo.legalName}, {s.shopInfo.address}, {s.shopInfo.idNumber}. Kontakt: {s.shopInfo.phone}, {s.shopInfo.email}.
        </p>
      </InfoSection>

      <InfoSection title="2. Narudžba" id="narudzba">
        <p>
          Narudžba se šalje kroz web prodavnicu, bez registracije. Prije slanja kupac vidi pregled artikala, veličina, cijena, dostave i ukupnog iznosa. Slanjem narudžbe kupac potvrđuje da je pregled tačan i prihvata ove uslove. Ugovor je zaključen kada prodavac potvrdi narudžbu.
        </p>
        <p>Ako naručeni artikal u međuvremenu nije dostupan, prodavac o tome obavještava kupca prije slanja.</p>
      </InfoSection>

      <InfoSection title="3. Cijene" id="cijene">
        <p>
          Cijene su izražene u konvertibilnim markama (KM). Dostava se obračunava posebno i iznosi {formatKM(s.shippingKM)} po narudžbi. Važi cijena prikazana u trenutku slanja narudžbe.
        </p>
      </InfoSection>

      <InfoSection title="4. Plaćanje i dostava" id="dostava">
        <p>
          Plaćanje je pouzećem, gotovinom kuriru pri preuzimanju. Dostava se vrši kurirskom službom na adresu u Bosni i Hercegovini, u roku od {s.deliveryDays} od potvrde narudžbe. Više na stranici <Link href="/dostava-i-placanje">Dostava i plaćanje</Link>.
        </p>
      </InfoSection>

      <InfoSection title="5. Zamjena veličine" id="zamjena">
        <p>
          {ex ? (
            <>
              {ex.short}, računajući od dana preuzimanja. {ex.condition} Postupak je opisan na stranici <Link href="/zamjena-i-povrat">Zamjena i povrat</Link>.
            </>
          ) : (
            "Uslovi zamjene bit će objavljeni prije prve prodaje."
          )}
        </p>
      </InfoSection>

      <InfoSection title="6. Odustanak od ugovora" id="odustanak">
        <p>
          Kupac ima pravo odustati od ugovora zaključenog na daljinu u roku i na način koji propisuju zakoni o zaštiti potrošača u Bosni i Hercegovini, bez navođenja razloga. Izjavu o odustanku kupac šalje na kontakt prodavca. Artikal se vraća nenošen i sa originalnim etiketama; prodavac vraća uplaćeni iznos u zakonskom roku. (Rok, troškovi povrata i način povrata novca: uskladiti sa propisima prije lansiranja.)
        </p>
      </InfoSection>

      <InfoSection title="7. Reklamacije" id="reklamacije">
        <p>
          Ako artikal ima grešku ili ne odgovara narudžbi, kupac se javlja prodavcu na <Link href="/kontakt">kontakt</Link>. Prodavac odgovara na reklamaciju u zakonskom roku i, ako je opravdana, artikal popravlja, mijenja ili vraća novac, bez troškova za kupca.
        </p>
      </InfoSection>

      <InfoSection title="8. Preporuka veličine" id="preporuka">
        <p>
          Preporuka veličine se računa iz mjera koje unese kupac i iz mjera koje je prodavac izmjerio na komadu. Ona je pomoć pri izboru, a konačan izbor veličine je na kupcu. Pravo na zamjenu iz tačke 5 važi bez obzira na preporuku.
        </p>
      </InfoSection>

      <InfoSection title="9. Privatnost i sporovi" id="ostalo">
        <p>
          Lični podaci se obrađuju kako je opisano na stranici <Link href="/privatnost">Privatnost</Link>. Sporove prodavac i kupac rješavaju sporazumno, a ako to nije moguće, nadležan je sud prema propisima Bosne i Hercegovine.
        </p>
      </InfoSection>
    </InfoPage>
  );
}
