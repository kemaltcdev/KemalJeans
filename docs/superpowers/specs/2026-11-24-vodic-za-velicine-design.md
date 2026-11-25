# KEMAL JEANS: novi Vodič za veličine

Datum: 2026-11-24 · Status: odobreno (vlasnik, 2026-11-24: „uradi što je najbolje sve“, nakon analize i prijedloga B + C)

## 1. Namjera i zašto

Najveći problem shopa su povrati zbog pogrešne veličine; kupci su većinom na telefonu. Računica vodiča (tijelo u cm prema izmjerenom komadu, uz rastezljivost tkanine) je dobra i ostaje. Problem je kako se kupcu predstavlja: na početku mora izabrati jedan od četiri načina, forma je duža od ekrana, odgovor je ispod tastature, obrazloženje je pet tehničkih rečenica, isti pojmovi imaju više imena, a u tekstu su gramatičke greške. Cilj: vodič koji svako razumije za pola minute, na bosanskom, bez krojačkog rječnika.

## 2. Ciljevi, ne-ciljevi, anti-ciljevi

**Ciljevi**
- Jedan tok u koracima umjesto četiri kartice. Prvo pitanje je ono što svako zna (broj koji nosi), mjerenje je dodatak za sigurniju preporuku.
- Odgovor je uvijek vidljiv dok kupac unosi podatke (traka na dnu prozora).
- Rezultat se čita slikom: za svaki dio (struk, bokovi, bedra, dužina) linija Usko · Taman · Široko i tačka gdje kupac pada. Centimetri su pod „Zašto ova veličina?“.
- Jedan rječnik za cijeli shop (vodič, tabela mjera, poređenje, crtež, stranica Kako mjerimo).
- Sve što je kupac upisao se pamti i koristi; ništa se ne gubi promjenom načina.
- Kupac poslije slanja može javiti kako mu stoji (Usko / Taman / Široko); odgovori i zamjene iz admina postaju „glas kupaca“ koji vodič koristi kad ih ima dovoljno.

**Ne-ciljevi**
- Mijenjanje same računice (osim dodataka ispod) i podataka modela.
- Korisnički računi, slanje mjera na server, AI asistent.
- Preuređivanje trake na početnoj (vlasnik ju je odobrio); samo se ispravlja grupisanje po brendu.

**Anti-ciljevi**
- Kupac koji zna broj mora proći vodič da bi kupio (direktan izbor veličine ostaje netaknut).
- Vodič glumi sigurnost koju nema (izmišljeni „glas kupaca“, sakrivanje procjene).
- Engleski ili krojački izrazi bez objašnjenja, uzvičnici, žargon.

## 3. Rječnik (jedini dozvoljeni nazivi za kupca)

| Pojam | Naziv | Napomena |
|---|---|---|
| waist | Struk | |
| hip / seat | Bokovi | ranije i „sjedalo“ |
| thigh | Bedro | |
| knee | Koljeno | |
| legOpening | Širina nogavice | ranije „nogavica“, „otvor nogavice“ |
| inseam (komad) | Dužina nogavice | ranije „unutrašnja dužina“ |
| inseam (tijelo) | Dužina noge | od međunožja do poda |
| frontRise / backRise | Visina sprijeda / Visina straga | uz legendu ispod tabele |
| stretch rigid/comfort/stretch/super | ne rasteže se / malo se rasteže / rasteže se / jako se rasteže | |
| preference snug/true/relaxed | Uz tijelo / Normalno / Komotnije | ranije „Željeni kroj“ (sudar s „Kroj: Slim“) |
| osjećaj (label.feel, izvještaj kupca) | Taman / Malo usko / Malo široko; u izvještaju Usko / Taman / Široko | |
| confidence visoka/srednja/niska | Vrlo sigurno / Prilično sigurno / Okvirno | |

## 4. Pristupi

- **A. Dotjerivanje** (tekstovi, greške, traka s odgovorom): brzo, ali četiri načina i tehnički izgled ostaju. Odbijeno: ne rješava glavni problem.
- **B. Vodič u koracima nad istom računicom** (izabrano).
- **C. B + glas kupaca poslije dostave** (izabrano; vlasnik: „sve“). Bez stvarnih podataka ne prikazuje ništa, pa ne laže dok shop ne proradi.

## 5. Kako radi

### 5.1 Profil i računica (`src/lib/fit/engine.ts`)
- `FitProfile.label.feel?: "taman" | "usko" | "siroko"`. Procjena struka iz broja: `usko` +1,5 cm, `siroko` −1,5 cm.
- Svi podaci se koriste zajedno; prioritet ostaje: metar > Vaše farmerke > broj > visina i težina. Nestaje `method`/`activeProfile`.
- Pouzdanost: bokovi se ne traže ako je kupac izmjerio svoje farmerke (par mu odgovara); tada su farmerke + dužina nogavice „Vrlo sigurno“.
- Izvor u genitivu: „Struk smo računali iz Vaših mjera / iz mjera Vaših farmerki / iz broja koji obično nosite / iz visine i težine.“
- Svi tekstovi obrazloženja prepisani jednostavnim jezikom, rječnikom iz tačke 3.
- `fitSignal(feedback)`: „small“ / „large“ / null. Uslov: najmanje 5 odgovora, najmanje 30 % u jednom smjeru i bar dvostruko više nego u drugom. Kad postoji: razlog „Kupci javljaju da ovaj model kroji uže/šire …“ i, kad je kupac između dvije veličine, prednost većoj/manjoj (fizička ograničenja struka i bokova i dalje imaju zadnju riječ).

