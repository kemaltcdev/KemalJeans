# KEMAL JEANS: frontend (demo)

Multibrend web prodavnica muških farmerki, pantalona i kaiševa za BiH. Interfejs je na bosanskom, cijene su u KM, a plaćanje je pouzećem. Ova faza obuhvata samo frontend: sve radi lokalno na demo podacima, a narudžbe se nigdje ne šalju.

## Pokretanje

```bash
npm install
npm run dev          # http://localhost:3000
```

Na telefonu u istoj Wi-Fi mreži otvorite `http://<IP-računara>:3000` (Next ispisuje adresu kao „Network“).

Ostale komande:

```bash
npm run build && npm start   # produkcijski build
npm run typecheck            # TypeScript
npm test                     # Vitest: logika preporuke veličine (18 testova)
npm run test:e2e             # Playwright: kupovina, sačuvano i pomoć, na mobilnom i desktop prikazu
```

## Tech stack i zašto

| Odluka | Korist za ovaj shop |
|---|---|
| **Next.js 16.4 (App Router, Cache Components, Turbopack)** | Katalog i stranice proizvoda se generišu unaprijed, pa se proizvod pojavljuje odmah. Prefetch linkova daje gotovo trenutan prelaz iz kataloga na proizvod. Kasnije se backend priključuje na istom mjestu (Server Components, Route Handlers). |
| **React 19.3 `<ViewTransition>`** | Fotografija iz kataloga se „pretopi“ u veliku fotografiju proizvoda, bez dodatne biblioteke za animacije. |
| **`next/image` (AVIF/WebP, responsive `sizes`, `preload` za LCP)** | Telefon preuzima sliku tačno one veličine koja mu treba, a hero i prva fotografija proizvoda učitavaju se prioritetno. |
| **Tailwind CSS 4.3** (tokeni u `@theme`) | Jedan dizajn sistem: boje, staklo (frosted glass), kvadratni oblici. Mali CSS, bez runtime troška. |
| **Zustand 5 + localStorage** | Korpa i „Moja mjera“ preživljavaju osvježavanje stranice. Nijedan dio stanja ne ovisi o serveru, pa se kasnije lako sinhronizuje s API-jem. |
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

## Gdje se demo podaci mijenjaju stvarnim

| Šta | Fajl |
|---|---|
| Katalog (brendovi, proizvodi, varijante, mjere, zalihe, slike) | `src/lib/catalog/demo-data.ts`, učitava ga **samo** `src/lib/catalog/repository.ts`. Zamijenite `load()` pozivom vašeg API-ja/ERP izvoza; oblik podataka provjerava `src/lib/catalog/schema.ts`. |
| Cijena dostave (demo 8 KM) | `src/lib/checkout/config.ts` |
| Pravila zamjene veličine (demo: 14 dana, nenošeno, s etiketama) | `src/lib/checkout/config.ts`, polje `exchange`. Jedna izmjena mijenja tekst na proizvodu, u korpi, mini korpi i footeru; `null` ga sakriva svuda. |
| Slanje narudžbe | `src/components/checkout/checkout-view.tsx`, funkcija `submit` (označeno komentarom) |
| Podaci o firmi, kontakt, rok dostave (sada placeholderi „unijeti“) | `src/lib/shop/config.ts`, objekat `shopInfo`. Dok je `demo: true`, stranice Kontakt, Dostava i Uslovi prikazuju napomenu da su podaci privremeni. |
| Adresa sajta (canonical, sitemap, pregled linka na društvenim mrežama) | varijabla okruženja `NEXT_PUBLIC_SITE_URL`, npr. `https://kemaljeans.ba` |
| Kratak opis brenda (lista „Brendovi“ na početnoj) | polje `about` u `src/lib/catalog/demo-data.ts` |
| Tekstovi Uslova kupovine i Privatnosti | `src/app/uslovi-kupovine/page.tsx`, `src/app/privatnost/page.tsx` (nacrt; pregleda ga pravnik) |
| Fotografije | `public/demo/photos/` (Unsplash, izvori u `public/demo/CREDITS.md`) |
| Povrati i zamjene po veličini (za kalibraciju) | polje `fitFeedback` u `Product` shemi, popunjava se nakon lansiranja |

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
