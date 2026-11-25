# Sigurnost — KEMAL JEANS

Šta prodavnica radi sama, i šta treba uraditi pri postavljanju na server.

## Ugrađene zaštite

**Admin**
- Admin je nevidljiv: `/admin/*` bez važeće sesije vraća stranicu „nije pronađena“; prijava je samo na tajnoj adresi `ADMIN_LOGIN_PATH`.
- Lozinke: argon2id; sesija se u bazi čuva samo kao SHA-256 otisak; kolačić `__Host-`, `HttpOnly`, `Secure`, `SameSite=Lax`; sesija ističe nakon 12 h neaktivnosti, najkasnije za 7 dana.
- Pogađanje lozinke: 5 pogrešnih pokušaja po IP-u ili e-mailu → 15 minuta zaključano. Nepoznat e-mail i pogrešna lozinka daju istu poruku i traju isto.
- **Dvostruka provjera (2FA)**: Admin → Račun → „Uključi dvostruku provjeru“, pa skenirati QR kod u Google ili Microsoft Authenticatoru. Pri prijavi se tada traži i šestocifreni kod. Pogrešni kodovi se broje kao pogrešne lozinke. Isti kod ne radi dvaput. Uključivanje i isključivanje traže lozinku.
- Izgubljen telefon: na serveru pokrenuti `npm run admin:2fa-off -- e-mail@admina`, prijaviti se lozinkom i ponovo uključiti 2FA.
- Svaka admin akcija i izvoz sami provjeravaju sesiju (`requireAdmin`), ne oslanjaju se samo na skrivenu adresu.
- **2FA je obavezna u produkciji**: dok je admin ne uključi, otvara se samo stranica „Račun“ (ostale stranice, akcije i CSV izvoz su zaključani). `ADMIN_REQUIRE_2FA=false` samo za lokalne testne servere.
- **Procurjele lozinke**: nova lozinka (promjena u adminu, `npm run admin:create`) provjerava se u bazi Have I Been Pwned. Servisu ide samo prvih 5 znakova SHA-1 otiska, nikad lozinka. Ako servis nije dostupan, provjera se preskače (ne blokira vlasnika).
- **Dnevnik aktivnosti** (Admin → Dnevnik): prijave, odjave, promjena lozinke i 2FA, zalihe (staro → novo), cijene proizvoda (staro → novo), podešavanja (šta je promijenjeno, i dostava staro → novo), statusi narudžbi, zamjene, napomene, CSV izvoz, blokiranje brojeva, fotografije. Unosi se ne mogu mijenjati iz admina. Brojevi telefona kupaca se ne upisuju, nego broj narudžbe.
- **E-mail upozorenja vlasniku**: prijava s novog uređaja ili IP-a (nije viđen 90 dana), promjena lozinke, uključivanje i isključivanje 2FA, odjava svuda. Šalje se na e-mail admin računa (traži `RESEND_API_KEY`).

**Kupovina**
- Cijene, dostavu i zalihe računa server iz baze. Cijena poslana iz preglednika služi samo da se primijeti promjena.
- Protiv lažnih narudžbi pouzećem: najviše 5 narudžbi na sat s jedne adrese i 3 nepotvrđene po broju telefona. U jednoj narudžbi može biti najviše 5 komada istog artikla i 10 ukupno, pa jedna lažna narudžba ne može zaključati zalihe.
- Skriveno polje za botove; obavijest o zalihama najviše 10 na sat s jedne adrese.
- Lažni ili neozbiljni kupci: uz svaku novu narudžbu admin pokazuje istoriju tog broja telefona. Lista narudžbi označava „prvi put“, „ranije vraćeno/otkazano“ i „blokiran broj“. Broj se može blokirati iz narudžbe; s blokiranog broja se ne može naručiti preko stranice, a kupcu piše da nazove.
- Forma narudžbe: BiH format telefona i poštanskog broja, ograničene dužine polja, upozorenje kad se grad i poštanski broj ne slažu (`src/lib/checkout/postal.ts`; samo upozorava, ne blokira).
- Stranica statusa narudžbe je dostupna samo preko tajnog tokena od 256 bita.

