import { createClient } from "@libsql/client";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

const PASSWORD = "surat12345";
const NOW = "2026-12-04T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;
const PDF = Buffer.from([
  0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34,
]);
const LARGE_PDF = Buffer.concat([PDF, Buffer.alloc(1_200_000, 0x20)]);
const TOO_LARGE_PDF = Buffer.concat([
  PDF,
  Buffer.alloc(4 * 1024 * 1024 + 16, 0x20),
]);

const ORG_USER = { id: "letter-org-user", username: "letter.organizer" };
const U1 = { id: "letter-u1", username: "letter.satu" };
const U2 = { id: "letter-u2", username: "letter.dua" };
const ORG = { id: "letter-org" };
const REQUIRED = { id: "letter-req", slug: "letter-wajib" };
const OPTIONAL = { id: "letter-opt", slug: "letter-opsional" };
const SHARED = { id: "letter-shared", slug: "letter-shared" };

async function openDb() {
  const client = createClient({ url: dbFile });
  await client.execute("PRAGMA busy_timeout = 10000");
  return client;
}

async function seed() {
  const client = await openDb();
  const eventIds = [REQUIRED.id, OPTIONAL.id, SHARED.id];

  for (const eventId of eventIds) {
    await client.execute("DELETE FROM event_athlete_claims WHERE event_id = ?", [
      eventId,
    ]);
    await client.execute(
      "DELETE FROM invoices WHERE submission_id IN (SELECT id FROM submissions WHERE event_id = ?)",
      [eventId],
    );
    await client.execute(
      "DELETE FROM registration_entry_members WHERE entry_id IN (SELECT id FROM registration_entries WHERE registration_id IN (SELECT id FROM registrations WHERE event_id = ?))",
      [eventId],
    );
    await client.execute(
      "DELETE FROM registration_entries WHERE registration_id IN (SELECT id FROM registrations WHERE event_id = ?)",
      [eventId],
    );
    await client.execute("DELETE FROM registrations WHERE event_id = ?", [
      eventId,
    ]);
    await client.execute("DELETE FROM submissions WHERE event_id = ?", [
      eventId,
    ]);
    await client.execute("DELETE FROM files WHERE event_id = ?", [eventId]);
    await client.execute(
      "DELETE FROM event_tanding_classes WHERE event_id = ?",
      [eventId],
    );
    await client.execute(
      "DELETE FROM event_age_categories WHERE event_id = ?",
      [eventId],
    );
    await client.execute("DELETE FROM audit_logs WHERE event_id = ?", [eventId]);
    await client.execute("DELETE FROM events WHERE id = ?", [eventId]);
  }

  await client.execute("DELETE FROM organizer_members WHERE organizer_id = ?", [
    ORG.id,
  ]);
  await client.execute("DELETE FROM events WHERE name = 'Event Wajib Form'");
  await client.execute(
    "DELETE FROM athlete_profiles WHERE user_id IN (?, ?)",
    [U1.id, U2.id],
  );
  await client.execute("DELETE FROM sessions WHERE user_id IN (?, ?, ?)", [
    U1.id,
    U2.id,
    ORG_USER.id,
  ]);
  await client.execute("DELETE FROM users WHERE id IN (?, ?, ?)", [
    U1.id,
    U2.id,
    ORG_USER.id,
  ]);
  await client.execute("DELETE FROM organizers WHERE id = ?", [ORG.id]);

  const hash = await hashPassword(PASSWORD);
  for (const user of [U1, U2, ORG_USER]) {
    await client.execute({
      sql: `INSERT INTO users
        (id, username, password_hash, display_name, is_platform_admin,
         must_change_password, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, 0, 0, 'active', ?, ?)`,
      args: [
        user.id,
        user.username,
        hash,
        user === U1
          ? "Manajer Satu"
          : user === U2
            ? "Manajer Dua"
            : "Organizer Surat",
        NOW,
        NOW,
      ],
    });
  }

  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES (?, 'Organizer Surat', 'organizer-surat-e2e', 'approved', ?, ?)`,
    args: [ORG.id, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO organizer_members (id, organizer_id, user_id, role, created_at)
      VALUES ('letter-member', ?, ?, 'owner', ?)`,
    args: [ORG.id, ORG_USER.id, NOW],
  });

  for (const [event, name, required] of [
    [REQUIRED, "Event Wajib Surat", 1],
    [OPTIONAL, "Event Opsional Surat", 0],
    [SHARED, "Event Tim Kontingen", 0],
  ] as const) {
    await client.execute({
      sql: `INSERT INTO events
        (id, organizer_id, slug, name, status, fee_per_entry,
         recommendation_letter_required, registration_open_at,
         registration_close_at, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'published', 100000, ?,
         '2020-01-01T00:00:00.000Z', '2099-01-01T00:00:00.000Z', ?, ?)`,
      args: [event.id, ORG.id, event.slug, name, required, NOW, NOW],
    });
    await client.execute({
      sql: `INSERT INTO event_age_categories
        (id, event_id, name, order_index, created_at, updated_at)
        VALUES (?, ?, 'Dewasa', 0, ?, ?)`,
      args: [`${event.id}-ac`, event.id, NOW, NOW],
    });
    await client.execute({
      sql: `INSERT INTO event_tanding_classes
        (id, event_id, age_category_id, jenkel, name, quota, used_count, created_at, updated_at)
        VALUES (?, ?, ?, 'Putra', 'Kelas Bebas', 10, 0, ?, ?)`,
      args: [`${event.id}-c1`, event.id, `${event.id}-ac`, NOW, NOW],
    });
  }

  await client.execute({
    sql: `INSERT INTO athlete_profiles (id, user_id, nik, nama, jenkel, ttl, created_at, updated_at)
      VALUES ('letter-a1', ?, '9191919191919191', 'Atlet Satu', 'Putra',
       'Bandung, 01-01-2010', ?, ?)`,
    args: [U1.id, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO athlete_profiles (id, user_id, nik, nama, jenkel, ttl, created_at, updated_at)
      VALUES ('letter-a2', ?, '9292929292929292', 'Atlet Dua', 'Putra',
       'Bandung, 02-02-2010', ?, ?)`,
    args: [U1.id, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO athlete_profiles (id, user_id, nik, nama, jenkel, ttl, created_at, updated_at)
      VALUES ('letter-a3', ?, '9393939393939393', 'Atlet Tiga', 'Putra',
       'Bandung, 03-03-2010', ?, ?)`,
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

async function fillDelegation(page: Page) {
  await page.getByLabel("Kontingen", { exact: true }).fill("PAC Kejajar");
  await page.getByLabel("Pelatih", { exact: true }).fill("Pelatih Kontingen");
  await page.getByLabel("No. pelatih").fill("081234567890");
}

async function fillStepTwo(page: Page, classId: string, athleteCount: number) {
  for (let index = 0; index < athleteCount; index += 1) {
    await page.locator("select").nth(index).selectOption(classId);
  }
  await page.getByRole("button", { name: "Lanjut tinjau" }).click();
}

async function queryOne(sql: string, args: (string | number | null)[]) {
  const client = await openDb();
  const result = await client.execute({ sql, args });
  await client.close();
  return result.rows[0];
}

test.beforeAll(async () => {
  await seed();
});

test("event wajib: satu surat untuk banyak atlet dan organizer bisa membukanya", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await login(page, U1.username);
  await page.goto(`/event/${REQUIRED.slug}/daftar`);
  await page.getByLabel("Nama tim (opsional)").fill("Tim Tieng");
  await page.getByRole("checkbox").nth(0).check();
  await page.getByRole("checkbox").nth(1).check();
  await fillDelegation(page);
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();
  await fillStepTwo(page, `${REQUIRED.id}-c1`, 2);

  const submit = page.getByRole("button", { name: "Ajukan pendaftaran" });
  await expect(submit).toBeDisabled();
  await expect(page.getByText("Surat rekomendasi wajib diunggah")).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles({
    name: "surat.pdf",
    mimeType: "application/pdf",
    buffer: LARGE_PDF,
  });
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page).toHaveURL(/\/akun\?daftar=1$/, { timeout: 20_000 });

  const submission = await queryOne(
    `SELECT id, team_name, kontingen, pelatih, no_pelatih, recommendation_file_id
     FROM submissions WHERE event_id = ? AND user_id = ?`,
    [REQUIRED.id, U1.id],
  );
  expect(submission.team_name).toBe("Tim Tieng");
  expect(submission.kontingen).toBe("PAC Kejajar");
  expect(submission.pelatih).toBe("Pelatih Kontingen");
  expect(submission.no_pelatih).toBe("081234567890");
  expect(submission.recommendation_file_id).toBeTruthy();

  const registrations = await queryOne(
    `SELECT count(*) AS total FROM registrations
     WHERE submission_id = ? AND snapshot_kontingen = 'PAC Kejajar'
       AND snapshot_pelatih = 'Pelatih Kontingen'
       AND snapshot_no_pelatih = '081234567890'`,
    [String(submission.id)],
  );
  expect(Number(registrations.total)).toBe(2);

  const file = await queryOne(
    "SELECT kind, mime FROM files WHERE id = ?",
    [String(submission.recommendation_file_id)],
  );
  expect(file.kind).toBe("recommendation_letter");
  expect(file.mime).toBe("application/pdf");

  await page.goto(`/akun/pendaftaran/${submission.id}/edit`);
  await expect(
    page.getByLabel("Kontingen", { exact: true }),
  ).toHaveValue("PAC Kejajar");
  await expect(page.getByLabel("Pelatih", { exact: true })).toHaveValue(
    "Pelatih Kontingen",
  );
  await expect(page.getByLabel("No. pelatih")).toHaveValue("081234567890");

  await page.context().clearCookies();
  await login(page, ORG_USER.username);
  await page.goto(`/org/event/${REQUIRED.id}/verifikasi`);
  await expect(
    page.getByTestId("responsive-table-desktop").getByText("Tim Tieng"),
  ).toBeVisible();
  await page.getByRole("link", { name: "Detail" }).first().click();
  await expect(page).toHaveURL(
    new RegExp(`/org/event/${REQUIRED.id}/verifikasi/[0-9A-Z]+$`),
    { timeout: 20_000 },
  );
  await expect(page.getByText("Nama tim:")).toBeVisible();
  const letter = page.getByRole("link", { name: "Lihat surat rekomendasi" });
  await expect(letter).toBeVisible();
  const href = await letter.getAttribute("href");
  const response = await page.request.get(href ?? "");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/pdf");
});

test("event opsional: submit tanpa surat tetap berhasil", async ({ page }) => {
  await login(page, U1.username);
  await page.goto(`/event/${OPTIONAL.slug}/daftar`);
  await page.getByLabel("Nama tim (opsional)").fill("Tim Sembungan");
  await page.getByRole("checkbox").nth(0).check();
  await fillDelegation(page);
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();
  await fillStepTwo(page, `${OPTIONAL.id}-c1`, 1);
  await expect(page.getByText("Opsional", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Ajukan pendaftaran" }).click();
  await expect(page).toHaveURL(/\/akun\?daftar=1$/, { timeout: 20_000 });

  const submission = await queryOne(
    "SELECT recommendation_file_id FROM submissions WHERE event_id = ? AND user_id = ?",
    [OPTIONAL.id, U1.id],
  );
  expect(submission.recommendation_file_id).toBeNull();
});

test("surat lebih dari 4 MB ditolak tanpa membuat submission", async ({
  page,
}) => {
  await login(page, U2.username);
  await page.goto(`/event/${OPTIONAL.slug}/daftar`);
  await page.getByLabel("Nama tim (opsional)").fill("Tim Besar");
  await page.getByRole("checkbox").first().check();
  await fillDelegation(page);
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();
  await fillStepTwo(page, `${OPTIONAL.id}-c1`, 1);
  await page.locator('input[type="file"]').setInputFiles({
    name: "surat-besar.pdf",
    mimeType: "application/pdf",
    buffer: TOO_LARGE_PDF,
  });
  await page.getByRole("button", { name: "Ajukan pendaftaran" }).click();
  await expect(
    page.getByText("Surat rekomendasi maksimal 4 MB"),
  ).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/event/${OPTIONAL.slug}/daftar`));

  const submission = await queryOne(
    "SELECT id FROM submissions WHERE event_id = ? AND user_id = ?",
    [OPTIONAL.id, U2.id],
  );
  expect(submission).toBeUndefined();
});

test("dua tim dari kontingen yang sama bisa mendaftar terpisah", async ({
  page,
}) => {
  await login(page, U1.username);
  await page.goto(`/event/${SHARED.slug}/daftar`);
  await page.getByLabel("Nama tim (opsional)").fill("Tim Tieng");
  await page.getByRole("checkbox").nth(0).check();
  await fillDelegation(page);
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();
  await fillStepTwo(page, `${SHARED.id}-c1`, 1);
  await page.getByRole("button", { name: "Ajukan pendaftaran" }).click();
  await expect(page).toHaveURL(/\/akun\?daftar=1$/, { timeout: 20_000 });

  await page.context().clearCookies();
  await login(page, U2.username);
  await page.goto(`/event/${SHARED.slug}/daftar`);
  await page.getByLabel("Nama tim (opsional)").fill("Tim Sembungan");
  await page.getByRole("checkbox").first().check();
  await fillDelegation(page);
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();
  await fillStepTwo(page, `${SHARED.id}-c1`, 1);
  await page.getByRole("button", { name: "Ajukan pendaftaran" }).click();
  await expect(page).toHaveURL(/\/akun\?daftar=1$/, { timeout: 20_000 });

  const rows = await queryOne(
    "SELECT count(*) AS total, count(DISTINCT team_name) AS teams FROM submissions WHERE event_id = ?",
    [SHARED.id],
  );
  expect(Number(rows.total)).toBe(2);
  expect(Number(rows.teams)).toBe(2);

  const kontingen = await queryOne(
    `SELECT count(*) AS total FROM registrations
     WHERE event_id = ? AND snapshot_kontingen = 'PAC Kejajar'`,
    [SHARED.id],
  );
  expect(Number(kontingen.total)).toBe(2);
});

test("organizer bisa membuat event dengan surat wajib", async ({ page }) => {
  await login(page, ORG_USER.username);
  await page.goto("/org/event/baru");
  await page.fill('input[name="name"]', "Event Wajib Form");
  await page.selectOption(
    'select[name="recommendation_letter_required"]',
    "1",
  );
  await page.fill('input[name="fee_per_entry"]', "100000");
  await page.fill('input[name="registration_open_at"]', "2026-01-01T08:00");
  await page.fill('input[name="registration_close_at"]', "2099-01-01T08:00");
  await page.getByRole("button", { name: "Simpan event" }).click();

  await expect(page).toHaveURL(/\/org\/event\/[0-9A-Z]+$/, {
    timeout: 20_000,
  });
  await expect(
    page.locator('select[name="recommendation_letter_required"]'),
  ).toHaveValue("1");

  const row = await queryOne(
    "SELECT recommendation_letter_required FROM events WHERE name = ?",
    ["Event Wajib Form"],
  );
  expect(Number(row.recommendation_letter_required)).toBe(1);
});