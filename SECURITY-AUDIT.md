# KEMAL JEANS — sigurnosni pregled (audit)

Datum: 26. 11. 2026. Pregled je rađen nad kodom u ovom repozitoriju, nad konfiguracijom (Docker,
Caddy, CI) i napadima na lokalnu produkcijsku verziju s testnom bazom. Pravi server, domena,
e-mail domena i GitHub repozitorij još ne postoje, pa ono što zavisi od njih nije moglo biti
provjereno; to je navedeno kao „čeka infrastrukturu“.

Ovo **nije** ocjena „potpuno sigurno“. Automatski testovi i napadi pokazuju da opisane zaštite
rade; ne dokazuju da drugih propusta nema. Prije prave objave preporučujemo nezavisan pregled.

Statusi: **PROVJERENO** (implementirano i dokazano testom ili pokretanjem) · **IMPLEMENTIRANO**
(u kodu, bez dokaza u pravom okruženju) · **DJELIMIČNO** · **NIJE** · **ČEKA INFRASTRUKTURU** ·
**NE ODNOSI SE**.

---

## 1. Sažetak

Shop je mala Next.js 16 aplikacija s PostgreSQL-om. Prodaja ide samo pouzećem, kupci nemaju
korisničke račune, a admin je jedan vlasnik. Zbog toga velik dio standardne liste (kartice, PCI DSS,
registracija kupaca, JWT/OAuth, kuponi, AI) ne postoji kao površina napada.

U ovom pregledu nađeno je i popravljeno 10 problema (tabela u odjeljku 5). Nijedan nije kritičan.
Najozbiljniji je bio da je jedna lažna narudžba pouzećem mogla zaključati velike količine zaliha.

Lokalni napad na produkcijsku verziju: **62/62 napada odbijeno**, plus 12 provjera kroz preglednik
(prijava, 2FA, CSP). Testovi: 213 unit (na pravoj PostgreSQL bazi) i 57 e2e (Playwright, telefon i desktop).

**Spremnost**: kod je spreman za objavu. Ostaju ručni koraci na serveru, domeni, e-mailu i
GitHubu (odjeljak 9), i dok oni nisu urađeni, shop ne treba puštati javno.

## 2. Arhitektura

```
Kupac / admin ──HTTPS──> Caddy (TLS, limiti, pravi IP) ──127.0.0.1:3000──> Next.js (Docker, read-only, kemal_app)
                                                                              │
                                                     PostgreSQL 17 (Docker, samo 127.0.0.1) <── migrate (vlasnik baze, jednokratno)
                                                                              │
                                                     backup (Docker, dnevno, šifrovano age javnim ključem)
Vanjski servisi: Resend (e-mail), opcionalno S3/R2 (slike), opcionalno Plausible/Umami, Have I Been Pwned (samo prefiks hash-a)
```

- Stranice i podaci: React Server Components; sve izmjene idu kroz Server Actions (POST, provjera Origin zaglavlja).
- Admin: skrivena adresa prijave (`ADMIN_LOGIN_PATH`); sesije su nasumični tokeni, u bazi se čuva SHA-256; argon2id lozinke; TOTP 2FA.
- Kupac: korpa, sačuvano i mjere za vodič su u localStorage preglednika (bez ličnih tokena); narudžba ide serveru, koji sve preračunava.

## 3. Model prijetnji (STRIDE, sažeto)

| Prijetnja | Gdje | Zaštita |
|---|---|---|
| **S**poofing: lažni admin | prijava | skrivena adresa, argon2id, 5 pokušaja / 15 min po IP-u i e-mailu, obavezna 2FA u produkciji, provjera procurjelih lozinki, e-mail pri prijavi s novog uređaja |
| **T**ampering: cijena, količina, dostava | narudžba | server računa sve iz baze; ograničenja 5/10 komada; atomično skidanje zaliha s zaključavanjem redova |
| **T**ampering: dnevnik | baza | uloga `kemal_app` ne smije UPDATE/DELETE na `admin_audit` |
| **R**epudiation | admin | dnevnik aktivnosti s osobom, vremenom, IP-om i uređajem |
| **I**nformation disclosure: podaci kupaca | admin, status narudžbe | admin samo uz sesiju i 2FA; status samo uz token od 256 bita; CSV izvoz se bilježi; zalihe skrivene iznad 10 |
| **D**enial of service | narudžbe, server | limiti po IP-u i telefonu, crna lista, timeout upita, Docker limiti, Caddy timeouti; volumetrijski DDoS tek uz Cloudflare |
| **E**levation of privilege | Server Actions, baza | `requireAdmin` u svakoj akciji (ne samo proxy); shop bez ovlasti nad strukturom baze; kontejner bez root-a i Linux dozvola |

