import type { Metadata } from "next";
import Link from "next/link";
import { checkoutConfig } from "@/lib/checkout/config";
import { shopInfo } from "@/lib/shop/config";
import { formatKM } from "@/lib/format";
import { InfoPage, InfoSection } from "@/components/site/info-page";

export const metadata: Metadata = {
  title: "Dostava i plaćanje",
  description: `Dostava kurirskom službom širom BiH za ${formatKM(checkoutConfig.shippingKM)}. Plaćanje pouzećem, gotovinom kuriru.`,
};

export default function DeliveryPage() {
  return (
    <InfoPage
      current="/dostava-i-placanje"
      title="Dostava i plaćanje"
      lead="Šaljemo kurirskom službom na adresu bilo gdje u Bosni i Hercegovini. Plaćate gotovinom kuriru kada preuzmete paket."
      notice={shopInfo.demo ? "Cijena i rok dostave su demo vrijednosti dok ih vlasnik ne potvrdi." : undefined}
    >
      <dl className="grid grid-cols-1 border-t border-ink sm:grid-cols-3">
        {[
          ["Dostava", formatKM(checkoutConfig.shippingKM), "po narudžbi"],
          ["Rok", shopInfo.deliveryDays, "od potvrde narudžbe"],
          ["Plaćanje", "Pouzećem", "gotovinom kuriru"],
        ].map(([k, v, s]) => (
          <div key={k} className="border-b border-rule py-5 sm:border-r sm:border-b-0 sm:px-5 sm:first:pl-0 sm:last:border-r-0">
            <dt className="text-[0.8125rem] text-ink-3">{k}</dt>
            <dd className="num mt-2 text-[1.5rem] leading-none font-light tracking-[-0.02em]">{v}</dd>
            <dd className="mt-1.5 text-[0.8125rem] text-ink-3">{s}</dd>
          </div>
        ))}
      </dl>

      <InfoSection title="Kako teče dostava" id="tok">
        <ol className="grid gap-3">
          <li>
            <strong>1. Narudžba.</strong> U korpi provjerite veličine i pošaljite narudžbu. Na ekranu dobijate broj narudžbe.
          </li>
          <li>
            <strong>2. Slanje.</strong> Paket predajemo kurirskoj službi. Do Vas stiže za {shopInfo.deliveryDays}.
          </li>
          <li>
            <strong>3. Poziv kurira.</strong> Kurir Vas zove na broj iz narudžbe prije dostave, zato ga upišite tačno.
          </li>
          <li>
            <strong>4. Preuzimanje.</strong> Platite kuriru iznos iz narudžbe: artikli plus dostava.
          </li>
        </ol>
      </InfoSection>

      <InfoSection title="Plaćanje pouzećem" id="pouzecem">
        <p>
          Ne plaćate ništa unaprijed i ne trebate karticu. Iznos za plaćanje vidite u korpi i u pregledu narudžbe prije slanja, i on se ne mijenja pri preuzimanju.
        </p>
        <p>Cijene su u konvertibilnim markama (KM).</p>
      </InfoSection>

      <InfoSection title="Ako veličina ne odgovara" id="velicina">
        <p>
          {checkoutConfig.exchange ? (
            <>
              {checkoutConfig.exchange.short}. {checkoutConfig.exchange.condition} Sve o tome je na stranici <Link href="/zamjena-i-povrat">Zamjena i povrat</Link>.
            </>
          ) : (
            <>
              Uslove zamjene ćemo objaviti na stranici <Link href="/zamjena-i-povrat">Zamjena i povrat</Link>.
            </>
          )}
        </p>
        <p>
          Najsigurnije je naručiti pravu veličinu odmah: <Link href="/mjera">Vodič za veličine</Link> za svaki model preporučuje broj iz centimetara.
        </p>
      </InfoSection>
    </InfoPage>
  );
}
