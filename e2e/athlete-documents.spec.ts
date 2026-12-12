import { createClient } from "@libsql/client";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

const PASSWORD = "dokumen12345";
const NOW = "2026-12-04T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89,
]);

const OFFICIAL = { id: "docs-official", username: "docs.registrant" };
const ORGANIZER = { id: "docs-organizer", username: "docs.organizer" };
const ORG = { id: "docs-org", name: "Organizer Dokumen" };
const EVENT = { id: "docs-event", slug: "docs-event" };
const SUBMISSION = "docs-sub";

async function seed() {
  const client = createClient({ url: dbFile });
  const hash = await hashPassword(PASSWORD);

  const eventSubmissions =
    "(SELECT id FROM submissions WHERE event_id = ?)";
  await client.execute(
    `DELETE FROM submission_athlete_consents WHERE submission_id IN ${eventSubmissions}`,
    [EVENT.id],
  );
  await client.execute(
    `DELETE FROM invoices WHERE submission_id IN ${eventSubmissions}`,
    [EVENT.id],
  );
  await client.execute(
    `DELETE FROM event_athlete_claims WHERE registration_entry_id IN (SELECT id FROM registration_entries WHERE registration_id IN (SELECT id FROM registrations WHERE submission_id IN ${eventSubmissions}))`,
    [EVENT.id],
  );
  await client.execute(
    `DELETE FROM registration_entry_members WHERE entry_id IN (SELECT id FROM registration_entries WHERE registration_id IN (SELECT id FROM registrations WHERE submission_id IN ${eventSubmissions}))`,
    [EVENT.id],
  );
  await client.execute(
    `DELETE FROM registration_entries WHERE registration_id IN (SELECT id FROM registrations WHERE submission_id IN ${eventSubmissions})`,
    [EVENT.id],
  );
  await client.execute(
    `DELETE FROM registrations WHERE submission_id IN ${eventSubmissions}`,
    [EVENT.id],
  );
  await client.execute(
    "DELETE FROM audit_logs WHERE event_id = ? OR actor_user_id LIKE 'docs-%'",
    [EVENT.id],
  );
  await client.execute("DELETE FROM submissions WHERE event_id = ?", [
    EVENT.id,
  ]);
  await client.execute("DELETE FROM event_tanding_classes WHERE event_id = ?", [
    EVENT.id,
  ]);
  await client.execute("DELETE FROM event_age_categories WHERE event_id = ?", [
    EVENT.id,
  ]);
  await client.execute("DELETE FROM events WHERE id = ?", [EVENT.id]);
  await client.execute(
    "DELETE FROM organizer_members WHERE organizer_id = ?",
    [ORG.id],
  );
  await client.execute("DELETE FROM organizers WHERE id = ?", [ORG.id]);
  await client.execute(
    "DELETE FROM athlete_profiles WHERE user_id IN (SELECT id FROM users WHERE id LIKE 'docs-%')",
  );
  await client.execute("DELETE FROM sessions WHERE user_id LIKE 'docs-%'");
  await client.execute("DELETE FROM files WHERE uploader_user_id LIKE 'docs-%'");
  await client.execute("DELETE FROM users WHERE id LIKE 'docs-%'");

  for (const [id, username, display] of [
    [OFFICIAL.id, OFFICIAL.username, "Official Dokumen"],
    [ORGANIZER.id, ORGANIZER.username, "Organizer Dokumen"],
  ]) {
    await client.execute({
      sql: `INSERT INTO users
        (id, username, password_hash, display_name, contact_phone,
         is_platform_admin, must_change_password, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, '081234567890', 0, 0, 'active', ?, ?)`,
      args: [id, username, hash, display, NOW, NOW],
    });
  }

  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES (?, ?, 'docs-organizer', 'approved', ?, ?)`,
    args: [ORG.id, ORG.name, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO organizer_members (id, organizer_id, user_id, role, created_at)
      VALUES ('docs-member', ?, ?, 'owner', ?)`,
    args: [ORG.id, ORGANIZER.id, NOW],
  });

  await client.execute({
    sql: `INSERT INTO events
      (id, organizer_id, slug, name, event_date, registration_open_at,
       registration_close_at, status, fee_per_entry, created_at, updated_at)
      VALUES (?, ?, ?, 'Kejuaraan Dokumen', '2027-08-17',
       '2026-01-01T00:00:00.000Z', '2027-08-10T23:59:59.000Z',
       'published', 100000, ?, ?)`,
    args: [EVENT.id, ORG.id, EVENT.slug, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO event_age_categories
      (id, event_id, name, order_index, created_at, updated_at)
      VALUES ('docs-age', ?, 'Dewasa', 0, ?, ?)`,
    args: [EVENT.id, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO event_tanding_classes
      (id, event_id, age_category_id, jenkel, name, quota, used_count,
       created_at, updated_at)
      VALUES ('docs-class', ?, 'docs-age', 'Putra', 'Kelas Bebas', 10, 0, ?, ?)`,
    args: [EVENT.id, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO athlete_profiles
      (id, user_id, nik, no_kk, nama, jenkel, ttl, tanggal_lahir, alamat,
       created_at, updated_at)
      VALUES
        ('docs-minor', ?, '1111222233334444', '5555666677778888', 'Atlet Minor',
         'Putra', 'Bandung, 01-01-2012', '2012-01-01',
         'Jl. Contoh Minor No. 1, Bandung', ?, ?),
        ('docs-adult', ?, '9999000011112222', '3333444455556666', 'Atlet Dewasa',
         'Putra', 'Bandung, 01-01-2000', '2000-01-01',
         'Jl. Contoh Dewasa No. 2, Bandung', ?, ?)`,
    args: [OFFICIAL.id, NOW, NOW, OFFICIAL.id, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO athlete_profiles
      (id, user_id, nik, no_kk, nama, jenkel, ttl, tanggal_lahir, alamat,
       created_at, updated_at)
      VALUES ('docs-wizard-minor', ?, '1212121212121212', '3434343434343434',
       'Atlet Wizard Minor', 'Putra', 'Bandung, 01-01-2012', '2012-01-01',
       'Jl. Contoh Wizard No. 3, Bandung', ?, ?)`,
    args: [OFFICIAL.id, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO submissions
      (id, event_id, user_id, status, team_name, registrant_name,
       registrant_username, registrant_phone, submitted_at, created_at, updated_at)
      VALUES (?, ?, ?, 'submitted', 'Tim Dokumen', 'Official Dokumen',
       'docs.registrant', '081234567890', ?, ?, ?)`,
    args: [SUBMISSION, EVENT.id, OFFICIAL.id, NOW, NOW, NOW],
  });

  const registrations = [
    {
      id: "docs-reg-minor",
      athleteId: "docs-minor",
      nama: "Atlet Minor",
      nik: "1111222233334444",
      noKk: "5555666677778888",
      alamat: "Jl. Contoh Minor No. 1, Bandung",
      ttl: "Bandung, 01-01-2012",
      tanggalLahir: "2012-01-01",
    },
    {
      id: "docs-reg-adult",
      athleteId: "docs-adult",
      nama: "Atlet Dewasa",
      nik: "9999000011112222",
      noKk: "3333444455556666",
      alamat: "Jl. Contoh Dewasa No. 2, Bandung",
      ttl: "Bandung, 01-01-2000",
      tanggalLahir: "2000-01-01",
    },
  ];

  for (const row of registrations) {
    await client.execute({
      sql: `INSERT INTO registrations
        (id, submission_id, event_id, athlete_profile_id, snapshot_nama,
         snapshot_nik, snapshot_jenkel, snapshot_ttl, snapshot_tanggal_lahir,
         snapshot_no_kk, snapshot_alamat, snapshot_kontingen, snapshot_pelatih,
         status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'Putra', ?, ?, ?, ?, 'Tim Dokumen', 'Pelatih',
         'submitted', ?, ?)`,
      args: [
        row.id,
        SUBMISSION,
        EVENT.id,
        row.athleteId,
        row.nama,
        row.nik,
        row.ttl,
        row.tanggalLahir,
        row.noKk,
        row.alamat,
        NOW,
        NOW,
      ],
    });
  }

  await client.close();
}

async function cleanup() {
  const client = createClient({ url: dbFile });
  const eventSubmissions =
    "(SELECT id FROM submissions WHERE event_id = ?)";
  await client.execute(
    `DELETE FROM submission_athlete_consents WHERE submission_id IN ${eventSubmissions}`,
    [EVENT.id],
  );
  await client.execute(
    `DELETE FROM invoices WHERE submission_id IN ${eventSubmissions}`,
    [EVENT.id],
  );
  await client.execute(
    `DELETE FROM event_athlete_claims WHERE registration_entry_id IN (SELECT id FROM registration_entries WHERE registration_id IN (SELECT id FROM registrations WHERE submission_id IN ${eventSubmissions}))`,
    [EVENT.id],
  );
  await client.execute(
    `DELETE FROM registration_entry_members WHERE entry_id IN (SELECT id FROM registration_entries WHERE registration_id IN (SELECT id FROM registrations WHERE submission_id IN ${eventSubmissions}))`,
    [EVENT.id],
  );
  await client.execute(
    `DELETE FROM registration_entries WHERE registration_id IN (SELECT id FROM registrations WHERE submission_id IN ${eventSubmissions})`,
    [EVENT.id],
  );
  await client.execute(
    `DELETE FROM registrations WHERE submission_id IN ${eventSubmissions}`,
    [EVENT.id],
  );
  await client.execute(
    "DELETE FROM audit_logs WHERE event_id = ? OR actor_user_id LIKE 'docs-%'",
    [EVENT.id],
  );
  await client.execute("DELETE FROM submissions WHERE event_id = ?", [
    EVENT.id,
  ]);
  await client.execute("DELETE FROM event_tanding_classes WHERE event_id = ?", [
    EVENT.id,
  ]);
  await client.execute("DELETE FROM event_age_categories WHERE event_id = ?", [
    EVENT.id,
  ]);
  await client.execute("DELETE FROM events WHERE id = ?", [EVENT.id]);
  await client.execute(
    "DELETE FROM organizer_members WHERE organizer_id = ?",
    [ORG.id],
  );
  await client.execute("DELETE FROM organizers WHERE id = ?", [ORG.id]);
  await client.execute("DELETE FROM athlete_profiles WHERE user_id IN (SELECT id FROM users WHERE id LIKE 'docs-%')");
  await client.execute("DELETE FROM sessions WHERE user_id LIKE 'docs-%'");
  await client.execute("DELETE FROM files WHERE uploader_user_id LIKE 'docs-%'");
  await client.execute("DELETE FROM users WHERE id LIKE 'docs-%'");
  await client.close();
}

async function login(page: Page, username: string) {
  await page.context().clearCookies();
  await page.goto("/masuk");
  await page.fill('input[name="username"]', username);
  await page.fill('input[name="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/akun$/);
}

test.beforeAll(async () => {
  await seed();
});

test.afterAll(async () => {
  await cleanup();
});

test("organizer melihat data lengkap dan verifikasi minor menunggu surat", async ({
  page,
}) => {
  await login(page, ORGANIZER.username);
  await page.goto(`/org/event/${EVENT.id}/verifikasi/${SUBMISSION}`);

  await expect(page.getByText("Official Dokumen").first()).toBeVisible();
  await expect(page.getByText("@docs.registrant")).toBeVisible();
  await expect(page.getByText("081234567890").first()).toBeVisible();
  await expect(page.getByText("Atlet Minor").first()).toBeVisible();
  await expect(page.getByText("5555666677778888").first()).toBeVisible();
  await expect(
    page.getByText("Jl. Contoh Minor No. 1, Bandung").first(),
  ).toBeVisible();
  await expect(page.getByText("Surat rekomendasi PAC")).toBeVisible();

  const minorCard = page.getByTestId("registration-docs-reg-minor");
  const adultCard = page.getByTestId("registration-docs-reg-adult");
  await expect(
    minorCard.getByRole("button", { name: "Verifikasi" }),
  ).toBeDisabled();
  await expect(
    adultCard.getByRole("button", { name: "Verifikasi" }),
  ).toBeEnabled();

  await login(page, OFFICIAL.username);
  await page.goto(`/akun/pendaftaran/${SUBMISSION}/dokumen`);
  await expect(page.getByText("Atlet Minor").first()).toBeVisible();
  await page
    .locator('input[name="guardian_consent_docs-minor"]')
    .setInputFiles({
      name: "surat-persetujuan.png",
      mimeType: "image/png",
      buffer: PNG,
    });
  await page.getByRole("button", { name: "Simpan data & dokumen" }).click();
  await expect(
    page.getByText("Data dan dokumen atlet berhasil disimpan."),
  ).toBeVisible({ timeout: 20_000 });
  await expect(
    page.getByRole("link", { name: "Lihat surat persetujuan" }),
  ).toBeVisible();

  await login(page, ORGANIZER.username);
  await page.goto(`/org/event/${EVENT.id}/verifikasi/${SUBMISSION}`);
  await expect(page.getByRole("link", { name: "Lihat surat" })).toBeVisible();
  await expect(
    page
      .getByTestId("registration-docs-reg-minor")
      .getByRole("button", { name: "Verifikasi" }),
  ).toBeEnabled();
});

test("wizard mewajibkan surat persetujuan per atlet minor", async ({ page }) => {
  await login(page, OFFICIAL.username);
  await page.goto(`/event/${EVENT.slug}/daftar`);

  const wizardAthlete = page.getByTestId(
    "wizard-athlete-docs-wizard-minor",
  );
  await wizardAthlete.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();
  await page.locator("select").first().selectOption("docs-class");
  await page.getByRole("button", { name: "Lanjut tinjau" }).click();

  const submit = page.getByRole("button", { name: "Ajukan pendaftaran" });
  await expect(submit).toBeDisabled();

  await page
    .locator('input[name="guardian_consent_docs-wizard-minor"]')
    .setInputFiles({
      name: "surat-persetujuan-wizard.png",
      mimeType: "image/png",
      buffer: PNG,
    });
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page).toHaveURL(/\/akun\?daftar=1/, { timeout: 30_000 });
});

test("profil atlet menyimpan KK, alamat, dan tanggal lahir", async ({ page }) => {
  await login(page, OFFICIAL.username);
  await page.goto("/akun/atlet/baru");

  await page.fill('input[name="nama"]', "Atlet Form Baru");
  await page.fill('input[name="nik"]', "1313131313131313");
  await page.fill('input[name="no_kk"]', "1414141414141414");
  await page.selectOption('select[name="jenkel"]', "Putra");
  await page.fill('input[name="ttl"]', "Bandung, 01-01-2015");
  await page.fill('input[name="tanggal_lahir"]', "2015-01-01");
  await page.fill('textarea[name="alamat"]', "Jl. Contoh Form No. 4, Bandung");
  await page.getByRole("button", { name: "Simpan atlet" }).click();

  await expect(page).toHaveURL(/\/akun\/atlet\?created=1/);
  await expect(page.getByRole("link", { name: "Atlet Form Baru" })).toBeVisible();
});
