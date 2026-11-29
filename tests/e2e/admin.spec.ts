import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

const LOGIN = process.env.E2E_ADMIN_PATH!;
const EMAIL = process.env.E2E_ADMIN_EMAIL!;
const PASSWORD = process.env.E2E_ADMIN_PASSWORD!;

/** A missing, draft or archived product shows the shop's not-found page (never the product) and is not indexed. */
export async function expectProductGone(page: Page, slug: string, timeout?: number) {
  const res = await page.goto(`/proizvod/${slug}`);
  expect([200, 404]).toContain(res?.status());
  await expect(page.getByRole("heading", { name: "Stranica nije pronađena" })).toBeVisible({ timeout });
  await expect(page.getByRole("button", { name: "Dodaj u korpu" })).toHaveCount(0);
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
}

export async function adminLogin(page: Page) {
  await page.goto(LOGIN);
  await page.getByLabel("E-mail").fill(EMAIL);
  await page.getByLabel("Lozinka").fill(PASSWORD);
  await page.getByRole("button", { name: "Prijava" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

test.describe("hidden admin", () => {
  test("admin routes look like missing shop pages without a session", async ({ page }) => {
    for (const path of ["/admin", "/admin/narudzbe", "/admin/prijava"]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(404);
      await expect(page.getByRole("heading", { name: "Stranica nije pronađena" })).toBeVisible();
      await expect(page.getByLabel("Lozinka")).toHaveCount(0);
    }
  });

  test("a made-up admin cookie still gets the shop's 404, not the admin frame", async ({ page }) => {
    // Sent as a header: both the development and the production cookie name, with a forged token.
    await page.setExtraHTTPHeaders({ cookie: "kj_admin=izmisljen-token; __Host-kj_admin=izmisljen-token" });
    const res = await page.goto("/admin/brendovi");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Stranica nije pronađena" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Brendovi" })).toHaveCount(0);
  });

  test("robots.txt and sitemap.xml never mention the admin", async ({ request }) => {
    for (const path of ["/robots.txt", "/sitemap.xml"]) {
      const body = await (await request.get(path)).text();
      expect(body).not.toContain("admin");
      expect(body).not.toContain(LOGIN);
    }
  });

  test("the secret address shows the login; wrong password is refused, the right one opens the panel", async ({ page }) => {
    const res = await page.goto(LOGIN);
    expect(res?.headers()["x-robots-tag"]).toContain("noindex");
    await page.getByLabel("E-mail").fill(EMAIL);
    await page.getByLabel("Lozinka").fill("pogresna-lozinka");
    await page.getByRole("button", { name: "Prijava" }).click();
    await expect(page.locator("form").getByRole("alert")).toHaveText("Pogrešan e-mail ili lozinka.");

    await page.getByLabel("Lozinka").fill(PASSWORD);
    await page.getByRole("button", { name: "Prijava" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "Pregled" })).toBeVisible();
  });
});

