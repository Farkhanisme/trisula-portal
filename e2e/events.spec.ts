import { createClient } from "@libsql/client";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

const PASSWORD = "event12345";
const NOW = "2026-12-04T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const OWNER = { id: "event-owner", username: "event.owner" };
const ORGANIZER = { id: "event-org", name: "Event Organizer" };

async function seedEventOwner() {
  const client = createClient({ url: dbFile });

  await client.execute("DELETE FROM sessions WHERE user_id = ?", [OWNER.id]);
  await client.execute(
    "DELETE FROM audit_logs WHERE actor_user_id = ? OR organizer_id = ?",
    [OWNER.id, ORGANIZER.id],
  );
  await client.execute(
    "DELETE FROM organizer_members WHERE organizer_id = ?",
    [ORGANIZER.id],
  );
  await client.execute("DELETE FROM users WHERE id = ?", [OWNER.id]);
  await client.execute("DELETE FROM organizers WHERE id = ?", [ORGANIZER.id]);
  await client.execute(
    "DELETE FROM events WHERE organizer_id = ?",
    [ORGANIZER.id],
  );

  await client.execute({
    sql: `INSERT INTO users
      (id, username, password_hash, display_name, is_platform_admin,
       must_change_password, status, created_at, updated_at)
      VALUES (?, ?, ?, 'Event Owner', 0, 0, 'active', ?, ?)`,
    args: [OWNER.id, OWNER.username, await hashPassword(PASSWORD), NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES (?, ?, 'event-organizer', 'approved', ?, ?)`,
    args: [ORGANIZER.id, ORGANIZER.name, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO organizer_members (id, organizer_id, user_id, role, created_at)
      VALUES ('event-member', ?, ?, 'owner', ?)`,
    args: [ORGANIZER.id, OWNER.id, NOW],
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

async function addCategory(eventId: string) {
  const client = createClient({ url: dbFile });
  await client.execute({
    sql: `INSERT INTO event_age_categories (id, event_id, name, created_at, updated_at)
      VALUES (?, ?, 'Dewasa', ?, ?)`,
    args: [`${eventId}-ac`, eventId, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO event_tanding_classes
      (id, event_id, age_category_id, jenkel, name, created_at, updated_at)
      VALUES (?, ?, ?, 'Putra', 'Kelas A', ?, ?)`,
    args: [`${eventId}-tc`, eventId, `${eventId}-ac`, NOW, NOW],
  });
  await client.close();
}

test.beforeAll(async () => {
  await seedEventOwner();
});

test.describe.configure({ mode: "serial" });

test("owner membuat event baru sebagai draft", async ({ page }) => {
  await login(page);
  await page.goto("/org/event/baru");

  await page.fill('input[name="name"]', "Kejuaraan Uji");
  await page.fill('input[name="fee_per_entry"]', "150000");
  await page.fill('input[name="registration_open_at"]', "2026-01-01T08:00");
  await page.fill('input[name="registration_close_at"]', "2099-01-01T08:00");
  await page.getByRole("button", { name: "Simpan event" }).click();

  await expect(page).toHaveURL(/\/org\/event\/[0-9A-Z]+$/, {
    timeout: 20_000,
  });
  await expect(page.getByRole("heading", { name: "Kejuaraan Uji" })).toBeVisible();
  await expect(page.getByText("Draft", { exact: true })).toBeVisible();
  await expect(page.getByText("kejuaraan-uji")).toBeVisible();
});

test("publish ditolak tanpa kategori lalu sukses setelah kategori ditambah", async ({
  page,
}) => {
  await login(page);
  await page.goto("/org/event");
  await page.getByRole("link", { name: "Kejuaraan Uji" }).click();
  await expect(page).toHaveURL(/\/org\/event\/[0-9A-Z]+$/, {
    timeout: 20_000,
  });
  const eventId = page.url().split("/").pop() as string;

  await page.getByRole("button", { name: "Publikasikan" }).click();
  await expect(page).toHaveURL(/error=publish$/);
  await expect(
    page.getByText("Event belum memenuhi syarat publikasi"),
  ).toBeVisible();

  await addCategory(eventId);

  await page.getByRole("button", { name: "Publikasikan" }).click();
  await expect(page).toHaveURL(/published=1$/);
  await expect(page.getByText("Publikasi", { exact: true })).toBeVisible();

  const client = createClient({ url: dbFile });
  const logs = await client.execute({
    sql: "SELECT actor_user_id FROM audit_logs WHERE action = 'event.publish' AND event_id = ?",
    args: [eventId],
  });
  await client.close();
  expect(logs.rows).toHaveLength(1);
  expect(logs.rows[0].actor_user_id).toBe(OWNER.id);
});

test("transisi published → registration_closed → finished → archived", async ({
  page,
}) => {
  await login(page);
  await page.goto("/org/event");
  await page.getByRole("link", { name: "Kejuaraan Uji" }).click();

  await page.getByRole("button", { name: "Tutup pendaftaran" }).click();
  await expect(page).toHaveURL(/closed=1$/);
  await expect(
    page.getByText("Pendaftaran ditutup", { exact: true }).first(),
  ).toBeVisible();

  await page.getByRole("button", { name: "Tandai selesai" }).click();
  await expect(page).toHaveURL(/finished=1$/);
  await expect(page.getByText("Selesai", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Arsipkan" }).click();
  await expect(page).toHaveURL(/archived=1$/);
  await expect(page.getByText("Arsip", { exact: true })).toBeVisible();
});