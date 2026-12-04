import { createClient } from "@libsql/client";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

const PASSWORD = "logo12345";
const NOW = "2026-12-04T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const OWNER = { id: "logo-owner", username: "logo.owner" };
const ORGANIZER = { id: "logo-org" };
const EVENT = { id: "logo-event", slug: "event-logo" };

const PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const WEBP = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);
const PDF = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);

async function openDb() {
  const client = createClient({ url: dbFile });
  await client.execute("PRAGMA busy_timeout = 10000");
  return client;
}

async function seedLogo() {
  const client = await openDb();

  await client.execute("DELETE FROM files WHERE event_id = ?", [EVENT.id]);
  await client.execute("DELETE FROM sessions WHERE user_id = ?", [OWNER.id]);
  await client.execute(
    "DELETE FROM organizer_members WHERE organizer_id = ?",
    [ORGANIZER.id],
  );
  await client.execute("DELETE FROM users WHERE id = ?", [OWNER.id]);
  await client.execute("DELETE FROM events WHERE id = ?", [EVENT.id]);
  await client.execute("DELETE FROM organizers WHERE id = ?", [ORGANIZER.id]);

  await client.execute({
    sql: `INSERT INTO users
      (id, username, password_hash, display_name, is_platform_admin,
       must_change_password, status, created_at, updated_at)
      VALUES (?, ?, ?, 'Logo Owner', 0, 0, 'active', ?, ?)`,
    args: [OWNER.id, OWNER.username, await hashPassword(PASSWORD), NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES (?, 'Organizer Logo', 'organizer-logo', 'approved', ?, ?)`,
    args: [ORGANIZER.id, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO organizer_members (id, organizer_id, user_id, role, created_at)
      VALUES ('logo-member', ?, ?, 'owner', ?)`,
    args: [ORGANIZER.id, OWNER.id, NOW],
  });
  await client.execute({
    sql: `INSERT INTO events
      (id, organizer_id, slug, name, status, fee_per_entry, created_at, updated_at)
      VALUES (?, ?, ?, 'Event Logo', 'draft', 150000, ?, ?)`,
    args: [EVENT.id, ORGANIZER.id, EVENT.slug, NOW, NOW],
  });

  await client.close();
}

async function login(page: Page) {
  await page.goto("/masuk");
  await page.fill('input[name="username"]', OWNER.username);
  await page.fill('input[name="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/akun$/);
}

async function upload(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  await page.setInputFiles('input[name="logo"]', file);
  await page.getByRole("button", { name: "Unggah logo" }).click();
}

test.beforeAll(async () => {
  await seedLogo();
});

test.describe.configure({ mode: "serial", timeout: 60_000 });

test("unggah PNG kecil berhasil dan menyimpan logo_file_id", async ({ page }) => {
  await login(page);
  await page.goto(`/org/event/${EVENT.id}`);

  await upload(page, { name: "logo.png", mimeType: "image/png", buffer: PNG });

  await expect(page).toHaveURL(/logo=1$/, { timeout: 20_000 });
  await expect(
    page.getByText("Logo event berhasil diperbarui."),
  ).toBeVisible();
  await expect(page.locator('img[alt="Logo event"]')).toBeVisible();

  const client = await openDb();
  const files = await client.execute({
    sql: "SELECT kind FROM files WHERE event_id = ?",
    args: [EVENT.id],
  });
  const [event] = (
    await client.execute({
      sql: "SELECT logo_file_id FROM events WHERE id = ?",
      args: [EVENT.id],
    })
  ).rows;
  await client.close();

  expect(files.rows).toHaveLength(1);
  expect(files.rows[0].kind).toBe("event_logo");
  expect(event.logo_file_id).toBeTruthy();
});

test("unggah WEBP berhasil", async ({ page }) => {
  await login(page);
  await page.goto(`/org/event/${EVENT.id}`);

  await upload(page, { name: "logo.webp", mimeType: "image/webp", buffer: WEBP });

  await expect(page).toHaveURL(/logo=1$/, { timeout: 20_000 });
});

test("unggah PDF ditolak", async ({ page }) => {
  await login(page);
  await page.goto(`/org/event/${EVENT.id}`);

  await upload(page, { name: "berkas.pdf", mimeType: "application/pdf", buffer: PDF });

  await expect(page).toHaveURL(/error=logo_mime$/, { timeout: 20_000 });
  await expect(
    page.getByText("Logo harus berupa JPEG, PNG, atau WebP."),
  ).toBeVisible();
});