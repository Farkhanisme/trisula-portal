import { createClient } from "@libsql/client";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

const PASSWORD = "verifikasi123";
const NOW = "2026-12-04T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const OWNER_A = { id: "ver-owner-a", username: "ver.owner.a" };
const OWNER_B = { id: "ver-owner-b", username: "ver.owner.b" };
const ORG_A = { id: "ver-org-a" };
const ORG_B = { id: "ver-org-b" };
const EVENT_A = { id: "ver-event-a", slug: "ver-event-a" };
const EVENT_B = { id: "ver-event-b", slug: "ver-event-b" };
const SUB_A = { id: "ver-sub-a", registration: "ver-reg-a", invoice: "ver-inv-a" };
const SUB_B = { id: "ver-sub-b", registration: "ver-reg-b", invoice: "ver-inv-b" };

async function openDb() {
  const client = createClient({ url: dbFile });
  await client.execute("PRAGMA busy_timeout = 10000");
  return client;
}

async function seed() {
  const client = await openDb();

  await client.execute("DELETE FROM audit_logs WHERE event_id IN (?, ?)", [EVENT_A.id, EVENT_B.id]);
  await client.execute("DELETE FROM invoices WHERE id IN (?, ?)", [SUB_A.invoice, SUB_B.invoice]);
  await client.execute("DELETE FROM registrations WHERE id IN (?, ?)", [SUB_A.registration, SUB_B.registration]);
  await client.execute("DELETE FROM submissions WHERE id IN (?, ?)", [SUB_A.id, SUB_B.id]);
  await client.execute("DELETE FROM events WHERE id IN (?, ?)", [EVENT_A.id, EVENT_B.id]);
  await client.execute("DELETE FROM organizer_members WHERE organizer_id IN (?, ?)", [ORG_A.id, ORG_B.id]);
  await client.execute("DELETE FROM athlete_profiles WHERE id IN ('ver-ath-a', 'ver-ath-b')");
  await client.execute("DELETE FROM users WHERE id IN (?, ?, 'ver-registrant')", [OWNER_A.id, OWNER_B.id]);
  await client.execute("DELETE FROM organizers WHERE id IN (?, ?)", [ORG_A.id, ORG_B.id]);

  const hash = await hashPassword(PASSWORD);
  const accounts: Array<[string, string, string]> = [
    [OWNER_A.id, OWNER_A.username, "Owner A"],
    [OWNER_B.id, OWNER_B.username, "Owner B"],
    ["ver-registrant", "ver.registrant", "Pendaftar"],
  ];
  for (const [id, username, name] of accounts) {
    await client.execute({
      sql: `INSERT INTO users
        (id, username, password_hash, display_name, is_platform_admin,
         must_change_password, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, 0, 0, 'active', ?, ?)`,
      args: [id, username, hash, name, NOW, NOW],
    });
  }

  for (const [org, name, slug] of [
    [ORG_A.id, "Organizer A", "ver-organizer-a"],
    [ORG_B.id, "Organizer B", "ver-organizer-b"],
  ]) {
    await client.execute({
      sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
        VALUES (?, ?, ?, 'approved', ?, ?)`,
      args: [org, name, slug, NOW, NOW],
    });
  }

  await client.execute({
    sql: `INSERT INTO organizer_members (id, organizer_id, user_id, role, created_at)
      VALUES ('ver-member-a', ?, ?, 'owner', ?), ('ver-member-b', ?, ?, 'owner', ?)`,
    args: [ORG_A.id, OWNER_A.id, NOW, ORG_B.id, OWNER_B.id, NOW],
  });

  await client.execute({
    sql: `INSERT INTO events (id, organizer_id, slug, name, status, last_export_version, created_at, updated_at)
      VALUES (?, ?, ?, 'Event A', 'published', 1, ?, ?),
             (?, ?, ?, 'Event B', 'published', 0, ?, ?)`,
    args: [EVENT_A.id, ORG_A.id, EVENT_A.slug, NOW, NOW, EVENT_B.id, ORG_B.id, EVENT_B.slug, NOW, NOW],
  });

  await client.execute({
    sql: `INSERT INTO athlete_profiles (id, user_id, nik, nama, jenkel, ttl, created_at, updated_at)
      VALUES ('ver-ath-a', 'ver-registrant', '5555555555555555', 'Atlet A', 'Putra', 'Bandung, 01-01-2010', ?, ?),
             ('ver-ath-b', 'ver-registrant', '6666666666666666', 'Atlet B', 'Putra', 'Bandung, 02-02-2010', ?, ?)`,
    args: [NOW, NOW, NOW, NOW],
  });

  for (const [sub, event, athlete, registration, invoice, name, nik] of [
    [SUB_A.id, EVENT_A.id, "ver-ath-a", SUB_A.registration, SUB_A.invoice, "Atlet A", "5555555555555555"],
    [SUB_B.id, EVENT_B.id, "ver-ath-b", SUB_B.registration, SUB_B.invoice, "Atlet B", "6666666666666666"],
  ] as const) {
    await client.execute({
      sql: `INSERT INTO submissions (id, event_id, user_id, status, submitted_at, created_at, updated_at)
        VALUES (?, ?, 'ver-registrant', 'submitted', ?, ?, ?)`,
      args: [sub, event, NOW, NOW, NOW],
    });
    await client.execute({
      sql: `INSERT INTO registrations
        (id, submission_id, event_id, athlete_profile_id, snapshot_nama, snapshot_nik,
         snapshot_jenkel, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'Putra', 'submitted', ?, ?)`,
      args: [registration, sub, event, athlete, name, nik, NOW, NOW],
    });
    await client.execute({
      sql: `INSERT INTO invoices
        (id, submission_id, number, amount, method, status, created_at, updated_at)
        VALUES (?, ?, ?, 100000, 'transfer', 'paid', ?, ?)`,
      args: [invoice, sub, `INV/${event}/${sub}`, NOW, NOW],
    });
  }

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

test.describe.configure({ mode: "serial", timeout: 60_000 });

test("antrean menampilkan pengajuan dan detail dengan peringatan ekspor", async ({
  page,
}) => {
  await login(page, OWNER_A.username);
  await page.goto(`/org/event/${EVENT_A.id}/verifikasi`, {
    waitUntil: "domcontentloaded",
  });

  await expect(
    page.getByTestId("responsive-table-desktop").getByText("Atlet A"),
  ).toBeVisible();
  await page.getByRole("link", { name: "Detail" }).first().click();

  await expect(page).toHaveURL(new RegExp(`/verifikasi/${SUB_A.id}$`), {
    timeout: 20_000,
  });
  await expect(page.getByText("Event ini sudah pernah diekspor")).toBeVisible();
  await expect(page.getByText(/Lunas/)).toBeVisible();
});

test("organizer event A tidak bisa membuka submission event B", async ({
  page,
}) => {
  await login(page, OWNER_A.username);
  const response = await page.goto(
    `/org/event/${EVENT_A.id}/verifikasi/${SUB_B.id}`,
    { waitUntil: "domcontentloaded" },
  );
  expect(response?.status()).toBe(404);
});

test("organizer event B tidak bisa membuka antrean event A", async ({ page }) => {
  await login(page, OWNER_B.username);
  const response = await page.goto(
    `/org/event/${EVENT_A.id}/verifikasi`,
    { waitUntil: "domcontentloaded" },
  );
  expect(response?.status()).toBe(404);
});

test("organizer membatalkan submission paid dan menulis audit", async ({
  page,
}) => {
  await login(page, OWNER_A.username);
  await page.goto(`/org/event/${EVENT_A.id}/verifikasi/${SUB_A.id}`, {
    waitUntil: "domcontentloaded",
  });

  const cancelForm = page.locator("form").filter({
    has: page.getByRole("button", { name: "Batalkan pengajuan" }),
  });
  await cancelForm
    .locator('input[name="reason"]')
    .fill("Atlet mengundurkan diri");
  await cancelForm
    .getByRole("button", { name: "Batalkan pengajuan" })
    .click();

  await expect(page).toHaveURL(
    new RegExp(`/org/event/${EVENT_A.id}/verifikasi\\?cancelled=1$`),
    { timeout: 20_000 },
  );
  await expect(
    page.getByText("Pengajuan berhasil dibatalkan."),
  ).toBeVisible();

  const client = await openDb();
  const [registration] = (
    await client.execute({
      sql: "SELECT status FROM registrations WHERE id = ?",
      args: [SUB_A.registration],
    })
  ).rows;
  const [invoice] = (
    await client.execute({
      sql: "SELECT status FROM invoices WHERE id = ?",
      args: [SUB_A.invoice],
    })
  ).rows;
  const [audit] = (
    await client.execute({
      sql: "SELECT meta_json FROM audit_logs WHERE action = 'submission.cancel' AND target_id = ?",
      args: [SUB_A.id],
    })
  ).rows;
  await client.close();

  expect(registration.status).toBe("cancelled");
  expect(invoice.status).toBe("cancelled");
  expect(String(audit.meta_json)).toContain("Atlet mengundurkan diri");
});
test("organizer menandai pembayaran tunai ditolak lalu lunas", async ({ page }) => {
  const client = await openDb();
  await client.execute({
    sql: `UPDATE invoices SET method = 'cash', status = 'unpaid',
          proof_file_id = NULL, paid_at = NULL, rejection_reason = NULL
          WHERE id = ?`,
    args: [SUB_B.invoice],
  });
  await client.close();

  await login(page, OWNER_B.username);
  await page.goto(`/org/event/${EVENT_B.id}/verifikasi/${SUB_B.id}`, {
    waitUntil: "domcontentloaded",
  });

  const rejectForm = page.locator("form").filter({
    has: page.getByRole("button", { name: "Tolak tunai" }),
  });
  await rejectForm.locator('input[name="reason"]').fill("Belum setor");
  await rejectForm.getByRole("button", { name: "Tolak tunai" }).click();
  await expect(page).toHaveURL(/cash=rejected$/, { timeout: 20_000 });

  const afterReject = await openDb();
  const [rejected] = (
    await afterReject.execute({
      sql: "SELECT status, rejection_reason FROM invoices WHERE id = ?",
      args: [SUB_B.invoice],
    })
  ).rows;
  const rejectAudit = (
    await afterReject.execute({
      sql: "SELECT count(*) AS total FROM audit_logs WHERE action = 'invoice.reject' AND target_id = ?",
      args: [SUB_B.invoice],
    })
  ).rows;
  await afterReject.close();
  expect(rejected.status).toBe("rejected");
  expect(rejected.rejection_reason).toBe("Belum setor");
  expect(Number(rejectAudit[0].total)).toBe(1);

  const paidForm = page.locator("form").filter({
    has: page.getByRole("button", { name: "Tandai lunas" }),
  });
  await paidForm.getByRole("button", { name: "Tandai lunas" }).click();
  await expect(page).toHaveURL(/cash=paid$/, { timeout: 20_000 });

  const afterPaid = await openDb();
  const [paid] = (
    await afterPaid.execute({
      sql: "SELECT status, paid_at FROM invoices WHERE id = ?",
      args: [SUB_B.invoice],
    })
  ).rows;
  const verifyAudit = (
    await afterPaid.execute({
      sql: "SELECT count(*) AS total FROM audit_logs WHERE action = 'invoice.verify' AND target_id = ?",
      args: [SUB_B.invoice],
    })
  ).rows;
  await afterPaid.close();
  expect(paid.status).toBe("paid");
  expect(paid.paid_at).not.toBeNull();
  expect(Number(verifyAudit[0].total)).toBe(1);
});
