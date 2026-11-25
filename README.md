# KEMAL JEANS: web shop s admin panelom

Multibrend web prodavnica muških farmerki, pantalona i kaiševa za BiH. Interfejs je na bosanskom, cijene su u KM, a plaćanje je pouzećem. Katalog, zalihe, podešavanja i narudžbe su u PostgreSQL bazi; vlasnik sve uređuje u skrivenom admin panelu. Kupci kupuju bez računa.

## Pokretanje (razvoj)

Potrebno: Node.js 22+, Docker Desktop (pokrenut).

```bash
npm install
cp .env.example .env.local     # pa u .env.local promijenite ADMIN_LOGIN_PATH
npm run setup                  # baza u Dockeru (port 5434) + migracije + demo katalog
npm run admin:create           # vaš admin račun (e-mail i lozinka od najmanje 12 znakova)
npm run dev                    # http://localhost:3000
```

Admin se otvara **samo** na tajnoj adresi iz `ADMIN_LOGIN_PATH` (npr. `http://localhost:3000/ulaz-xxxxxxxx`). Adresa `/admin` bez prijave izgleda kao nepostojeća stranica, a nijedan link u shopu ne vodi na admin. Nakon 5 pogrešnih prijava u 15 minuta prijava je blokirana 15 minuta.

Na telefonu u istoj Wi-Fi mreži otvorite `http://<IP-računara>:3000`.

Ostale komande:

```bash
npm run db:up / db:down        # pokreni / zaustavi bazu
npm run db:generate            # nova migracija nakon izmjene src/server/db/schema.ts
npm run db:migrate             # primijeni migracije
npm run db:studio              # pregled baze u pregledniku (Drizzle Studio)
npm run typecheck              # TypeScript
npm test                       # Vitest: logika veličina, narudžbe, prijava, admin (test baza kemal_jeans_test)
npm run test:e2e               # Playwright: produkcijski build na test bazi, shop i admin, mobilni i desktop
```

## Admin panel

| Dio | Šta radi |
|---|---|
| Pregled | nove narudžbe, narudžbe danas, promet 7 dana, varijante pri kraju, „Kupci čekaju“ (tražene rasprodane veličine), greške na stranici u zadnja 24 sata |
| Narudžbe | lista sa statusima i pretragom (broj, ime, telefon, grad); detalj s kupcem, artiklima, istorijom, internom napomenom; statusi Nova → Potvrđena → Poslana → Isporučena (ili Otkazana / Vraćena, uz vraćanje komada na zalihe); zamjena veličine s razlogom („premalo“ / „preveliko“); **označavanje više narudžbi** i promjena statusa odjednom; **otpremnice za štampu** (sadržaj paketa, otkupnina i naljepnica s adresom; jedna ili više odjednom); **izvoz u Excel (CSV)** za kurira i knjigovođu |
| Proizvodi | novi proizvod, sva polja koja shop prikazuje: tkanina, boje, veličine i mjere u cm, dužine, zalihe po varijanti, fotografije (upload, redoslijed, boja), status (objavljen / nacrt / arhiviran) |
| Zalihe | sve varijante u jednoj tabeli, filter „nema na stanju“ i „malo“; spremanje odbija red koji se u međuvremenu promijenio (prodaja), umjesto da je prepiše |
| Brendovi | opis, napomena o veličini, odstupanje etikete za vodič za veličine |
| Podešavanja | dostava, zamjena veličine, podaci o firmi i kontakt, e-mail za obavijesti, **broj za Viber/WhatsApp** („Pitajte nas“ na proizvodu i u korpi; prazno = skriveno), **fotografije na početnoj** (hero i tri kategorije; dok nisu postavljene, prikazuju se demo fotografije) i model čije se mjere ispisuju uz hero |
| Račun | promjena lozinke, prijavljeni uređaji, odjava svuda |

Narudžba iz shopa ide kroz server: cijena i zalihe se uvijek čitaju iz baze, zadnji komad se ne može prodati dvaput, a dupli klik ne pravi duplu narudžbu. Jedna adresa može poslati najviše 5 narudžbi na sat, a jedan broj telefona imati najviše 3 nepotvrđene (`ORDER_LIMIT_PER_IP`, `ORDER_LIMIT_OPEN_PER_PHONE`); kupac tada dobija poruku da nazove.

**E-mail** (potreban `RESEND_API_KEY`, besplatni Resend plan je dovoljan za početak):
- vlasnik: svaka nova narudžba i, najviše jednom na sat, obavijest o grešci na stranici (adresa iz Podešavanja);
- kupac: potvrda narudžbe s linkom na stranicu statusa (ako je ostavio e-mail);
- kupac: kratka poruka kad narudžbu označite kao „Poslana“ (kurir zove, iznos za plaćanje, link na status);
- kupac: „Obavijesti me kada bude dostupno": jedan e-mail kad se veličina vrati na stanje (zalihe, spremanje proizvoda, otkazana narudžba ili zamjena).

