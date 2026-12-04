import { expect, test, type Page } from "@playwright/test";
import { ADMIN_PASSWORD, ADMIN_USERNAME } from "./global-setup";

function uniqueUsername(): string {
  return `uji.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`;
}

async function registerRegistrant(
  page: Page,
  username: string,
  password = "rahasia123",
) {
  await page.goto("/daftar");
  await page.fill('input[name="username"]', username);
  await page.fill('input[name="display_name"]', "Atlet Uji");
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/masuk\?daftar=1$/);
}

async function login(page: Page, username: string, password: string) {
  await page.goto("/masuk");
  await page.fill('input[name="username"]', username);
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
}

test("daftar lalu login sebagai pendaftar", async ({ page }) => {
  const username = uniqueUsername();

  await registerRegistrant(page, username);
  await expect(page.getByText("Akun berhasil dibuat")).toBeVisible();

  await login(page, username, "rahasia123");
  await expect(page).toHaveURL(/\/akun$/);
  await expect(page.getByText("Halo, Atlet Uji")).toBeVisible();
});

test("password salah menampilkan pesan generik", async ({ page }) => {
  const username = uniqueUsername();
  await registerRegistrant(page, username);

  await login(page, username, "password-salah");

  await expect(page).toHaveURL(/\/masuk\?error=generik$/);
  await expect(
    page.getByText("Username atau password salah."),
  ).toBeVisible();
});

test("ganti password menghapus sesi lain", async ({ browser, page }) => {
  const username = uniqueUsername();
  await registerRegistrant(page, username);
  await login(page, username, "rahasia123");
  await expect(page).toHaveURL(/\/akun$/);

  const otherContext = await browser.newContext();
  const otherPage = await otherContext.newPage();
  await login(otherPage, username, "rahasia123");
  await expect(otherPage).toHaveURL(/\/akun$/);

  await page.goto("/akun/password");
  await page.fill('input[name="old_password"]', "rahasia123");
  await page.fill('input[name="new_password"]', "rahasia456");
  await page.fill('input[name="confirm_password"]', "rahasia456");
  await page.getByRole("button", { name: "Simpan password baru" }).click();

  await expect(page).toHaveURL(/\/akun\?password=berhasil$/);
  await expect(page.getByText("Password berhasil diganti.")).toBeVisible();

  await otherPage.goto("/akun");
  await expect(otherPage).toHaveURL(/\/masuk$/);

  await otherContext.close();
});

test.describe("admin hasil seed", () => {
  test.describe.configure({ mode: "serial" });

  test("login pertama diarahkan ke /akun/password", async ({ page }) => {
    await login(page, ADMIN_USERNAME, ADMIN_PASSWORD);

    await expect(page).toHaveURL(/\/akun\/password$/);
    await expect(
      page.getByText("Anda wajib mengganti password"),
    ).toBeVisible();
  });

  test("halaman lain dialihkan ke /akun/password", async ({ page }) => {
    await login(page, ADMIN_USERNAME, ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/akun\/password$/);

    await page.goto("/akun");
    await expect(page).toHaveURL(/\/akun\/password$/);
  });

  test("setelah ganti password must_change_password menjadi 0", async ({
    page,
  }) => {
    await login(page, ADMIN_USERNAME, ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/akun\/password$/);

    const newPassword = "AdminBaru123";
    await page.fill('input[name="old_password"]', ADMIN_PASSWORD);
    await page.fill('input[name="new_password"]', newPassword);
    await page.fill('input[name="confirm_password"]', newPassword);
    await page.getByRole("button", { name: "Simpan password baru" }).click();

    await expect(page).toHaveURL(/\/akun\?password=berhasil$/);
    await expect(page.getByText("Halo, Platform Admin")).toBeVisible();

    await page.goto("/akun");
    await expect(page).toHaveURL(/\/akun$/);
  });
});
