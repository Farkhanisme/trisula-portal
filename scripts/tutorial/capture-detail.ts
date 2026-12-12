/**
 * Screenshot detail + koordinat target untuk video tutorial versi lengkap.
 *
 *   TUTORIAL_DEMO_PASSWORD=... bun scripts/tutorial/capture-detail.ts mobile
 *   TUTORIAL_DEMO_PASSWORD=... bun scripts/tutorial/capture-detail.ts desktop
 */
import { createClient } from "@libsql/client";
import { chromium, type Locator, type Page } from "playwright";
import fs from "node:fs";
import path from "node:path";

const mode = process.argv[2] === "mobile" ? "mobile" : "desktop";
const BASE = "http://127.0.0.1:3200";
const OUT = `/tmp/opencode/tutorial/detail-shots/${mode}`;
const META = "/tmp/opencode/tutorial/detail-targets.json";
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
    weight: "45–50 Kg",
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
    weight: "45–50 Kg",
  },
} as const;

const data = profiles[mode];
fs.mkdirSync(OUT, { recursive: true });

const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

type Box = { x: number; y: number; w: number; h: number };
const targets: Record<string, Box | null> = {};

async function settle(page: Page) {
  await page.waitForLoadState("domcontentloaded");
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({
    content:
      "nextjs-portal,[data-nextjs-toast],#next-logo{display:none!important} *{animation-duration:0s!important;transition:none!important}",
  });
  await page.waitForTimeout(300);
}

async function normalized(page: Page, locator: Locator): Promise<Box | null> {
  const box = await locator.first().boundingBox();
  const viewport = page.viewportSize();
  if (!box || !viewport) return null;
  return {
    x: box.x / viewport.width,
    y: box.y / viewport.height,
    w: box.width / viewport.width,
    h: box.height / viewport.height,
  };
}