Bez ključa shop radi normalno, samo se e-mailovi ne šalju. **Važno:** Resend s probnom adresom (`onboarding@resend.dev`) dostavlja samo vlasniku naloga; da bi kupci dobijali e-mailove, potvrdite svoju domenu u Resendu i postavite `RESEND_FROM`. Dok to nije podešeno, admin Pregled to javlja pod „Treba podesiti“. 

**Adrese za Google.** Kategorije su na `/farmerke`, `/pantalone`, `/kaisevi`, a svaki brend ima svoju stranicu `/brend/<id>`; stari linkovi `/katalog?kategorija=…` trajno vode na nove (308). Slika za dijeljenje linka (Facebook, Viber) je `public/og.png`.

**Statistika posjeta** (opcionalno, bez kolačića): `NEXT_PUBLIC_PLAUSIBLE_DOMAIN=vasa-domena.ba` (Plausible) ili `NEXT_PUBLIC_UMAMI_SRC` + `NEXT_PUBLIC_UMAMI_ID` (Umami). Bez toga se ništa ne učitava. Svaka narudžba se broji kao cilj „Narudžba“. Stranica Privatnost se sama prilagođava. Na Pregledu se uvijek vide greške iz zadnja 24 sata i lista „Kupci čekaju".

## Produkcija (Docker)

Na serveru s Dockerom:

1. Kopirajte projekat i napravite `.env.production` (nije u gitu):
   ```
   POSTGRES_PASSWORD=jaka-lozinka-baze        # obavezno; s razvojnom lozinkom shop odbija start
   APP_DB_PASSWORD=druga-jaka-lozinka-16+   # obavezno; shop radi kao ograničeni korisnik baze (samo podaci, bez promjene tabela)
   BACKUP_AGE_RECIPIENT=age1...              # javni ključ za šifrovani backup (SECURITY.md)
   DB_BIND=172.17.0.1                          # na Linux serveru: baza dostupna samo Docker mostu (za build), ne internetu
   ADMIN_LOGIN_PATH=/ulaz-nasumicni-niz
   NEXT_PUBLIC_SITE_URL=https://vasa-domena.ba
   # RESEND_API_KEY=...   RESEND_FROM=Kemal Jeans <narudzbe@vasa-domena.ba>
   # S3_BUCKET=... (opcionalno, za fotografije na Cloudflare R2 ili sličnom)
   ```
2. `docker compose --env-file .env.production up -d db` (baza)
3. `docker compose --env-file .env.production --profile prod-tools run --rm tools npm run db:migrate` i po želji `... npm run db:seed` (demo katalog)
4. `docker compose --env-file .env.production --profile prod up -d --build` (prvo se pokrene `migrate`: migracije kao vlasnik baze i priprema ograničenog korisnika `kemal_app`; zatim shop, koji sluša samo na `127.0.0.1:3000`; ispred ide HTTPS reverse proxy, gotova konfiguracija je `deploy/Caddyfile`)
5. `docker compose --env-file .env.production --profile prod-tools run --rm tools npm run admin:create`

Build čita katalog iz baze, zato baza mora raditi prije koraka 4. Migracije se primjenjuju i pri svakom startu shopa. Fotografije su u Docker volumenu `kj_uploads` (ili na S3 ako je podešen).

**Sigurnosne kopije.** Servis `backup` (pokreće se u koraku 4) svaki dan sprema bazu (`baza_DATUM.dump`) i fotografije (`slike_DATUM.tar.gz`) u folder `backups/` na serveru i čuva zadnjih 14 dana (`BACKUP_KEEP_DAYS`). Kopija na istom serveru ne štiti od kvara servera: folder `backups/` redovno kopirajte i van njega (npr. `rclone` na Google Drive/R2 ili kopija hosting provajdera).

Ručna kopija odmah: `docker compose --env-file .env.production --profile prod run --rm backup /scripts/backup.sh --once`

Vraćanje (briše trenutne podatke i vraća one iz kopije):
```
docker compose --env-file .env.production --profile prod stop app
docker compose --env-file .env.production --profile prod run --rm backup /scripts/restore.sh /backups/baza_2026-11-23_0300.dump
docker compose --env-file .env.production --profile prod start app
```
Fotografije: `docker run --rm -v kjeans_kj_uploads:/u -v ./backups:/b alpine tar -xzf /b/slike_DATUM.tar.gz -C /u`.

