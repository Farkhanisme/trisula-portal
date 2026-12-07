import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

for (const theme of ["light", "dark"] as const) {
  test(`tidak ada scroll horizontal di ${theme}`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("trisula-theme", t), theme);
    for (const path of ["/", "/event", "/cara-daftar", "/masuk", "/daftar"]) {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${path} (${theme})`).toBeLessThanOrEqual(1);
    }
  });
}