test.describe("orders in admin", () => {
  test("a shop order arrives as Nova, can be confirmed, then cancelled with stock returned", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await page.goto("/proizvod/remenar-35-konjak?w=90");
    await page.getByRole("button", { name: "Dodaj u korpu" }).first().click();
    await page.goto("/narudzba");
    await page.getByLabel("Ime i prezime").fill("Admin Test");
    await page.getByLabel("Broj telefona").fill("062 111 222");
    await page.getByLabel("Ulica i broj").fill("Titova 5");
    await page.getByLabel("Grad").fill("Mostar");
    await page.getByLabel("Poštanski broj").fill("88000");
    await page.getByRole("button", { name: "Potvrdi narudžbu" }).click();
    await expect(page).toHaveURL(/narudzba\/potvrda/);
    const number = (await page.getByText(/Broj narudžbe: KJ-\d+/).textContent())!.match(/KJ-\d+/)![0];

    await adminLogin(page);
    await page.goto("/admin/narudzbe?q=062%20111");
    const row = page.getByRole("link").filter({ hasText: number });
    await expect(row).toContainText("Nova");
    await row.click();
    await expect(page.getByRole("heading", { name: number })).toBeVisible();

    await page.getByRole("button", { name: "Potvrdi narudžbu" }).click();
    await expect(page.getByText("Nova → Potvrđena")).toBeVisible();

    await page.getByRole("button", { name: "Otkaži narudžbu" }).click();
    await expect(page.getByText(/Potvrđena → Otkazana · Komadi su vraćeni na zalihe\./)).toBeVisible();
    await expect(page.getByText("Narudžba je završena; status se više ne mijenja.")).toBeVisible();
  });
  test("once shipped, the customer says how the jeans fit and the owner sees it on the order", async ({ page }, info) => {
    const phone = info.project.name === "mobile" ? "063 777 101" : "063 777 102";
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await page.goto("/proizvod/halden-aksel-slim?w=33&l=32");
    await page.getByRole("button", { name: "Dodaj u korpu" }).first().click();
    await page.goto("/narudzba");
    await page.getByLabel("Ime i prezime").fill("Stoji Test");
    await page.getByLabel("Broj telefona").fill(phone);
    await page.getByLabel("Ulica i broj").fill("Titova 7");
    await page.getByLabel("Grad").fill("Tuzla");
    await page.getByLabel("Poštanski broj").fill("75000");
    await page.getByRole("button", { name: "Potvrdi narudžbu" }).click();
    const number = (await page.getByText(/Broj narudžbe: KJ-\d+/).textContent())!.match(/KJ-\d+/)![0];
    await page.getByRole("link", { name: "Pratite status narudžbe" }).click();
    await expect(page).toHaveURL(/\/narudzba\/status\/[0-9a-f]{64}$/);
    const statusUrl = page.url();
    await expect(page.getByText("Stanje: Nova")).toBeVisible();
    await expect(page.getByRole("region", { name: "Kako Vam stoji?" })).toHaveCount(0);

    await adminLogin(page);
    await page.goto(`/admin/narudzbe?q=${encodeURIComponent(phone)}`);
    await page.getByRole("link").filter({ hasText: number }).click();
    await page.getByRole("button", { name: "Potvrdi narudžbu" }).click();
    await expect(page.getByText("Nova → Potvrđena")).toBeVisible();
    await page.getByRole("button", { name: "Označi kao poslano" }).click();
    await expect(page.getByText("Potvrđena → Poslana")).toBeVisible();
    const adminUrl = page.url();

    await page.goto(statusUrl);
    const ask = page.getByRole("region", { name: "Kako Vam stoji?" });
    await expect(ask).toBeVisible();
    await ask.getByRole("button", { name: "Usko" }).click();
    await expect(ask.getByText("Hvala na odgovoru.")).toBeVisible();
    await expect(ask.getByRole("button", { name: "Usko" })).toHaveAttribute("aria-pressed", "true");

    await page.goto(adminUrl);
    await expect(page.getByText("Kupac javlja: usko")).toBeVisible();
  });

  test("ticked orders move a step together, export to CSV and print as packing slips", async ({ page }, info) => {
    const phone = info.project.name === "mobile" ? "063 444 551" : "063 444 552";
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await page.goto("/proizvod/remenar-35-konjak?w=90");
    await page.getByRole("button", { name: "Dodaj u korpu" }).first().click();
    await page.goto("/narudzba");
    await page.getByLabel("Ime i prezime").fill("Paket Test");
    await page.getByLabel("Broj telefona").fill(phone);
    await page.getByLabel("Ulica i broj").fill("Maršala Tita 9");
    await page.getByLabel("Grad").fill("Zenica");
    await page.getByLabel("Poštanski broj").fill("72000");
    await page.getByRole("button", { name: "Potvrdi narudžbu" }).click();
    const number = (await page.getByText(/Broj narudžbe: KJ-\d+/).textContent())!.match(/KJ-\d+/)![0];

    await adminLogin(page);
    await page.goto(`/admin/narudzbe?q=${encodeURIComponent(phone)}`);
    await page.getByLabel(`Označi ${number}`).check();
    await page.getByLabel("Novi status za označene").selectOption("potvrdjena");
    await page.getByRole("button", { name: "Primijeni" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Promijenjeno: 1." })).toBeVisible();
    await expect(page.getByRole("link").filter({ hasText: number })).toContainText("Potvrđena");

    const csv = await (await page.request.get("/admin/narudzbe/izvoz?status=potvrdjena")).text();
    expect(csv).toContain("Broj;Datum;Status;Kupac");
    expect(csv).toContain(`${number};`);

    const id = await page.getByLabel(`Označi ${number}`).getAttribute("value");
    await page.goto(`/admin/otpremnice?ids=${id}`);
    await expect(page.getByText("Naplata pouzećem")).toBeVisible();
    await expect(page.getByRole("region", { name: "Naljepnica za paket" })).toContainText("72000 Zenica");
  });
});

test.describe("products in admin", () => {
  test("a price change shows in the shop; an archived product URL is 404", async ({ page }, info) => {
    // Each project edits a different product so mobile and desktop runs don't collide.
    const [slug, newPrice] = info.project.name === "mobile" ? ["halden-aksel-slim", "149"] : ["moro-lino-tapered", "159"];
    await adminLogin(page);
    await page.goto(`/admin/proizvodi/${slug}`);
    await page.getByLabel("Cijena (KM)").fill(newPrice);
    await page.getByRole("button", { name: "Sačuvaj" }).click();
    await expect(page.getByText("Sačuvano. Kupci vide izmjene pri sljedećem otvaranju stranice.")).toBeVisible();
    // The shop refreshes stale-while-revalidate: the first visit may still show the old price.
    await expect(async () => {
      await page.goto(`/proizvod/${slug}`);
      await expect(page.getByText(`${newPrice},00 KM`).first()).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });

    const archive = info.project.name === "mobile" ? "halden-tor-skinny" : "ostra-model-52-regular";
    await page.goto(`/admin/proizvodi/${archive}`);
    await page.getByLabel("Status").selectOption("archived");
    await page.getByRole("button", { name: "Sačuvaj" }).click();
    await expect(page.getByText("Sačuvano. Kupci vide izmjene pri sljedećem otvaranju stranice.")).toBeVisible();
    await expect(async () => expectProductGone(page, archive, 2_000)).toPass({ timeout: 30_000 });
    // The home page keeps working when a model it features is archived.
    expect((await page.goto("/"))?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: "Denim, izmjeren." })).toBeVisible();
  });

  test("a new product starts as a draft and does not appear in the shop", async ({ page }, info) => {
    const slug = `test-model-${info.project.name}`;
    await adminLogin(page);
    await page.goto("/admin/proizvodi/novi");
    await page.getByLabel("Naziv modela").fill("Test Model");
    await page.getByLabel("Adresa u shopu").fill(slug);
    await page.getByLabel("Cijena (KM)").fill("99");
    await page.getByRole("button", { name: "Napravi proizvod" }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/proizvodi/${slug}$`));
    await expectProductGone(page, slug);
  });
});

test.describe("waiting shoppers", () => {
  test("a 'tell me' request on a sold-out size shows on the dashboard", async ({ page }, info) => {
    await page.goto("/proizvod/moro-lino-tapered?w=32&l=32");
    await page.getByRole("button", { name: "Obavijesti me kada bude dostupno" }).click();
    await page.getByLabel(/E-mail za obavijest/).fill(`ceka-${info.project.name}@example.com`);
    await page.getByRole("button", { name: "Javite mi" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Poruku šaljemo samo jednom" })).toBeVisible();

    await adminLogin(page);
    const waiting = page.getByRole("region", { name: "Kupci čekaju" });
    await expect(waiting).toBeVisible();
    await expect(waiting.getByText(/Moro Denim Lino, .*W32 L32/)).toBeVisible();
  });
});

test.describe("photos in admin", () => {
  test("an uploaded photo is resized to WebP, listed in the editor and served", async ({ page }, info) => {
    const slug = info.project.name === "mobile" ? "lenz-classic-regular" : "ostra-model-47-straight";
    const jpeg = await sharp({ create: { width: 3200, height: 4000, channels: 3, background: "#1f2a44" } }).jpeg({ quality: 70 }).toBuffer();
    await adminLogin(page);
    await page.goto(`/admin/proizvodi/${slug}`);
    await page.waitForLoadState("networkidle"); // the file input only reacts once the form is hydrated
    const thumbs = page.locator('ul img[src*="media"], ul img[src*="%2Fmedia%2F"]');
    const before = await thumbs.count();
    await page.locator('input[type="file"]').setInputFiles({ name: "farmerke.jpg", mimeType: "image/jpeg", buffer: jpeg });
    await expect(thumbs).toHaveCount(before + 1);
    await page.locator('input[type="file"]').setInputFiles({ name: "slika.heic", mimeType: "image/heic", buffer: Buffer.from("ftypheic") });
    await expect(page.getByText("slika.heic: Format nije podržan. Pošaljite JPG, PNG, WebP ili AVIF.")).toBeVisible();

    const src = await thumbs.last().getAttribute("src");
    const media = decodeURIComponent(src!).match(/\/media\/products\/[^&]+\.webp/)![0];
    const res = await page.request.get(media);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/webp");
    const meta = await sharp(await res.body()).metadata();
    expect(Math.max(meta.width!, meta.height!)).toBe(2400);
  });
});

test.describe("stock and settings in admin", () => {
  test("delivery price from settings shows in the cart; a variant set to 0 becomes unavailable", async ({ page }, info) => {
    test.skip(info.project.name === "mobile", "shared settings: run once");
    await adminLogin(page);

    await page.goto("/admin/podesavanja");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Cijena dostave (KM)").fill("10");
    await page.getByRole("button", { name: "Sačuvaj podešavanja" }).click();
    await expect(page.getByText("Sačuvano. Kupci vide nove podatke pri sljedećem otvaranju stranice.")).toBeVisible();

    await page.goto("/proizvod/remenar-35-konjak?w=90");
    await page.getByRole("button", { name: "Dodaj u korpu" }).first().click();
    // Settings refresh stale-while-revalidate: the first view may still show the old price.
    await expect(async () => {
      await page.goto("/korpa");
      await expect(page.getByText("10,00 KM").first()).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });

    await page.goto("/admin/zalihe?q=halden-aksel-slim-tamni-rinse-32-32");
    await page.waitForLoadState("networkidle");
    const cell = page.getByLabel(/Komada: Halden Aksel, Tamni rinse, W32 L32/);
    await cell.fill("0");
    await page.getByRole("button", { name: "Sačuvaj izmjene" }).click();
    await expect(page.getByText("Sačuvano: 1 varijanta.")).toBeVisible();
    // W32 stays available in L30/L34; only the L32 cell of W32 becomes unavailable.
    await expect(async () => {
      await page.goto("/proizvod/halden-aksel-slim?boja=tamni-rinse&w=32");
      await expect(page.getByRole("radiogroup", { name: "Dužina", exact: true }).getByRole("radio", { name: /^L32\b/ })).toHaveAccessibleName(/nije dostupno/, { timeout: 2_000 });
    }).toPass({ timeout: 30_000 });

    // put things back for the other suites
    await page.goto("/admin/podesavanja");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Cijena dostave (KM)").fill("8");
    await page.getByRole("button", { name: "Sačuvaj podešavanja" }).click();
    await expect(page.getByText("Sačuvano. Kupci vide nove podatke pri sljedećem otvaranju stranice.")).toBeVisible();
    await page.goto("/admin/zalihe?q=halden-aksel-slim-tamni-rinse-32-32");
    await page.waitForLoadState("networkidle");
    await page.getByLabel(/Komada: Halden Aksel, Tamni rinse, W32 L32/).fill("5");
    await page.getByRole("button", { name: "Sačuvaj izmjene" }).click();
    await expect(page.getByText("Sačuvano: 1 varijanta.")).toBeVisible();
    // Wait until the shop shows the restored values, so the next suites start from a fresh cache.
    await expect(async () => {
      await page.goto("/proizvod/halden-aksel-slim?boja=tamni-rinse&w=32");
      await expect(page.getByRole("radiogroup", { name: "Dužina", exact: true }).getByRole("radio", { name: /^L32\b/ })).not.toHaveAccessibleName(/nije dostupno/, { timeout: 2_000 });
      await page.goto("/korpa");
      await expect(page.getByText("8,00 KM").first()).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
  });

  test("a Viber/WhatsApp number from settings shows 'Pitajte nas' on the product page", async ({ page }, info) => {
    test.skip(info.project.name === "mobile", "shared settings: run once");
    await adminLogin(page);
    await page.goto("/admin/podesavanja");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Broj za poruke kupaca").fill("abc");
    await page.getByRole("button", { name: "Sačuvaj podešavanja" }).click();
    await expect(page.getByText("Unesite broj telefona, npr. 061 234 567.")).toBeVisible();
    await page.getByLabel("Broj za poruke kupaca").fill("061 234 567");
    await page.getByRole("button", { name: "Sačuvaj podešavanja" }).click();
    await expect(page.getByText("Sačuvano. Kupci vide nove podatke pri sljedećem otvaranju stranice.")).toBeVisible();

    await expect(async () => {
      await page.goto("/proizvod/remenar-35-konjak?w=90");
      await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/38761234567\?text=/, { timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await expect(page.getByRole("link", { name: "Viber" })).toHaveAttribute("href", "viber://chat?number=%2B38761234567");

    // put it back: no number, no buttons
    await page.goto("/admin/podesavanja");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Broj za poruke kupaca").fill("");
    await page.getByRole("button", { name: "Sačuvaj podešavanja" }).click();
    await expect(page.getByText("Sačuvano. Kupci vide nove podatke pri sljedećem otvaranju stranice.")).toBeVisible();
    await expect(async () => {
      await page.goto("/proizvod/remenar-35-konjak?w=90");
      await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveCount(0, { timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
  });

  test("the owner replaces a home page photo in settings and can go back to the demo one", async ({ page }, info) => {
    test.skip(info.project.name === "mobile", "shared settings: run once");
    const jpeg = await sharp({ create: { width: 1600, height: 2000, channels: 3, background: "#7a5230" } }).jpeg({ quality: 70 }).toBuffer();
    await adminLogin(page);
    await page.goto("/admin/podesavanja");
    await page.waitForLoadState("networkidle");
    const slot = page.getByRole("listitem").filter({ hasText: "Kategorija Kaiševi" });
    await slot.locator('input[type="file"]').setInputFiles({ name: "kaisevi.jpg", mimeType: "image/jpeg", buffer: jpeg });
    await expect(slot.getByText("Demo", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Sačuvaj podešavanja" }).click();
    await expect(page.getByText("Opišite fotografiju (za slabovide i Google).")).toBeVisible();
    await slot.getByLabel("Opis fotografije").fill("Smeđi kožni kaiš na bijeloj podlozi");
    await page.getByRole("button", { name: "Sačuvaj podešavanja" }).click();
    await expect(page.getByText("Sačuvano. Kupci vide nove podatke pri sljedećem otvaranju stranice.")).toBeVisible();

    await expect(async () => {
      await page.goto("/");
      await expect(page.getByRole("img", { name: "Smeđi kožni kaiš na bijeloj podlozi" })).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });

    await page.goto("/admin/podesavanja");
    await page.waitForLoadState("networkidle");
    await page.getByRole("listitem").filter({ hasText: "Kategorija Kaiševi" }).getByRole("button", { name: "Vrati demo" }).click();
    await page.getByRole("button", { name: "Sačuvaj podešavanja" }).click();
    await expect(page.getByText("Sačuvano. Kupci vide nove podatke pri sljedećem otvaranju stranice.")).toBeVisible();
    await expect(async () => {
      await page.goto("/");
      await expect(page.getByRole("img", { name: "Pleteni kožni kaiševi na bijeloj podlozi" })).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
  });

  test("the account page lists this device and refuses a wrong current password", async ({ page }) => {
    await adminLogin(page);
    await page.goto("/admin/racun");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("ovaj uređaj")).toBeVisible();
    await page.getByLabel("Trenutna lozinka").fill("nije-ova-lozinka");
    await page.getByLabel("Nova lozinka (najmanje 12 znakova)").fill("nova-lozinka-12345");
    await page.getByLabel("Ponovite novu lozinku").fill("nova-lozinka-12345");
    await page.getByRole("button", { name: "Promijeni lozinku" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Trenutna lozinka nije tačna." })).toBeVisible();
  });
});
