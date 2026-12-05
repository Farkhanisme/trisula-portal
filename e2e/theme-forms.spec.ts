import { expect, test } from "@playwright/test";

test("input tetap terbaca di mode gelap", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("trisula-theme", "dark"));
  await page.goto("/masuk");
  await expect(page.locator("html")).toHaveClass(/dark/);
  const input = page.locator('input[name="username"]');
  await expect(input).toBeVisible();
  const bg = await input.evaluate((el) => getComputedStyle(el).backgroundColor);
  const fg = await input.evaluate((el) => getComputedStyle(el).color);
  expect(bg).not.toBe(fg);
  await input.focus();
  const outline = await input.evaluate((el) => {
    const s = getComputedStyle(el);
    return s.outlineStyle !== "none" || s.boxShadow !== "none";
  });
  expect(outline).toBe(true);
});
