import { createClient } from "@libsql/client";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

const PASSWORD = "rahasia123";
const NOW = "2026-12-04T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const USERS = {
  registrant: { id: "nav-reg", username: "nav.pendaftar", admin: false },
  owner: { id: "nav-owner", username: "nav.owner", admin: false },
  admin: { id: "nav-admin", username: "nav.admin", admin: true },
  dual: { id: "nav-dual", username: "nav.dual", admin: true },
};

async function seedRoles() {
  const client = createClient({ url: dbFile });
  const hash = await hashPassword(PASSWORD);
  const ids = Object.values(USERS).map((user) => user.id);
  const placeholders = ids.map(() => "?").join(", ");

  await client.execute(
    `DELETE FROM sessions WHERE user_id IN (${placeholders})`,
    ids,
  );
  await client.execute(
    `DELETE FROM audit_logs WHERE actor_user_id IN (${placeholders})`,
    ids,
  );
  await client.execute(
    `DELETE FROM organizer_members WHERE user_id IN (${placeholders})`,
    ids,
  );
  await client.execute("DELETE FROM organizers WHERE id = 'nav-org'");
  await client.execute(`DELETE FROM users WHERE id IN (${placeholders})`, ids);

  const names: Record<string, string> = {
    registrant: "Nav Pendaftar",
    owner: "Nav Owner",
    admin: "Nav Admin",
    dual: "Nav Dual",
  };

  for (const [key, user] of Object.entries(USERS)) {
    await client.execute({
      sql: `INSERT INTO users
        (id, username, password_hash, display_name, is_platform_admin,
         must_change_password, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 0, 'active', ?, ?)`,
      args: [
        user.id,
        user.username,
        hash,
        names[key],
        user.admin ? 1 : 0,
        NOW,
        NOW,
      ],
    });
  }

  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES ('nav-org', 'Organizer Navigasi', 'organizer-navigasi', 'approved', ?, ?)`,
    args: [NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO organizer_members (id, organizer_id, user_id, role, created_at)
      VALUES ('nav-member', 'nav-org', ?, 'owner', ?),
             ('nav-dual-member', 'nav-org', ?, 'admin', ?)`,
    args: [USERS.owner.id, NOW, USERS.dual.id, NOW],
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
  await seedRoles();
});

test("pengunjung melihat navigasi publik dan tidak melihat menu internal", async ({
  page,
}) => {
  await page.goto("/");

  const banner = page.getByRole("banner");
  await expect(banner.getByRole("link", { name: "Masuk" })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Daftar" })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Beranda" })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Event" })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Dashboard" })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Ganti ruang kerja/ }),
  ).toHaveCount(0);
  await expect(banner.getByRole("link", { name: "Platform" })).toHaveCount(0);
  await expect(banner.getByRole("link", { name: "Organizer" })).toHaveCount(0);
});

test("user login di halaman publik tetap melihat menu publik dan tombol Dashboard", async ({
  page,
}) => {
  await login(page, USERS.registrant.username);
  await page.goto("/");

  const banner = page.getByRole("banner");
  await expect(banner.getByRole("link", { name: "Beranda" })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Event" })).toBeVisible();
  await expect(page.getByTestId("workspace-sidebar")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Ganti ruang kerja/ }),
  ).toHaveCount(0);

  await banner.getByRole("link", { name: "Dashboard" }).click();
  await expect(page).toHaveURL(/\/akun$/);
});

test("pendaftar melihat blok Akun beserta menunya", async ({ page }) => {
  await login(page, USERS.registrant.username);

  const sidebar = page.getByTestId("workspace-sidebar");
  const akunGroup = sidebar.getByRole("region", { name: "Akun" });
  await expect(akunGroup).toBeVisible();
  await expect(akunGroup.getByRole("link", { name: "Ringkasan" })).toBeVisible();
  await expect(akunGroup.getByRole("link", { name: "Atlet" })).toBeVisible();
  await expect(
    akunGroup.getByRole("link", { name: "Pendaftaran" }),
  ).toBeVisible();
  await expect(
    akunGroup.getByRole("link", { name: "Ganti password" }),
  ).toBeVisible();
  await expect(
    sidebar.getByRole("button", { name: /Ganti ruang kerja/ }),
  ).toHaveCount(0);
  await expect(sidebar.getByRole("region", { name: "Organizer" })).toHaveCount(
    0,
  );
  await expect(sidebar.getByRole("region", { name: "Platform" })).toHaveCount(
    0,
  );
  await expect(
    sidebar.getByText("Ruang kerja lain", { exact: true }),
  ).toHaveCount(0);

  const banner = page.getByRole("banner");
  await expect(banner.getByText("Pendaftar", { exact: true })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Beranda" })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Event" })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Dashboard" })).toHaveCount(0);

  await banner.getByRole("button", { name: "Keluar" }).click();
  await expect(page).toHaveURL(/\/masuk$/);
});

