import { createClient } from "@libsql/client";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

const PASSWORD = "dashboard123";
const NOW = "2026-12-04T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const USER = { id: "dash-user", username: "dash.user" };
const EMPTY_USER = { id: "dash-empty", username: "dash.empty" };
const ORG = { id: "dash-org", name: "Organizer Dashboard" };
const EVENT = {
  id: "dash-event",
  slug: "dash-kejuaraan",
  name: "Kejuaraan Dashboard",
};

async function seedDashboard() {
  const client = createClient({ url: dbFile });
  const hash = await hashPassword(PASSWORD);

  await client.execute(
    "DELETE FROM invoices WHERE submission_id IN (SELECT id FROM submissions WHERE id LIKE 'dash-%')",
  );
  await client.execute("DELETE FROM submissions WHERE id LIKE 'dash-%'");
  await client.execute("DELETE FROM events WHERE id LIKE 'dash-%'");
  await client.execute("DELETE FROM organizers WHERE id LIKE 'dash-%'");
  await client.execute("DELETE FROM sessions WHERE user_id IN (?, ?)", [
    USER.id,
    EMPTY_USER.id,
  ]);
  await client.execute("DELETE FROM users WHERE id IN (?, ?)", [
    USER.id,
    EMPTY_USER.id,
  ]);

  for (const user of [USER, EMPTY_USER]) {
    await client.execute({
      sql: `INSERT INTO users
        (id, username, password_hash, display_name, is_platform_admin,
         must_change_password, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, 0, 0, 'active', ?, ?)`,
      args: [
        user.id,
        user.username,
        hash,
        user.username === USER.username ? "Pendaftar Dashboard" : "Pendaftar Kosong",
        NOW,
        NOW,
      ],
    });
  }

  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES (?, ?, 'organizer-dashboard', 'approved', ?, ?)`,
    args: [ORG.id, ORG.name, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO events
      (id, organizer_id, slug, name, description, venue, city, event_date,
       status, fee_per_entry, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'Event untuk pengujian dashboard.', 'GOR Trisula',
       'Bandung', '2026-09-10', 'published', 100000, ?, ?)`,
    args: [EVENT.id, ORG.id, EVENT.slug, EVENT.name, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO submissions
      (id, event_id, user_id, status, submitted_at, created_at, updated_at)
      VALUES ('dash-sub-1', ?, ?, 'submitted', ?, ?, ?)`,
    args: [EVENT.id, USER.id, NOW, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO submissions
      (id, event_id, user_id, status, submitted_at, created_at, updated_at)
      VALUES ('dash-sub-2', ?, ?, 'draft', NULL, ?, ?)`,
    args: [EVENT.id, USER.id, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO invoices
      (id, submission_id, number, amount, status, created_at, updated_at)
      VALUES ('dash-inv-1', 'dash-sub-1', 'INV-DASH-1', 100000, 'unpaid', ?, ?)`,
    args: [NOW, NOW],
  });

  await client.close();
}

async function cleanupDashboard() {
  const client = createClient({ url: dbFile });
  await client.execute(
    "DELETE FROM invoices WHERE submission_id IN (SELECT id FROM submissions WHERE id LIKE 'dash-%')",
  );
  await client.execute("DELETE FROM submissions WHERE id LIKE 'dash-%'");
  await client.execute("DELETE FROM events WHERE id LIKE 'dash-%'");
  await client.execute("DELETE FROM organizers WHERE id LIKE 'dash-%'");
  await client.execute("DELETE FROM sessions WHERE user_id IN (?, ?)", [
    USER.id,
    EMPTY_USER.id,
  ]);
  await client.execute("DELETE FROM users WHERE id IN (?, ?)", [
    USER.id,
    EMPTY_USER.id,
  ]);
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
  await seedDashboard();
});

test.afterAll(async () => {
  await cleanupDashboard();
});

test("dashboard menampilkan stat tile dan pendaftaran terbaru", async ({
  page,
}) => {
  await login(page, USER.username);

  await expect(page.getByTestId("stat-total")).toContainText("2");
  await expect(page.getByTestId("stat-awaiting")).toContainText("1");
  await expect(page.getByTestId("stat-unpaid")).toContainText("1");
  await expect(page.getByText(EVENT.name).first()).toBeVisible();
  await expect(
    page
      .getByTestId("quick-actions")
      .getByRole("link", { name: "Pendaftaran saya" }),
  ).toBeVisible();
});

test("dashboard kosong memberi arahan", async ({ page }) => {
  await login(page, EMPTY_USER.username);

  await expect(page.getByText("Belum ada pendaftaran")).toBeVisible();
  await expect(page.getByRole("link", { name: "Lihat event" })).toBeVisible();
});