**Stranica**
- Content-Security-Policy dozvoljava samo vlastite skripte i slanje podataka samo vlastitoj stranici (i analitici ako je uključena). Uz to: zabrana ugrađivanja u tuđe stranice, `nosniff`, `Cross-Origin-Opener-Policy`, HSTS i bez zaglavlja `X-Powered-By`. Sve je definisano u `src/lib/security/headers.ts`.
- Server akcije odbijaju zahtjeve s tuđih stranica (provjera Origin zaglavlja).
- Upload: samo JPEG, PNG, WebP i AVIF do 15 MB. Fotografija se ponovo kodira u WebP i brišu joj se metapodaci (GPS). Putanje u `/media` su zaštićene od izlaska iz mape.
- CSV izvoz neutralizuje Excel formule.
- Baza: svaki upit se prekida nakon 15 s, a zaboravljena transakcija nakon 30 s (oslobađa zaključane zalihe). Konekcija odustaje nakon 10 s.
- `/.well-known/security.txt` (RFC 9116) se objavljuje sam čim u Podešavanjima stoji pravi e-mail prodavnice.
- **Najmanje ovlasti u bazi**: shop se spaja kao `kemal_app`, koji smije samo čitati i pisati podatke. Ne može praviti, mijenjati ni brisati tabele, dnevnik aktivnosti može samo dopisivati, a istoriju migracija ne vidi. Migracije rade kao vlasnik baze u zasebnom koraku (`migrate` u compose.yaml), a lozinka vlasnika nikad ne stigne u kontejner prodavnice (`scripts/db-roles.mjs`).
- **Skriveno stanje zaliha**: preglednik vidi najviše 10 komada po veličini (stvarni broj ostaje u bazi), pa konkurencija ne može pratiti zalihe.
- **Brisanje starih podataka** (svaki dan, `src/server/retention.ts`): poslane obavijesti o zalihama nakon 90 dana, neispunjene nakon godinu dana, log grešaka nakon 90 dana, pokušaji prijave nakon 30 dana, istekle sesije odmah. Narudžbe se ne brišu, jer ih zakon traži za knjigovodstvo; rok određuje knjigovođa.

## Pri postavljanju na server

1. HTTPS preko Caddyja: gotova konfiguracija je u `deploy/Caddyfile` (TLS 1.2/1.3, zaštita od sporih zahtjeva, najviše 20 MB po zahtjevu, bez zaglavlja `Server`, pravi IP kupca, www → glavna adresa). Port aplikacije vezan samo na `127.0.0.1`. Bez obrnutog proxyja bi se zaglavlje `X-Forwarded-For` moglo krivotvoriti, pa limiti po adresi ne bi vrijedili.
2. `ADMIN_LOGIN_PATH` dug i nepogodiv (ne primjer iz `.env.example`); jaka lozinka (`npm run admin:create`); odmah uključiti 2FA.
3. Baza nije dostupna izvana; jaka lozinka baze.
4. **Šifrovani backup**: na SVOM računaru instalirajte age (https://age-encryption.org) i pokrenite `age-keygen -o kemaljeans-backup-kljuc.txt`. Ispisani javni ključ (`age1...`) upišite u `.env.production` kao `BACKUP_AGE_RECIPIENT`. Datoteku s privatnim ključem čuvajte van servera, na dva mjesta (npr. USB i menadžer lozinki). Bez nje se backup ne može otvoriti. Server backup samo zaključava, pa ni provalnik ne može pročitati stare kopije. Kopije iz `./backups` redovno prebacujte van servera. Povrat: `scripts/restore.sh` (uputstvo je u fajlu).
5. Docker (compose.yaml) već ograničava aplikaciju: datotečni sistem samo za čitanje (piše samo u slike i keš), bez Linux dozvola, `no-new-privileges`, najviše 1 GB memorije, 1,5 procesora i 256 procesa.
6. Migracije se pokreću same pri svakom `docker compose ... up` (servis `migrate`). U `.env.production` obavezno postaviti `APP_DB_PASSWORD` (najmanje 16 znakova); bez nje shop odbija start.
7. `npm audit --omit=dev` prije objave; ažurirati Next.js kad izađe sigurnosna zakrpa.
8. Tajne (`.env.production`, ključevi za Resend i S3) nikad u git.
9. Server (SSH, firewall, automatske zakrpe): korak po korak u `deploy/SERVER.md`.
10. GitHub: repozitorij **privatan**, 2FA na GitHub računu, zaštita grane `main` (obavezan zeleni CI). Uključiti „Secret scanning“ i „Push protection“. CI (`.github/workflows`) pokreće provjeru tipova, testove, `npm audit`, skeniranje tajni (gitleaks) i CodeQL. Dependabot sedmično predlaže ažuriranja.

## Provjereno napadom (25. 11. 2026, lokalno)

62 napada na produkcijsku verziju, i svi su odbijeni:
- direktni pozivi admin akcija bez prijave i krivotvoreni kolačić
- CSRF s tuđe stranice
- 1 KM umjesto cijene, besplatna dostava, količina 1000 ili negativna
- poplava narudžbi i obavijesti o zalihama
- pogađanje tokena statusa narudžbe i SQL injection
- izlazak iz mape u `/media` (`..%2F`)
- reflektovani XSS i otvoreno preusmjeravanje
- zaglavlja, curenje grešaka i ogromno tijelo zahtjeva

Kroz preglednik su provjereni zaključavanje pri pogađanju lozinke, cijeli tok 2FA i to da CSP ne blokira ništa na stranicama.
