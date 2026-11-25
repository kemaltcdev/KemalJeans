import { expect, test, type Page } from "@playwright/test";

async function fresh(page: Page) {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
}

/** Size cells live in radiogroups named "Struk" and "Dužina". */
const waistCell = (page: Page, w: string) =>
  page.getByRole("radiogroup", { name: "Struk", exact: true }).getByRole("radio", { name: new RegExp(`^W${w}\\b`) });
const lengthCell = (page: Page, l: string) =>
  page.getByRole("radiogroup", { name: "Dužina", exact: true }).getByRole("radio", { name: new RegExp(`^L${l}\\b`) });

test.describe("decided buyer: straight to an available pair", () => {
  test("home → catalog W/L in two taps → product preselected → mini cart → checkout", async ({ page }) => {
    await fresh(page);
    await page.goto("/");
    await page.getByRole("link", { name: "Pogledajte farmerke" }).click();
    await expect(page).toHaveURL(/\/farmerke($|\?)/);

    // Phones pick W and L in a sheet behind the "Veličina" button; wider screens in the bar above the grid.
    const phone = (page.viewportSize()?.width ?? 1440) < 768;
    if (phone) await page.getByRole("button", { name: "Veličina", exact: true }).click();
    await page.getByRole("group", { name: "Struk W", exact: true }).getByRole("button", { name: "32", exact: true }).click();
    await page.getByRole("group", { name: "Dužina L", exact: true }).getByRole("button", { name: "32", exact: true }).click();
    if (phone) await page.getByRole("dialog", { name: "Veličina" }).getByRole("button", { name: /^Prikaži/ }).click();
    await expect(page).toHaveURL(/w=32/);
    await expect(page).toHaveURL(/l=32/);
    await expect(page.getByText("W32 L32 dostupno").first()).toBeVisible();

    await page.getByRole("article").filter({ hasText: "Aksel" }).getByRole("link").first().click();
    await expect(page).toHaveURL(/proizvod\/halden-aksel-slim\?.*w=32/);
    await expect(waistCell(page, "32")).toHaveAttribute("aria-checked", "true");
    await expect(lengthCell(page, "32")).toHaveAttribute("aria-checked", "true");

    await page.getByRole("button", { name: "Dodaj u korpu" }).first().click();
    const mini = page.getByRole("dialog", { name: /Korpa/ });
    await expect(mini).toBeVisible();
    await expect(mini.getByText("Dodano u korpu.")).toBeVisible();
    await expect(mini.getByText(/W32 L32/)).toBeVisible();
    await mini.getByRole("link", { name: "Nastavi na narudžbu" }).click();
    await expect(page).toHaveURL(/\/narudzba$/);
    await expect(page.getByRole("heading", { name: "Narudžba" })).toBeVisible();
  });

  test("back from product returns to the filtered catalog", async ({ page }) => {
    await fresh(page);
    await page.goto("/farmerke?kroj=slim&w=32&l=32");
    await page.getByRole("article").filter({ hasText: "Aksel" }).getByRole("link").first().click();
    await expect(page).toHaveURL(/proizvod\/halden-aksel-slim/);
    await page.waitForLoadState("networkidle");
    await page.getByRole("main").getByRole("link", { name: "Farmerke" }).first().click();
    await expect(page).toHaveURL(/\/farmerke\?.*kroj=slim/);
    await expect(page).toHaveURL(/w=32/);
    await expect(page.getByRole("button", { name: "Ukloni filter Slim" })).toBeVisible();
  });
});

