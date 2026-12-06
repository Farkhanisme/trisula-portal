import { createClient } from "@libsql/client";
import { expect, test } from "@playwright/test";
import path from "node:path";

const NOW = "2026-12-06T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;
const EVENT = { id: "poster-pub", slug: "poster-publik", name: "Event Poster Publik" };

async function seed() {
  const client = createClient({ url: dbFile });
  await client.execute("DELETE FROM files WHERE id = 'poster-pub-file'");
  await client.execute("DELETE FROM events WHERE id = ?", [EVENT.id]);
  await client.execute("DELETE FROM organizers WHERE id = 'poster-pub-org'");
  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES ('poster-pub-org', 'Organizer Poster', 'organizer-poster-pub', 'approved', ?, ?)`,
    args: [NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO events
      (id, organizer_id, slug, name, status, fee_per_entry, poster_file_id, created_at, updated_at)
      VALUES (?, 'poster-pub-org', ?, ?, 'published', 150000, 'poster-pub-file', ?, ?)`,
    args: [EVENT.id, EVENT.slug, EVENT.name, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO files
      (id, organizer_id, event_id, kind, telegram_chat_id, telegram_message_id,
       telegram_file_id, telegram_file_unique_id, mime, size_bytes, sha256, created_at)
      VALUES ('poster-pub-file', 'poster-pub-org', ?, 'event_poster', '-1001', '77',
       'mock-file', 'mock-unique', 'image/png', 10, 'sha', ?)`,
    args: [EVENT.id, NOW],
  });
  await client.close();
}

test.beforeAll(seed);

test("poster tampil di kartu daftar event publik", async ({ page }) => {
  await page.goto("/event");
  const card = page.locator(`a[href="/event/${EVENT.slug}"]`);
  await expect(card.locator('img[alt="Poster event"]')).toBeVisible();
});

test("poster tampil di halaman detail event", async ({ page, request }) => {
  await page.goto(`/event/${EVENT.slug}`);
  await expect(page.locator('img[alt="Poster event"]')).toBeVisible();

  const response = await request.get(`/event/${EVENT.slug}`);
  const html = await response.text();
  expect(html).toContain("og:image");
  expect(html).toContain("/api/files/poster-pub-file");
});

test("file poster event publik bisa diakses tanpa login", async ({
  request,
}) => {
  const response = await request.get("/api/files/poster-pub-file");

  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("image/png");
});