**Je li shop živ.** `https://vasa-domena.ba/api/health` vraća 200 kad shop radi i vidi bazu (503 kad ne vidi). Docker ga koristi za healthcheck; besplatni monitor (npr. UptimeRobot) na tu adresu javlja kad shop padne.

## Tech stack i zašto

| Odluka | Korist za ovaj shop |
|---|---|
| **Next.js 16.4 (App Router, Cache Components, Server Actions, Turbopack)** | Katalog se kešira i osvježava nakon izmjene u adminu (pri sljedećem otvaranju stranice), pa je shop brz; cijenu, zalihe i dostavu server uvijek provjerava pri narudžbi. Admin i narudžbe rade kroz Server Actions, bez posebnog API-ja. |
| **React 19.3 `<ViewTransition>`** | Fotografija iz kataloga se „pretopi“ u veliku fotografiju proizvoda, bez dodatne biblioteke za animacije. |
| **`next/image` (AVIF/WebP, responsive `sizes`, `preload` za LCP)** | Telefon preuzima sliku tačno one veličine koja mu treba, a hero i prva fotografija proizvoda učitavaju se prioritetno. |
| **Tailwind CSS 4.3** (tokeni u `@theme`) | Jedan dizajn sistem: boje, staklo (frosted glass), kvadratni oblici. Mali CSS, bez runtime troška. |
| **Zustand 5 + localStorage** | Korpa, „Moja mjera“ i sačuvani modeli preživljavaju osvježavanje stranice, bez računa kupca. |
| **PostgreSQL 17 + Drizzle ORM** | Katalog, zalihe, narudžbe i podešavanja u bazi; tabele i migracije opisane u TypeScriptu (`src/server/db/schema.ts`, `drizzle/`). Narudžba je jedna transakcija sa zaključavanjem varijanti. |
| **Docker Compose** | Ista baza za razvoj i produkciju; produkcijska slika (Next standalone) i baza jednom komandom. |
| **argon2id + sesije u bazi** | Lozinka admina nikad nije u bazi u čitljivom obliku; sesija se može opozvati, a ističe nakon 12 h neaktivnosti (najviše 7 dana). |
| **sharp** | Upload fotografija: ispravna orijentacija, najviše 2400 px, WebP. |
| **Zod 4** | Ista shema provjerava i katalog (svaki proizvod, varijantu i mjeru) i checkout formu, sa porukama na bosanskom. |
| **Vitest + Playwright** | Logika veličina je pokrivena unit testovima; stvarne kupovine na Pixel 7 i desktop Chrome pokrivene su e2e testovima. |
| **Host Grotesk (self-hosted)** | Jedan miran grotesk sa svim našim slovima za cijelu stranicu; prošireni teški font ostaje samo u logu. Bez poziva Google Fonts u produkciji. |

## Stranice

| Stranica | Ruta |
|---|---|
| Početna, katalog, proizvod, korpa, narudžba, potvrda | `/`, `/katalog`, `/proizvod/[slug]`, `/korpa`, `/narudzba`, `/narudzba/potvrda` |
| Vodič za veličine | `/mjera` (`?nacin=mjere|farmerke|broj|visina` otvara taj način) |
| Sačuvano (lista želja, u pregledniku) | `/sacuvano` |
| Pomoć: Kako mjerimo, Dostava i plaćanje, Zamjena i povrat, Česta pitanja, Kontakt | `/kako-mjerimo`, `/dostava-i-placanje`, `/zamjena-i-povrat`, `/cesta-pitanja`, `/kontakt` |
| Pravno (nacrt) | `/uslovi-kupovine`, `/privatnost` |
| Za pretraživače | `/sitemap.xml`, `/robots.txt`; proizvod i Česta pitanja imaju strukturirane podatke (schema.org) |

Na stranici proizvoda su i „Slični modeli“ (isti kroj ili najbliži, druga marka ima prednost), „Uz farmerke“ (kaiševi) i „Nedavno pregledano“.

## Sistem veličina: kako ga isprobati

1. Otvorite bilo koju farmerku i kliknite **Vodič za veličine** (ili idite na `/mjera`).
2. Upišite obim struka (npr. 85), po želji obim bokova (101) i unutrašnju dužinu noge (80).
3. Preporuka se pojavi odmah, zajedno sa pouzdanošću i razlozima u centimetrima.
4. Otvorite drugi model (npr. Halden Aksel pa Ostra Model 47). Preporuka objašnjava zašto se broj promijenio („W32 je ovdje X cm širi u struku…“) ili ostao isti.
5. Na `/mjera` je tabela s Vašom veličinom u svakom modelu.

Situacije koje vrijedi probati:

