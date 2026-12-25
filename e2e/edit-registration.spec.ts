import { createClient } from "@libsql/client";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

const PASSWORD = "edit12345";
const NOW = "2026-12-04T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const USER = { id: "er-user", username: "er.user" };
const ORG = { id: "er-org" };
const EVENT = { id: "er-event", slug: "er-event" };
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
  await client.execute("DELETE FROM athlete_profiles WHERE user_id = ?", [USER.id]);
  await client.execute("DELETE FROM sessions WHERE user_id = ?", [USER.id]);
  await client.execute("DELETE FROM users WHERE id = ?", [USER.id]);
  await client.execute("DELETE FROM organizers WHERE id = ?", [ORG.id]);

  await client.execute({
    sql: `INSERT INTO users
      (id, username, password_hash, display_name, is_platform_admin,
       must_change_password, status, created_at, updated_at)
      VALUES (?, ?, ?, 'Edit Registran', 0, 0, 'active', ?, ?)`,
    args: [USER.id, USER.username, await hashPassword(PASSWORD), NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES (?, 'Organizer Edit', 'organizer-edit', 'approved', ?, ?)`,
    args: [ORG.id, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO events
      (id, organizer_id, slug, name, status, fee_per_entry,
       registration_open_at, registration_close_at, created_at, updated_at)
      VALUES (?, ?, ?, 'Event Edit', 'published', 100000,
       '2020-01-01T00:00:00.000Z', '2099-01-01T00:00:00.000Z', ?, ?)`,
    args: [EVENT.id, ORG.id, EVENT.slug, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO event_age_categories (id, event_id, name, order_index, created_at, updated_at)
      VALUES ('er-ac', ?, 'Dewasa', 0, ?, ?)`,
    args: [EVENT.id, NOW, NOW],
  });
  for (const [id, name] of [["er-c1", "Kelas Satu"], ["er-c2", "Kelas Dua"]]) {
    await client.execute({
      sql: `INSERT INTO event_tanding_classes
        (id, event_id, age_category_id, jenkel, name, quota, used_count, created_at, updated_at)
        VALUES (?, ?, 'er-ac', 'Putra', ?, 5, 0, ?, ?)`,
      args: [id, EVENT.id, name, NOW, NOW],
    });
  }
  await client.execute({
    sql: `INSERT INTO athlete_profiles (id, user_id, nik, nama, jenkel, ttl, created_at, updated_at)
      VALUES ('er-a1', ?, '3434343434343434', 'Atlet Edit', 'Putra',
       'Bandung, 01-01-2010', ?, ?)`,
    args: [USER.id, NOW, NOW],
  });

  await client.close();
}

async function login(page: Page) {
  await page.goto("/masuk");
  await page.fill('input[name="username"]', USER.username);
  await page.fill('input[name="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/akun$/, { timeout: 20_000 });
}

async function submissionRow() {
  const client = await openDb();
  const row = (
    await client.execute({
      sql: `SELECT s.id, s.status, i.id AS invoice_id, i.version AS invoice_version
            FROM submissions s LEFT JOIN invoices i ON i.submission_id = s.id
            WHERE s.event_id = ? ORDER BY s.created_at DESC LIMIT 1`,
      args: [EVENT.id],
    })
  ).rows[0];
  await client.close();
  return row;
}

test.beforeAll(async () => {
  await seed();
});

test.describe.configure({ mode: "serial", timeout: 90_000 });

test("edit kelas saat unpaid memindahkan klaim & kuota, lalu terkunci setelah bukti", async ({
  page,
}) => {
  await login(page);
  await page.goto(`/event/${EVENT.slug}/daftar`);
  await page.getByLabel("Kontingen", { exact: true }).fill("PAC Edit");
  await page.getByLabel(/^Pelatih/).fill("Pelatih Edit");
  await page.getByLabel(/^No\. pelatih/).fill("081234567890");
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();
  await page.locator("select").first().selectOption({ index: 1 });
  await page.getByRole("button", { name: "Lanjut tinjau" }).click();
  await page.getByRole("button", { name: "Ajukan pendaftaran" }).click();
  await expect(page).toHaveURL(/\/akun\?daftar=1$/, { timeout: 20_000 });

  const created = await submissionRow();
  const submissionId = String(created.id);

  await page.goto(`/akun/pendaftaran/${submissionId}/edit`);
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();
  await page.locator("select").first().selectOption({ index: 2 });
  await page.getByRole("button", { name: "Lanjut tinjau" }).click();
  await page.getByRole("button", { name: "Simpan perubahan" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/akun/pendaftaran/${submissionId}\\?updated=1$`),
    { timeout: 20_000 },
  );

  const client = await openDb();
  const [entry] = (
    await client.execute({
      sql: `SELECT e.tanding_class_id, c.nik AS claim_nik
            FROM registration_entries e
            JOIN registrations r ON r.id = e.registration_id
            JOIN event_athlete_claims c ON c.registration_entry_id = e.id
            WHERE r.submission_id = ?`,
      args: [submissionId],
    })
  ).rows;
  const [c1] = (
    await client.execute({ sql: "SELECT used_count FROM event_tanding_classes WHERE id = 'er-c1'" })
  ).rows;
  const [c2] = (
    await client.execute({ sql: "SELECT used_count FROM event_tanding_classes WHERE id = 'er-c2'" })
  ).rows;
  const [invoice] = (
    await client.execute({
      sql: "SELECT version, status FROM invoices WHERE submission_id = ?",
      args: [submissionId],
    })
  ).rows;
  await client.close();

  expect(entry.tanding_class_id).toBe("er-c2");
  expect(entry.claim_nik).toBe("3434343434343434");
  expect(c1.used_count).toBe(0);
  expect(c2.used_count).toBe(1);
  expect(invoice.version).toBe(2);

  await page.goto(`/akun/tagihan/${created.invoice_id}`);
  await page.getByRole("button", { name: "Transfer bank" }).click();
  await expect(page).toHaveURL(/method=1$/, { timeout: 20_000 });
  await page.setInputFiles('input[name="proof"]', {
    name: "bukti.pdf",
    mimeType: "application/pdf",
    buffer: PDF,
  });
  await page.getByRole("button", { name: "Unggah bukti" }).click();
  await expect(page).toHaveURL(/proof=1$/, { timeout: 20_000 });

  await page.goto(`/akun/pendaftaran/${submissionId}`);
  await expect(page.getByRole("link", { name: "Edit entri" })).toHaveCount(0);

  const response = await page.goto(`/akun/pendaftaran/${submissionId}/edit`);
  expect(response?.url()).toContain(`/akun/pendaftaran/${submissionId}?error=terkunci`);
});

