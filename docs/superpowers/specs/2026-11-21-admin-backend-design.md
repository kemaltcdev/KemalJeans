# KEMAL JEANS: backend, baza i admin panel

Datum: 2026-11-21 · Status: odobreno (vlasnik, 2026-11-21: „ok hajde“), dopunjeno Dockerom

## 1. Namjera i zašto

Shop je do sada bio frontend na demo podacima: katalog, cijene i zalihe su u kodu (`src/lib/catalog/demo-data.ts`, `src/lib/checkout/config.ts`, `src/lib/shop/config.ts`), a narudžba ostaje samo u pregledniku kupca. Vlasnik želi pravi shop: **narudžbe stižu do njega, i sve što kupac vidi može mijenjati sam, iz admin panela, bez programera**. Kupci i dalje kupuju bez računa i ne smiju vidjeti da admin postoji.

Ovo mijenja fazu iz PRODUCT.md („Out of scope: database, server API routes, authentication, admin“): ta ograničenja ovim projektom prestaju važiti. Plaćanje ostaje pouzećem; online plaćanje i dalje nije dio projekta.

## 2. Ciljevi, ne-ciljevi, anti-ciljevi

**Ciljevi**
- Narudžba iz checkouta se sprema u bazu, sa provjerom cijene i zaliha na serveru, i pojavljuje se u adminu.
- Admin uređuje: proizvode (sve što stranica proizvoda prikazuje, uključujući mjere, boje, dužine i fotografije), zalihe po varijanti, brendove, narudžbe (statusi, napomene, zamjene veličine) i podešavanja (dostava, uslovi zamjene, podaci o firmi).
- Promjena u adminu se kupcima vidi pri sljedećem otvaranju stranice.
- Login samo za admina, nevidljiv kupcima, otporan na pogađanje lozinke.

**Ne-ciljevi (sada)**
- Online plaćanje, korisnički računi kupaca, više jezika, analitika i kolačići za praćenje.
- Više admin uloga (radnik, magacin). Shema ih dopušta kasnije, ali sada postoji samo vlasnik.
- Uređivanje teksta stranica pomoći i pravnih stranica iz admina (ostaju u kodu; podaci o firmi i dostavi u njima dolaze iz podešavanja).
- Uređivanje sadržaja početne stranice (hero, poredak sekcija) iz admina.

**Anti-ciljevi (neuspjeh i ako „radi“)**
- Kupac na bilo koji način vidi ili nađe admin: link, robots.txt, sitemap, poruka o grešci, preusmjerenje na login.
- Server vjeruje cijeni ili zalihama koje šalje preglednik.
- Narudžba se izgubi ili se isti zadnji komad proda dvaput.
- Admin je generički i spor za svakodnevni rad na telefonu ili računaru.
- Kupac ima sporiji shop nego sada.

## 3. Ograničenja

- Next.js 16.4 (App Router, `cacheComponents: true`, `typedRoutes`), React 19.3, Tailwind 4.3, Zod 4. Pravila iz `node_modules/next/dist/docs/` imaju prednost nad navikama iz starijih verzija (npr. `proxy.ts` umjesto `middleware.ts`, `updateTag` u Server Actions).
- Postojeći oblik podataka (`src/lib/catalog/schema.ts`) ostaje ugovor za UI: baza se mapira u taj oblik, pa komponente shopa ne mijenjamo.
- Lokalni razvoj: PostgreSQL 17 u **Docker** kontejneru (vlasnik ima Docker Desktop). Vlasnikov postojeći PostgreSQL na portu 5432 se ne dira; kontejner sluša na **5433**. Produkcija: bilo koji PostgreSQL 15+ (Neon, vlastiti server ili isti Docker compose). Hosting još nije izabran.
- Jezik admina: bosanski, kao shop. Valuta KM. Vrijeme: Europe/Sarajevo.
- Dizajn admina prati DESIGN.md (Host Grotesk, kvadratni uglovi, ink/stone/paper, crvena samo kao mali znak), ali u Operate modu: gusto, pregledno, brzo.

