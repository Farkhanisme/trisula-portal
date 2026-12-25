import { createClient } from "@libsql/client";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

const PASSWORD = "ekspor12345";
const NOW = "2026-12-04T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const OWNER = { id: "exp-owner", username: "exp.owner" };
const ORG = { id: "exp-org" };
const EVENT = { id: "exp-event", slug: "exp-event" };
const EMPTY_EVENT = { id: "exp-empty", slug: "exp-empty" };

async function openDb() {
  const client = createClient({ url: dbFile });
  await client.execute("PRAGMA busy_timeout = 10000");
  return client;
}

async function seed() {
  const client = await openDb();

  for (const eventId of [EVENT.id, EMPTY_EVENT.id]) {
    await client.execute("DELETE FROM event_exports WHERE event_id = ?", [eventId]);
    await client.execute("DELETE FROM event_athlete_claims WHERE event_id = ?", [eventId]);
    await client.execute("DELETE FROM invoices WHERE submission_id IN (SELECT id FROM submissions WHERE event_id = ?)", [eventId]);
    await client.execute("DELETE FROM registration_entry_members WHERE entry_id IN (SELECT id FROM registration_entries WHERE registration_id IN (SELECT id FROM registrations WHERE event_id = ?))", [eventId]);
    await client.execute("DELETE FROM registration_entries WHERE registration_id IN (SELECT id FROM registrations WHERE event_id = ?)", [eventId]);
    await client.execute("DELETE FROM registrations WHERE event_id = ?", [eventId]);
    await client.execute("DELETE FROM submissions WHERE event_id = ?", [eventId]);
    await client.execute("DELETE FROM event_tanding_classes WHERE event_id = ?", [eventId]);
    await client.execute("DELETE FROM event_age_categories WHERE event_id = ?", [eventId]);
    await client.execute("DELETE FROM events WHERE id = ?", [eventId]);
  }
  await client.execute("DELETE FROM organizer_members WHERE organizer_id = ?", [ORG.id]);
  await client.execute("DELETE FROM athlete_profiles WHERE id IN ('exp-ath', 'exp-ath2')");
  await client.execute("DELETE FROM sessions WHERE user_id = ?", [OWNER.id]);
  await client.execute("DELETE FROM users WHERE id = ?", [OWNER.id]);
  await client.execute("DELETE FROM organizers WHERE id = ?", [ORG.id]);
  await client.execute("DELETE FROM audit_logs WHERE event_id IN (?, ?)", [EVENT.id, EMPTY_EVENT.id]);

  await client.execute({
    sql: `INSERT INTO users
      (id, username, password_hash, display_name, is_platform_admin,
       must_change_password, status, created_at, updated_at)
      VALUES (?, ?, ?, 'Ekspor Owner', 0, 0, 'active', ?, ?)`,
    args: [OWNER.id, OWNER.username, await hashPassword(PASSWORD), NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES (?, 'Organizer Ekspor E2E', 'organizer-ekspor-e2e', 'approved', ?, ?)`,
    args: [ORG.id, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO organizer_members (id, organizer_id, user_id, role, created_at)
      VALUES ('exp-member', ?, ?, 'owner', ?)`,
    args: [ORG.id, OWNER.id, NOW],
  });

  for (const [id, slug, name] of [
    [EVENT.id, EVENT.slug, "Event Ekspor E2E"],
    [EMPTY_EVENT.id, EMPTY_EVENT.slug, "Event Kosong"],
  ]) {
    await client.execute({
      sql: `INSERT INTO events (id, organizer_id, slug, name, status, fee_per_entry, event_date, event_end_date, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'registration_closed', 100000, '2026-12-20', '2026-12-21', ?, ?)`,
      args: [id, ORG.id, slug, name, NOW, NOW],
    });
    await client.execute({
      sql: `INSERT INTO event_age_categories (id, event_id, name, order_index, created_at, updated_at)
        VALUES (?, ?, 'Dewasa', 0, ?, ?)`,
      args: [`${id}-ac`, id, NOW, NOW],
    });
    await client.execute({
      sql: `INSERT INTO event_tanding_classes
        (id, event_id, age_category_id, jenkel, name, quota, used_count, created_at, updated_at)
        VALUES (?, ?, ?, 'Putra', 'Kelas A', 10, 1, ?, ?)`,
      args: [`${id}-c1`, id, `${id}-ac`, NOW, NOW],
    });
  }

  await client.execute({
    sql: `INSERT INTO athlete_profiles (id, user_id, nik, nama, jenkel, ttl, created_at, updated_at)
      VALUES ('exp-ath', 'exp-owner', '1111111111111111', 'Atlet Ekspor', 'Putra',
       'Bandung, 01-01-2010', ?, ?)`,
    args: [NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO submissions (id, event_id, user_id, status, submitted_at, created_at, updated_at)
      VALUES ('exp-sub', ?, ?, 'completed', ?, ?, ?)`,
    args: [EVENT.id, OWNER.id, NOW, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO registrations
      (id, submission_id, event_id, athlete_profile_id, snapshot_nama, snapshot_nik,
       snapshot_jenkel, snapshot_kontingen, status, created_at, updated_at)
      VALUES ('exp-reg', 'exp-sub', ?, 'exp-ath', 'Atlet Ekspor', '1111111111111111',
       'Putra', 'Kontingen Ekspor', 'verified', ?, ?)`,
    args: [EVENT.id, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO registration_entries
      (id, registration_id, discipline, tanding_class_id, snapshot_category_name,
       snapshot_age_category, snapshot_jenkel, fee_amount, created_at, updated_at)
      VALUES ('exp-entry', 'exp-reg', 'tanding', ?, 'Kelas A', 'Dewasa', 'Putra', 100000, ?, ?)`,
    args: [`${EVENT.id}-c1`, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO invoices (id, submission_id, number, amount, status, created_at, updated_at)
      VALUES ('exp-inv', 'exp-sub', 'INV/exp-event/1', 100000, 'paid', ?, ?)`,
    args: [NOW, NOW],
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

test.beforeAll(async () => {
  await seed();
});

test.describe.configure({ mode: "serial", timeout: 90_000 });

test("ekspor tanpa data final ditolak", async ({ page }) => {
  await login(page);
  await page.goto(`/org/event/${EMPTY_EVENT.id}/ekspor`);
  await expect(
    page.getByText("Belum ada registrasi terverifikasi dengan invoice lunas"),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Unduh paket ZIP" }),
  ).toHaveCount(0);

  const response = await page.request.get(`/api/events/${EMPTY_EVENT.id}/export`);
  expect(response.status()).toBe(400);
});

test("ekspor dengan data final mengunduh ZIP dan menaikkan versi", async ({
  page,
}) => {
  await login(page);
  await page.goto(`/org/event/${EVENT.id}/ekspor`);
  await expect(page.getByText("Registrasi terverifikasi + lunas")).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "Unduh paket ZIP" }).click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toMatch(
    /^portal-exp-event-v1-\d{8}\.zip$/,
  );

  const client = await openDb();
  const [event] = (
    await client.execute({
      sql: "SELECT last_export_version FROM events WHERE id = ?",
      args: [EVENT.id],
    })
  ).rows;
  const exports = (
    await client.execute({
      sql: "SELECT version FROM event_exports WHERE event_id = ?",
      args: [EVENT.id],
    })
  ).rows;
  const audit = (
    await client.execute({
      sql: "SELECT id FROM audit_logs WHERE action = 'export.create' AND event_id = ?",
      args: [EVENT.id],
    })
  ).rows;
  await client.close();

  expect(event.last_export_version).toBe(1);
  expect(exports).toHaveLength(1);
  expect(exports[0].version).toBe(1);
  expect(audit).toHaveLength(1);
});