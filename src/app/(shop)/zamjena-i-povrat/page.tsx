import { getSettings } from "@/server/settings";
import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage, InfoSection, DRAFT_NOTICE } from "@/components/site/info-page";

export async function generateMetadata(): Promise<Metadata> {
  const ex = (await getSettings()).exchange;
  return { title: "Zamjena i povrat", description: ex ? `${ex.short}. ${ex.condition}` : "Uslovi zamjene veličine i povrata." };
}

export default async function ExchangePage() {
  const ex = (await getSettings()).exchange;
  return (
    <InfoPage
      current="/zamjena-i-povrat"
      title="Zamjena i povrat"
      lead={
        ex
          ? `${ex.short}. Veličinu biramo iz centimetara da do zamjene uopšte ne dođe, ali ako se dogodi, zamjena je jednostavna.`
          : "Uslove zamjene i povrata objavit ćemo prije prve prodaje."
      }
      notice={`Rok i uslovi zamjene su demo vrijednosti. ${DRAFT_NOTICE}`}
    >
      {ex && (
        <InfoSection title="Zamjena veličine" id="zamjena">
          <p>
            Ako Vam veličina ne odgovara, javite nam se u roku od <strong>{ex.days} dana</strong> od preuzimanja paketa. {ex.condition}
          </p>
          <ol className="grid gap-3">
            <li>
              <strong>1. Javite nam se.</strong> Na stranici <Link href="/kontakt">Kontakt</Link> pošaljite broj narudžbe i veličinu koju želite.
            </li>
            <li>
              <strong>2. Pošaljite artikal.</strong> Nenošen, sa svim originalnim etiketama, u originalnom pakovanju ako ga imate.
            </li>
            <li>
              <strong>3. Dobijate novu veličinu.</strong> Kada artikal stigne i provjerimo ga, šaljemo traženu veličinu, ako je dostupna.
            </li>
          </ol>
          <p>
            Prije zamjene provjerite preporuku u <Link href="/mjera">Vodiču za veličine</Link>: uz svaki model piše koliko je struk širi ili uži od Vaše mjere.
          </p>
        </InfoSection>
      )}

      <InfoSection title="Odustanak od kupovine" id="povrat">
        <p>
          Kao kupac na daljinu imate pravo odustati od kupovine u roku i pod uslovima koje propisuju zakoni o zaštiti potrošača u Bosni i Hercegovini. Kako se to radi i ko snosi troškove slanja opisano je u <Link href="/uslovi-kupovine">Uslovima kupovine</Link>.
        </p>
      </InfoSection>

      <InfoSection title="Oštećen ili pogrešan artikal" id="reklamacija">
        <p>
          Ako stigne artikal sa greškom, pogrešan model ili pogrešna veličina u odnosu na narudžbu, javite nam se odmah preko stranice <Link href="/kontakt">Kontakt</Link>. U tom slučaju zamjenu rješavamo bez troškova za Vas.
        </p>
      </InfoSection>
    </InfoPage>
  );
}