## 4. Pristupi (razmotreni)

| Pristup | Za | Protiv |
|---|---|---|
| **1. Vlastiti backend u istoj Next.js aplikaciji + PostgreSQL + Drizzle** (izabrano) | Sve je vlasnikovo, bez licenci; admin radi tačno ono što ovaj shop treba (varijante W×L×boja, mjere, zamjene po veličini); postojeće sheme i katalog prelaze direktno. | Najviše posla. |
| 2. Payload CMS ugrađen u aplikaciju | Gotov admin, login i upload za par dana. | Generički izgled; varijante s mjerama i zalihama nespretne; narudžbe ionako vlastiti kod; odstupa od „vlastiti kod“ iz PRODUCT.md. |
| 3. Supabase (baza + auth + storage kao servis) | Manje backend koda. | Zavisnost od jednog servisa za sve; admin se svejedno pravi ručno. |

Vlasnik je izabrao **pristup 1** i prepustio izbor alata („pogledaj šta je najbolje i najkvalitetnije“). Sve odluke u odjeljku 5 su zato označene kao *naša odluka*.

## 5. Kako (odluke)

### 5.1 Baza i pristup podacima — *naša odluka*
- **PostgreSQL** + **Drizzle ORM 0.45** (drajver `postgres` 4.x) + **drizzle-kit 0.31** za migracije. Migracije su SQL fajlovi u `drizzle/`, verzionisane u gitu (`npm run db:generate`, `npm run db:migrate`).
- `DATABASE_URL` u `.env.local` (nije u gitu). Za testove posebna baza `DATABASE_URL_TEST`.

### 5.1a Docker — *naša odluka* (vlasnik: „uradi šta je najbolje“)
- `compose.yaml`, servis `db`: `postgres:17-alpine`, port `5433:5432`, imenovani volumen za podatke, healthcheck, init skripta koja pravi i test bazu `kemal_jeans_test`. Lozinke u njemu su samo za razvoj; `.env.example` ih navodi, `.env.local` ih koristi.
- `npm run db:up` / `db:down` pokreću i gase bazu; `npm run setup` radi `db:up` → `db:migrate` → `db:seed`.
- `Dockerfile` za produkciju (Next.js `output: "standalone"`, višefazni build, korisnik bez root prava) i compose profil `prod` (aplikacija + baza + volumen za fotografije), da se shop može postaviti na bilo koji server sa Dockerom.
- Sav pristup bazi je u `src/server/` sa `import "server-only"`; komponente nikad ne uvoze bazu direktno.

### 5.2 Shema (tabele)
- `brands`: id (slug), name, origin, about, fit_note, label_offset_cm, sort, created/updated.
- `products`: id (slug-id), slug (unique), brand_id, category, name, tagline, description, cut, rise, size_system, price, compare_at_price, is_new, **status** (`draft` | `published` | `archived`), fabric (jsonb, validiran Zod `Fabric`), care, sort, created/updated.
- `product_colors`: product_id, color_id, name, swatch, family, sort.
- `product_images`: id, product_id, color_id (null = sve boje), kind, src, alt, width, height, demo, sort.
- `product_measurements`: product_id, size, waist, hip, thigh, knee, leg_opening, front_rise, back_rise.
- `product_lengths`: product_id, length, inseam.
- `variants`: sku (unique), product_id, color_id, size, length (null za kaiševe), **stock** (int ≥ 0, CHECK).
- `orders`: id, **number** (iz sekvence, prikaz „KJ-1042“), status, customer (ime, telefon, e-mail, adresa, grad, poštanski broj, napomena), subtotal, shipping, total, admin_note, created_at, updated_at.
- `order_lines`: order_id, product_id, sku, **snapshot** naziva, brenda, boje, veličine, dužine i cijene u trenutku narudžbe, qty.
- `order_events`: order_id, at, type (status, napomena, zamjena), from/to, tekst. Puna istorija narudžbe.
- `order_exchanges`: order_line_id, from_size/length, to_size/length, reason (`premalo` | `preveliko` | `drugo`), note, at. Iz ovoga se pune `fitFeedback` brojke po modelu.
- `settings`: jedan red, jsonb validiran Zod shemom: shippingKM, deliveryDays, exchange (dani, kratak tekst, uslov ili isključeno), shopInfo (naziv firme, adresa, JIB, telefon, e-mail, radno vrijeme), notifyEmail.
- `admin_users`: id, email (unique), password_hash (argon2id), name, role (`owner`), created_at, last_login_at.
- `admin_sessions`: id, user_id, **token_hash** (sha-256 tokena; sam token je samo u kolačiću), created_at, expires_at, last_seen_at, ip, user_agent.
- `login_attempts`: ip, email, at, ok. Za ograničenje pokušaja.

