import { expect, test } from "@playwright/test";
import { noHorizontalScroll, seedMobileFixtures } from "./mobile-fixtures";

test.beforeAll(async () => {
  await seedMobileFixtures();
});

test.describe("kontrol form ramah sentuh", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("input dan tombol memenuhi ukuran minimum", async ({ page }) => {
    await page.goto("/masuk");
    const input = page.locator('input[name="username"]');
    const font = await input.evaluate((el) =>
      parseFloat(getComputedStyle(el).fontSize),
    );
    expect(font).toBeGreaterThanOrEqual(16);

    const button = page.getByRole("button", { name: "Masuk" });
    const box = await button.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  });
});

test.describe("publik tanpa scroll horizontal", () => {
  for (const width of [320, 390]) {
    test(`lebar ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      for (const path of [
        "/",
        "/event",
        "/cara-daftar",
        "/masuk",
        "/daftar",
        "/daftar-penyelenggara",
      ]) {
        await noHorizontalScroll(page, path);
      }
    });
  }
});

test.describe("navigasi mobile", () => {
  test("menu terbuka dan tertutup di 390px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/event");
    const toggle = page.getByTestId("mobile-nav-toggle");
    await expect(toggle).toBeVisible();
    await toggle.click();
    await expect(page.getByTestId("mobile-nav-panel")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("mobile-nav-panel")).toBeHidden();
  });

  test("nav desktop tetap di 1024px", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 844 });
    await page.goto("/event");
    await expect(page.getByTestId("mobile-nav-toggle")).toBeHidden();
    await expect(page.getByRole("link", { name: "Beranda" })).toBeVisible();
  });
});

test.describe("tabel responsif", () => {
  test("kuota event tampil sebagai kartu di mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/event/mf-event");
    await expect(
      page.getByTestId("responsive-table-mobile").first(),
    ).toBeVisible();
    await expect(
      page.getByTestId("responsive-table-desktop").first(),
    ).toBeHidden();
  });

  test("kuota event tampil sebagai tabel di desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await page.goto("/event/mf-event");
    await expect(
      page.getByTestId("responsive-table-desktop").first(),
    ).toBeVisible();
    await expect(
      page.getByTestId("responsive-table-mobile").first(),
    ).toBeHidden();
  });
});