## 4. Površina napada

| Ulaz | Ko | Zaštita |
|---|---|---|
| Javne stranice (`/`, katalog, proizvod, vodič, pomoć) | svi | samo čitanje; React escaping; CSP |
| `placeOrderAction` | svi | zod validacija, honeypot, limiti, cijene sa servera, crna lista, ključ protiv duplih narudžbi |
| `requestStockAlertAction` | svi | zod, 10/h po IP-u, otvorene obavijesti po e-mailu |
| `reportFitAction` | vlasnik tokena | token 64 hex, stavka mora pripadati narudžbi, samo poslane/isporučene |
| `/narudzba/status/[token]` | vlasnik tokena | 256-bitni token, bez ličnih podataka za pogrešan token |
| `/media/*` | svi | dozvoljeni segmenti, ekstenzije, provjera da putanja ostaje u mapi |
| `/api/health` | svi | vraća samo `{ok}` |
| `/.well-known/security.txt` | svi | statički tekst iz podešavanja |
| Tajna adresa prijave, `loginAction` | napadač koji je zna | limit pokušaja, argon2id, 2FA, ista poruka za sve greške |
| `/admin/*`, 21 admin Server Action, `/admin/narudzbe/izvoz` | admin | proxy (404 bez sesije) **i** `requireAdmin` u svakoj akciji; 2FA obavezna; dnevnik |
| Upload fotografija (admin) | admin | 15 MB, MIME + stvarni format (sharp), ponovno kodiranje u WebP, bez metapodataka, nasumično ime |

## 5. Nađeni i popravljeni problemi

| # | Ozbiljnost | CVSS 3.1 (procjena) | Problem | Popravak | Dokaz |
|---|---|---|---|---|---|
| 1 | MEDIUM | 5.3 (AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:L) | Jedna lažna narudžba pouzećem je mogla tražiti 20 komada × 50 stavki i zaključati zalihe | Najviše 5 istog artikla i 10 ukupno (`src/lib/checkout/limits.ts`, server provjera u `create.ts`) | unit test; napad „qty 6 / 15 komada“ odbijen |
| 2 | MEDIUM | — (pojačava druge propuste) | Shop se spajao na bazu kao vlasnik (superuser) | Uloga `kemal_app` samo za podatke; migracije u zasebnom servisu (`scripts/db-roles.mjs`, compose `migrate`) | unit testovi uloge; pravi Docker stack: `DROP TABLE` i brisanje dnevnika odbijeni iz kontejnera prodavnice |
| 3 | MEDIUM | — | Admin bez 2FA: ukradena lozinka = puni pristup | TOTP 2FA, obavezna u produkciji, zaštita od ponovne upotrebe koda | unit testovi (RFC 6238 vektori); tok u pregledniku; produkcijski kontejner preusmjerava na „Račun“ |
| 4 | LOW | — | Nema traga ko je šta promijenio u adminu | Dnevnik aktivnosti + e-mail vlasniku pri sigurnosnim događajima | unit testovi; zapis prijave u produkcijskom kontejneru |
| 5 | LOW | — | Backup baze nije šifrovan | age, šifrovanje javnim ključem (`scripts/backup.sh`) | backup → u fajlu nema čitljivog teksta → vraćanje s ključem identično; bez ključa odbija |
| 6 | LOW | — | CSP nije ograničavala skripte ni slanje podataka | `script-src 'self'`, `connect-src 'self'` (+ analitika), COOP, bez `X-Powered-By` | unit testovi; napad provjerava zaglavlja; 0 CSP grešaka na stranicama |
| 7 | LOW | — | Preglednik je dobijao tačno stanje zaliha | Najviše 10 po veličini (`VISIBLE_STOCK`) | unit test |
| 8 | LOW | — | Lažni podaci i neozbiljni kupci bez alata | Istorija broja telefona, oznake u listi, crna lista, provjera grada i poštanskog broja | unit testovi; provjera u pregledniku |
| 9 | INFO | — | Ulica i grad bez gornje granice dužine | 120 / 60 / e-mail 120 | unit test |
| 10 | INFO | — | Nova admin lozinka je mogla biti poznata procurjela | Have I Been Pwned (k-anonimnost) | unit testovi; uživo: „password123“ viđena 2.266.677 puta |

