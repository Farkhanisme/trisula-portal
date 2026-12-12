/**
 * Ambil screenshot alur pendaftaran atlet untuk video tutorial.
 *
 * Pemakaian:
 *   bun scripts/tutorial/capture.ts mobile
 *   bun scripts/tutorial/capture.ts desktop
 *
 * Server demo harus berjalan di http://127.0.0.1:3200 dengan database demo.
 * Set TUTORIAL_DEMO_PASSWORD untuk password akun demo (tidak disimpan di repo).
 */
import { createClient } from "@libsql/client";
import { chromium, type Page } from "playwright";
import fs from "node:fs";
import path from "node:path";

const mode = process.argv[2] === "mobile" ? "mobile" : "desktop";
const BASE = "http://127.0.0.1:3200";
const OUT = `/tmp/opencode/tutorial/shots/${mode}`;
const EVENT_SLUG = "kejuaraan-nusantara-2026";
const DEMO_PASSWORD = process.env.TUTORIAL_DEMO_PASSWORD ?? "";
if (!DEMO_PASSWORD) {
  throw new Error("Set TUTORIAL_DEMO_PASSWORD sebelum menjalankan capture.");
}

const profiles = {
  mobile: {
    username: "sari-trisula",
    displayName: "Sari Dewi — Trisula",
    phone: "081298765432",
    athlete: {
      nama: "Sari Dewi",
      nik: "3171010101010002",
      jenkel: "Putri",
      ttl: "Jakarta, 12-03-2008",
      tanggalLahir: "2008-03-12",
      alamat: "Jl. Raya Bogor No. 12, Jakarta Timur",
      sekolah: "SMAN 12 Jakarta",
    },
    kontingen: "Trisula",
    pelatih: "Rudi Hartono",
    noPelatih: "081298765432",
    weightFilter: "45–50 Kg",
  },
  desktop: {
    username: "budi-trisula",
    displayName: "Budi Santoso — Trisula",
    phone: "081234567890",
    athlete: {
      nama: "Budi Santoso",
      nik: "3171010101010001",
      jenkel: "Putra",
      ttl: "Jakarta, 12-03-2007",
      tanggalLahir: "2007-03-12",
      alamat: "Jl. Raya Bogor No. 21, Jakarta Timur",
      sekolah: "SMAN 8 Jakarta",
    },
    kontingen: "Trisula",
    pelatih: "Rudi Hartono",
    noPelatih: "081298765432",
    weightFilter: "45–50 Kg",
  },
} as const;

const data = profiles[mode];
fs.mkdirSync(OUT, { recursive: true });

const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

async function settle(page: Page) {
  await page.waitForLoadState("domcontentloaded");
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({
    content:
      "nextjs-portal,[data-nextjs-toast],#next-logo{display:none!important} *{animation-duration:0s!important;transition:none!important}",
  });
  await page.waitForTimeout(350);
}

async function shot(page: Page, name: string) {
  await settle(page);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log(`shot ${mode}/${name}`);
}

async function shotAt(page: Page, name: string, text: string) {
  await page.getByRole("heading", { name: text, exact: false }).first().scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -90));
  await shot(page, name);
}

