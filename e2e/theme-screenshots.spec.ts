import { expect, test } from "@playwright/test";

for (const theme of ["light", "dark"] as const) {
  test(`screenshot ${theme} tanpa error konsol`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.addInitScript((t) => localStorage.setItem("trisula-theme", t), theme);
    const pages: [string, string][] = [
      ["home", "/"],
      ["event", "/event"],
      ["masuk", "/masuk"],
    ];
    for (const [name, path] of pages) {
      await page.goto(path);
      await page.screenshot({ path: `test-results/theme/${theme}-${name}.png`, fullPage: true });
    }
    expect(errors).toEqual([]);
  });
}