## 6. Preostali rizici (svjesno prihvaćeni ili za kasnije)

| Rizik | Ozbiljnost | Zašto još postoji / šta treba |
|---|---|---|
| CSP dozvoljava `'unsafe-inline'` za skripte | LOW | Next.js umeće inline skripte; nonce bi svaku stranicu učinio dinamičnom (sporije, gubi keš). Ubačeni kod i dalje ne može učitati tuđe skripte niti slati podatke van. React escaping je glavna zaštita, a napadi XSS su odbijeni. |
| Limiti po IP-u zavise od ispravnog obrnutog proxyja | MEDIUM dok server nije postavljen | Bez Caddyja (ili s pogrešnim Cloudflare podešavanjem) `X-Forwarded-For` se može krivotvoriti. `deploy/Caddyfile` to rješava. |
| Volumetrijski DDoS i botovi u velikom broju | MEDIUM | Aplikacija ima limite, ali poplavu mrežnog sloja zaustavlja tek Cloudflare (ili sličan servis) ispred servera. Turnstile (CAPTCHA) nije uveden da ne smeta kupcima; uvesti tek ako se jave botovi. |
| TOTP tajna je u bazi nešifrovana | LOW | Napadač bi trebao krađu baze **i** probijanje argon2id lozinke. Moguće je dodati šifrovanje ključem iz okruženja. |
| Jedan admin račun, bez uloga zaposlenih | LOW | Za jednog vlasnika je dovoljno; uloge (zaposleni bez izvoza i cijena) dodati kad se zaposli neko. |
| Lični podaci iz narudžbi čuvaju se neograničeno | LOW (pravno) | Rok određuje knjigovođa; poslije toga anonimizirati stare narudžbe. |
| `drizzle-kit` (alat za razvoj) ima 4 umjerena upozorenja (esbuild) | INFO | Ne ide na server; Dependabot će ponuditi ažuriranje. |
| E-mail upozorenja ne rade bez Resend ključa | LOW | Postaviti `RESEND_API_KEY` i domenu. |
| Pravi server, TLS, DNS, e-mail domena | — | Ništa od toga još ne postoji; provjeriti poslije postavljanja (SSL Labs, Observatory). |

## 7. Kontrolna lista (po odjeljcima zadate liste)

