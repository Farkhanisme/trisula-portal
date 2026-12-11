import { createClient } from "@libsql/client";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

const NOW = "2026-12-04T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const PUBLISHED = {
  id: "pub-event",
  slug: "publik-terbuka",
  name: "Kejuaraan Publik Terbuka",
};
const DRAFT = { id: "pub-draft", slug: "publik-draft", name: "Event Draft Rahasia" };
const ARCHIVED = {
  id: "pub-archived",
  slug: "publik-arsip",
  name: "Event Arsip Rahasia",
};
const PENDING = {
  id: "pub-pending-event",
  slug: "publik-pending",
  name: "Event Organizer Pending",
};
const CLOSED = {
  id: "pub-closed",
  slug: "publik-ditutup",
  name: "Event Pendaftaran Ditutup",
};
const REGISTRANT = { id: "pub-registrant", username: "pub.registrant" };
const REGISTRANT_PASSWORD = "pubdaftar123";

async function seedPublic() {
  const client = createClient({ url: dbFile });

  await client.execute("DELETE FROM registrations WHERE event_id LIKE 'pub-%'");
  await client.execute("DELETE FROM submissions WHERE event_id LIKE 'pub-%'");
  await client.execute("DELETE FROM sessions WHERE user_id = ?", [REGISTRANT.id]);
  await client.execute("DELETE FROM athlete_profiles WHERE id IN ('pub-athlete', 'pub-reg-ath')");
  await client.execute("DELETE FROM users WHERE id IN ('pub-athlete-user', ?)", [REGISTRANT.id]);
  await client.execute("DELETE FROM event_tanding_classes WHERE event_id LIKE 'pub-%'");
  await client.execute("DELETE FROM event_seni_categories WHERE event_id LIKE 'pub-%'");
  await client.execute("DELETE FROM event_age_categories WHERE event_id LIKE 'pub-%'");
  await client.execute("DELETE FROM events WHERE id LIKE 'pub-%'");
  await client.execute("DELETE FROM organizers WHERE id IN ('pub-org', 'pub-pending-org')");

  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES ('pub-org', 'Organizer Publik', 'organizer-publik', 'approved', ?, ?)`,
    args: [NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES ('pub-pending-org', 'Organizer Pending', 'organizer-pending-publik', 'pending', ?, ?)`,
    args: [NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO events
      (id, organizer_id, slug, name, description, venue, city, event_date,
       status, fee_per_entry, created_at, updated_at)
      VALUES (?, 'pub-org', ?, ?, 'Event uji publik dengan kategori lengkap.',
       'GOR Trisula', 'Bandung', '2026-08-17', 'published', 150000, ?, ?)`,
    args: [PUBLISHED.id, PUBLISHED.slug, PUBLISHED.name, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO events
      (id, organizer_id, slug, name, status, fee_per_entry, created_at, updated_at)
      VALUES (?, 'pub-org', ?, ?, 'draft', 150000, ?, ?)`,
    args: [DRAFT.id, DRAFT.slug, DRAFT.name, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO events
      (id, organizer_id, slug, name, status, fee_per_entry, created_at, updated_at)
      VALUES (?, 'pub-org', ?, ?, 'archived', 150000, ?, ?)`,
    args: [ARCHIVED.id, ARCHIVED.slug, ARCHIVED.name, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO events
      (id, organizer_id, slug, name, status, fee_per_entry, created_at, updated_at)
      VALUES (?, 'pub-pending-org', ?, ?, 'published', 150000, ?, ?)`,
    args: [PENDING.id, PENDING.slug, PENDING.name, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO events
      (id, organizer_id, slug, name, status, fee_per_entry, created_at, updated_at)
      VALUES (?, 'pub-org', ?, ?, 'registration_closed', 150000, ?, ?)`,
    args: [CLOSED.id, CLOSED.slug, CLOSED.name, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO event_age_categories (id, event_id, name, order_index, created_at, updated_at)
      VALUES ('pub-ac', 'pub-event', 'Dewasa', 0, ?, ?)`,
    args: [NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO event_tanding_classes
      (id, event_id, age_category_id, jenkel, name, quota, used_count, created_at, updated_at)
      VALUES ('pub-tc', 'pub-event', 'pub-ac', 'Putra', 'Kelas Bebas', 10, 3, ?, ?)`,
    args: [NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO event_seni_categories
      (id, event_id, age_category_id, jenkel, name, kategori_seni, team_size,
       quota, used_count, created_at, updated_at)
      VALUES ('pub-sc', 'pub-event', 'pub-ac', 'Putri', 'Seni Tunggal Putri',
       'TUNGGAL', 1, 5, 1, ?, ?)`,
    args: [NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO users
      (id, username, password_hash, display_name, status, created_at, updated_at)
      VALUES ('pub-athlete-user', 'atlet.rahasia', 'scrypt$contoh', 'Atlet Rahasia',
       'active', ?, ?)`,
    args: [NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO athlete_profiles (id, user_id, nik, nama, jenkel, ttl, created_at, updated_at)
      VALUES ('pub-athlete', 'pub-athlete-user', '9998887776665554', 'Atlet Rahasia',
       'Putra', 'Bandung, 01-01-2010', ?, ?)`,
    args: [NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO users
      (id, username, password_hash, display_name, is_platform_admin,
       must_change_password, status, created_at, updated_at)
      VALUES (?, ?, ?, 'Pendaftar Publik', 0, 0, 'active', ?, ?)`,
    args: [
      REGISTRANT.id,
      REGISTRANT.username,
      await hashPassword(REGISTRANT_PASSWORD),
      NOW,
      NOW,
    ],
  });
  await client.execute({
    sql: `INSERT INTO athlete_profiles (id, user_id, nik, nama, jenkel, ttl, created_at, updated_at)
      VALUES ('pub-reg-ath', ?, '4545454545454545', 'Atlet Publik', 'Putra',
       'Bandung, 05-05-2010', ?, ?)`,
    args: [REGISTRANT.id, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO submissions (id, event_id, user_id, status, submitted_at, created_at, updated_at)
      VALUES ('pub-sub', 'pub-event', 'pub-athlete-user', 'submitted', ?, ?, ?)`,
    args: [NOW, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO registrations
      (id, submission_id, event_id, athlete_profile_id, snapshot_nama, snapshot_nik,
       snapshot_jenkel, status, created_at, updated_at)
      VALUES ('pub-reg', 'pub-sub', 'pub-event', 'pub-athlete', 'Atlet Rahasia',
       '9998887776665554', 'Putra', 'submitted', ?, ?)`,
    args: [NOW, NOW],
  });

  await client.close();
}

test.beforeAll(async () => {
  await seedPublic();
});

test("event draft mengembalikan 404", async ({ request }) => {
  const response = await request.get(`/event/${DRAFT.slug}`);
  expect(response.status()).toBe(404);
});

test("event published tampil dengan info dan sisa kuota", async ({ page, request }) => {
  const response = await request.get(`/event/${PUBLISHED.slug}`);
  expect(response.status()).toBe(200);
  const body = await response.text();

  expect(body).toContain(PUBLISHED.name);
  expect(body).toContain("GOR Trisula");
  expect(body).toContain("Kelas Bebas");
  expect(body).toContain("Seni Tunggal Putri");
  expect(body).toContain("Sisa kuota");
  expect(body).toContain("SportsEvent");

  await page.goto(`/event/${PUBLISHED.slug}`);
  await expect(
    page.getByRole("heading", { name: PUBLISHED.name }),
  ).toBeVisible();
  await expect(page.getByTestId("event-summary")).toBeVisible();
  await expect(page.getByTestId("event-summary")).toContainText("GOR Trisula");
});

test("data atlet dan NIK tidak muncul di HTML publik", async ({ request }) => {
  const response = await request.get(`/event/${PUBLISHED.slug}`);
  const body = await response.text();

  expect(body).not.toContain("9998887776665554");
  expect(body).not.toContain("Atlet Rahasia");
});

test("event arsip dan organizer pending tidak tampil", async ({ request }) => {
  expect((await request.get(`/event/${ARCHIVED.slug}`)).status()).toBe(404);
  expect((await request.get(`/event/${PENDING.slug}`)).status()).toBe(404);

  const list = await request.get("/event");
  const body = await list.text();
  expect(body).toContain(PUBLISHED.name);
  expect(body).not.toContain(DRAFT.name);
  expect(body).not.toContain(ARCHIVED.name);
  expect(body).not.toContain(PENDING.name);
});

async function login(page: Page) {
  await page.goto("/masuk");
  await page.fill('input[name="username"]', REGISTRANT.username);
  await page.fill('input[name="password"]', REGISTRANT_PASSWORD);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/akun$/, { timeout: 20_000 });
}

test("pengunjung anonim tetap melihat tombol masuk dan daftar", async ({ page }) => {
  await page.goto(`/event/${PUBLISHED.slug}`);
  await expect(
    page.getByRole("link", { name: "Masuk untuk mendaftar" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Daftar sekarang" })).toHaveCount(0);
});

test("registran login melihat tombol Daftar sekarang dan masuk ke wizard", async ({
  page,
}) => {
  await login(page);
  await page.goto(`/event/${PUBLISHED.slug}`);

  const daftar = page.getByRole("link", { name: "Daftar sekarang" });
  await expect(daftar).toBeVisible();
  await daftar.click();

  await expect(page).toHaveURL(new RegExp(`/event/${PUBLISHED.slug}/daftar$`), {
    timeout: 20_000,
  });
  await expect(
    page.getByRole("heading", { name: "Pilih atlet" }),
  ).toBeVisible({ timeout: 20_000 });
});

test("event yang pendaftarannya ditutup tidak menampilkan tombol daftar", async ({
  page,
}) => {
  await login(page);
  await page.goto(`/event/${CLOSED.slug}`);

  await expect(
    page.getByText("Pendaftaran ditutup untuk event ini."),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("link", { name: "Daftar sekarang" })).toHaveCount(0);
});

test("sitemap dan robots dapat diakses", async ({ request }) => {
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  const sitemapBody = await sitemap.text();
  expect(sitemapBody).toContain(`/event/${PUBLISHED.slug}`);

  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  const robotsBody = await robots.text();
  expect(robotsBody).toContain("Sitemap");
});