test("draft dapat dilanjutkan dan diajukan tanpa baris yatim", async ({ page }) => {
  await login(page);
  await page.goto(`/event/${EVENT.slug}/daftar`);
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();
  await page.locator("select").first().selectOption({ index: 1 });
  await page.getByRole("button", { name: "Lanjut tinjau" }).click();
  await page.getByRole("button", { name: "Simpan draft" }).click();
  await expect(page).toHaveURL(/daftar\?draft=1$/, { timeout: 20_000 });

  const draft = await submissionRow();
  const draftId = String(draft.id);
  expect(draft.status).toBe("draft");

  await page.goto(`/akun/pendaftaran/${draftId}/edit`);
  await page.getByLabel("Kontingen", { exact: true }).fill("PAC Draft");
  await page.getByLabel(/^Pelatih/).fill("Pelatih Draft");
  await page.getByLabel(/^No\. pelatih/).fill("081234567890");
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();
  await page.locator("select").first().selectOption({ index: 1 });
  await page.getByRole("button", { name: "Lanjut tinjau" }).click();
  await page.getByRole("button", { name: "Ajukan pendaftaran" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/akun/pendaftaran/${draftId}\\?updated=1$`),
    { timeout: 20_000 },
  );

  const client = await openDb();
  const [submission] = (
    await client.execute({
      sql: "SELECT status FROM submissions WHERE id = ?",
      args: [draftId],
    })
  ).rows;
  const invoices = (
    await client.execute({
      sql: "SELECT count(*) AS total FROM invoices WHERE submission_id = ?",
      args: [draftId],
    })
  ).rows;
  const registrations = (
    await client.execute({
      sql: "SELECT count(*) AS total FROM registrations WHERE submission_id = ?",
      args: [draftId],
    })
  ).rows;
  const entries = (
    await client.execute({
      sql: "SELECT count(*) AS total FROM registration_entries e JOIN registrations r ON r.id = e.registration_id WHERE r.submission_id = ?",
      args: [draftId],
    })
  ).rows;
  await client.close();

  expect(submission.status).toBe("submitted");
  expect(Number(invoices[0].total)).toBe(1);
  expect(Number(registrations[0].total)).toBe(1);
  expect(Number(entries[0].total)).toBe(1);
});