| Situacija | Gdje |
|---|---|
| Između dvije veličine | Moro Lino, struk oko 84–85 cm; engine bira po tkanini i željenom kroju i nudi drugu veličinu |
| Najbolja veličina rasprodata | Moro Lino, srednje plava, W32 L32 → nudi boju „Tamno plava“ ili susjednu dužinu |
| Nema dovoljno podataka | Kestrel Wide 90 (model još nije izmjeren) → savjet se odbija |
| Niska pouzdanost | Kartica „Visina i težina“ → „Okvirna procjena“ + prijedlog da se doda obim struka |
| Kroj preuzak u sjedalu | Halden Tor (skinny) sa obimom bokova 112 cm |
| Kupac zna svoj broj | Katalog → W/L traka (dva dodira) → proizvod se otvara sa već izabranom veličinom |

Kako engine radi (`src/lib/fit/engine.ts`): sve što kupac zna (mjere tijela, mjere njegovih farmerki, uobičajeni broj kod brenda, visina i težina) pretvara u procjenu tijela u centimetrima, sa nivoom pouzdanosti za svaku mjeru. Zatim tu procjenu poredi sa izmjerenim komadom svake veličine tog modela. Ciljani „luft“ (razlika između obima komada i obima tijela) zavisi od rastezljivosti tkanine (rigid, blagi stretch, stretch, power stretch) i od željenog kroja. Dužina se bira iz unutrašnje dužine noge i kroja; ako je nogavica duža, engine predlaže skraćivanje.

## Gdje se mijenjaju podaci

| Šta | Gdje |
|---|---|
| Proizvodi, boje, mjere, dužine, zalihe, fotografije | Admin → Proizvodi i Zalihe |
| Brendovi (opis, napomena o veličini, odstupanje etikete) | Admin → Brendovi |
| Cijena i rok dostave, zamjena veličine, podaci o firmi i kontakt, e-mail za obavijesti | Admin → Podešavanja (dok neko polje sadrži „(unijeti)“, stranice Kontakt, Dostava i Uslovi pokazuju napomenu da su podaci privremeni) |
| Narudžbe, statusi, zamjene veličina | Admin → Narudžbe |
| Početni demo katalog i podešavanja (samo za `npm run db:seed` na praznoj bazi) | `src/lib/catalog/demo-data.ts`, `src/lib/settings/schema.ts` (`DEFAULT_SETTINGS`) |
| Adresa sajta (canonical, sitemap, pregled linka) | varijabla `NEXT_PUBLIC_SITE_URL` |
| Tekstovi Uslova kupovine i Privatnosti | `src/app/(shop)/uslovi-kupovine/page.tsx`, `src/app/(shop)/privatnost/page.tsx` (nacrt; pregleda ga pravnik) |
| Demo fotografije | `public/demo/photos/` (Unsplash, izvori u `public/demo/CREDITS.md`) |
| Povrati i zamjene po veličini (za kalibraciju preporuka) | računaju se automatski iz zamjena zabilježenih u narudžbama (`fitFeedback`) |

## Koje podatke o robi treba prikupiti

Primjer za jedan par: **Moro Lino, srednje plava, W32 L32**.

1. **Mjere komada za svaku veličinu**, položenog ravno, u cm. Uzme se jedan komad iz isporuke po veličini, ne tabela proizvođača.
   - struk (gornja ivica, zakopčano) 42 cm ravno, tj. 84 obim
   - sjedalo (18 cm ispod pojasa) 50 / 100
   - bedro (2,5 cm ispod međunožja) 30 / 60
   - koljeno 20 / 40
   - otvor nogavice 15,5 / 31
   - visina struka sprijeda 26 i straga 37,5
2. **Unutrašnja dužina za svaku L oznaku**: L30 = 76,2, L32 = 81,3, L34 = 86,4 cm.
3. **Tkanina**: sastav (92 % pamuk, 5,5 % lyocell, 2,5 % elastan), težina u uncama (11 oz), klasa rastezljivosti (stretch), koliko popusti u struku nakon nošenja (~1 cm), da li je sanforizirana.
4. **Kroj i visina struka** (tapered, srednji) i **opis** u par rečenica.
5. **Zalihe po SKU-u** (boja × W × L) i ažuriranje stanja.
6. **Nakon lansiranja**: za svaku narudžbu bilježiti povrat i zamjenu i razlog („premalo“ ili „preveliko“). Iz toga se brendovima i modelima koriguje `labelOffsetCm` i ciljani luft.

Dovoljno je izmjeriti jedan komad po veličini i modelu. Gradacija po veličinama obično je pravilna, pa i djelimično mjerenje (npr. 30, 32, 34) uz interpolaciju daje upotrebljiv rezultat.
