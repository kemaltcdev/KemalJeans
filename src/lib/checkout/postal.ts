/**
 * A soft check at checkout and in admin: does the postal code belong to the city typed?
 * BiH postal codes group by region in their first two digits (71 Sarajevo, 88 Mostar, ...).
 * Only towns listed here are checked; any other place is left alone, so a small village with
 * its own code is never flagged, and neither is a name two places share. It warns, it never blocks.
 */
const REGION: Record<string, string> = {
  // 70 — Jajce, Bugojno area
  bugojno: "70", jajce: "70", "gornji vakuf": "70", "donji vakuf": "70", "mrkonjic grad": "70", sipovo: "70",
  // 71 — Sarajevo area
  sarajevo: "71", ilidza: "71", vogosca: "71", hadzici: "71", ilijas: "71", visoko: "71", kiseljak: "71", pale: "71",
  "istocno sarajevo": "71", olovo: "71", breza: "71", vares: "71", fojnica: "71", kresevo: "71", trnovo: "71",
  // 72 — Zenica, Travnik area
  zenica: "72", travnik: "72", "novi travnik": "72", vitez: "72", kakanj: "72", zavidovici: "72", zepce: "72", busovaca: "72",
  // 73 — Goražde, Foča
  gorazde: "73", foca: "73", visegrad: "73", rogatica: "73",
  // 74 — Doboj area
  doboj: "74", teslic: "74", derventa: "74", modrica: "74", tesanj: "74", maglaj: "74",
  // 75 — Tuzla area
  tuzla: "75", lukavac: "75", zivinice: "75", gracanica: "75", srebrenik: "75", kalesija: "75", zvornik: "75",
  srebrenica: "75", bratunac: "75", vlasenica: "75", lopare: "75",
  // 76 — Bijeljina, Brčko, Posavina
  bijeljina: "76", brcko: "76", gradacac: "76", orasje: "76", odzak: "76", samac: "76", ugljevik: "76",
  // 77 — Bihać, Krajina
  bihac: "77", cazin: "77", "velika kladusa": "77", "bosanska krupa": "77", "bosanski petrovac": "77",
  // 78 — Banja Luka area
  "banja luka": "78", banjaluka: "78", gradiska: "78", laktasi: "78", prnjavor: "78", "kotor varos": "78",
  // 79 — Prijedor area
  // ("Novi Grad" is left out: it is also a Sarajevo municipality with 71xxx codes.)
  prijedor: "79", "sanski most": "79", kljuc: "79", "kozarska dubica": "79",
  // 80 — Livno, Tomislavgrad
  livno: "80", tomislavgrad: "80", kupres: "80", glamoc: "80", drvar: "80",
  // 88 — Mostar, Herzegovina
  mostar: "88", "siroki brijeg": "88", capljina: "88", citluk: "88", ljubuski: "88", konjic: "88", posusje: "88",
  jablanica: "88", prozor: "88", neum: "88", stolac: "88", nevesinje: "88",
  // 89 — Trebinje
  trebinje: "89", bileca: "89", gacko: "89",
};

const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/đ/g, "dj")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[-–]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function postalWarning(city: string, postal: string): string | null {
  const code = postal.trim();
  if (!/^\d{5}$/.test(code)) return null;
  const region = REGION[plain(city)];
  if (!region || code.startsWith(region)) return null;
  return `Poštanski broj ${code} nije iz područja grada ${city.trim()}. Provjerite grad i poštanski broj.`;
}
