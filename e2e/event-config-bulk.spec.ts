import { createClient } from "@libsql/client";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

const PASSWORD = "kelas12345";
const NOW = "2026-12-10T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const OWNER = { id: "bulk-owner", username: "bulk.owner" };
const REG = { id: "bulk-reg", username: "bulk.reg" };
const ORG = { id: "bulk-org" };
const EVENT = { id: "bulk-event", slug: "bulk-event" };

const PASTE = `Under Kelas A (24-26 Kg) Under Kelas A (24-26 Kg)
Kelas A (26 – 28 Kg) A (26 – 28 Kg)
Kelas B (28 – 30 Kg) B (28 – 30 Kg)`;

async function openDb() {
  const client = createClient({ url: dbFile });
  await client.execute("PRAGMA busy_timeout = 10000");
  return client;
}

async function seed() {
  const client = await openDb();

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
  await client.execute(
    "DELETE FROM athlete_profiles WHERE user_id IN (?, ?)",
    [OWNER.id, REG.id],
  );
  await client.execute("DELETE FROM sessions WHERE user_id IN (?, ?)", [
    OWNER.id,
    REG.id,
  ]);
  await client.execute("DELETE FROM users WHERE id IN (?, ?)", [
    OWNER.id,
    REG.id,
  ]);
  await client.execute("DELETE FROM organizers WHERE id = ?", [ORG.id]);

  const hash = await hashPassword(PASSWORD);
  for (const [id, username, name] of [
    [OWNER.id, OWNER.username, "Owner Bulk"],
    [REG.id, REG.username, "Registran Bulk"],
  ]) {
    await client.execute({
      sql: `INSERT INTO users
        (id, username, password_hash, display_name, is_platform_admin,
         must_change_password, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, 0, 0, 'active', ?, ?)`,
      args: [id, username, hash, name, NOW, NOW],
    });
  }

  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES (?, 'Organizer Bulk', 'organizer-bulk-e2e', 'approved', ?, ?)`,
    args: [ORG.id, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO organizer_members (id, organizer_id, user_id, role, created_at)
      VALUES ('bulk-member', ?, ?, 'owner', ?)`,
    args: [ORG.id, OWNER.id, NOW],
  });

  await client.execute({
    sql: `INSERT INTO events
      (id, organizer_id, slug, name, status, registration_scope, fee_per_entry,
       registration_open_at, registration_close_at, created_at, updated_at)
      VALUES (?, ?, ?, 'Event Bulk', 'published', 'open', 100000,
       '2020-01-01T00:00:00.000Z', '2099-01-01T00:00:00.000Z', ?, ?)`,
    args: [EVENT.id, ORG.id, EVENT.slug, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO event_age_categories
      (id, event_id, name, order_index, created_at, updated_at)
      VALUES ('bulk-ac', ?, 'Dewasa', 0, ?, ?)`,
    args: [EVENT.id, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO athlete_profiles
      (id, user_id, nik, nama, jenkel, ttl, created_at, updated_at)
      VALUES ('bulk-athlete', ?, '8888888888880001', 'Atlet Bulk', 'Putra',
       'Bandung, 01-01-2010', ?, ?)`,
    args: [REG.id, NOW, NOW],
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

test.beforeAll(async () => {
  await seed();
});

test.describe.configure({ mode: "serial", timeout: 90_000 });

test("penyelenggara menempel dan menyimpan kelas massal", async ({ page }) => {
  await login(page, OWNER.username);
  await page.goto(`/org/event/${EVENT.id}/kategori`);

  await page.getByLabel("Tempel daftar kelas").fill(PASTE);
  await page.getByRole("button", { name: "Proses tempelan" }).click();

  await expect(page.getByLabel("Nama kelas baris 1")).toHaveValue(
    "Under Kelas A",
  );
  await expect(page.getByLabel("Nama kelas baris 3")).toHaveValue("Kelas B");
  await expect(page.getByText("3 kelas ditemukan", { exact: false }))
    .toBeVisible();

  await page.getByRole("button", { name: "Simpan 6 kelas" }).click();
  await expect(
    page.getByText("6 kelas ditambahkan, 0 dilewati."),
  ).toBeVisible({ timeout: 20_000 });

  await expect(
    page.getByText("Under Kelas A · 24–26 Kg", { exact: false }).first(),
  ).toBeVisible({ timeout: 20_000 });

  const client = await openDb();
  const rows = await client.execute({
    sql: "SELECT COUNT(*) AS n FROM event_tanding_classes WHERE event_id = ?",
    args: [EVENT.id],
  });
  await client.close();
  expect(Number(rows.rows[0].n)).toBe(6);
});

test("satu jenkel duplikat tidak membatalkan jenkel lainnya", async ({
  page,
}) => {
  const client = await openDb();
  await client.execute(
    "DELETE FROM event_tanding_classes WHERE event_id = ? AND name = 'Kelas A' AND jenkel = 'Putri'",
    [EVENT.id],
  );
  await client.close();

  await login(page, OWNER.username);
  await page.goto(`/org/event/${EVENT.id}/kategori`);
  await page.getByLabel("Tempel daftar kelas").fill(PASTE);
  await page.getByRole("button", { name: "Proses tempelan" }).click();

  await expect(
    page.getByText("Sudah ada untuk Putra & Putri", { exact: false }).first(),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Simpan 1 kelas" })).toBeVisible();

  await page.getByRole("button", { name: "Simpan 1 kelas" }).click();
  await expect(page.getByText("1 kelas ditambahkan, 0 dilewati.")).toBeVisible({
    timeout: 20_000,
  });
});

test("baris dengan rentang salah bisa diperbaiki di pratinjau", async ({
  page,
}) => {
  await login(page, OWNER.username);
  await page.goto(`/org/event/${EVENT.id}/kategori`);
  await page.getByLabel("Tempel daftar kelas").fill("Kelas Z (80 – 70 Kg)");
  await page.getByRole("button", { name: "Proses tempelan" }).click();

  await expect(
    page.getByText("Berat minimum harus lebih kecil dari maksimum"),
  ).toBeVisible();

  await page.getByLabel("Berat maksimum baris 1").fill("85");
  await expect(page.getByRole("button", { name: "Simpan 2 kelas" })).toBeVisible();
  await page.getByRole("button", { name: "Simpan 2 kelas" }).click();

  await expect(page.getByText("2 kelas ditambahkan, 0 dilewati.")).toBeVisible({
    timeout: 20_000,
  });
});

test("bobot kelas tampil di halaman publik dan wizard", async ({ page }) => {
  await page.goto(`/event/${EVENT.slug}`);
  await expect(page.getByText("24–26 Kg", { exact: false }).first())
    .toBeVisible();

  await login(page, REG.username);
  await page.goto(`/event/${EVENT.slug}/daftar`);
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();

  await expect(
    page.getByRole("option", { name: /24–26 Kg/ }).first(),
  ).toBeAttached();
});
