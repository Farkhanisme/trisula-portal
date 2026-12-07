import { createClient } from "@libsql/client";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

const PASSWORD = "audit12345";
const NOW = "2026-12-04T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const OWNER = { id: "aud-owner", username: "aud.owner" };
const ADMIN = { id: "aud-admin", username: "aud.admin" };
const ORG = { id: "aud-org" };
const EVENT = { id: "aud-event", slug: "aud-event" };
const NIK = "1234567890123456";

async function openDb() {
  const client = createClient({ url: dbFile });
  await client.execute("PRAGMA busy_timeout = 10000");
  return client;
}

async function seed() {
  const client = await openDb();

  await client.execute("DELETE FROM audit_logs WHERE event_id = ?", [EVENT.id]);
  await client.execute("DELETE FROM events WHERE id = ?", [EVENT.id]);
  await client.execute("DELETE FROM organizer_members WHERE organizer_id = ?", [ORG.id]);
  await client.execute("DELETE FROM sessions WHERE user_id IN (?, ?)", [OWNER.id, ADMIN.id]);
  await client.execute("DELETE FROM users WHERE id IN (?, ?)", [OWNER.id, ADMIN.id]);
  await client.execute("DELETE FROM organizers WHERE id = ?", [ORG.id]);

  await client.execute({
    sql: `INSERT INTO users
      (id, username, password_hash, display_name, is_platform_admin,
       must_change_password, status, created_at, updated_at)
      VALUES (?, ?, ?, 'Audit Owner', 0, 0, 'active', ?, ?),
             (?, ?, ?, 'Audit Admin', 1, 0, 'active', ?, ?)`,
    args: [
      OWNER.id,
      OWNER.username,
      await hashPassword(PASSWORD),
      NOW,
      NOW,
      ADMIN.id,
      ADMIN.username,
      await hashPassword(PASSWORD),
      NOW,
      NOW,
    ],
  });
  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES (?, 'Organizer Audit', 'organizer-audit', 'approved', ?, ?)`,
    args: [ORG.id, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO organizer_members (id, organizer_id, user_id, role, created_at)
      VALUES ('aud-member', ?, ?, 'owner', ?)`,
    args: [ORG.id, OWNER.id, NOW],
  });
  await client.execute({
    sql: `INSERT INTO events (id, organizer_id, slug, name, status, created_at, updated_at)
      VALUES (?, ?, ?, 'Event Audit', 'published', ?, ?)`,
    args: [EVENT.id, ORG.id, EVENT.slug, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO audit_logs
      (id, actor_user_id, actor_role, organizer_id, event_id, action,
       target_type, target_id, meta_json, ip, created_at)
      VALUES ('aud-1', ?, 'organizer', ?, ?, 'event.publish', 'event', ?,
       ?, '203.0.113.1', ?)`,
    args: [
      OWNER.id,
      ORG.id,
      EVENT.id,
      EVENT.id,
      JSON.stringify({ nik: NIK, note: "publish" }),
      NOW,
    ],
  });
  await client.execute({
    sql: `INSERT INTO audit_logs
      (id, actor_user_id, actor_role, organizer_id, event_id, action,
       target_type, target_id, meta_json, created_at)
      VALUES ('aud-2', ?, 'organizer', ?, ?, 'registration.submit', 'submission', 'sub-1',
       '{}', ?)`,
    args: [OWNER.id, ORG.id, EVENT.id, NOW],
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

test.describe.configure({ mode: "serial", timeout: 60_000 });

test("audit event menampilkan aksi dan menyamarkan NIK", async ({ page }) => {
  await login(page, OWNER.username);
  await page.goto(`/org/event/${EVENT.id}/audit`);

  await expect(page.getByText("event.publish")).toBeVisible();
  await expect(page.getByText("registration.submit")).toBeVisible();

  const content = await page.content();
  expect(content).not.toContain(NIK);
  expect(content).toContain(NIK.slice(-6));
});

test("filter aksi menyaring baris audit", async ({ page }) => {
  await login(page, OWNER.username);
  await page.goto(`/org/event/${EVENT.id}/audit?action=event.publish`);

  await expect(page.getByText("event.publish")).toBeVisible();
  await expect(page.getByText("registration.submit")).toHaveCount(0);
});

test("platform admin melihat audit lintas event dengan NIK tersamar", async ({
  page,
}) => {
  await login(page, ADMIN.username);
  await page.goto("/platform/audit");
  await expect(page.getByRole("link", { name: "Audit" })).toBeVisible();

  await expect(page.getByText("event.publish")).toBeVisible();
  const content = await page.content();
  expect(content).not.toContain(NIK);
  expect(content).toContain(NIK.slice(-6));
});