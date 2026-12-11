import { createClient } from "@libsql/client";
import { expect, test, type Locator, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

const PASSWORD = "rahasia123";
const NOW = "2026-12-04T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const USERS = {
  registrant: { id: "nav-reg", username: "nav.pendaftar" },
  owner: { id: "nav-owner", username: "nav.owner" },
  admin: { id: "nav-admin", username: "nav.admin" },
};

async function seedRoles() {
  const client = createClient({ url: dbFile });
  const hash = await hashPassword(PASSWORD);

  const ids = [USERS.registrant.id, USERS.owner.id, USERS.admin.id];
  await client.execute("DELETE FROM sessions WHERE user_id IN (?, ?, ?)", ids);
  await client.execute("DELETE FROM audit_logs WHERE actor_user_id IN (?, ?, ?)", ids);
  await client.execute("DELETE FROM organizer_members WHERE user_id IN (?, ?, ?)", ids);
  await client.execute("DELETE FROM organizers WHERE id = 'nav-org'");
  await client.execute("DELETE FROM users WHERE id IN (?, ?, ?)", ids);

  for (const [key, user] of Object.entries(USERS)) {
    await client.execute({
      sql: `INSERT INTO users
        (id, username, password_hash, display_name, is_platform_admin,
         must_change_password, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 0, 'active', ?, ?)`,
      args: [
        user.id,
        user.username,
        hash,
        key === "admin" ? "Nav Admin" : key === "owner" ? "Nav Owner" : "Nav Pendaftar",
        key === "admin" ? 1 : 0,
        NOW,
        NOW,
      ],
    });
  }

  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES ('nav-org', 'Organizer Navigasi', 'organizer-navigasi', 'approved', ?, ?)`,
    args: [NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO organizer_members (id, organizer_id, user_id, role, created_at)
      VALUES ('nav-member', 'nav-org', ?, 'owner', ?)`,
    args: [USERS.owner.id, NOW],
  });

  await client.close();
}

async function login(page: Page, username: string) {
  await page.goto("/masuk");
  await page.fill('input[name="username"]', username);
  await page.fill('input[name="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/akun$/);
}

async function openAreaMenu(banner: Locator) {
  const button = banner.getByRole("button", { name: "Ganti area" });
  await expect(button).toBeVisible();
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  return button;
}

test.beforeAll(async () => {
  await seedRoles();
});

test("pengunjung melihat menu publik dan tidak melihat menu internal", async ({
  page,
}) => {
  await page.goto("/");

  const banner = page.getByRole("banner");
  await expect(banner.getByRole("link", { name: "Masuk" })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Daftar" })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Beranda" })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Event" })).toBeVisible();
  await expect(
    banner.getByRole("button", { name: "Ganti area" }),
  ).toHaveCount(0);
  await expect(banner.getByRole("link", { name: "Platform" })).toHaveCount(0);
  await expect(banner.getByRole("link", { name: "Organizer" })).toHaveCount(0);
});

test("user login tidak melihat menu publik di beranda", async ({ page }) => {
  await login(page, USERS.registrant.username);
  await page.goto("/");

  const banner = page.getByRole("banner");
  await expect(banner.getByRole("link", { name: "Beranda" })).toHaveCount(0);
  await expect(banner.getByRole("link", { name: "Event" })).toHaveCount(0);
  await expect(
    banner.getByRole("button", { name: "Ganti area" }),
  ).toBeVisible();
});

test("pendaftar hanya melihat menu akun", async ({ page }) => {
  await login(page, USERS.registrant.username);

  const banner = page.getByRole("banner");
  await expect(banner.getByText("Pendaftar", { exact: true })).toBeVisible();

  const areaButton = await openAreaMenu(banner);
  await expect(banner.getByRole("link", { name: "Akun" })).toHaveCount(1);
  await expect(banner.getByRole("link", { name: "Platform" })).toHaveCount(0);
  await expect(banner.getByRole("link", { name: "Organizer" })).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(areaButton).toHaveAttribute("aria-expanded", "false");
  await banner.getByRole("button", { name: "Keluar" }).click();
  await expect(page).toHaveURL(/\/masuk$/);
});

test("owner melihat menu organizer dan dashboard-nya", async ({ page }) => {
  await login(page, USERS.owner.username);

  const banner = page.getByRole("banner");
  await expect(banner.getByText("Owner", { exact: true })).toBeVisible();

  await openAreaMenu(banner);
  await expect(banner.getByRole("link", { name: "Organizer" })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Platform" })).toHaveCount(0);

  await banner.getByRole("link", { name: "Organizer" }).click();
  await expect(page).toHaveURL(/\/org$/, { timeout: 20_000 });
  await expect(page.getByText("Dashboard organizer")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Organizer Navigasi" }),
  ).toBeVisible();
});

test("platform admin melihat menu platform", async ({ page }) => {
  await login(page, USERS.admin.username);

  const banner = page.getByRole("banner");
  await expect(banner.getByText("Platform Admin", { exact: true })).toBeVisible();

  await openAreaMenu(banner);
  await expect(banner.getByRole("link", { name: "Platform" })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Organizer" })).toHaveCount(0);

  await banner.getByRole("link", { name: "Platform" }).click();
  await expect(page).toHaveURL(/\/platform$/, { timeout: 20_000 });
  await expect(page.getByText("Ringkasan platform")).toBeVisible();
});
