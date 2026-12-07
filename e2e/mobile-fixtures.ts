import { createClient } from "@libsql/client";
import { expect, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

export const MF_PASSWORD = "mobile123";

export const MF_USERS = {
  admin: "mf.admin",
  owner: "mf.owner",
  staff: "mf.staff",
  reg: "mf.reg",
} as const;

export const MF_EVENT_SLUG = "mf-event";
export const MF_ORGANIZER_SLUG = "mf-organizer";

const NOW = "2026-12-06T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const ADMIN_ID = "mf-admin";
const OWNER_ID = "mf-owner";
const STAFF_ID = "mf-staff";
const REG_ID = "mf-reg";
const ORG_ID = "mf-org";
const MEMBER_ID = "mf-member";
const STAFF_MEMBER_ID = "mf-staff-member";
const ATHLETE_ID = "mf-ath";
const EVENT_ID = "mf-event";
const AGE_ID = "mf-age";
const CLASS_ID = "mf-class";
const SENI_ID = "mf-seni";
const SUBMISSION_ID = "mf-sub";
const INVOICE_ID = "mf-inv";
const AUDIT_ID = "mf-audit";
const POSTER_ID = "mf-poster";

async function openDb() {
  const client = createClient({ url: dbFile });
  await client.execute("PRAGMA busy_timeout = 10000");
  return client;
}

export async function seedMobileFixtures(): Promise<void> {
  const client = await openDb();

  await client.execute("DELETE FROM invoices WHERE submission_id = ?", [SUBMISSION_ID]);
  await client.execute("DELETE FROM submissions WHERE id = ?", [SUBMISSION_ID]);
  await client.execute("DELETE FROM audit_logs WHERE id = ?", [AUDIT_ID]);
  await client.execute("DELETE FROM files WHERE id = ?", [POSTER_ID]);
  await client.execute("DELETE FROM event_seni_categories WHERE event_id = ?", [EVENT_ID]);
  await client.execute("DELETE FROM event_tanding_classes WHERE event_id = ?", [EVENT_ID]);
  await client.execute("DELETE FROM event_age_categories WHERE event_id = ?", [EVENT_ID]);
  await client.execute("DELETE FROM events WHERE id = ?", [EVENT_ID]);
  await client.execute("DELETE FROM organizer_members WHERE organizer_id = ?", [ORG_ID]);
  await client.execute("DELETE FROM athlete_profiles WHERE user_id = ?", [REG_ID]);
  await client.execute("DELETE FROM sessions WHERE user_id IN (?, ?, ?, ?)", [
    ADMIN_ID,
    OWNER_ID,
    STAFF_ID,
    REG_ID,
  ]);
  await client.execute("DELETE FROM users WHERE id IN (?, ?, ?, ?)", [
    ADMIN_ID,
    OWNER_ID,
    STAFF_ID,
    REG_ID,
  ]);
  await client.execute("DELETE FROM organizers WHERE id = ?", [ORG_ID]);

  const hash = await hashPassword(MF_PASSWORD);
  for (const [id, username, admin] of [
    [ADMIN_ID, MF_USERS.admin, 1],
    [OWNER_ID, MF_USERS.owner, 0],
    [STAFF_ID, MF_USERS.staff, 0],
    [REG_ID, MF_USERS.reg, 0],
  ] as const) {
    await client.execute({
      sql: `INSERT INTO users
        (id, username, password_hash, display_name, is_platform_admin,
         must_change_password, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 0, 'active', ?, ?)`,
      args: [id, username, hash, username, admin, NOW, NOW],
    });
  }

  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES (?, 'Organizer Mobile', ?, 'approved', ?, ?)`,
    args: [ORG_ID, MF_ORGANIZER_SLUG, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO organizer_members (id, organizer_id, user_id, role, created_at)
      VALUES (?, ?, ?, 'owner', ?)`,
    args: [MEMBER_ID, ORG_ID, OWNER_ID, NOW],
  });
  await client.execute({
    sql: `INSERT INTO organizer_members (id, organizer_id, user_id, role, created_at)
      VALUES (?, ?, ?, 'admin', ?)`,
    args: [STAFF_MEMBER_ID, ORG_ID, STAFF_ID, NOW],
  });
  await client.execute({
    sql: `INSERT INTO athlete_profiles (id, user_id, nik, nama, jenkel, ttl, created_at, updated_at)
      VALUES (?, ?, '3434343434343434', 'Atlet Mobile', 'Putra', 'Bandung, 01-01-2010', ?, ?)`,
    args: [ATHLETE_ID, REG_ID, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO events
      (id, organizer_id, slug, name, status, registration_open_at,
       registration_close_at, fee_per_entry, seni_mode, poster_file_id,
       created_at, updated_at)
      VALUES (?, ?, ?, 'Event Mobile', 'published', '2026-01-01T08:00',
       '2099-01-01T08:00', 100000, 'single', 'mf-poster', ?, ?)`,
    args: [EVENT_ID, ORG_ID, MF_EVENT_SLUG, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO files
      (id, uploader_user_id, organizer_id, event_id, kind, telegram_chat_id,
       telegram_message_id, telegram_file_id, mime, size_bytes, sha256, created_at)
      VALUES (?, ?, ?, ?, 'event_poster', '1', '77', 'mock-file',
       'image/png', 8, 'mock-sha256', ?)`,
    args: [POSTER_ID, OWNER_ID, ORG_ID, EVENT_ID, NOW],
  });
  await client.execute({
    sql: `INSERT INTO event_age_categories
      (id, event_id, name, order_index, is_active, created_at, updated_at)
      VALUES (?, ?, 'Dewasa', 0, 1, ?, ?)`,
    args: [AGE_ID, EVENT_ID, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO event_tanding_classes
      (id, event_id, age_category_id, jenkel, name, created_at, updated_at)
      VALUES (?, ?, ?, 'Putra', 'Kelas A', ?, ?)`,
    args: [CLASS_ID, EVENT_ID, AGE_ID, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO event_seni_categories
      (id, event_id, age_category_id, jenkel, name, kategori_seni, team_size, created_at, updated_at)
      VALUES (?, ?, ?, 'Putra', 'Seni Tunggal', 'Tunggal', 1, ?, ?)`,
    args: [SENI_ID, EVENT_ID, AGE_ID, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO submissions
      (id, event_id, user_id, status, team_name, submitted_at, created_at, updated_at)
      VALUES (?, ?, ?, 'submitted', 'Tim Mobile', ?, ?, ?)`,
    args: [SUBMISSION_ID, EVENT_ID, REG_ID, NOW, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO invoices
      (id, submission_id, number, amount, status, created_at, updated_at)
      VALUES (?, ?, 'INV/mf-event/2026/0000000000000001', 100000, 'unpaid', ?, ?)`,
    args: [INVOICE_ID, SUBMISSION_ID, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO audit_logs
      (id, actor_user_id, actor_role, organizer_id, event_id, action,
       target_type, target_id, meta_json, created_at)
      VALUES (?, ?, 'platform_admin', ?, ?, 'mf.audit.seed',
       'event', ?, '{"source":"mobile-fixture"}', ?)`,
    args: [AUDIT_ID, ADMIN_ID, ORG_ID, EVENT_ID, EVENT_ID, NOW],
  });

  await client.close();
}

export async function cleanupMobileFixtures(): Promise<void> {
  const client = await openDb();

  await client.execute("DELETE FROM invoices WHERE submission_id = ?", [SUBMISSION_ID]);
  await client.execute("DELETE FROM submissions WHERE id = ?", [SUBMISSION_ID]);
  await client.execute("DELETE FROM audit_logs WHERE id = ?", [AUDIT_ID]);
  await client.execute("DELETE FROM event_seni_categories WHERE event_id = ?", [EVENT_ID]);
  await client.execute("DELETE FROM event_tanding_classes WHERE event_id = ?", [EVENT_ID]);
  await client.execute("DELETE FROM event_age_categories WHERE event_id = ?", [EVENT_ID]);
  await client.execute("DELETE FROM events WHERE id = ?", [EVENT_ID]);
  await client.execute("DELETE FROM files WHERE id = ?", [POSTER_ID]);
  await client.execute("DELETE FROM organizer_members WHERE organizer_id = ?", [ORG_ID]);
  await client.execute("DELETE FROM athlete_profiles WHERE user_id = ?", [REG_ID]);
  await client.execute("DELETE FROM sessions WHERE user_id IN (?, ?, ?, ?)", [
    ADMIN_ID,
    OWNER_ID,
    STAFF_ID,
    REG_ID,
  ]);
  await client.execute("DELETE FROM users WHERE id IN (?, ?, ?, ?)", [
    ADMIN_ID,
    OWNER_ID,
    STAFF_ID,
    REG_ID,
  ]);
  await client.execute("DELETE FROM organizers WHERE id = ?", [ORG_ID]);

  await client.close();
}

export async function login(page: Page, username: string): Promise<void> {
  await page.goto("/masuk");
  await page.fill('input[name="username"]', username);
  await page.fill('input[name="password"]', MF_PASSWORD);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/akun$/, { timeout: 20_000 });
}

export async function noHorizontalScroll(
  page: Page,
  path: string,
): Promise<void> {
  // Wait for the DOM and render-blocking CSS rather than every image/subresource:
  // the sweep only measures layout width, and `load` can hang on a slow dev-server
  // asset under full-suite load.
  await page.goto(path, { waitUntil: "domcontentloaded" });
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(
    overflow,
    `${path} di ${page.viewportSize()?.width}px`,
  ).toBeLessThanOrEqual(1);
}