test.describe("first-time buyer: size advisor", () => {
  test("the home page answers 'which W?' from a waist in cm and carries it to the catalog", async ({ page }) => {
    await fresh(page);
    await page.goto("/");
    const field = page.getByLabel("Vaš obim struka");
    await field.fill("30");
    await expect(page.getByText("Upišite obim između 60 i 140 cm.")).toBeVisible();
    await field.fill("86");
    const band = page.getByRole("region", { name: "Pronađite svoju veličinu." });
    await expect(band.getByText(/^W3\d$/).first()).toBeVisible();
    await expect(band.getByText(/kod .*Halden/)).toBeVisible();
    await band.getByRole("link", { name: /Modeli u Vašoj veličini/ }).click();
    await expect(page).toHaveURL(/moja=1/);
    await expect(page.getByRole("button", { name: "Moja veličina" })).toHaveAttribute("aria-pressed", "true");
  });

  test("measurements → recommendation with reasons → applied → next model explains the change", async ({ page }) => {
    await fresh(page);
    await page.goto("/proizvod/halden-aksel-slim");
    await page.getByRole("button", { name: "Vodič za veličine" }).click();
    const sheet = page.getByRole("dialog", { name: /Halden Aksel/ });
    await expect(sheet.getByRole("heading", { name: "Koji broj farmerki obično nosite?" })).toBeVisible();

    // Step 2: measurements.
    await sheet.getByRole("button", { name: "Dalje" }).click();
    await sheet.getByRole("textbox", { name: "Struk" }).fill("86");
    await sheet.getByRole("textbox", { name: "Bokovi" }).fill("101");
    await sheet.getByRole("textbox", { name: "Dužina noge" }).fill("81");
    // The answer is visible while typing.
    await expect(sheet.getByRole("button", { name: /^Vaša veličina/ })).toContainText(/W\d+ L\d+/);
    await sheet.getByRole("button", { name: "Dalje" }).click();
    await sheet.getByRole("button", { name: "Pogledaj preporuku" }).click();

    const status = sheet.getByRole("status", { name: /Preporučena veličina/ });
    await expect(status).toBeVisible();
    const label = (await status.getAttribute("aria-label")) ?? "";
    const m = label.match(/W(\d+) L(\d+)/);
    expect(m).not.toBeNull();
    await expect(sheet.getByText("Vrlo sigurno")).toBeVisible();
    await expect(sheet.getByText("Kako će stajati")).toBeVisible();
    await sheet.getByText("Zašto ova veličina?").click();
    await expect(sheet.getByText(/^Struk: W\d+ ima/)).toBeVisible();

    const pick = sheet.getByRole("button", { name: new RegExp(`^Izaberi W${m![1]} L${m![2]}`) });
    if (await pick.isVisible()) {
      await pick.click();
      await expect(waistCell(page, m![1])).toHaveAttribute("aria-checked", "true");
    } else {
      await sheet.getByRole("button", { name: "Zatvori" }).click();
    }

    // A rigid straight model from another brand opens straight on the result, which explains itself.
    await page.goto("/proizvod/ostra-model-47-straight");
    await page.getByRole("button", { name: "Vodič za veličine" }).click();
    const sheet2 = page.getByRole("dialog", { name: /Ostra 1971 Model 47/ });
    await expect(sheet2.getByRole("status", { name: /Preporučena veličina/ })).toBeVisible();
    await expect(sheet2.getByText(/Kod modela Halden Aksel preporuka je bila|Isti broj kao kod modela Halden Aksel/)).toBeVisible();
  });

  test("the size the shopper wears is enough, and 'a bit tight' never moves the answer down", async ({ page }) => {
    await fresh(page);
    await page.goto("/proizvod/lenz-classic-regular");
    await page.getByRole("button", { name: "Vodič za veličine" }).click();
    const sheet = page.getByRole("dialog", { name: /Lenz Classic/ });
    const answer = sheet.getByRole("button", { name: /^Vaša veličina/ });
    await sheet.getByRole("radio", { name: "W32" }).click();
    await expect(answer).toContainText(/W\d+/);
    const plain = Number((await answer.textContent())!.match(/W(\d+)/)![1]);
    await sheet.getByRole("radio", { name: "Malo usko" }).click();
    await expect(answer).toContainText(/W\d+/);
    const tight = Number((await answer.textContent())!.match(/W(\d+)/)![1]);
    expect(tight).toBeGreaterThanOrEqual(plain);
  });

  test("low-confidence input (height and weight) is labeled as an estimate", async ({ page }) => {
    await fresh(page);
    await page.goto("/proizvod/lenz-classic-regular");
    await page.getByRole("button", { name: "Vodič za veličine" }).click();
    const sheet = page.getByRole("dialog", { name: /Lenz Classic/ });
    await sheet.getByRole("button", { name: "Ne znate broj? Procijenite iz visine i težine" }).click();
    await sheet.getByRole("textbox", { name: "Visina" }).fill("182");
    await sheet.getByRole("textbox", { name: "Težina" }).fill("84");
    await expect(sheet.getByRole("button", { name: /^Vaša veličina · Okvirno/ })).toBeVisible();
    await sheet.getByRole("button", { name: /^Vaša veličina/ }).click();
    await expect(sheet.getByText("Vjerovatno Vaša veličina")).toBeVisible();
  });

  test("a model without measurements refuses to guess", async ({ page }) => {
    await fresh(page);
    await page.goto("/proizvod/kestrel-wide-90");
    await page.getByRole("button", { name: "Vodič za veličine" }).click();
    const sheet = page.getByRole("dialog", { name: /Kestrel Wide 90/ });
    await sheet.getByRole("radio", { name: "W32" }).click();
    await expect(sheet.getByText("Mjere modela su u pripremi")).toBeVisible();
  });

  test("out-of-range values get a clear message, and the reset button empties the fields", async ({ page }) => {
    await fresh(page);
    await page.goto("/mjera");
    await page.getByRole("button", { name: "Dalje" }).click();
    const waist = page.getByRole("textbox", { name: "Struk" });
    await waist.fill("400");
    await waist.blur();
    await expect(page.getByText(/Očekujemo između 60 i 150 cm/)).toBeVisible();

    await waist.fill("88");
    await page.getByRole("button", { name: "Obriši moje mjere" }).click();
    await expect(page.getByRole("textbox", { name: "Struk" })).toHaveValue("");
    await expect(page.getByText("Vaša veličina za svaki model pojavit će se ovdje")).toBeVisible();
  });
});