### 5.3 Katalog za kupce — *naša odluka*
- `src/lib/catalog/repository.ts` zadržava iste funkcije (`getCatalog`, `getProducts`, `getProduct`, `getBrands`), ali čita iz baze u funkciji sa `"use cache"` + `cacheTag("catalog")` i mapira redove u postojeći Zod `Catalog` (zadnja provjera oblika ostaje). Kupcima idu samo `published` proizvodi.
- Svaka admin izmjena kataloga, zaliha ili podešavanja zove `updateTag("catalog")` (odnosno `updateTag("settings")`) u Server Action-u, pa je sljedeći zahtjev svjež. Stranice ostaju statičke/brze između izmjena.
- `generateStaticParams` za proizvode čita iz baze; novi proizvod bez rebuilda radi kao dinamička ruta (već je `◐ Partial Prerender`).
- Podešavanja (dostava, zamjena, podaci o firmi) se čitaju kroz `getSettings()` (cache tag `settings`) umjesto iz `checkoutConfig` / `shopInfo` konstanti; konstante ostaju samo kao početne vrijednosti za seed.
- `npm run db:seed` puni bazu trenutnim demo katalogom i podešavanjima, pa shop nakon prelaska izgleda isto kao sada.

### 5.4 Narudžba (checkout) — *naša odluka*
- Server Action `placeOrder(input)`: Zod `CheckoutSchema` na serveru; korpa se šalje samo kao `{sku ili productId+boja+W+L, qty}`, **cijene se čitaju iz baze**.
- U jednoj transakciji: `SELECT … FOR UPDATE` nad varijantama, provjera zaliha, umanjenje zaliha, insert narudžbe, stavki i prvog događaja. Ako nešto nije na stanju, ništa se ne upisuje, a kupac dobija poruku po stavci („W32 L32 više nije dostupna, ostalo je 0 kom.“), pa ga korpa vodi na izmjenu kao i danas.
- Cijena dostave dolazi iz podešavanja u trenutku narudžbe i upisuje se u narudžbu.
- Odgovor je broj narudžbe; stranica potvrde prikazuje narudžbu iz lokalnog snimka kao i do sada (bez javnog URL-a narudžbe, da se ne bi mogle pogađati tuđe).
- Zaštita od duplog slanja: idempotency ključ (UUID iz forme) jedinstven u `orders`; ponovljeni zahtjev vraća istu narudžbu.
- Obavijest vlasniku: ako su postavljeni `RESEND_API_KEY` i e-mail za obavijesti u podešavanjima, šalje se kratak e-mail („Nova narudžba KJ-1042, 2 artikla, 259 KM“) nakon upisa; greška pri slanju ne ruši narudžbu. Bez ključa nema e-maila, a admin svejedno prikazuje broj novih narudžbi. *Naša odluka*, jer vlasnik nije odlučio.

