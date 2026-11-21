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