### 01. Sprečavanje napada
| Kontrola | Status | Napomena |
|---|---|---|
| SQL injection | PROVJERENO | Drizzle s parametrima; jedini sirovi SQL (`riskTags`, uloge) koristi parametre ili `format(%I,%L)`; napad `' OR 1=1--` odbijen |
| XSS, izlazno kodiranje | PROVJERENO | React escaping; 3 mjesta s `dangerouslySetInnerHTML`: dva JSON-LD bloka escapuju `<`, a treći je stalni CSS fontova bez korisničkih podataka; napadi odbijeni |
| CSRF | PROVJERENO | Server Actions provjeravaju Origin; napad s tuđe stranice odbijen; kolačić SameSite=Lax |
| Path traversal / LFI | PROVJERENO | `/media`: dozvoljeni znakovi, ekstenzije, `resolve` provjera; 4 napada odbijena |
| Open redirect, Host header | PROVJERENO | Preusmjerenja samo na vlastite putanje; krivotvoreni `X-Forwarded-Host` ignorisan; Caddy služi samo pravu domenu |
| Clickjacking | PROVJERENO | `X-Frame-Options: DENY`, `frame-ancestors 'none'` |
| Mass assignment, prototype pollution | PROVJERENO | zod šeme (strogo navedena polja) na svim ulazima; nema dubokog spajanja korisničkih objekata |
| Race condition / TOCTOU (zalihe, 2FA kod) | PROVJERENO | Zaključavanje redova u transakciji (test „dvije narudžbe za zadnji komad“); kod 2FA atomično zauzima korak |
| ReDoS | IMPLEMENTIRANO | Regexi su jednostavni i bez ugniježđenih kvantifikatora; ulazi su ograničeni po dužini |
| Header injection, response splitting | PROVJERENO | Zaglavlja su konstante; e-mail ide kroz API (bez SMTP zaglavlja iz unosa); dnevnik briše prelome reda (test) |
| Unicode i kodiranje | IMPLEMENTIRANO | UTF-8 svuda; validacija nakon `trim`; poštanski broj samo cifre |
| HTTP parameter pollution | IMPLEMENTIRANO | `searchParams.get` uzima jednu vrijednost; akcije koriste tipiziran JSON |
| Web cache poisoning / deception | IMPLEMENTIRANO | Admin i status: `no-store`; keš ključevi ne zavise od zaglavlja; bez CDN-a za sada |
| DNS rebinding | IMPLEMENTIRANO | Caddy prihvata samo pravu domenu; `allowedDevOrigins` vrijedi samo za razvoj |
| SSRF, RFI | NE ODNOSI SE | Server ne preuzima URL-ove koje unosi korisnik (slike samo s vlastitog S3 hosta) |
| RCE, command injection | NE ODNOSI SE | Nema pokretanja komandi iz unosa; upload se ponovo kodira |
| XXE, SSTI, nesigurna deserijalizacija, NoSQL | NE ODNOSI SE | Nema XML-a, template engina, `eval`-a ni NoSQL baze |
| HTTP request smuggling | ČEKA INFRASTRUKTURU | Caddy (HTTP/1.1, HTTP/2) ispred Node-a; provjeriti na serveru |

### 02. Autentikacija
| Kontrola | Status | Napomena |
|---|---|---|
| Argon2id, jedinstvena so | PROVJERENO | `@node-rs/argon2`, OWASP parametri; so je dio hash-a |
| Politika lozinke | PROVJERENO | najmanje 12 znakova, do 500, provjera procurjelih (HIBP) |
| MFA, obavezna za admina | PROVJERENO | TOTP; obavezna u produkciji (`ADMIN_REQUIRE_2FA`) |
| Brute force, credential stuffing, password spraying | PROVJERENO | 5 grešaka po IP-u i po e-mailu / 15 min; pogrešni 2FA kodovi se broje |
| Enumeracija računa, timing napad | PROVJERENO | ista poruka; lažna argon2 provjera za nepostojeći e-mail; `timingSafeEqual` za kodove |
| Upozorenje na sumnjivu prijavu | IMPLEMENTIRANO | e-mail pri prijavi s novog uređaja ili IP-a (unit test; stvarno slanje traži Resend) |
| Ponovna potvrda za osjetljive radnje | PROVJERENO | promjena lozinke i uključivanje/isključivanje 2FA traže lozinku (2FA i kod) |
| Oporavak računa | IMPLEMENTIRANO | `npm run admin:2fa-off` i `admin:create` samo uz pristup serveru |
| Passkeys / WebAuthn | NIJE | TOTP je dovoljan za jednog admina; moguće dodati kasnije |
| Rizik-bazirana prijava (lokacija, uređaj) | DJELIMIČNO | Novi uređaj → e-mail; nema blokiranja po riziku |
| Registracija, potvrda e-maila, reset lozinke kupca, OAuth | NE ODNOSI SE | Kupci nemaju račune; admin reset ide preko servera |

### 03. Sesije i tokeni
| Kontrola | Status | Napomena |
|---|---|---|
| HttpOnly, Secure, `__Host-`, SameSite | PROVJERENO | kolačić provjeren u produkcijskom kontejneru (`__Host-kj_admin`, secure) |
| Neaktivnost 12 h, apsolutno 7 dana, opoziv, odjava svuda | PROVJERENO | unit testovi |
| Nova sesija pri prijavi (fiksacija), kriptografski ID | PROVJERENO | 32 nasumična bajta; token se nikad ne prima od klijenta prije prijave |
| Poništavanje sesija nakon promjene lozinke i uključenja 2FA | PROVJERENO | unit testovi |
| Bez tokena u localStorage | PROVJERENO | localStorage drži samo korpu, sačuvano i mjere |
| JWT, refresh tokeni | NE ODNOSI SE | ne koriste se |