### 5.5 Admin pristup i sigurnost — *naša odluka*
- **Skrivena adresa za login**: `ADMIN_LOGIN_PATH` u env (npr. `/ulaz-7f3k9q`, vlasnik ga bira). `proxy.ts` tu adresu prepisuje na interni login.
- **Admin rute** su pod `/admin/...`. Bez važeće sesije `proxy.ts` vraća **običnu 404 stranicu shopa**, ne preusmjerenje na login, tako da `/admin` izgleda kao da ne postoji. Isto važi za direktan pristup internoj login ruti.
- Proxy je samo prva provjera. **Svaka admin stranica i svaki Server Action ponovo provjerava sesiju** u sloju za pristup podacima (`requireAdmin()`), prema Next.js uputstvu za autentifikaciju.
- Nigdje u shopu nema linka na admin; admin nije u `sitemap.xml` ni u `robots.txt` (robots bi ga otkrio). Sve admin odgovore prati `X-Robots-Tag: noindex, nofollow` i `Cache-Control: no-store`.
- Lozinka: **argon2id** (`@node-rs/argon2`). Prvi admin se pravi komandom `npm run admin:create` (traži e-mail i lozinku u terminalu, min. 12 znakova); nema podrazumijevane lozinke ni registracije.
- Sesija: nasumičan 32-bajtni token u kolačiću `__Host-kj_admin` (`HttpOnly`, `Secure` u produkciji, `SameSite=Lax`, `Path=/`), u bazi samo hash. Trajanje 12 h, produžava se aktivnošću, najviše 7 dana. Odjava briše sesiju; „Odjavi sve uređaje“ briše sve.
- Ograničenje pokušaja: nakon 5 neuspjelih prijava sa iste IP adrese ili za isti e-mail u 15 minuta, prijava je blokirana 15 minuta. Poruka greške je uvijek ista („Pogrešan e-mail ili lozinka.“).
- Server Actions već imaju provjeru porijekla zahtjeva (Next.js), pa nije potreban dodatni CSRF token.

### 5.6 Fotografije — *naša odluka*
- Upload kroz admin, provjera tipa (JPEG, PNG, WebP, AVIF) i veličine (do 15 MB), obrada sa **sharp** (rotacija po EXIF-u, najduža strana 2400 px, WebP), zapis širine i visine.
- Skladište iza jednog interfejsa sa dva načina: **lokalni folder** `storage/uploads/` (razvoj i vlastiti server), posluživan kroz rutu `/media/[...]` sa dugim keširanjem; i **S3-kompatibilno** (npr. Cloudflare R2) kada se postave env varijable. Izbor zavisi od hostinga, koji još nije odabran.
- Postojeće demo fotografije u `public/demo/` ostaju i seed ih referencira.

### 5.7 Admin panel (sadržaj) — *naša odluka*, prema dogovorenoj skici
Raspored: lijevi meni (na telefonu donja traka ili meni), sadržaj desno.

- **Pregled**: nove narudžbe (broj), narudžbe danas i promet ove sedmice, varijante na 0 i 1–2 komada, zadnjih 5 narudžbi.
- **Narudžbe**: lista sa filterom po statusu i pretragom (broj, ime, telefon), broj novih u meniju. Detalj: kupac i adresa (dugme za poziv i kopiranje adrese), stavke sa veličinama, iznos, istorija događaja, interna napomena, promjena statusa (`nova → potvrđena → poslana → isporučena`; `otkazana`, `vraćena`), zapis zamjene veličine po stavci sa razlogom. Otkazivanje i povrat nude vraćanje komada na zalihe (potvrda u panelu).
- **Proizvodi**: lista (fotografija, naziv, brend, kategorija, cijena, ukupne zalihe, status), filter i pretraga. Uređivanje u sekcijama: osnovno (naziv, brend, kategorija, kroj, visina struka, opis, tagline), cijena i akcija, tkanina (sastav, oz, rastezljivost, popuštanje, selvedge, održavanje), boje, fotografije (upload, poredak, boja, vrsta, alt tekst), veličine i mjere (tabela W × mjere), dužine (L → unutrašnja dužina), varijante i zalihe, status (nacrt / objavljen / arhiviran) i „Novo“. Provjera istom Zod shemom kao katalog; jasne poruke na bosanskom. Dugme „Pogledaj u shopu“.
- **Zalihe**: jedna tabela svih varijanti (proizvod, boja, W, L, komada) sa brzim unosom, filter „na 0“ / „malo“, i matrica W × L po proizvodu i boji.
- **Brendovi**: lista i uređivanje (naziv, porijeklo, opis, napomena o veličini, odstupanje etikete u cm).
- **Podešavanja**: dostava (cijena, rok), zamjena (uključeno, dani, tekstovi), podaci o firmi i kontakt, e-mail za obavijesti o narudžbama. Uklanja „demo / unijeti“ napomene sa javnih stranica kada su popunjeni.
- **Račun**: promjena lozinke, aktivne sesije, odjava svih.

