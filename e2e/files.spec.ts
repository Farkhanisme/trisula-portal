import { createClient } from "@libsql/client";
import { expect, test } from "@playwright/test";
import path from "node:path";

const NOW = "2026-12-04T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

async function seedFiles() {
  const client = createClient({ url: dbFile });

  await client.execute("DELETE FROM files WHERE id IN ('e2e-logo', 'e2e-proof')");
  await client.execute("DELETE FROM events WHERE id = 'e2e-event'");
  await client.execute("DELETE FROM organizers WHERE id = 'e2e-organizer'");

  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES ('e2e-organizer', 'Organizer E2E', 'organizer-e2e', 'approved', ?, ?)`,
    args: [NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO events (id, organizer_id, slug, name, status, created_at, updated_at)
      VALUES ('e2e-event', 'e2e-organizer', 'event-e2e', 'Event E2E', 'published', ?, ?)`,
    args: [NOW, NOW],
  });

  const base = {
    sql: `INSERT INTO files
      (id, uploader_user_id, organizer_id, event_id, kind, telegram_chat_id,
       telegram_message_id, telegram_file_id, telegram_file_unique_id, mime,
       size_bytes, sha256, created_at)
      VALUES (?, ?, 'e2e-organizer', 'e2e-event', ?, '-1001', '77', 'mock-file',
       'mock-unique', ?, 10, 'sha', ?)`,
  };

  await client.execute({
    sql: base.sql,
    args: ["e2e-logo", null, "event_logo", "image/png", NOW],
  });
  await client.execute({
    sql: base.sql,
    args: ["e2e-proof", null, "payment_proof", "application/pdf", NOW],
  });

  await client.close();
}

test.beforeAll(async () => {
  await seedFiles();
});

test("logo event publik bisa diakses tanpa login", async ({ request }) => {
  const response = await request.get("/api/files/e2e-logo");

  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("image/png");
  expect(response.headers()["cache-control"]).toContain("public");
});

test("bukti bayar ditolak untuk pengunjung tanpa login", async ({
  request,
}) => {
  const response = await request.get("/api/files/e2e-proof");

  expect(response.status()).toBe(404);
  expect(await response.text()).not.toContain("bot");
});

test("pengunggah bisa membuka bukti bayar setelah login", async ({
  page,
}) => {
  const username = `berkas.${Date.now()}`;

  await page.goto("/daftar");
  await page.fill('input[name="username"]', username);
  await page.fill('input[name="display_name"]', "Pemilik Bukti");
  await page.fill('input[name="password"]', "rahasia123");
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/masuk\?daftar=1$/);

  await page.fill('input[name="username"]', username);
  await page.fill('input[name="password"]', "rahasia123");
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/akun$/);

  const client = createClient({ url: dbFile });
  const [user] = (
    await client.execute({
      sql: "SELECT id FROM users WHERE username = ?",
      args: [username],
    })
  ).rows;
  await client.execute({
    sql: "UPDATE files SET uploader_user_id = ? WHERE id = 'e2e-proof'",
    args: [user.id as string],
  });
  await client.close();

  const response = await page.request.get("/api/files/e2e-proof");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("application/pdf");
  expect(response.headers()["cache-control"]).toContain("private");
});