### 04. Ovlasti
| Kontrola | Status | Napomena |
|---|---|---|
| Provjera na serveru u svakoj akciji, „deny by default“ | PROVJERENO | `requireAdmin` u svih 20 admin akcija i izvozu (odjava samo briše vlastitu sesiju); napad direktnim pozivom akcija odbijen |
| IDOR / BOLA (narudžba, ocjena veličine) | PROVJERENO | token + provjera pripadnosti stavke |
| Najmanje ovlasti u bazi i kontejneru | PROVJERENO | `kemal_app`; kontejner read-only, bez dozvola, bez root-a |
| RBAC (više uloga) | NIJE | jedan vlasnik; kolona `role` postoji za kasnije |

### 05. API
| Kontrola | Status | Napomena |
|---|---|---|
| Validacija šema | PROVJERENO | zod na svim javnim akcijama |
| Rate limiting po IP-u, telefonu i e-mailu | PROVJERENO | narudžbe, obavijesti o zalihama, prijava (u bazi, pa vrijedi i za više procesa) |
| Veličina tijela, timeouti | PROVJERENO | Next 16 MB (20 MB u Caddyju); 20 MB zahtjev odbijen; timeout upita 15 s |
| Idempotency ključ | PROVJERENO | narudžba (test „isti ključ, jedna narudžba“) |
| CORS | PROVJERENO | nema CORS zaglavlja, pa preglednik blokira tuđe stranice; Server Actions provjeravaju Origin |
| Nepoznate metode, akcije, ID-evi | PROVJERENO | nepoznat ID akcije odbijen |
| Webhooks, API ključevi, GraphQL | NE ODNOSI SE | nema ih |

### 06. HTTP zaglavlja
| Kontrola | Status | Napomena |
|---|---|---|
| CSP (bez nonce-a), frame-ancestors, HSTS, nosniff, XFO, Referrer, Permissions, COOP | PROVJERENO | `src/lib/security/headers.ts`, napad provjerava zaglavlja |
| Bez `X-Powered-By` i `Server` | PROVJERENO (X-Powered-By) / IMPLEMENTIRANO (Server, Caddy) | |
| `no-store` za osjetljive odgovore | PROVJERENO | admin, status narudžbe, izvoz |
| CSP nonce/hash, izvještaji o kršenju CSP-a | NIJE | vidi rizik „unsafe-inline“; izvještaji po želji kasnije |
| COEP, CORP | NIJE | COEP bi blokirao slike s drugih hostova (S3); korist je mala |
| SRI | NE ODNOSI SE | sve skripte su s vlastitog hosta; analitika (ako se uključi) se mijenja sama |

### 07. DDoS i botovi
| Kontrola | Status | Napomena |
|---|---|---|
| Limiti, zaštita od zaključavanja zaliha, crna lista | PROVJERENO | |
| Slow HTTP, ograničenja konekcija i resursa | IMPLEMENTIRANO | Caddy timeouti (validiran fajl), Docker memorija, procesor i broj procesa (pokrenuto) |
| WAF, mrežni DDoS, skrivanje IP-a servera, Turnstile | ČEKA INFRASTRUKTURU | Cloudflare (`deploy/SERVER.md`) |

### 08. Server
| Kontrola | Status | Napomena |
|---|---|---|
| Kontejneri bez root-a, read-only, bez dozvola, limiti | PROVJERENO | stvarni kontejner: upis u sistem odbijen, stranice rade |
| Baza samo na 127.0.0.1, odvojeni korisnici | PROVJERENO | compose; pravi stack |
| Greške bez stack trace-a | PROVJERENO | napad s pokvarenim tijelom |
| SSH ključ, bez root-a, firewall, zakrpe, IDS (CrowdSec) | ČEKA INFRASTRUKTURU | `deploy/SERVER.md` |

### 09. TLS, DNS, domena
Sve **ČEKA INFRASTRUKTURU**: TLS 1.2/1.3 i automatska obnova certifikata su u `deploy/Caddyfile`
(validiran). CAA, DNSSEC, zaključavanje domene i 2FA kod registrara su opisani u `deploy/SERVER.md`.

