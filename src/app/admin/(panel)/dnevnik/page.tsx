import type { Metadata } from "next";
import { Suspense } from "react";
import { db } from "@/server/db/client";
import { requireAdmin } from "@/server/auth/current";
import { listAudit } from "@/server/admin/audit";
import { formatOrderTime } from "@/lib/admin/order-status";
import { device } from "@/lib/admin/device";
import { PageHead } from "@/components/admin/page-head";

export const metadata: Metadata = { title: "Dnevnik" };

/** Plain-language names for the logged actions. */
const ACTION: Record<string, string> = {
  prijava: "Prijava",
  odjava: "Odjava",
  "odjava-ostalih": "Odjava ostalih uređaja",
  "odjava-svuda": "Odjava sa svih uređaja",
  "lozinka-promijenjena": "Promjena lozinke",
  "2fa-ukljucena": "Dvostruka provjera uključena",
  "2fa-iskljucena": "Dvostruka provjera isključena",
  "pogresan-kod": "Tačna lozinka, pogrešan kod",
  zalihe: "Zalihe",
  "proizvod-dodan": "Novi proizvod",
  "proizvod-izmijenjen": "Izmjena proizvoda",
  "proizvod-uklonjen": "Proizvod uklonjen",
  "fotografija-proizvoda": "Fotografija proizvoda",
  "fotografija-pocetna": "Fotografija za početnu",
  "brend-sacuvan": "Brend sačuvan",
  "brend-obrisan": "Brend obrisan",
  podesavanja: "Podešavanja",
  status: "Status narudžbe",
  "status-skupno": "Status više narudžbi",
  napomena: "Napomena na narudžbi",
  zamjena: "Zamjena veličine",
  "izvoz-csv": "Izvoz narudžbi (CSV)",
  "broj-blokiran": "Broj blokiran",
  "broj-odblokiran": "Broj odblokiran",
};
/** Worth a second look: security changes and data leaving the shop. */
const NOTABLE = new Set(["lozinka-promijenjena", "2fa-iskljucena", "pogresan-kod", "odjava-svuda", "izvoz-csv", "proizvod-uklonjen", "brend-obrisan"]);

export default function AuditPage() {
  return (
    <div className="px-4 py-8 md:px-8 md:py-10">
      <PageHead title="Dnevnik" />
      <p className="mt-2 max-w-[70ch] text-meta text-ink-2">
        Ko je šta promijenio u adminu i kada: prijave, cijene, zalihe, podešavanja, statusi narudžbi, izvoz. Unosi se ne mogu mijenjati ni brisati iz admina.
      </p>
      <Suspense fallback={<div className="mt-8 h-96 bg-stone/60" aria-busy="true" />}>
        <Entries />
      </Suspense>
    </div>
  );
}

async function Entries() {
  await requireAdmin();
  const rows = await listAudit(db, { limit: 300 });
  const now = new Date();
  if (rows.length === 0) return <p className="mt-8 text-ink-2">Još nema zapisa.</p>;
  return (
    <ul className="mt-8 border-t border-ink">
      {rows.map((r) => (
        <li key={r.id} className="grid gap-1 border-b border-rule py-3 text-body-sm md:grid-cols-[10rem_14rem_minmax(0,1fr)_12rem] md:gap-4">
          <span className="num text-meta text-ink-3">{formatOrderTime(r.at, now)}</span>
          <span className="flex items-center gap-2 font-medium">
            {NOTABLE.has(r.action) && <span aria-hidden="true" className="block size-1.5 shrink-0 bg-red" />}
            {ACTION[r.action] ?? r.action}
          </span>
          <span className="min-w-0 text-ink-2">
            {r.target && <span className="text-ink">{r.target}</span>}
            {r.target && r.details ? " · " : ""}
            <span className="break-words">{r.details}</span>
          </span>
          <span className="text-meta text-ink-3">
            {r.actor || "—"}
            {r.ip ? ` · ${r.ip}` : ""}
            {r.userAgent ? ` · ${device(r.userAgent)}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}