async function shotStep(page: Page, id: string, target?: Locator | null) {
  if (target) {
    await target
      .first()
      .evaluate((element) =>
        element.scrollIntoView({ block: "center", inline: "nearest" }),
      )
      .catch(() => {});
    await page.waitForTimeout(250);
  }
  await settle(page);
  targets[id] = target ? await normalized(page, target) : null;
  await page.screenshot({ path: path.join(OUT, `${id}.png`) });
  console.log(`detail ${mode}/${id}`);
}

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport:
      mode === "mobile"
        ? { width: 390, height: 844 }
        : { width: 1920, height: 1080 },
    deviceScaleFactor: mode === "mobile" ? 2 : 1,
    isMobile: mode === "mobile",
    hasTouch: mode === "mobile",
    locale: "id-ID",
  });
  const page = await context.newPage();

  // 01 — navigasi ke Event
  await page.goto(`${BASE}/`);
  if (mode === "mobile") {
    await page.getByTestId("mobile-nav-toggle").click();
    await page.waitForTimeout(250);
    const link = page
      .getByTestId("mobile-nav-panel")
      .locator('a[href="/event"]');
    await shotStep(page, "01", link);
  } else {
    await shotStep(page, "01", page.locator('header a[href="/event"]').first());
  }

  // 02 — daftar event
  await page.goto(`${BASE}/event`);
  await shotStep(
    page,
    "02",
    page.locator(`a[href="/event/${EVENT_SLUG}"]`).first(),
  );

  // 03 — detail event
  await page.goto(`${BASE}/event/${EVENT_SLUG}`);
  await shotStep(page, "03");

  // 04 — kategori dan kuota
  await page
    .getByRole("heading", { name: "Kategori tanding", exact: false })
    .first()
    .scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -100));
  await shotStep(page, "04");

  // 05 — buat akun
  await page.goto(`${BASE}/daftar`);
  await page.fill('input[name="username"]', data.username);
  await page.fill('input[name="display_name"]', data.displayName);
  await page.fill('input[name="contact_phone"]', data.phone);
  await page.fill('input[name="password"]', DEMO_PASSWORD);
  await shotStep(page, "05", page.getByRole("button", { name: "Daftar", exact: true }));
  await page.getByRole("button", { name: "Daftar", exact: true }).click();
  await page.waitForURL(/\/masuk\?daftar=1/);

  // 06 — masuk
  await page.fill('input[name="username"]', data.username);
  await page.fill('input[name="password"]', DEMO_PASSWORD);
  await shotStep(page, "06", page.getByRole("button", { name: "Masuk", exact: true }));
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL(/\/akun$/);

  // 07 — menu Atlet
  const athleteTarget = page.getByRole("link", { name: "Profil atlet" }).first();
  await shotStep(page, "07", athleteTarget);
  await page.goto(`${BASE}/akun/atlet`);

  // 08 — daftar atlet
  await shotStep(page, "08", page.getByRole("link", { name: "Tambah atlet" }));
  await page.getByRole("link", { name: "Tambah atlet" }).click();

  // 09 — profil atlet
  await page.fill('input[name="nama"]', data.athlete.nama);
  await page.fill('input[name="nik"]', data.athlete.nik);
  await page.selectOption('select[name="jenkel"]', data.athlete.jenkel);
  await page.fill('input[name="ttl"]', data.athlete.ttl);
  await page.fill('input[name="tanggal_lahir"]', data.athlete.tanggalLahir);
  await page.fill('textarea[name="alamat"]', data.athlete.alamat);
  await page.fill('input[name="sekolah"]', data.athlete.sekolah);
  await shotStep(page, "09", page.getByRole("button", { name: "Simpan atlet" }));
  await page.getByRole("button", { name: "Simpan atlet" }).click();
  await page.waitForURL(/\/akun\/atlet/);

  // 10 — mulai pendaftaran
  await page.goto(`${BASE}/event/${EVENT_SLUG}`);
  const registerLink = page.getByRole("link", { name: "Daftar sekarang" });
  await shotStep(page, "10", registerLink);
  await registerLink.click();
  await page.waitForURL(/\/daftar$/);

  // 11 — pilih atlet dan data kontingen
  await page.getByRole("checkbox").first().check();
  const teamInput = page.getByLabel("Nama tim (opsional)");
  if (await teamInput.count()) await teamInput.fill("Trisula");
  const kontingen = page.getByLabel("Kontingen", { exact: true });
  await kontingen.fill("Trisula");
  await page.getByLabel("Pelatih", { exact: true }).fill("Rudi Hartono");
  await page.getByLabel("No. pelatih").fill("081298765432");
  await shotStep(
    page,
    "11",
    page.getByRole("button", { name: "Lanjut pilih kategori" }),
  );

  // 12 — data kontingen cukup diisi sekali
  await shotStep(page, "12", kontingen);
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();

  // 13 — pilih kelas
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
    data.weight,
  );
  if (!classValue) throw new Error("Kelas tidak ditemukan");
  await classSelect.selectOption(classValue);
  await shotStep(page, "13", classSelect);

  // 14 — lanjut tinjau
  await shotStep(
    page,
    "14",
    page.getByRole("button", { name: "Lanjut tinjau" }),
  );
  await page.getByRole("button", { name: "Lanjut tinjau" }).click();

  // 15 — surat rekomendasi
  const letterInput = page.locator('input[name="recommendation_letter"]');
  await letterInput.setInputFiles({
    name: "surat-rekomendasi.pdf",
    mimeType: "application/pdf",
    buffer: PDF,
  });
  await shotStep(page, "15", letterInput);

  // 16 — ajukan
  await shotStep(
    page,
    "16",
    page.getByRole("button", { name: "Ajukan pendaftaran" }),
  );
  await page.getByRole("button", { name: "Ajukan pendaftaran" }).click();
  await page.waitForURL(/\/akun\?daftar=1$/, { timeout: 30000 });

  // 17 — pengajuan terkirim
  const mySubmissions = page.getByRole("link", { name: "Pendaftaran saya" });
  await shotStep(page, "17", mySubmissions);
  await mySubmissions.click();
  await page.waitForURL(/\/akun\/pendaftaran$/);

  // 18 — daftar pendaftaran
  const cardTitle = page
    .getByText("Kejuaraan Pencak Silat Nusantara 2026", { exact: false })
    .filter({ visible: true })
    .first();
  await shotStep(page, "18", cardTitle);

  const db = createClient({
    url: process.env.TURSO_DATABASE_URL ?? "",
  });
  const submissionRows = await db.execute({
    sql: `SELECT s.id FROM submissions s
      JOIN users u ON u.id = s.user_id
      WHERE s.event_id = 'tutorial-event' AND u.username = ?
      ORDER BY s.created_at DESC LIMIT 1`,
    args: [data.username],
  });
  await db.close();
  const submissionId = String(submissionRows.rows[0]?.id ?? "");
  if (!submissionId) throw new Error("Submission tidak ditemukan");
  await page.goto(`${BASE}/akun/pendaftaran/${submissionId}`);

  // 19 — detail pengajuan
  const invoiceLink = page.getByRole("link", { name: "Lihat tagihan" });
  await shotStep(page, "19", invoiceLink);
  await invoiceLink.click();
  await page.waitForURL(/\/akun\/tagihan\/[^/]+$/);

  // 20 — metode pembayaran
  const transfer = page.getByRole("button", { name: "Transfer bank" });
  await shotStep(page, "20", transfer);
  await transfer.click();
  await page.waitForLoadState("domcontentloaded");
  await page.waitForTimeout(500);

  // 21 — unggah bukti
  const proofInput = page.locator('input[name="proof"]');
  await proofInput.setInputFiles({
    name: "bukti-transfer.pdf",
    mimeType: "application/pdf",
    buffer: PDF,
  });
  const upload = page.getByRole("button", { name: "Unggah bukti" });
  await shotStep(page, "21", upload);
  await upload.click();
  await page.waitForLoadState("domcontentloaded");
  await page.waitForTimeout(700);

  // 22 — menunggu verifikasi
  const alert = page.getByText("Bukti sedang diverifikasi", { exact: false });
  await shotStep(page, "22", (await alert.count()) ? alert : null);

  // 23 — status
  await page.goto(`${BASE}/akun/pendaftaran`);
  await shotStep(
    page,
    "23",
    page
      .getByText("Kejuaraan Pencak Silat Nusantara 2026", { exact: false })
      .filter({ visible: true })
      .first(),
  );

  await browser.close();

  const all = fs.existsSync(META)
    ? JSON.parse(fs.readFileSync(META, "utf8"))
    : {};
  all[mode] = targets;
  fs.writeFileSync(META, JSON.stringify(all, null, 2));
}

await main();
