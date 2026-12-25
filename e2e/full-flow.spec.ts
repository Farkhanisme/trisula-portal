import { createClient } from "@libsql/client";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";
import { sha256Hex } from "../lib/export/manifest";

const PASSWORD = "alurpenuh123";
const NOW = "2026-12-04T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const ADMIN = { id: "ff-admin", username: "ff.admin" };
const OWNER = { id: "ff-owner", username: "ff.owner" };
const REG = { id: "ff-reg", username: "ff.reg" };
const ORG = { id: "ff-org", slug: "ff-organizer" };
const EVENT = { slug: "ff-event" };
const NIK = "1212121212121212";
const PDF = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);

async function openDb() {
  const client = createClient({ url: dbFile });
  await client.execute("PRAGMA busy_timeout = 10000");
  return client;
}

async function seed() {
  const client = await openDb();

  const eventRows = await client.execute({
    sql: "SELECT id FROM events WHERE slug = ?",
    args: [EVENT.slug],
  });
  const eventId = eventRows.rows[0]?.id as string | undefined;

  if (eventId) {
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
  await client.execute("DELETE FROM athlete_profiles WHERE user_id = ?", [REG.id]);
  await client.execute("DELETE FROM sessions WHERE user_id IN (?, ?, ?)", [ADMIN.id, OWNER.id, REG.id]);
  await client.execute("DELETE FROM users WHERE id IN (?, ?, ?)", [ADMIN.id, OWNER.id, REG.id]);
  await client.execute("DELETE FROM organizers WHERE id = ?", [ORG.id]);

  const hash = await hashPassword(PASSWORD);
  for (const [id, username, admin] of [
    [ADMIN.id, ADMIN.username, 1],
    [OWNER.id, OWNER.username, 0],
    [REG.id, REG.username, 0],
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
      VALUES (?, 'Organizer Alur Penuh', ?, 'pending', ?, ?)`,
    args: [ORG.id, ORG.slug, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO organizer_members (id, organizer_id, user_id, role, created_at)
      VALUES ('ff-member', ?, ?, 'owner', ?)`,
    args: [ORG.id, OWNER.id, NOW],
  });

  await client.execute({
    sql: `INSERT INTO athlete_profiles (id, user_id, nik, nama, jenkel, ttl, created_at, updated_at)
      VALUES ('ff-ath', ?, ?, 'Atlet Alur Penuh', 'Putra', 'Bandung, 01-01-2010', ?, ?)`,
    args: [REG.id, NIK, NOW, NOW],
  });

  await client.close();
}

async function login(page: Page, username: string) {
  await page.goto("/masuk");
  await page.fill('input[name="username"]', username);
  await page.fill('input[name="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/akun$/, { timeout: 20_000 });
}

test.beforeAll(async () => {
  await seed();
});

test.describe.configure({ mode: "serial", timeout: 180_000 });

test("alur penuh dari approval sampai ekspor", async ({ page }) => {
  // 1. Platform approves the organizer.
  await login(page, ADMIN.username);
  await page.goto("/platform/penyelenggara");
  await page
    .locator("tr", { hasText: "Organizer Alur Penuh" })
    .getByRole("button", { name: "Setujui" })
    .click();
  await expect(page.getByText("Disetujui").first()).toBeVisible({
    timeout: 20_000,
  });

  // 2. Owner creates the event and config, then publishes.
  await login(page, OWNER.username);
  await page.goto("/org/event/baru");
  await page.fill('input[name="name"]', "Event Alur Penuh");
  await page.fill('input[name="slug"]', EVENT.slug);
  await page.fill('input[name="fee_per_entry"]', "100000");
  await page.fill('input[name="registration_open_at"]', "2026-01-01T08:00");
  await page.fill('input[name="registration_close_at"]', "2099-01-01T08:00");
  await page.getByRole("button", { name: "Simpan event" }).click();
  await expect(page).toHaveURL(/\/org\/event\/[0-9A-Z]+$/, {
    timeout: 20_000,
  });

  const eventId = page.url().split("/").pop() as string;

  await page.getByRole("link", { name: "Buka konfigurasi" }).click();
  await expect(page).toHaveURL(new RegExp(`/kategori$`), { timeout: 20_000 });

  await page
    .locator("form", { hasText: "Nama kategori baru" })
    .locator('input[name="name"]')
    .fill("Dewasa");
  await page.getByRole("button", { name: "Tambah kategori", exact: true }).click();
  await expect(page).toHaveURL(/saved=1$/, { timeout: 20_000 });

  const classForm = page.locator("form", { hasText: "Tambah kelas" });
  await classForm.locator('input[name="name"]').fill("Kelas A");
  await classForm.getByRole("button", { name: "Tambah kelas" }).click();
  await expect(page).toHaveURL(/saved=1$/, { timeout: 20_000 });

  await page.goto(`/org/event/${eventId}`);
  await page.getByRole("button", { name: "Publikasikan" }).click();
  await expect(page).toHaveURL(/published=1$/, { timeout: 20_000 });

  // 3. Registrant submits through the wizard.
  await login(page, REG.username);
  await page.goto(`/event/${EVENT.slug}/daftar`);
  await page.getByLabel("Kontingen", { exact: true }).fill("PAC Full Flow");
  await page.getByLabel(/^Pelatih/).fill("Pelatih Full Flow");
  await page.getByLabel(/^No\. pelatih/).fill("081234567890");
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();
  await page.locator("select").first().selectOption({ index: 1 });
  await page.getByRole("button", { name: "Lanjut tinjau" }).click();
  await page.getByRole("button", { name: "Ajukan pendaftaran" }).click();
  await expect(page).toHaveURL(/\/akun\?daftar=1$/, { timeout: 20_000 });

  // 4. Registrant uploads proof.
  const client = await openDb();
  const submission = (
    await client.execute({
      sql: "SELECT id FROM submissions WHERE event_id = ?",
      args: [eventId],
    })
  ).rows[0];
  const invoice = (
    await client.execute({
      sql: "SELECT id FROM invoices WHERE submission_id = ?",
      args: [submission.id],
    })
  ).rows[0];
  await client.close();

  await page.goto(`/akun/tagihan/${invoice.id}`);
  await page.getByRole("button", { name: "Transfer bank" }).click();
  await expect(page).toHaveURL(/method=1$/, { timeout: 20_000 });
  await page.setInputFiles('input[name="proof"]', {
    name: "bukti.pdf",
    mimeType: "application/pdf",
    buffer: PDF,
  });
  await page.getByRole("button", { name: "Unggah bukti" }).click();
  await expect(page).toHaveURL(/proof=1$/, { timeout: 20_000 });

  // 5. Owner verifies payment and registration.
  await login(page, OWNER.username);
  await page.goto(`/org/event/${eventId}/verifikasi/${submission.id}`);
  await page.getByRole("button", { name: "Verifikasi pembayaran" }).click();
  await expect(page).toHaveURL(/paid=1$/, { timeout: 20_000 });
  await page.getByRole("button", { name: "Verifikasi", exact: true }).click();
  await expect(page).toHaveURL(/verified=1$/, { timeout: 20_000 });

  // 6. Export and validate the ZIP against the contract.
  await page.goto(`/org/event/${eventId}/ekspor`);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "Unduh paket ZIP" }).click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
  const zipBytes = Buffer.concat(chunks);

  const zip = await JSZip.loadAsync(zipBytes);
  const manifest = JSON.parse(await zip.file("manifest.json")!.async("string"));
  expect(manifest.schema_version).toBe(1);
  expect(manifest.files.some((file: { path: string }) => file.path === "atlet_tanding.xlsx")).toBe(true);

  for (const file of manifest.files) {
    const bytes = await zip.file(file.path)!.async("uint8array");
    expect(sha256Hex(bytes)).toBe(file.sha256);
  }

  const book = new ExcelJS.Workbook();
  await book.xlsx.load(
    Buffer.from(await zip.file("atlet_tanding.xlsx")!.async("uint8array")),
  );
  const sheet = book.getWorksheet("Atlet")!;
  expect(sheet.getRow(2).getCell(7).value).toBe(NIK);
});