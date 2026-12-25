import { createClient } from "@libsql/client";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

const PASSWORD = "daftar12345";
const NOW = "2026-12-10T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const USER = { id: "scope-u1", username: "scope.satu" };
const OTHER = { id: "scope-u2", username: "scope.dua" };
const ORG = { id: "scope-org" };
const EVENT = { id: "scope-event", slug: "scope-event" };

async function openDb() {
  const client = createClient({ url: dbFile });
  await client.execute("PRAGMA busy_timeout = 10000");
  return client;
}

async function seed() {
  const client = await openDb();

  await client.execute("DELETE FROM event_athlete_claims WHERE event_id = ?", [
    EVENT.id,
  ]);
  await client.execute(
    "DELETE FROM invoices WHERE submission_id IN (SELECT id FROM submissions WHERE event_id = ?)",
    [EVENT.id],
  );
  await client.execute(
    "DELETE FROM registration_entry_members WHERE entry_id IN (SELECT id FROM registration_entries WHERE registration_id IN (SELECT id FROM registrations WHERE event_id = ?))",
    [EVENT.id],
  );
  await client.execute(
    "DELETE FROM registration_entries WHERE registration_id IN (SELECT id FROM registrations WHERE event_id = ?)",
    [EVENT.id],
  );
  await client.execute("DELETE FROM registrations WHERE event_id = ?", [
    EVENT.id,
  ]);
  await client.execute("DELETE FROM submissions WHERE event_id = ?", [
    EVENT.id,
  ]);
  await client.execute(
    "DELETE FROM event_seni_categories WHERE event_id = ?",
    [EVENT.id],
  );
  await client.execute(
    "DELETE FROM event_tanding_classes WHERE event_id = ?",
    [EVENT.id],
  );
  await client.execute(
    "DELETE FROM event_age_categories WHERE event_id = ?",
    [EVENT.id],
  );
  await client.execute("DELETE FROM events WHERE id = ?", [EVENT.id]);
  await client.execute("DELETE FROM organizer_members WHERE organizer_id = ?", [
    ORG.id,
  ]);
  await client.execute("DELETE FROM athlete_profiles WHERE user_id IN (?, ?)", [
    USER.id,
    OTHER.id,
  ]);
  await client.execute("DELETE FROM sessions WHERE user_id IN (?, ?)", [
    USER.id,
    OTHER.id,
  ]);
  await client.execute("DELETE FROM users WHERE id IN (?, ?)", [
    USER.id,
    OTHER.id,
  ]);
  await client.execute("DELETE FROM organizers WHERE id = ?", [ORG.id]);
  await client.execute("DELETE FROM audit_logs WHERE event_id = ?", [
    EVENT.id,
  ]);

  const hash = await hashPassword(PASSWORD);
  for (const user of [USER, OTHER]) {
    await client.execute({
      sql: `INSERT INTO users
        (id, username, password_hash, display_name, is_platform_admin,
         must_change_password, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, 0, 0, 'active', ?, ?)`,
      args: [
        user.id,
        user.username,
        hash,
        user === USER ? "Scope Satu" : "Scope Dua",
        NOW,
        NOW,
      ],
    });
  }

  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES (?, 'Organizer Scope', 'organizer-scope', 'approved', ?, ?)`,
    args: [ORG.id, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO events
      (id, organizer_id, slug, name, status, registration_scope, fee_per_entry,
       registration_open_at, registration_close_at, created_at, updated_at)
      VALUES (?, ?, ?, 'Event Scope', 'published', 'single_entry', 100000,
       '2020-01-01T00:00:00.000Z', '2099-01-01T00:00:00.000Z', ?, ?)`,
    args: [EVENT.id, ORG.id, EVENT.slug, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO event_age_categories (id, event_id, name, order_index, created_at, updated_at)
      VALUES ('scope-ac', ?, 'Dewasa', 0, ?, ?)`,
    args: [EVENT.id, NOW, NOW],
  });

  for (const [id, name] of [
    ["sc-c1", "Kelas Satu"],
    ["sc-c2", "Kelas Dua"],
  ]) {
    await client.execute({
      sql: `INSERT INTO event_tanding_classes
        (id, event_id, age_category_id, jenkel, name, quota, used_count, created_at, updated_at)
        VALUES (?, ?, 'scope-ac', 'Putra', ?, 5, 0, ?, ?)`,
      args: [id, EVENT.id, name, NOW, NOW],
    });
  }

  await client.execute({
    sql: `INSERT INTO event_seni_categories
      (id, event_id, age_category_id, jenkel, name, kategori_seni, team_size,
       quota, used_count, created_at, updated_at)
      VALUES ('sc-s1', ?, 'scope-ac', 'Putra', 'Seni Tunggal', 'Tunggal', 1,
       5, 0, ?, ?)`,
    args: [EVENT.id, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO athlete_profiles (id, user_id, nik, nama, jenkel, ttl, created_at, updated_at)
      VALUES ('scope-a1', ?, '9999999999990001', 'Atlet Scope Satu', 'Putra',
       'Bandung, 01-01-2010', ?, ?)`,
    args: [USER.id, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO athlete_profiles (id, user_id, nik, nama, jenkel, ttl, created_at, updated_at)
      VALUES ('scope-a2', ?, '9999999999990002', 'Atlet Scope Dua', 'Putra',
       'Bandung, 02-02-2010', ?, ?)`,
    args: [OTHER.id, NOW, NOW],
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

async function submitScope(page: Page, value: string) {
  await page.goto(`/event/${EVENT.slug}/daftar`);
  await page.getByLabel("Kontingen", { exact: true }).fill("PAC Single");
  await page.getByLabel(/^Pelatih/).fill("Pelatih Single");
  await page.getByLabel(/^No\. pelatih/).fill("081234567890");
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();
  await page.getByLabel("Pilih satu kategori").selectOption(value);
  await page.getByRole("button", { name: "Lanjut tinjau" }).click();
  await page.getByRole("button", { name: "Ajukan pendaftaran" }).click();
  await expect(page).toHaveURL(/\/akun\?daftar=1$/, { timeout: 20_000 });
}

test.beforeAll(async () => {
  await seed();
});

test.describe.configure({ mode: "serial", timeout: 90_000 });

test("event single_entry hanya menampilkan satu pemilih kategori", async ({
  page,
}) => {
  await page.goto(`/event/${EVENT.slug}`);
  await expect(page.getByText("Hanya satu entri per atlet")).toBeVisible();

  await login(page, USER.username);
  await page.goto(`/event/${EVENT.slug}/daftar`);
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();

  const picker = page.getByLabel("Pilih satu kategori");
  await expect(picker).toBeVisible();
  await expect(page.getByText("Kelas tanding (maksimal satu)")).toHaveCount(0);
});

test("entri kedua pada kategori lain ditolak", async ({ page }) => {
  await login(page, USER.username);
  await submitScope(page, "tanding:sc-c1");

  await page.goto(`/event/${EVENT.slug}/daftar`);
  await page.getByLabel("Kontingen", { exact: true }).fill("PAC Single");
  await page.getByLabel(/^Pelatih/).fill("Pelatih Single");
  await page.getByLabel(/^No\. pelatih/).fill("081234567890");
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();
  await page.getByLabel("Pilih satu kategori").selectOption("tanding:sc-c2");
  await page.getByRole("button", { name: "Lanjut tinjau" }).click();
  await page.getByRole("button", { name: "Ajukan pendaftaran" }).click();
  await expect(
    page.getByText("Atlet hanya boleh terdaftar di satu kategori pada event ini"),
  ).toBeVisible();
});