test.describe("states that can break a purchase", () => {
  test("sold-out combination: ghost cell, no add, alternative colour offered", async ({ page }) => {
    await fresh(page);
    await page.goto("/proizvod/moro-lino-tapered?w=32&l=32");
    await expect(waistCell(page, "32")).toHaveAttribute("data-ghost", "true");
    await expect(page.getByText("Nije dostupno u ovoj boji.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Obavijesti me kada bude dostupno" })).toBeVisible();

    // Advisor pointing at the sold-out pair offers the other colour.
    await page.getByRole("button", { name: "Vodič za veličine" }).click();
    const sheet = page.getByRole("dialog", { name: /Moro Denim Lino/ });
    let offered = false;
    for (const w of ["84", "84.5", "83.5", "85", "83", "85.5"]) {
      await sheet.getByRole("button", { name: "Mjere", exact: true }).click();
      await sheet.getByRole("textbox", { name: "Struk" }).fill(w);
      await sheet.getByRole("textbox", { name: "Dužina noge" }).fill("82");
      await sheet.getByRole("button", { name: /^Vaša veličina/ }).click();
      if (await sheet.getByText(/W32 L32 trenutno nije dostupna u ovoj boji/).isVisible()) {
        offered = true;
        await expect(sheet.getByRole("button", { name: "Tamno plava" })).toBeVisible();
        await sheet.getByRole("button", { name: "Tamno plava" }).click();
        break;
      }
      await sheet.getByRole("button", { name: "Izmijeni podatke" }).first().click();
    }
    expect(offered).toBe(true);
    await expect(page.getByText("Boja").locator("..").getByText("Tamno plava")).toBeVisible();
  });

  test("a sold-out size takes a real 'tell me when it is back' request", async ({ page }, info) => {
    await fresh(page);
    await page.goto("/proizvod/moro-lino-tapered?w=32&l=32");
    await page.getByRole("button", { name: "Obavijesti me kada bude dostupno" }).click();
    const field = page.getByLabel(/E-mail za obavijest/);
    await field.fill("nije-email");
    await page.getByRole("button", { name: "Javite mi" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "ispravnu e-mail" })).toBeVisible();
    await field.fill(`kupac-${info.project.name}@example.com`);
    await page.getByRole("button", { name: "Javite mi" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Poruku šaljemo samo jednom" })).toBeVisible();
    await expect(page.getByText("(demo)")).toHaveCount(0);
  });

  test("changing size in the cart to a sold-out one blocks checkout until fixed", async ({ page }) => {
    await fresh(page);
    await page.goto("/proizvod/moro-lino-tapered?boja=tamno-plava&w=33&l=32");
    await page.getByRole("button", { name: "Dodaj u korpu" }).first().click();
    await expect(page.getByRole("dialog", { name: /Korpa/ })).toBeVisible();
    await page.goto("/korpa");

    const waistSelect = page.getByLabel("Struk");
    const soldOut = await waistSelect.locator("option", { hasText: "(nije dostupno)" }).first().getAttribute("value");
    test.skip(!soldOut, "no sold-out waist in this colour");
    await waistSelect.selectOption(soldOut!);
    await expect(page.getByRole("alert").filter({ hasText: "nije dostupna" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Nastavi na narudžbu" })).toBeDisabled();

    await waistSelect.selectOption("33");
    await expect(page.getByRole("link", { name: "Nastavi na narudžbu" })).toBeVisible();
  });

  test("checkout validation, then a confirmed demo order", async ({ page }) => {
    await fresh(page);
    await page.goto("/proizvod/remenar-35-konjak?w=90");
    await page.getByRole("button", { name: "Dodaj u korpu" }).first().click();
    await page.goto("/narudzba");
    // The exchange promise stays visible where the decision is made.
    await expect(page.getByRole("complementary", { name: "Pregled narudžbe" }).getByText(/Zamjena veličine u roku od 14 dana/)).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveCount(0);

    await page.getByRole("button", { name: "Potvrdi narudžbu" }).click();
    const summary = page.getByRole("alert").filter({ hasText: "ispraviti" });
    await expect(summary).toBeVisible();
    await expect(summary).toBeFocused();

    await page.getByLabel("Ime i prezime").fill("Kemal");
    await page.getByLabel("Broj telefona").fill("123");
    await page.getByLabel("Poštanski broj").fill("12345");
    await page.getByLabel("Ulica i broj").fill("Ferhadija");
    await page.getByLabel("Grad").fill("Sarajevo");
    await page.getByRole("button", { name: "Potvrdi narudžbu" }).click();
    await expect(page.getByText(/Unesite i ime i prezime/).first()).toBeVisible();
    await expect(page.getByText(/Broj nije prepoznat/).first()).toBeVisible();
    await expect(page.getByText(/Poštanski broj u BiH ima 5 cifara/).first()).toBeVisible();
    await expect(page.getByText(/Dodajte kućni broj/).first()).toBeVisible();

    await page.getByLabel("Ime i prezime").fill("Kemal Kemić");
    await page.getByLabel("Broj telefona").fill("061 234 567");
    await page.getByLabel("Poštanski broj").fill("71000");
    await page.getByLabel("Ulica i broj").fill("Ferhadija 12");
    await page.getByRole("button", { name: "Potvrdi narudžbu" }).click();

    await expect(page).toHaveURL(/narudzba\/potvrda/);
    await expect(page.getByRole("heading", { name: "Hvala na narudžbi" })).toBeVisible();
    await expect(page.getByText(/Broj narudžbe: KJ-\d+/)).toBeVisible();
    await expect(page.getByText(/Ako veličina ne odgovara: zamjena veličine u roku od 14 dana/)).toBeVisible();
    // a lasting record of the order, readable without an account
    await page.getByRole("link", { name: "Pratite status narudžbe" }).click();
    await expect(page).toHaveURL(/\/narudzba\/status\/[0-9a-f]{64}$/);
    await expect(page.getByRole("heading", { name: /Narudžba KJ-\d+/ })).toBeVisible();
    await expect(page.getByText("Stanje: Nova")).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Remenar Kaiš 35 mm" }).filter({ hasText: "Konjak" })).toBeVisible();
  });
});

test.describe("addresses Google sees", () => {
  test("category and brand pages have their own address; old catalog links redirect", async ({ page }) => {
    await page.goto("/katalog?kategorija=pantalone");
    await expect(page).toHaveURL(/\/pantalone$/);
    await expect(page.getByRole("heading", { level: 1, name: "Pantalone" })).toBeVisible();

    await page.goto("/brend/halden");
    await expect(page.getByRole("heading", { level: 1, name: "Halden" })).toBeVisible();
    await expect(page.getByText("Skandinavski minimalizam")).toBeVisible();
    const brandsShown = await page.getByRole("article").locator("p.label").allTextContents();
    expect(brandsShown.length).toBeGreaterThan(0);
    expect(new Set(brandsShown.map((b) => b.trim().toUpperCase()))).toEqual(new Set(["HALDEN"]));

    expect((await page.goto("/brend/nepostojeci"))!.status()).toBeLessThan(500);
    await expect(page.getByRole("heading", { name: "Stranica nije pronađena" })).toBeVisible();
  });
});

test.describe("saved items, recently viewed and help pages", () => {
  test("save from the product page → header count → saved page; viewed model shows as recent", async ({ page }) => {
    await fresh(page);
    await page.goto("/proizvod/halden-aksel-slim");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Sačuvaj Halden Aksel" }).first().click();
    await expect(page.getByRole("button", { name: "Ukloni Halden Aksel iz sačuvanih" }).first()).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("link", { name: "Sačuvano, 1" })).toBeVisible();

    await page.goto("/proizvod/moro-lino-tapered");
    await expect(page.getByRole("heading", { name: "Slični modeli" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Nedavno pregledano" })).toBeVisible();

    await page.goto("/sacuvano");
    await expect(page.getByRole("heading", { name: "Sačuvano", exact: true })).toBeVisible();
    await expect(page.getByRole("article").filter({ hasText: "Aksel" }).first()).toBeVisible();
    await page.getByRole("button", { name: "Ukloni Halden Aksel iz sačuvanih" }).first().click();
    await expect(page.getByText("Još niste ništa sačuvali.")).toBeVisible();
  });

  test("help pages are reachable from the footer and link to each other", async ({ page }) => {
    await page.goto("/");
    const footer = page.getByRole("contentinfo");
    await footer.getByRole("link", { name: "Dostava i plaćanje" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Dostava i plaćanje" })).toBeVisible();
    await page.getByRole("navigation", { name: "Stranice pomoći" }).getByRole("link", { name: "Česta pitanja" }).click();
    await page.getByText("Šta znače oznake W i L?").click();
    await expect(page.getByText(/jedan inč je 2,54 cm/)).toBeVisible();
    await page.getByRole("navigation", { name: "Stranice pomoći" }).getByRole("link", { name: "Uslovi kupovine" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Uslovi kupovine" })).toBeVisible();
  });
});