async function openDb() {
  return createClient({ url: process.env.TURSO_DATABASE_URL ?? "" });
}

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: mode === "mobile" ? { width: 390, height: 844 } : { width: 1920, height: 1080 },
    deviceScaleFactor: mode === "mobile" ? 2 : 1,
    isMobile: mode === "mobile",
    hasTouch: mode === "mobile",
    locale: "id-ID",
  });
  const page = await context.newPage();

  // 1. Portal
  await page.goto(`${BASE}/`);
  await shot(page, "01-portal");

  // 2. Daftar event
  await page.goto(`${BASE}/event`);
  await shot(page, "02-event-list");

  // 3. Detail event
  await page.goto(`${BASE}/event/${EVENT_SLUG}`);
  await shot(page, "03-event-detail");

  // 4. Kategori, kuota, dan surat rekomendasi
  await shotAt(page, "04-event-kategori", "Kategori tanding");

  // 5. Buat akun
  await page.goto(`${BASE}/daftar`);
  await page.fill('input[name="username"]', data.username);
  await page.fill('input[name="display_name"]', data.displayName);
  await page.fill('input[name="contact_phone"]', data.phone);
  await page.fill('input[name="password"]', DEMO_PASSWORD);
  await shot(page, "05-buat-akun");
  await page.getByRole("button", { name: "Daftar", exact: true }).click();
  await page.waitForURL(/\/masuk\?daftar=1/);

  // 6. Masuk
  await page.fill('input[name="username"]', data.username);
  await page.fill('input[name="password"]', DEMO_PASSWORD);
  await shot(page, "06-masuk");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL(/\/akun$/);

  // 7. Profil atlet
  await page.goto(`${BASE}/akun/atlet/baru`);
  await page.fill('input[name="nama"]', data.athlete.nama);
  await page.fill('input[name="nik"]', data.athlete.nik);
  await page.selectOption('select[name="jenkel"]', data.athlete.jenkel);
  await page.fill('input[name="ttl"]', data.athlete.ttl);
  await page.fill('input[name="tanggal_lahir"]', data.athlete.tanggalLahir);
  await page.fill('textarea[name="alamat"]', data.athlete.alamat);
  await page.fill('input[name="sekolah"]', data.athlete.sekolah);
  await shot(page, "07-profil-atlet");
  await page.getByRole("button", { name: "Simpan atlet" }).click();
  await page.waitForURL(/\/akun\/atlet/);

  // 8. Daftar event: pilih atlet dan isi data kontingen
  await page.goto(`${BASE}/event/${EVENT_SLUG}/daftar`);
  await page.getByRole("checkbox").first().check();
  const teamInput = page.getByLabel("Nama tim (opsional)");
  if (await teamInput.count()) await teamInput.fill("Trisula");
  await page.getByLabel("Kontingen", { exact: true }).fill(data.kontingen);
  await page.getByLabel("Pelatih", { exact: true }).fill(data.pelatih);
  await page.getByLabel("No. pelatih").fill(data.noPelatih);
  await shot(page, "08-pilih-atlet");
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();

  // 9. Kategori
  const selects = page.locator("select");
  const count = await selects.count();
  let classSelectIndex = -1;
  for (let index = 0; index < count; index += 1) {
    const has = await selects.nth(index).evaluate((element) =>
      Array.from((element as HTMLSelectElement).options).some((option) =>
        option.textContent?.includes("Tidak ikut tanding"),
      ),
    );
    if (has) {
      classSelectIndex = index;
      break;
    }
  }
  if (classSelectIndex < 0) throw new Error("Select kelas tidak ditemukan");

  const classSelect = selects.nth(classSelectIndex);
  const classValue = await classSelect.evaluate(
    (element, needle) =>
      Array.from((element as HTMLSelectElement).options).find((option) =>
        option.textContent?.includes(needle as string),
      )?.value ?? "",
    data.weightFilter,
  );
  if (!classValue) throw new Error("Kelas dengan bobot yang dicari tidak ada");
  await classSelect.selectOption(classValue);
  await shot(page, "09-pilih-kategori");
  await page.getByRole("button", { name: "Lanjut tinjau" }).click();

  // 10. Tinjau + surat rekomendasi
  await page
    .locator('input[name="recommendation_letter"]')
    .setInputFiles({ name: "surat-rekomendasi.pdf", mimeType: "application/pdf", buffer: PDF });
  await shotAt(page, "10-tinjau", "Tinjau pendaftaran");
  await page.getByRole("button", { name: "Ajukan pendaftaran" }).click();
  await page.waitForTimeout(4000);
  console.log("URL setelah ajukan:", page.url());
  console.log("Pesan:", (await page.locator('[role="alert"]').allTextContents()).slice(0, 5));
  await page.screenshot({ path: path.join(OUT, "debug-submit.png") });
  await page.waitForURL(/\/akun\?daftar=1$/, { timeout: 30000 });

  // 11. Pengajuan berhasil
  await shot(page, "11-pengajuan-berhasil");

  // 12. Tagihan + bukti bayar
  const db = await openDb();
  const invoiceRows = await db.execute({
    sql: `SELECT i.id FROM invoices i
      JOIN submissions s ON s.id = i.submission_id
      WHERE s.event_id = ? AND s.user_id = (SELECT id FROM users WHERE username = ?)
      ORDER BY i.created_at DESC LIMIT 1`,
    args: ["tutorial-event", data.username],
  });
  await db.close();
  const invoiceId = String(invoiceRows.rows[0]?.id ?? "");
  if (!invoiceId) throw new Error("Invoice tidak ditemukan");

  await page.goto(`${BASE}/akun/tagihan/${invoiceId}`);
  await page.getByRole("button", { name: "Transfer bank" }).click();
  await page.waitForLoadState("domcontentloaded");
  await settle(page);
  await page
    .locator('input[name="proof"]')
    .setInputFiles({ name: "bukti-transfer.pdf", mimeType: "application/pdf", buffer: PDF });
  await shotAt(page, "12-tagihan", "Metode pembayaran");
  await page.getByRole("button", { name: "Unggah bukti" }).click();
  await page.waitForLoadState("domcontentloaded");
  await page.waitForTimeout(600);

  // 13. Status pendaftaran
  await page.goto(`${BASE}/akun/pendaftaran`);
  await shot(page, "13-status");

  await browser.close();
}

await main();