### 10. Baza
| Kontrola | Status | Napomena |
|---|---|---|
| Parametrizovani upiti, ORM | PROVJERENO | |
| Ograničene ovlasti, bez superusera za aplikaciju | PROVJERENO | |
| Timeout upita i transakcija, ograničenje konekcija (10) | PROVJERENO | test s upitom od 16 s |
| Ograničenja i transakcije (FK, jedinstvenost, zaključavanje) | PROVJERENO | |
| Šifrovan backup | PROVJERENO | |
| Šifrovanje u mirovanju (disk), TLS do baze | ČEKA INFRASTRUKTURU / NE ODNOSI SE | Šifrovanje diska je posao hostinga. Baza je na istom serveru, preko Docker mreže, pa TLS do baze nije potreban. |
| Revizija upita u bazi (pgaudit) | NIJE | dnevnik aktivnosti pokriva admin radnje |

### 11. Admin panel
| Kontrola | Status | Napomena |
|---|---|---|
| Obavezna 2FA, istek sesije, dnevnik, upozorenja na prijavu | PROVJERENO / IMPLEMENTIRANO (e-mail) | |
| Revizija cijena, zaliha i narudžbi | PROVJERENO | dnevnik staro → novo |
| Izvoz podataka se bilježi | PROVJERENO | |
| Potvrda osjetljivih radnji | PROVJERENO | uklanjanje varijanti sa zalihama traži potvrdu; otkazivanje je eksplicitno |
| Pojedinačni računi zaposlenih, uloge, VPN/Zero Trust | NIJE | jedan vlasnik; Cloudflare Access po želji |

### 12. Poslovna logika (e-commerce)
| Kontrola | Status |
|---|---|
| Cijene, dostava, ukupni iznos, valuta i zaokruživanje na serveru | PROVJERENO (napadi „1 KM“ i „besplatna dostava“ odbijeni) |
| Negativna i prevelika količina, validacija varijante, SKU i veličine | PROVJERENO |
| Atomične zalihe, utrke, duple narudžbe | PROVJERENO |
| Lažne narudžbe, zloupotreba pouzeća, limiti, crna lista, istorija kupca | PROVJERENO |
| Nepogodiv token za praćenje, dozvoljeni prelazi statusa | PROVJERENO |
| Kuponi, poklon-kartice, bodovi, recenzije, povrat novca karticom | NE ODNOSI SE |

### 13. Plaćanje
**NE ODNOSI SE**: plaćanje je samo pouzećem, pa podaci o karticama ne postoje. Kad se uvede plaćanje
karticom: hosted checkout banke ili procesora, provjera webhook potpisa i iznosa na serveru,
nikad povjerenje u „uspjeh“ iz preglednika.

### 14. Upload
| Kontrola | Status |
|---|---|
| Veličina, MIME, stvarni format, ponovno kodiranje, brisanje EXIF-a, nasumična imena, samo admin | PROVJERENO (postojeći testovi `process.test.ts` + e2e upload) |
| Granica dimenzija i dekompresijske bombe | IMPLEMENTIRANO (zadana granica sharp-a od 268 megapiksela, `failOn: error`, smanjenje na 2400 px) |
| SVG | PROVJERENO (nije dozvoljen) |
| Antivirus | NE ODNOSI SE (slike se dekodiraju i ponovo kodiraju; original se ne čuva) |

### 15. Next.js
| Kontrola | Status |
|---|---|
| `server-only` moduli, pristup podacima samo na serveru | PROVJERENO |
| Autorizacija u akcijama, ne samo u proxyju | PROVJERENO |
| Nema tajni u `NEXT_PUBLIC_*` | PROVJERENO (samo adresa sajta i analitika) |
| Source mape u produkciji | PROVJERENO (isključene, zadano) |
| Dozvoljeni hostovi za slike | PROVJERENO (samo vlastiti S3) |

### 16–17. Tajne i paketi
| Kontrola | Status |
|---|---|
| Nema tajni u gitu | PROVJERENO (gitleaks preko 27 commitova: 0 nalaza) |
| Skeniranje tajni u CI-ju | IMPLEMENTIRANO (`.github/workflows/ci.yml`) |
| `npm audit` (produkcija) | PROVJERENO (0 ranjivosti) |
| Lockfile, `npm ci` | PROVJERENO |
| Dependabot (npm, Actions, Docker) | IMPLEMENTIRANO (aktivira se s GitHub repozitorijem) |
| Pre-commit skeniranje na računaru | NIJE (pokriva CI) |
| SBOM | NIJE (po želji: `npm sbom`) |

