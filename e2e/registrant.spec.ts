import { createClient } from "@libsql/client";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";
import { createDb } from "../lib/db/client";
import { recomputeSubmissionStatus } from "../lib/registration/submit";

const PASSWORD = "daftar12345";
const NOW = "2026-12-04T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const U1 = { id: "reg-u1", username: "reg.satu" };
const U2 = { id: "reg-u2", username: "reg.dua" };
const ORG = { id: "reg-org" };
const EVENT = { id: "reg-event", slug: "registrant-event" };

const PDF = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);

async function openDb() {
  const client = createClient({ url: dbFile });
  await client.execute("PRAGMA busy_timeout = 10000");
  return client;
}

async function seed() {
  const client = await openDb();

  await client.execute("DELETE FROM event_athlete_claims WHERE event_id = ?", [EVENT.id]);
  await client.execute("DELETE FROM invoices WHERE submission_id IN (SELECT id FROM submissions WHERE event_id = ?)", [EVENT.id]);
  await client.execute("DELETE FROM registration_entry_members WHERE entry_id IN (SELECT id FROM registration_entries WHERE registration_id IN (SELECT id FROM registrations WHERE event_id = ?))", [EVENT.id]);
  await client.execute("DELETE FROM registration_entries WHERE registration_id IN (SELECT id FROM registrations WHERE event_id = ?)", [EVENT.id]);
  await client.execute("DELETE FROM registrations WHERE event_id = ?", [EVENT.id]);
  await client.execute("DELETE FROM submissions WHERE event_id = ?", [EVENT.id]);
  await client.execute("DELETE FROM event_tanding_classes WHERE event_id = ?", [EVENT.id]);
  await client.execute("DELETE FROM event_age_categories WHERE event_id = ?", [EVENT.id]);
  await client.execute("DELETE FROM events WHERE id = ?", [EVENT.id]);
  await client.execute("DELETE FROM organizer_members WHERE organizer_id = ?", [ORG.id]);
  await client.execute("DELETE FROM athlete_profiles WHERE user_id IN (?, ?)", [U1.id, U2.id]);
  await client.execute("DELETE FROM sessions WHERE user_id IN (?, ?)", [U1.id, U2.id]);
  await client.execute("DELETE FROM users WHERE id IN (?, ?)", [U1.id, U2.id]);
  await client.execute("DELETE FROM organizers WHERE id = ?", [ORG.id]);
  await client.execute("DELETE FROM audit_logs WHERE event_id = ?", [EVENT.id]);

  const hash = await hashPassword(PASSWORD);
  for (const user of [U1, U2]) {
    await client.execute({
      sql: `INSERT INTO users
        (id, username, password_hash, display_name, is_platform_admin,
         must_change_password, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, 0, 0, 'active', ?, ?)`,
      args: [user.id, user.username, hash, user === U1 ? "Registran Satu" : "Registran Dua", NOW, NOW],
    });
  }

  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES (?, 'Organizer Registrant', 'organizer-registrant', 'approved', ?, ?)`,
    args: [ORG.id, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO events
      (id, organizer_id, slug, name, status, fee_per_entry,
       registration_open_at, registration_close_at, created_at, updated_at)
      VALUES (?, ?, ?, 'Event Registrant', 'published', 100000,
       '2020-01-01T00:00:00.000Z', '2099-01-01T00:00:00.000Z', ?, ?)`,
    args: [EVENT.id, ORG.id, EVENT.slug, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO event_age_categories (id, event_id, name, order_index, created_at, updated_at)
      VALUES ('reg-ac', ?, 'Dewasa', 0, ?, ?)`,
    args: [EVENT.id, NOW, NOW],
  });

  for (const [id, name] of [["reg-c1", "Kelas Satu"], ["reg-c2", "Kelas Dua"]]) {
    await client.execute({
      sql: `INSERT INTO event_tanding_classes
        (id, event_id, age_category_id, jenkel, name, quota, used_count, created_at, updated_at)
        VALUES (?, ?, 'reg-ac', 'Putra', ?, 5, 0, ?, ?)`,
      args: [id, EVENT.id, name, NOW, NOW],
    });
  }

  await client.execute({
    sql: `INSERT INTO athlete_profiles (id, user_id, nik, nama, jenkel, ttl, created_at, updated_at)
      VALUES ('reg-a1', ?, '7777777777777777', 'Atlet Reg Satu', 'Putra',
       'Bandung, 01-01-2010', ?, ?)`,
    args: [U1.id, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO athlete_profiles (id, user_id, nik, nama, jenkel, ttl, created_at, updated_at)
      VALUES ('reg-a2', ?, '8888888888888888', 'Atlet Reg Dua', 'Putra',
       'Bandung, 02-02-2010', ?, ?)`,
    args: [U2.id, NOW, NOW],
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

async function submitSelection(page: Page, classId: string) {
  await page.goto(`/event/${EVENT.slug}/daftar`);
  await page.getByLabel("Kontingen", { exact: true }).fill("PAC Registrant");
  await page.getByLabel(/^Pelatih/).fill("Pelatih Registrant");
  await page.getByLabel(/^No\. pelatih/).fill("081234567890");
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();
  await page.locator("select").first().selectOption(classId);
  await page.getByRole("button", { name: "Lanjut tinjau" }).click();
  await page.getByRole("button", { name: "Ajukan pendaftaran" }).click();
  await expect(page).toHaveURL(/\/akun\?daftar=1$/, { timeout: 20_000 });
}

async function submissionIds() {
  const client = await openDb();
  const result = await client.execute({
    sql: `SELECT s.id, s.status, r.status AS reg_status, i.status AS invoice_status,
                 i.id AS invoice_id, i.number
          FROM submissions s
          LEFT JOIN registrations r ON r.submission_id = s.id
          LEFT JOIN invoices i ON i.submission_id = s.id
          WHERE s.event_id = ?
          ORDER BY s.created_at ASC`,
    args: [EVENT.id],
  });
  await client.close();
  return result.rows;
}

test.beforeAll(async () => {
  await seed();
});

test.describe.configure({ mode: "serial", timeout: 90_000 });

test("pendaftar submit lewat wizard dan melihat pengajuannya", async ({ page }) => {
  await login(page, U1.username);
  await submitSelection(page, "reg-c1");

  await page.goto("/akun/pendaftaran");
  await expect(page.getByRole("link", { name: "Event Registrant" })).toBeVisible();
  await page.getByRole("link", { name: "Event Registrant" }).first().click();
  await expect(page).toHaveURL(/\/akun\/pendaftaran\/[0-9A-Z]+$/, {
    timeout: 20_000,
  });
  await expect(page.getByText("Atlet Reg Satu")).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText(/Kelas Satu/)).toBeVisible({
    timeout: 20_000,
  });
});

test("tidak bisa membuka pengajuan akun lain", async ({ page }) => {
  const rows = await submissionIds();
  const submissionId = String(rows[0].id);

  await login(page, U2.username);
  const response = await page.goto(`/akun/pendaftaran/${submissionId}`);
  expect(response?.status()).toBe(404);
});

test("cancel invoice unpaid melepas kuota, menulis audit, dan status tetap cancelled", async ({
  page,
}) => {
  const rows = await submissionIds();
  const submissionId = String(rows[0].id);

  await login(page, U1.username);
  await page.goto(`/akun/pendaftaran/${submissionId}`);
  await page.fill('input[name="reason"]', "Tidak jadi ikut");
  await page.getByRole("button", { name: "Batalkan pengajuan" }).click();

  await expect(page).toHaveURL(/cancelled=1$/, { timeout: 20_000 });
  await expect(
    page.getByText("Pengajuan berhasil dibatalkan."),
  ).toBeVisible();

  const client = await openDb();
  const [registration] = (
    await client.execute({
      sql: "SELECT status FROM registrations WHERE submission_id = ?",
      args: [submissionId],
    })
  ).rows;
  const [invoice] = (
    await client.execute({
      sql: "SELECT status FROM invoices WHERE submission_id = ?",
      args: [submissionId],
    })
  ).rows;
  const [audit] = (
    await client.execute({
      sql: "SELECT meta_json FROM audit_logs WHERE action = 'submission.cancel' AND target_id = ?",
      args: [submissionId],
    })
  ).rows;
  const [sportClass] = (
    await client.execute({
      sql: "SELECT used_count FROM event_tanding_classes WHERE id = 'reg-c1'",
    })
  ).rows;
  await client.close();

  expect(registration.status).toBe("cancelled");
  expect(invoice.status).toBe("cancelled");
  expect(sportClass.used_count).toBe(0);
  expect(String(audit.meta_json)).toContain("Tidak jadi ikut");
  expect(String(audit.meta_json)).toContain("\"tanding\":1");

  const db = createDb(dbFile);
  expect(await recomputeSubmissionStatus(submissionId, db)).toBe("cancelled");
});

test("setelah bukti diunggah entri terkunci dan pembatalan diarahkan ke panitia", async ({
  page,
}) => {
  await login(page, U1.username);
  await submitSelection(page, "reg-c2");

  const rows = await submissionIds();
  const active = rows.find((row) => row.id !== rows[0].id);
  const submissionId = String(active?.id);
  const invoiceId = String(active?.invoice_id);

  await page.goto(`/akun/tagihan/${invoiceId}`);
  await page.getByRole("button", { name: "Transfer bank" }).click();
  await expect(page).toHaveURL(/method=1$/, { timeout: 20_000 });

  await page.setInputFiles('input[name="proof"]', {
    name: "bukti.pdf",
    mimeType: "application/pdf",
    buffer: PDF,
  });
  await page.getByRole("button", { name: "Unggah bukti" }).click();
  await expect(page).toHaveURL(/proof=1$/, { timeout: 20_000 });
  await expect(
    page.getByText("Menunggu verifikasi", { exact: true }),
  ).toBeVisible();

  await page.goto(`/akun/pendaftaran/${submissionId}`);
  await expect(
    page.getByText("Entri terkunci karena bukti sudah diunggah"),
  ).toBeVisible();
  await expect(
    page.getByText("Hubungi panitia untuk membatalkan pengajuan."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Batalkan pengajuan" }),
  ).toHaveCount(0);
});