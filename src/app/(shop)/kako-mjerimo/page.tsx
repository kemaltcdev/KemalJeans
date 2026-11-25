import type { Metadata } from "next";
import Link from "next/link";
import { getCatalog } from "@/lib/catalog/repository";
import { dec } from "@/lib/format";
import { GarmentDrawing } from "@/components/product/garment-drawing";
import { InfoPage, InfoSection } from "@/components/site/info-page";

export const metadata: Metadata = {
  title: "Kako mjerimo",
  description: "Svaki model mjerimo sami, položen ravno, u centimetrima. Zato preporuka veličine dolazi iz mjere, a ne sa etikete.",
};

/** Where each garment measurement is taken; mirrors the conventions in src/lib/catalog/schema.ts. */
const POINTS: [string, string][] = [
  ["Struk", "Gornja ivica pojasa, zakopčano. Širinu položenog komada množimo sa dva, pa navodimo puni obim."],
  ["Bokovi", "18 cm ispod gornje ivice pojasa, sprijeda: najširi dio, preko kojeg farmerke moraju preći."],
  ["Bedro", "2,5 cm ispod šava u međunožju."],
  ["Koljeno", "33 cm ispod šava u međunožju."],
  ["Širina nogavice", "Na dnu nogavice."],
  ["Visina sprijeda i straga", "Od šava u međunožju do gornje ivice pojasa. Govori koliko visoko farmerke sjede."],
  ["Dužina nogavice", "Od šava u međunožju do dna, za svaku L oznaku posebno."],
];

export default async function HowWeMeasurePage() {
  const { products } = await getCatalog();
  const p = products.find((x) => x.id === "moro-lino-tapered") ?? products.find((x) => x.measurements.length > 0)!;
  const m = p.measurements.find((x) => x.size === "32") ?? p.measurements[0];
  const len = p.lengths.find((l) => l.length === "32") ?? p.lengths[0];

  return (
    <InfoPage
      current="/kako-mjerimo"
      title="Kako mjerimo"
      lead="Broj na etiketi nije mjera. Zato svaki model koji prodajemo izmjerimo sami i veličinu preporučujemo iz centimetara."
    >
      <figure className="grid gap-3 bg-stone p-5 md:p-8">
        <div className="mx-auto aspect-[4/5] w-full max-w-[420px]">
          <GarmentDrawing
            m={m}
            inseam={len.inseam}
            wash={p.colors[0].swatch}
            selvedge={p.fabric.selvedge}
            title={`Tehnički crtež sa mjerama, W${m.size} L${len.length}`}
            callouts
            className="h-full w-full"
          />
        </div>
        <figcaption className="num text-center text-meta-sm text-ink-3">
          Primjer: W{m.size} L{len.length}, struk {dec(m.waist)} cm, dužina nogavice {dec(len.inseam)} cm
        </figcaption>
      </figure>

      <InfoSection title="Jedan komad po veličini" id="komad">
        <p>
          Iz svake isporuke uzmemo po jedan komad svake veličine i izmjerimo ga položenog ravno, opuštenog. Ne prepisujemo tablice proizvođača: one često opisuju idealan kroj, a ne komad koji stiže u radnju.
        </p>
      </InfoSection>

      <InfoSection title="Gdje mjerimo" id="tacke">
        <dl className="border-t border-ink">
          {POINTS.map(([k, v]) => (
            <div key={k} className="grid gap-1 border-b border-rule py-4 sm:grid-cols-[10rem_1fr] sm:gap-6">
              <dt className="font-medium text-ink">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </InfoSection>

      <InfoSection title="Tkanina mijenja veličinu" id="tkanina">
        <p>
          Uz mjere bilježimo sastav tkanine, težinu denima u uncama i koliko se rasteže. Denim bez elastana u struku popusti oko 1 do 2 cm nakon prvih nošenja; denim s elastanom je mekan od prvog dana. Preporuka veličine uzima i to u obzir.
        </p>
      </InfoSection>

      <InfoSection title="Kako to koristite" id="koristenje">
        <p>
          U <Link href="/mjera">Vodiču za veličine</Link> recite koji broj nosite, a po želji dodajte i mjere. Uz svaki model vidjet ćete koju veličinu da uzmete i kako će stajati u struku, bokovima i dužini. Ako model još nismo izmjerili, to jasno piše i ne dajemo preporuku napamet.
        </p>
      </InfoSection>
    </InfoPage>
  );
}
