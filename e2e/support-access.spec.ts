import { createClient } from "@libsql/client";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

const PASSWORD = "dukungan123";
const NOW = "2026-12-04T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const ADMIN = { id: "support-admin", username: "support.admin" };
const ORGANIZER = {
  id: "support-org",
  name: "Organizer Dukungan",
  slug: "organizer-dukungan",
};

async function seedSupport() {
  const client = createClient({ url: dbFile });

  await client.execute("DELETE FROM sessions WHERE user_id = ?", [ADMIN.id]);
  await client.execute(
    "DELETE FROM audit_logs WHERE actor_user_id = ? OR organizer_id = ?",
    [ADMIN.id, ORGANIZER.id],
  );
  await client.execute(
    "DELETE FROM organizer_members WHERE organizer_id = ?",
    [ORGANIZER.id],
  );
  await client.execute("DELETE FROM users WHERE id = ?", [ADMIN.id]);
  await client.execute("DELETE FROM organizers WHERE id = ?", [ORGANIZER.id]);

  await client.execute({
    sql: `INSERT INTO users
      (id, username, password_hash, display_name, is_platform_admin,
       must_change_password, status, created_at, updated_at)
      VALUES (?, ?, ?, 'Support Admin', 1, 0, 'active', ?, ?)`,
    args: [
      ADMIN.id,
      ADMIN.username,
      await hashPassword(PASSWORD),
      NOW,
      NOW,
    ],
  });

  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES (?, ?, ?, 'approved', ?, ?)`,
    args: [ORGANIZER.id, ORGANIZER.name, ORGANIZER.slug, NOW, NOW],
  });

  await client.close();
}

async function login(page: Page) {
  await page.goto("/masuk");
  await page.fill('input[name="username"]', ADMIN.username);
  await page.fill('input[name="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/akun$/);
}

test.beforeAll(async () => {
  await seedSupport();
});

test("alasan wajib sebelum membuka akses dukungan", async ({ page }) => {
  await login(page);
  await page.goto(`/platform/penyelenggara/${ORGANIZER.id}`);

  const supportForm = page.locator('form[action$="/dukungan"]');
  await supportForm.locator('input[name="reason"]').fill("   ");
  await supportForm.getByRole("button", { name: "Buka akses dukungan" }).click();

  await expect(page).toHaveURL(/error=dukungan$/);
  await expect(
    page.getByText("Alasan akses dukungan wajib diisi."),
  ).toBeVisible();
});

test("akses dukungan menulis audit dan mengaktifkan sesi baca-saja", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await login(page);
  await page.goto(`/platform/penyelenggara/${ORGANIZER.id}`, {
    waitUntil: "domcontentloaded",
  });

  const supportForm = page.locator('form[action$="/dukungan"]');
  await supportForm
    .locator('input[name="reason"]')
    .fill("Investigasi bukti transfer");
  await supportForm.getByRole("button", { name: "Buka akses dukungan" }).click();

  await expect(page).toHaveURL(/dukungan=aktif$/);
  await expect(
    page.getByText("Akses dukungan baca-saja aktif selama 30 menit."),
  ).toBeVisible();
  await expect(
    page.getByRole("banner").getByText("Dukungan (baca)"),
  ).toBeVisible();

  const client = createClient({ url: dbFile });
  const result = await client.execute({
    sql: "SELECT meta_json FROM audit_logs WHERE action = 'support.access' AND organizer_id = ?",
    args: [ORGANIZER.id],
  });
  await client.close();

  expect(result.rows).toHaveLength(1);
  expect(String(result.rows[0].meta_json)).toContain("Investigasi bukti transfer");

  await page.goto("/org", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/org$/);
  await expect(page.getByText("Dashboard organizer")).toBeVisible();
  await expect(
    page.getByRole("banner").getByText("Dukungan (baca)"),
  ).toBeVisible();
});
