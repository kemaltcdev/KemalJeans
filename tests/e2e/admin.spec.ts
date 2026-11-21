import { expect, test, type Page } from "@playwright/test";

const LOGIN = process.env.E2E_ADMIN_PATH!;
const EMAIL = process.env.E2E_ADMIN_EMAIL!;
const PASSWORD = process.env.E2E_ADMIN_PASSWORD!;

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
    await page.getByRole("checkbox").check();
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
});