### 18. GitHub i CI/CD
| Kontrola | Status |
|---|---|
| Workflowi s minimalnim ovlastima, akcije vezane za SHA, bez spremljenih kredencijala | PROVJERENO (`actionlint` bez grešaka) |
| CodeQL (security-extended), dependency review | IMPLEMENTIRANO |
| Privatan repo, 2FA, zaštita grane, secret scanning i push protection | ČEKA INFRASTRUKTURU |

### 19. E-mail
| Kontrola | Status |
|---|---|
| Bez ubacivanja zaglavlja (API, ne SMTP); bez osjetljivih podataka u porukama | PROVJERENO |
| SPF, DKIM, DMARC; 2FA na e-mail računu | ČEKA INFRASTRUKTURU |

### 20. Privatnost
| Kontrola | Status |
|---|---|
| Minimalni podaci, bez praćenja kolačićima (analitika bez kolačića) | PROVJERENO |
| Rokovi čuvanja i automatsko brisanje | PROVJERENO (unit test) za tehničke podatke; narudžbe čeka knjigovođu |
| Bez ličnih podataka u dnevniku (broj narudžbe umjesto telefona) | PROVJERENO |
| Mjere tijela samo u pregledniku kupca | PROVJERENO |
| Pravni pregled (zakon BiH o zaštiti ličnih podataka, GDPR za kupce iz EU) | ČEKA (pravnik) |

### 21. Nadzor
| Kontrola | Status |
|---|---|
| Log grešaka u adminu + e-mail (najviše jednom na sat) | PROVJERENO (postojeće) |
| Dnevnik admin aktivnosti, upozorenja | PROVJERENO |
| Uptime, praćenje SSL-a, Sentry | ČEKA INFRASTRUKTURU |

### 22. Backup
| Kontrola | Status |
|---|---|
| Dnevni automatski, šifrovan, test povrata | PROVJERENO |
| Kopija van servera (3-2-1), nepromjenjiva kopija | ČEKA (vlasnik / hosting) |

### 23. Testiranje
| Kontrola | Status |
|---|---|
| Ručni i automatski napadi, poslovna logika, sesije, upload, admin | PROVJERENO (odjeljak 8) |
| SAST (CodeQL), SCA (npm audit, Dependabot) | IMPLEMENTIRANO / PROVJERENO |
| DAST alatima (OWASP ZAP), test opterećenja (k6), SSL Labs | NIJE / ČEKA (na staging serveru) |
| Nezavisan pregled | PREPORUČENO prije objave |

### 24. Arhitektura i incidenti
| Kontrola | Status |
|---|---|
| Model prijetnji, površina napada, dokumentacija | PROVJERENO (ovaj dokument, SECURITY.md) |
| security.txt | PROVJERENO (objavljuje se uz pravi e-mail) |
| Hitno: odjava svuda, isključenje 2FA preko servera, promjena lozinke | PROVJERENO |
| Plan za incidente | odjeljak 10 |

### 25–26. AI i vanjski servisi
AI isprobavanje **NE ODNOSI SE** (vodič računa u pregledniku, nema slika kupaca ni AI servisa).
Vanjski servisi: Resend (samo e-mail adrese kupaca koji ih upišu), opcionalno S3 i analitika
bez kolačića, te Have I Been Pwned (samo prefiks hash-a). Meta Pixel i Google Analytics se ne koriste.

## 8. Dokazi (testovi)

| Šta | Rezultat |
|---|---|
| TypeScript | bez grešaka |
| Unit testovi (Vitest, prava PostgreSQL) | 213 prolazi, 40 fajlova |
| E2E (Playwright, telefon i desktop, produkcijski build) | 57 prolazi, 3 preskočena (postojeći uslovni testovi) |
| Napad na produkcijski build (`placeOrderAction`, admin akcije, zaglavlja, traversal, XSS, CSRF, flood…) | 62/62 odbijeno |
| Napad kroz preglednik (pogađanje lozinke, cijeli tok 2FA, CSP) | 12/12 |
| Produkcijski Docker stack (migrate → `kemal_app` → shop) | shop radi kao `kemal_app`, ne vidi lozinku vlasnika, `DROP TABLE` i `DELETE admin_audit` odbijeni |
| Read-only kontejner | stranice i obrada slika rade; upis u sistem odbijen |
| Backup | šifrovan → povrat identičan (15/2/479) → bez ključa odbijen |
| gitleaks (cijela istorija) | 0 nalaza |
| actionlint, `caddy validate`, `docker compose config` | bez grešaka |
| `npm audit --omit=dev` | 0 ranjivosti |