### 5.8 Testovi
- Vitest nad test bazom: `placeOrder` (zalihe, cijena sa servera, nedostupna stavka, dupli zahtjev, istovremene narudžbe za zadnji komad), ograničenje prijava, provjera sesije, mapiranje baze u `Catalog`.
- Playwright: postojećih 22 testa moraju proći nad bazom; novi testovi: `/admin` bez prijave daje 404; prijava preko skrivene adrese; izmjena cijene u adminu vidljiva u shopu; narudžba iz shopa vidljiva u adminu; promjena statusa i otkazivanje vraća zalihe.

### 5.9 Pravila koja proizlaze iz gornjeg — *naša odluka* (iz provjere dokumenta)
- **Brisanje**: proizvod koji ima narudžbe se ne briše, nego arhivira (nestaje iz shopa, ostaje u istoriji). Proizvod bez narudžbi može se obrisati uz potvrdu. Fotografije se pri tome ne brišu sa diska automatski.
- **ID i slug**: interni ID proizvoda se ne mijenja; slug (adresa stranice) se može mijenjati, a stavke narudžbi čuvaju snimak naziva pa ih promjena ne dira.
- **Veličine i varijante**: dodavanje veličine, dužine ili boje automatski pravi nove varijante sa 0 komada; uklanjanje veličine koja ima zalihe ili narudžbe traži potvrdu, a varijante sa narudžbama se samo isključuju.
- **Zamjena veličine** u narudžbi nudi i ispravku zaliha (vraćena veličina +1, poslana −1), uz potvrdu.
- **Promjena lozinke** odjavljuje sve druge sesije.
- **Novac**: cijene u bazi kao `numeric(10,2)`, u kodu kao broj u KM zaokružen na 2 decimale, kao do sada.
- **Korpa kupca** ostaje u pregledniku (Zustand); ID stavke (`productId|colorId|W|L`) server prevodi u SKU. Stranica potvrde čuva snimak narudžbe sa serverskim brojem i iznosima.
- **Build**: produkcijski build čita bazu (statičke stranice i lista proizvoda), pa okruženje za build mora imati `DATABASE_URL`.
- **Migracija postojećih korpi**: korpa koja pokazuje na nepostojeću varijantu prikazuje postojeću poruku „nije dostupno“.

## 6. Šta je ostavljeno graditelju
- Tačan izgled admin ekrana u okviru DESIGN.md i Operate moda.
- Nazivi fajlova, raspored modula u `src/server/`, oblik Server Action-a.
- Paginacija (od kojeg broja redova), detalji filtera.
- Format SKU-a za nove varijante (prijedlog: `{productId}-{colorId}-{W}-{L}`).

## 7. Šta vlasnik treba dati
- Pokrenut Docker Desktop (baza se diže u kontejneru; lozinka vlasnikovog PostgreSQL-a nije potrebna).
- Skrivenu adresu za login (ili prihvata nasumičnu koju generišemo).
- Kasnije, za produkciju: hosting, i po želji Resend ključ za e-mail obavijesti.