### 5.2 Linija „Kako će stajati“ (`src/lib/fit/zones.ts`)
Za struk, bokove, bedro i dužinu: položaj od −1 (usko / kratko) do +1 (široko / dugo), riječ (usko, uz tijelo, taman, komotno, široko; za dužinu kratko, taman, dugo) i oznaka procjene. Struk se uvijek prikazuje; bokovi i bedro kad su izmjereni ili kad prijeti tijesno; dužina kad je poznata.

### 5.3 Tok vodiča (`src/components/fit/fit-steps.tsx`)
1. **Vaš broj**: Struk (W) 28–40 i Dužina (L) 28–36 kao ćelije, brend (padajući izbor, zadano „Drugi brend“), „Kako Vam taj broj stoji?“ Taman / Malo usko / Malo široko, „Šta znače W i L?“ i „Ne znate broj? Procijenite iz visine i težine“.
2. **Mjere (neobavezno)**: „Mjerim: Sebe / Svoje farmerke“. Sebe: Struk, Bokovi, Dužina noge uz crtež s brojevima 1–3. Farmerke: Širina pojasa (ravno), Dužina nogavice, „Da li se rastežu?“ Ne / Malo / Dosta. Savjet: bez metra preskočite, preporuka i dalje radi.
3. **Kako volite da stoje?**: Uz tijelo / Normalno / Komotnije, s jednim redom opisa.

Polje bedra se više ne nudi (rijetko se tačno izmjeri); stari sačuvani podatak se briše pri nadogradnji.

### 5.4 Prozor na proizvodu (`src/components/product/size-sheet.tsx`)
- Kupac bez podataka počinje na koraku 1; kupac s podacima odmah vidi rezultat.
- Traka na dnu za vrijeme koraka: crveni kvadrat, „W33 L32 · Okvirno“ i „Dalje“ (zadnji korak: „Pogledaj preporuku“).
- Rezultat: veličina krupno, sigurnost s jednim redom šta bi je povećalo (link na korak 2), između dvije veličine dvije kartice („uže“ / „komotnije“, preporuka označena), linije „Kako će stajati“, objašnjenje promjene između modela, dostupnost i zamjene, „Zašto ova veličina?“ (razlozi u cm + crtež s Vašim mjerama), „Na osnovu: …“ s „Izmijeni podatke“. Na dnu „Izaberi W33 L32“.
- Jedna kolona i na računaru (prozor do 680 px).

### 5.5 Stranica Vodič za veličine (`/mjera`)
Isti koraci lijevo (na telefonu gore), na kraju „Pogledajte veličine po modelu“; desno lista po modelu grupisana po W kao do sada, novim rječnikom. Naslov svuda „Vodič za veličine“. `?nacin=` s početne: broj → korak 1, visina → korak 1 s visinom i težinom, mjere → korak 2 Sebe, farmerke → korak 2 Farmerke. Dugme „Obriši moje mjere“ sada stvarno prazni i polja.

### 5.6 Ostala mjesta
Traka na početnoj: brend koji se pojavi u više veličina ispisuje se s modelom („Moro Lino“, „Moro Sesto“). Katalog, korpa: koriste cijeli profil. Proizvod: „Zašto?“ umjesto „Obrazloženje“; kad nema profila, ispod napomene o brendu i glas kupaca ako postoji. Tabela mjera: novi nazivi, „Puni obim“ / „Položeno ravno“, legenda. Poređenje i crtež: novi nazivi. Kako mjerimo, Česta pitanja: usklađeni tekstovi.

### 5.7 Glas kupaca
- Tabela `fit_reports` (jedan odgovor po stavci narudžbe, može se promijeniti): `order_line_id` (jedinstven, briše se sa stavkom), `feel` (usko/taman/siroko), `at`.
- Stranica statusa narudžbe, za farmerke i pantalone (W/L), kad je narudžba Poslana ili Isporučena: „Kako Vam stoji?“ Usko / Taman / Široko po stavci; radi i bez JavaScripta (obrazac). Poslije odgovora: zahvala, a za Usko/Široko link na zamjenu.
- Agregacija po modelu (`fitFeedback`): `orders` (prodane stavke bez otkazanih), `answers`, `tooSmall`, `tooLarge`. Stavka sa zamjenom: odlučuje zamjena (premalo/preveliko); bez zamjene: odgovor kupca.
- E-mail „poslana“: jedna rečenica da na istom linku mogu javiti kako stoji. Admin, detalj narudžbe: uz stavku „Kupac javlja: usko“. Privatnost: rečenica o tome šta čuvamo.
- Odgovor osvježava katalog (keš `catalog`).

## 6. Ograničenja
- Sav tekst na bosanskom, obraćanje „Vi“ velikim slovom, bez uzvičnika i žargona; samo nazivi iz tačke 3.
- Dizajn po DESIGN.md: bez zaobljenih uglova, crvena samo kao akcent, ćelije `.cell`, labele `.label`, prozor `glass-strong`.
- WCAG 2.2 AA: koraci i izbori rade tastaturom i čitačem ekrana; dodirne površine najmanje 44 px.
- Direktan izbor veličine na proizvodu se ne mijenja.

## 7. Prepušteno izvođaču (moje odluke)
Tačne granice riječi na liniji, raspored ćelija, animacije prelaza među koracima (kratke, bez pomjeranja sadržaja), migracija sačuvanog profila (v1 → v2, briše `method` i bedro).