## 9. Ručni koraci prije objave

Detalji su u `SECURITY.md` i `deploy/SERVER.md`.

1. Server: SSH samo ključem, bez root-a, firewall (22/80/443), automatske zakrpe, CrowdSec ili fail2ban.
2. `.env.production` (`chmod 600`): `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, dug `ADMIN_LOGIN_PATH`, https `NEXT_PUBLIC_SITE_URL`, Resend, `BACKUP_AGE_RECIPIENT`.
3. Ključ za backup napraviti na svom računaru i čuvati na dva mjesta van servera.
4. Caddy s `deploy/Caddyfile`, a zatim provjera na SSL Labs i Mozilla Observatory.
5. Prva prijava, pa odmah 2FA. U Podešavanja upisati pravi e-mail i telefon prodavnice.
6. Domena: zaključavanje, 2FA, CAA, DNSSEC. E-mail: SPF, DKIM, DMARC.
7. GitHub: privatan repo, 2FA, zaštita grane `main`, secret scanning i push protection.
8. Uptime monitor na `/api/health`. Po želji Cloudflare ispred servera.
9. Knjigovođa: rok čuvanja narudžbi. Pravnik: uslovi kupovine i privatnost.

## 10. Postupak pri incidentu

1. **Sumnja na upad u admin** (e-mail „Nova prijava“ koju niste napravili, čudni unosi u Dnevniku): promijenite lozinku, kliknite „Odjavi se svuda“ i provjerite 2FA. Pregledajte Dnevnik: cijene, zalihe, izvoz.
2. **Izgubljen telefon s 2FA**: na serveru `npm run admin:2fa-off -- e-mail`, prijava lozinkom, ponovo uključiti 2FA.
3. **Procurjela tajna** (`.env.production`, Resend ili S3 ključ): odmah je zamijeniti kod servisa, ažurirati `.env.production`, `docker compose ... up -d`. Za lozinku baze promijeniti i `APP_DB_PASSWORD`; `migrate` postavlja novu lozinku sam.
4. **Lažne narudžbe u valu**: blokirati brojeve iz narudžbi, otkazati ih (zalihe se vraćaju), po potrebi smanjiti `ORDER_LIMIT_PER_IP` i uključiti Cloudflare „Under attack“.
5. **Kompromitovan server**: isključiti ga s mreže, podići novi server po `deploy/SERVER.md`, vratiti zadnji šifrovani backup (`scripts/restore.sh`), zamijeniti SVE tajne i obavijestiti kupce ako su lični podaci izloženi (zakonska obaveza).
6. Nakon svakog incidenta zapisati šta se desilo, uzrok i šta je promijenjeno.

## 11. Raspored održavanja

| Kad | Šta |
|---|---|
| Sedmično | Pregledati Dependabot prijedloge (spojiti kad je CI zelen); pogledati Dnevnik i log grešaka |
| Mjesečno | Provjeriti da backupi nastaju i da je kopija van servera; `npm audit --omit=dev` |
| Svaka 3 mjeseca | Probni povrat backupa u privremenu bazu; pregled prijavljenih uređaja; ažuriranje Next.js / Node / Postgres slika |
| Godišnje | Obnoviti `security.txt` (automatski); ponoviti ovaj pregled; promijeniti lozinke baze |
| Odmah | Sigurnosna zakrpa za Next.js ili React (CISA KEV, GitHub advisories) |

## 12. Procjena spremnosti

Kod i konfiguracija su spremni. Shop smije ići javno tek kad su urađeni koraci 1–7 iz odjeljka 9.
Do tada pravi rizici nisu u kodu, nego u serveru i nalozima koji još ne postoje. Preporučujemo da se
nakon postavljanja na staging serveru pokrenu OWASP ZAP i SSL Labs, a idealno i nezavisni pregled.