test("owner melihat blok Akun dan Organizer sekaligus", async ({ page }) => {
  await login(page, USERS.owner.username);

  const sidebar = page.getByTestId("workspace-sidebar");
  const akunGroup = sidebar.getByRole("region", { name: "Akun" });
  const organizerGroup = sidebar.getByRole("region", { name: "Organizer" });
  await expect(akunGroup).toBeVisible();
  await expect(organizerGroup).toBeVisible();
  await expect(akunGroup.getByRole("link", { name: "Atlet" })).toBeVisible();
  await expect(
    akunGroup.getByRole("link", { name: "Ringkasan" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    organizerGroup.getByRole("link", { name: "Dashboard" }),
  ).not.toHaveAttribute("aria-current", "page");
  await expect(
    organizerGroup.getByRole("link", { name: "Event" }),
  ).toBeVisible();
  await expect(organizerGroup.getByRole("link", { name: "Staf" })).toBeVisible();
  await expect(
    organizerGroup.getByRole("link", { name: "Profil" }),
  ).toBeVisible();
  await expect(sidebar.getByRole("region", { name: "Platform" })).toHaveCount(
    0,
  );
  await expect(
    sidebar.getByRole("button", { name: /Ganti ruang kerja/ }),
  ).toHaveCount(0);
  await expect(
    sidebar.getByText("Ruang kerja lain", { exact: true }),
  ).toHaveCount(0);

  await organizerGroup.getByRole("link", { name: "Dashboard" }).click();
  await expect(page).toHaveURL(/\/org$/, { timeout: 20_000 });
  await expect(page.getByText("Dashboard organizer")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Organizer Navigasi" }),
  ).toBeVisible();
  await expect(sidebar.getByRole("region", { name: "Akun" })).toBeVisible();
  const orgAfter = sidebar.getByRole("region", { name: "Organizer" });
  await expect(
    orgAfter.getByRole("link", { name: "Dashboard" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    sidebar
      .getByRole("region", { name: "Akun" })
      .getByRole("link", { name: "Ringkasan" }),
  ).not.toHaveAttribute("aria-current", "page");
});

test("platform admin melihat blok Akun dan Platform", async ({ page }) => {
  await login(page, USERS.admin.username);

  const sidebar = page.getByTestId("workspace-sidebar");
  const akunGroup = sidebar.getByRole("region", { name: "Akun" });
  const platformGroup = sidebar.getByRole("region", { name: "Platform" });
  await expect(akunGroup).toBeVisible();
  await expect(platformGroup).toBeVisible();
  await expect(akunGroup.getByRole("link", { name: "Atlet" })).toBeVisible();
  await expect(
    platformGroup.getByRole("link", { name: "Ringkasan" }),
  ).toBeVisible();
  await expect(
    platformGroup.getByRole("link", { name: "Penyelenggara" }),
  ).toBeVisible();
  await expect(platformGroup.getByRole("link", { name: "Audit" })).toBeVisible();
  await expect(sidebar.getByRole("region", { name: "Organizer" })).toHaveCount(
    0,
  );
  await expect(
    sidebar.getByRole("button", { name: /Ganti ruang kerja/ }),
  ).toHaveCount(0);

  await platformGroup.getByRole("link", { name: "Ringkasan" }).click();
  await expect(page).toHaveURL(/\/platform$/, { timeout: 20_000 });
  await expect(page.getByText("Ringkasan platform")).toBeVisible();
  await expect(
    sidebar
      .getByRole("region", { name: "Platform" })
      .getByRole("link", { name: "Ringkasan" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    sidebar
      .getByRole("region", { name: "Akun" })
      .getByRole("link", { name: "Ringkasan" }),
  ).not.toHaveAttribute("aria-current", "page");
});

test("pengguna multi-ruang kerja melihat semua blok ruang kerja", async ({
  page,
}) => {
  await login(page, USERS.dual.username);

  const sidebar = page.getByTestId("workspace-sidebar");
  const akunGroup = sidebar.getByRole("region", { name: "Akun" });
  const organizerGroup = sidebar.getByRole("region", { name: "Organizer" });
  const platformGroup = sidebar.getByRole("region", { name: "Platform" });
  await expect(akunGroup).toBeVisible();
  await expect(organizerGroup).toBeVisible();
  await expect(platformGroup).toBeVisible();
  await expect(
    akunGroup.getByRole("link", { name: "Ringkasan" }),
  ).toBeVisible();
  await expect(
    organizerGroup.getByRole("link", { name: "Dashboard" }),
  ).toBeVisible();
  await expect(
    organizerGroup.getByRole("link", { name: "Event" }),
  ).toBeVisible();
  await expect(organizerGroup.getByRole("link", { name: "Staf" })).toHaveCount(
    0,
  );
  await expect(
    platformGroup.getByRole("link", { name: "Penyelenggara" }),
  ).toBeVisible();
  await expect(
    sidebar.getByRole("button", { name: /Ganti ruang kerja/ }),
  ).toHaveCount(0);
  await expect(
    sidebar.getByText("Ruang kerja lain", { exact: true }),
  ).toHaveCount(0);
  await expect(sidebar.getByRole("link", { name: "Publik" })).toHaveCount(0);
});

test("drawer mobile menampilkan semua blok ruang kerja", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, USERS.owner.username);
  await page.goto("/");

  await page.getByTestId("mobile-nav-toggle").click();
  const panel = page.getByTestId("mobile-nav-panel");
  const publicNav = panel.getByRole("navigation", { name: "Navigasi publik" });
  await expect(publicNav.getByRole("link", { name: "Beranda" })).toBeVisible();
  await expect(publicNav.getByRole("link", { name: "Event" })).toBeVisible();
  const akunGroup = panel.getByRole("region", { name: "Akun" });
  const organizerGroup = panel.getByRole("region", { name: "Organizer" });
  await expect(akunGroup.getByRole("link", { name: "Atlet" })).toBeVisible();
  await expect(
    organizerGroup.getByRole("link", { name: "Dashboard" }),
  ).toBeVisible();
  await expect(
    organizerGroup.getByRole("link", { name: "Event" }),
  ).toBeVisible();
  await expect(organizerGroup.getByRole("link", { name: "Staf" })).toBeVisible();
  await expect(panel.getByRole("region", { name: "Platform" })).toHaveCount(0);
  await expect(
    panel.getByRole("button", { name: /Ganti ruang kerja/ }),
  ).toHaveCount(0);
  await expect(
    panel.getByText("Ruang kerja lain", { exact: true }),
  ).toHaveCount(0);

  await organizerGroup.getByRole("link", { name: "Dashboard" }).click();
  await expect(page).toHaveURL(/\/org$/, { timeout: 20_000 });
  await expect(panel).toBeHidden();

  await page.getByTestId("mobile-nav-toggle").click();
  const orgDrawer = panel.getByRole("region", { name: "Organizer" });
  await expect(orgDrawer.getByRole("link", { name: "Staf" })).toBeVisible();
  await expect(orgDrawer.getByRole("link", { name: "Profil" })).toBeVisible();
  await expect(
    panel
      .getByRole("region", { name: "Akun" })
      .getByRole("link", { name: "Atlet" }),
  ).toBeVisible();
});

test("mesh workspace hanya tampil di area workspace", async ({ page }) => {
  await login(page, USERS.registrant.username);
  await expect(page.getByTestId("workspace-mesh")).toBeVisible();
  await page.goto("/");
  await expect(page.getByTestId("workspace-mesh")).toHaveCount(0);
});
