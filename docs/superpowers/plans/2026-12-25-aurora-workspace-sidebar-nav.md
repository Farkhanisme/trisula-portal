# Aurora Workspace + Sidebar Navigation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Memindahkan navigasi situs publik ke header dan pengalih ruang kerja ke sidebar, lalu menyeragamkan tampilan seluruh halaman workspace dan wizard dengan bahasa Aurora Glass lewat primitif bersama dan shell.

**Architecture:** Model area dipisah menjadi `public` (link header, bukan item dropdown) dan `WorkspaceArea` (`akun`/`org`/`platform`, ditampilkan di `WorkspaceSwitcher` sidebar atau daftar langsung di drawer mobile). `AppShell` menyediakan chrome baru plus lapisan `hero-mesh` khusus area workspace; primitif `components/ui/*` diselaraskan berbasis token dan dipakai ulang oleh halaman workspace, dashboard, wizard, dan `PageHeader` sweep.

**Tech Stack:** Next.js 15 App Router, React 19, Tailwind CSS 4, Bun, Playwright, bun:test.

**Spec:** `docs/superpowers/specs/2026-12-25-aurora-workspace-sidebar-nav-design.md`

## Global Constraints

- Kerjakan di feature branch/worktree, bukan `main`. Gunakan `superpowers:using-git-worktrees` sebelum task pertama.
- Tanpa dependency baru. Ikon tetap inline SVG dengan stroke 1.8.
- Semua warna lewat token. `bun run check:theme` harus berakhir `No literal palette colors found.`
- Pertahankan `data-testid`: `theme-toggle`, `mobile-nav-toggle`, `mobile-nav-panel`, `page-container`, `responsive-table-desktop`, `responsive-table-mobile`. Testid baru: `workspace-sidebar`, `workspace-mesh`.
- Tema tidak berubah: default terang, kunci `localStorage` `trisula-theme`, skrip anti-flash, toggle `ThemeToggle`.
- Glass maksimal 2 permukaan per viewport workspace; tidak ada `backdrop-filter` baru di tabel, form, atau kartu data (yang solid).
- "Publik" tidak pernah menjadi item pengalih ruang kerja; link Beranda/Event selalu ada di header dan drawer mobile.
- Jangan menulis copy bisnis baru. Jika halaman tidak punya eyebrow/deskripsi, slot `PageHeader` itu dihilangkan.
- Copy UI berbahasa Indonesia; pertahankan teks yang diuji e2e (`Dashboard organizer`, `Ringkasan platform`, `Daftar: <nama event>`, `Pendaftaran ditutup`, `Daftar sekarang`, `Masuk untuk mendaftar`).
- Target sentuh ≥44px; tidak ada scroll horizontal di 390px; transform hover memakai `motion-reduce:transform-none`.
- Tata letak, hero, dan showcase halaman publik tidak diubah selain chrome navigasi dan penyelarasan primitif berbasis token.
- `bun run test:e2e` menjalankan Playwright terhadap `next dev` port 3100; database `e2e.db` di-seed per spec.

## Review Focus

1. **Pengguna dengan tiga ruang kerja (Akun + Organizer + Platform)** — panel switcher menampilkan tiap ruang kerja tepat sekali dan tidak pernah "Publik"; dikunci di Task 1 lewat test "pengguna multi-ruang kerja melihat semua ruang kerja tanpa Publik".
2. **Pengalih ruang kerja dipakai lewat keyboard dan klik luar** — Escape menutup panel dan mengembalikan fokus ke tombol; klik di luar panel menutupnya; dikunci di Task 1.
3. **Drawer mobile di 390px** — ruang kerja tampil sebagai daftar link langsung tanpa tombol switcher bersarang, navigasi menutup drawer, dan identitas + badge status workspace aktif tetap terbaca; dikunci di Task 1 lewat test drawer mobile.
4. **User login di halaman publik** — Beranda/Event tetap ada, tombol `Dashboard` hanya muncul di area publik, dan tombol switcher tidak ada di luar area workspace; dikunci di Task 1.
5. **Mesh workspace tidak bocor ke halaman publik** — `workspace-mesh` hanya ada di area workspace; dikunci di Task 2 lewat test "mesh workspace hanya tampil di area workspace".

---

### Task 1: Navigasi publik di header + pengalih ruang kerja di sidebar

**Files:**
- Modify: `components/nav/types.ts`
- Modify: `components/nav/roles.ts`
- Create: `components/nav/WorkspaceSwitcher.tsx`
- Delete: `components/nav/AreaDropdown.tsx`
- Modify: `components/nav/AppShell.tsx`
- Modify: `app/(public)/layout.tsx`, `app/akun/layout.tsx`, `app/org/layout.tsx`, `app/platform/layout.tsx`
- Test: `e2e/navigation.spec.ts`

**Interfaces:**
- Consumes: `AuthContext` di `roles.ts`; `ThemeToggle`, `Badge`, `buttonClasses` di `AppShell`.
- Produces:
  - `types.ts`: `WorkspaceAreaKey = Exclude<NavAreaKey, "public">`; `WorkspaceArea = NavLink & { key: WorkspaceAreaKey }`; `NavArea` dihapus.
  - `roles.ts`: `workspaceLinks(auth: AuthContext | null, hasOrganizer: boolean): WorkspaceArea[]` (menggantikan `areaLinks`).
  - `components/nav/WorkspaceSwitcher.tsx`: `export function WorkspaceSwitcher({ workspaces, current }: { workspaces: WorkspaceArea[]; current: WorkspaceAreaKey })`.
  - `AppShellProps`: `workspaces: WorkspaceArea[]` (menggantikan `areas`), `publicLinks` dihapus.

- [ ] **Step 1: Tulis ulang `e2e/navigation.spec.ts` dengan skenario baru**

Ganti seluruh isi `e2e/navigation.spec.ts` dengan:

```ts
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

test("pendaftar dengan satu ruang kerja melihat sidebar statis tanpa dropdown", async ({
  page,
}) => {
  await login(page, USERS.registrant.username);

  const sidebar = page.getByTestId("workspace-sidebar");
  await expect(sidebar.getByText("Akun", { exact: true })).toBeVisible();
  await expect(
    sidebar.getByRole("button", { name: /Ganti ruang kerja/ }),
  ).toHaveCount(0);
  await expect(sidebar.getByRole("link", { name: "Atlet" })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Pendaftaran" })).toBeVisible();
  await expect(
    sidebar.getByRole("link", { name: "Ganti password" }),
  ).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Organizer" })).toHaveCount(0);
  await expect(sidebar.getByRole("link", { name: "Platform" })).toHaveCount(0);

  const banner = page.getByRole("banner");
  await expect(banner.getByText("Pendaftar", { exact: true })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Beranda" })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Event" })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Dashboard" })).toHaveCount(0);

  await banner.getByRole("button", { name: "Keluar" }).click();
  await expect(page).toHaveURL(/\/masuk$/);
});

test("owner berpindah ruang kerja lewat sidebar", async ({ page }) => {
  await login(page, USERS.owner.username);

  const sidebar = page.getByTestId("workspace-sidebar");
  const button = sidebar.getByRole("button", {
    name: /Ganti ruang kerja, saat ini Akun/,
  });
  await expect(button).toBeVisible();
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(sidebar.getByRole("link", { name: "Akun" })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Organizer" })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Platform" })).toHaveCount(0);
  await expect(sidebar.getByRole("link", { name: "Publik" })).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(button).toBeFocused();

  await button.click();
  await sidebar.getByRole("link", { name: "Organizer" }).click();
  await expect(page).toHaveURL(/\/org$/, { timeout: 20_000 });
  await expect(page.getByText("Dashboard organizer")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Organizer Navigasi" }),
  ).toBeVisible();
  await expect(
    sidebar.getByRole("button", {
      name: /Ganti ruang kerja, saat ini Organizer/,
    }),
  ).toBeVisible();
  await expect(sidebar.getByText("Approved", { exact: true })).toBeVisible();
});

test("platform admin melihat Platform di pengalih ruang kerja", async ({
  page,
}) => {
  await login(page, USERS.admin.username);

  const sidebar = page.getByTestId("workspace-sidebar");
  await sidebar
    .getByRole("button", { name: /Ganti ruang kerja, saat ini Akun/ })
    .click();
  await expect(sidebar.getByRole("link", { name: "Platform" })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Organizer" })).toHaveCount(0);
  await sidebar.getByRole("link", { name: "Platform" }).click();
  await expect(page).toHaveURL(/\/platform$/, { timeout: 20_000 });
  await expect(page.getByText("Ringkasan platform")).toBeVisible();
});

test("pengguna multi-ruang kerja melihat semua ruang kerja tanpa Publik", async ({
  page,
}) => {
  await login(page, USERS.dual.username);

  const sidebar = page.getByTestId("workspace-sidebar");
  const button = sidebar.getByRole("button", {
    name: /Ganti ruang kerja, saat ini Akun/,
  });
  await button.click();
  await expect(sidebar.getByRole("link", { name: "Akun" })).toHaveCount(1);
  await expect(sidebar.getByRole("link", { name: "Organizer" })).toHaveCount(1);
  await expect(sidebar.getByRole("link", { name: "Platform" })).toHaveCount(1);
  await expect(sidebar.getByRole("link", { name: "Publik" })).toHaveCount(0);

  await page.locator("main").click({ position: { x: 4, y: 4 } });
  await expect(button).toHaveAttribute("aria-expanded", "false");
});

test("drawer mobile menampilkan ruang kerja sebagai daftar langsung", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, USERS.owner.username);
  await page.goto("/");

  await page.getByTestId("mobile-nav-toggle").click();
  const panel = page.getByTestId("mobile-nav-panel");
  await expect(panel.getByRole("link", { name: "Beranda" })).toBeVisible();
  await expect(panel.getByRole("link", { name: "Event" })).toBeVisible();
  await expect(panel.getByRole("link", { name: "Akun" })).toBeVisible();
  await expect(panel.getByRole("link", { name: "Organizer" })).toBeVisible();
  await expect(panel.getByRole("link", { name: "Platform" })).toHaveCount(0);
  await expect(
    panel.getByRole("button", { name: /Ganti ruang kerja/ }),
  ).toHaveCount(0);

  await panel.getByRole("link", { name: "Organizer" }).click();
  await expect(page).toHaveURL(/\/org$/, { timeout: 20_000 });
  await expect(panel).toBeHidden();

  await page.getByTestId("mobile-nav-toggle").click();
  await expect(panel.getByText("Organizer Navigasi")).toBeVisible();
  await expect(panel.getByText("Approved", { exact: true })).toBeVisible();
});
```

- [ ] **Step 2: Jalankan test untuk memastikan gagal**

Run: `bun run test:e2e -- e2e/navigation.spec.ts`
Expected: FAIL (tombol `/Ganti ruang kerja/` dan `workspace-sidebar` belum ada).

- [ ] **Step 3: Ubah model tipe dan `workspaceLinks`**

Di `components/nav/types.ts`:

```ts
export type NavAreaKey = "public" | "akun" | "org" | "platform";
export type WorkspaceAreaKey = Exclude<NavAreaKey, "public">;
export type WorkspaceArea = NavLink & { key: WorkspaceAreaKey };
```

Hapus tipe `NavArea`. Di `components/nav/roles.ts`, ganti `areaLinks` menjadi:

```ts
import type { WorkspaceArea } from "./types";

export function workspaceLinks(
  auth: AuthContext | null,
  hasOrganizer: boolean,
): WorkspaceArea[] {
  if (!auth) return [];
  const links: WorkspaceArea[] = [
    { href: "/akun", key: "akun", label: "Akun" },
  ];
  if (hasOrganizer || Boolean(auth.supportAccess)) {
    links.push({ href: "/org", key: "org", label: "Organizer" });
  }
  if (auth.user.is_platform_admin === 1 || auth.supportAccess) {
    links.push({ href: "/platform", key: "platform", label: "Platform" });
  }
  return links;
}
```

- [ ] **Step 4: Buat `components/nav/WorkspaceSwitcher.tsx`**

Client component dengan signature:

```ts
export function WorkspaceSwitcher({
  workspaces,
  current,
}: {
  workspaces: WorkspaceArea[];
  current: WorkspaceAreaKey;
})
```

Perilaku:
- `const currentArea = workspaces.find((item) => item.key === current);`
- Jika `!currentArea` → `return null`; jika `workspaces.length <= 1` → render `<p className="px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">{currentArea.label}</p>` tanpa tombol.
- Jika lebih dari satu: container `relative`; tombol `type="button"`, `aria-haspopup="true"`, `aria-expanded={open}`, `aria-controls={open ? panelId : undefined}`, `aria-label={\`Ganti ruang kerja, saat ini ${currentArea.label}\`}`, class `inline-flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 text-xs font-semibold text-foreground transition hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`; isi: `<span>{currentArea.label}</span>` + chevron SVG `h-3.5 w-3.5` yang berputar saat `open`.
- Panel saat `open`: `absolute left-0 top-full z-50 mt-2 w-full min-w-48 rounded-xl border border-border bg-surface p-1 shadow-lg`, `<nav aria-label="Pilih ruang kerja">` dengan link tiap `workspaces`: class aktif `bg-primary-soft text-primary-text` / nonaktif `text-muted hover:bg-surface-2 hover:text-foreground`, `aria-current={active ? "page" : undefined}`, ikon centang untuk aktif, `onClick` menutup panel.
- Efek: tutup saat `pathname` berubah; saat `open`, listener `keydown` (Escape → tutup + `buttonRef.current?.focus()`) dan `pointerdown` (target di luar `containerRef` → tutup), dibersihkan saat unmount/tertutup.

- [ ] **Step 5: Rombak `components/nav/AppShell.tsx` dan hapus `AreaDropdown.tsx`**

- `AppShellProps`: ganti `areas: NavArea[]` → `workspaces: WorkspaceArea[]`; hapus prop `publicLinks`. Hapus import `AreaDropdown`, tambah `WorkspaceSwitcher`.
- Konstanta modul: `const PUBLIC_LINKS: NavLink[] = [{ href: "/", label: "Beranda" }, { href: "/event", label: "Event" }];`.
- **Header kiri:** logo tetap; nav publik `hidden items-center lg:flex` selalu dirender untuk semua user/area memakai `PUBLIC_LINKS` dan `isSectionActive(pathname, link.href)` (Beranda aktif hanya di `/`, Event aktif di `/event` dan turunannya).
- **Header kanan (desktop):** urutan `user` info → `ThemeToggle` → jika `user && area === "public"` tombol `<Link className={buttonClasses({ size: "sm" })} href="/akun">Dashboard</Link>` dibungkus `<div className="hidden lg:block">` → form `Keluar` (sudah `hidden lg:block`). Untuk tamu tetap ThemeToggle + Masuk/Daftar.
- **Sidebar desktop:** `<aside data-testid="workspace-sidebar" ...>`; isi atas `<div className="space-y-2">`: `<WorkspaceSwitcher current={area} workspaces={workspaces} />` (di branch non-publik sehingga `area` tersempit ke `WorkspaceAreaKey`), lalu `{workspace ? <WorkspaceBlock workspace={workspace} /> : null}`. `WorkspaceBlock` tidak lagi merender label (hanya `workspace.name` + `Badge` status). `SectionNav` tetap. Hapus blok bawah "Lihat halaman publik".
- **Drawer mobile:** pertahankan judul `Menu`, focus/Escape, `data-testid="mobile-nav-toggle"` dan `mobile-nav-panel`. Urutan isi:
  1. `<p ...>Jelajahi</p>` + `<nav aria-label="Navigasi publik">` berisi `PUBLIC_LINKS` (gaya aktif `bg-primary-soft text-primary-text`, nonaktif `text-muted hover:bg-surface-2 hover:text-foreground`).
  2. Jika `user && workspaces.length > 0`: `<p ...>Ruang kerja</p>` + `<nav aria-label="Ruang kerja">` berisi link langsung tiap `workspaces` (aktif jika `item.key === area`, `onNavigate={close}`), lalu `{area !== "public" && workspace ? <div className="mt-3 border-t border-border pt-3"><WorkspaceBlock workspace={workspace} /></div> : null}`.
  3. Jika `area !== "public"`: `<SectionNav className="mt-5" ... />` (termasuk sub-link Event).
  4. Blok bawah akun: user (nama, `roleLabel`, form `Keluar`) atau tamu (`Masuk`, `Daftar`) — sama seperti sekarang.
- Hapus file `components/nav/AreaDropdown.tsx`.

- [ ] **Step 6: Perbarui empat layout**

- `app/(public)/layout.tsx`: `workspaceLinks(null, false)` untuk tamu, `workspaceLinks(auth, hasOrganizer)` saat login; kirim `workspaces={workspaces}` dan hapus `publicLinks`.
- `app/akun/layout.tsx`: `const workspaces = workspaceLinks(auth, hasOrganizer);` → `<AppShell area="akun" workspaces={workspaces} ...>`.
- `app/org/layout.tsx`: `const workspaces = workspaceLinks(context, true);` → `workspaces={workspaces}`.
- `app/platform/layout.tsx`: `const workspaces = workspaceLinks(auth, hasOrganizer);` → `workspaces={workspaces}`.

- [ ] **Step 7: Jalankan verifikasi**

Run: `bun run check:theme && bunx tsc --noEmit`
Expected: `No literal palette colors found.` dan tanpa error TypeScript.

Run: `bun run test:e2e -- e2e/navigation.spec.ts e2e/mobile.spec.ts e2e/support-access.spec.ts`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add components/nav app/\(public\)/layout.tsx app/akun/layout.tsx app/org/layout.tsx app/platform/layout.tsx e2e/navigation.spec.ts
git rm components/nav/AreaDropdown.tsx
git commit -m "feat(nav): move workspace switcher into sidebar and keep public links in header"
```

---

### Task 2: Mesh workspace + penyelarasan primitif bersama

**Files:**
- Modify: `app/globals.css`
- Modify: `components/nav/AppShell.tsx`
- Modify: `components/ui/input.tsx`, `components/ui/select.tsx`, `components/ui/textarea.tsx`
- Modify: `components/ui/responsive-table.tsx`
- Modify: `components/ui/page-header.tsx`
- Test: `e2e/navigation.spec.ts` (tambah satu test)

**Interfaces:**
- Consumes: token `--hero-mesh`, `Field` yang sudah menyetel `aria-invalid` pada kontrol.
- Produces: kelas `.workspace-mesh`; `PageHeaderProps.back?: ReactNode`; `data-testid="workspace-mesh"`.

- [ ] **Step 1: Tambah test mesh yang gagal**

Tambahkan di akhir `e2e/navigation.spec.ts`:

```ts
test("mesh workspace hanya tampil di area workspace", async ({ page }) => {
  await login(page, USERS.registrant.username);
  await expect(page.getByTestId("workspace-mesh")).toBeVisible();
  await page.goto("/");
  await expect(page.getByTestId("workspace-mesh")).toHaveCount(0);
});
```

Run: `bun run test:e2e -- e2e/navigation.spec.ts -g "mesh workspace"`
Expected: FAIL (`workspace-mesh` belum ada).

- [ ] **Step 2: Tambah kelas `.workspace-mesh` dan pasang di `AppShell`**

Di `app/globals.css`, tambahkan di dalam `@layer components`:

```css
.workspace-mesh {
  background-image: var(--hero-mesh);
  -webkit-mask-image: linear-gradient(to bottom, black 0%, transparent 100%);
  mask-image: linear-gradient(to bottom, black 0%, transparent 100%);
}
```

Di `AppShell.tsx`, pada `<main>` area workspace:

```tsx
<main className="relative min-w-0">
  <div
    aria-hidden="true"
    className="workspace-mesh pointer-events-none absolute inset-x-0 top-0 h-64"
    data-testid="workspace-mesh"
  />
  <div className="relative">{children}</div>
</main>
```

- [ ] **Step 3: Selaraskan primitif**

- `components/ui/input.tsx`, `select.tsx`, `textarea.tsx`: tambahkan `aria-invalid:border-danger aria-invalid:focus-visible:ring-danger/40` ke `inputClasses`, `selectClasses`, `textareaClasses`.
- `components/ui/responsive-table.tsx`: tambahkan `bg-surface` ke className wrapper desktop (`hidden overflow-hidden rounded-2xl border border-border bg-surface md:block`).
- `EmptyState`, `Alert`, `Badge`, `ActionBar`, `Stepper`, `Skeleton`, dan `Card` sudah memakai token yang sama; tidak diubah.
- `components/ui/page-header.tsx`: tambah `back?: ReactNode` ke `PageHeaderProps`; struktur baru:

```tsx
export function PageHeader({ back, eyebrow, title, description, actions, className }: PageHeaderProps) {
  return (
    <header className={["space-y-2", className].filter(Boolean).join(" ")}>
      {back ? <div className="text-sm">{back}</div> : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          {eyebrow ? (
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-primary-text">{eyebrow}</p>
          ) : null}
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{title}</h1>
          {description ? <p className="max-w-2xl text-sm text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}
```

- [ ] **Step 4: Verifikasi**

Run: `bun run check:theme && bun test tests/unit/theme-colors.test.ts tests/unit/theme-contrast.test.ts`
Expected: PASS.

Run: `bun run test:e2e -- e2e/navigation.spec.ts e2e/theme-forms.spec.ts e2e/theme-layout.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/globals.css components/nav/AppShell.tsx components/ui e2e/navigation.spec.ts
git commit -m "feat(ui): add workspace mesh and align shared UI primitives"
```

---

### Task 3: Dashboard platform & organizer memakai primitif ringkasan

**Files:**
- Modify: `app/platform/page.tsx`
- Modify: `app/org/page.tsx`

**Interfaces:**
- Consumes: `StatTile`, `GlassPanel` dari `@/components/ui` (sudah ada).
- Produces: tidak ada export baru.

- [ ] **Step 1: Ganti kartu angka platform dengan `StatTile`**

Di `app/platform/page.tsx`, hapus import `Card`, tambah `StatTile`; ganti blok grid empat `Card` menjadi:

```tsx
<div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
  <StatTile label="Menunggu" tone="warning" value={summary.organizerCounts.pending} />
  <StatTile label="Disetujui" tone="success" value={summary.organizerCounts.approved} />
  <StatTile label="Ditangguhkan" tone="danger" value={summary.organizerCounts.suspended} />
  <StatTile label="Event aktif" tone="primary" value={summary.activeEvents} />
</div>
```

- [ ] **Step 2: Bungkus aksi cepat organizer dengan `GlassPanel`**

Di `app/org/page.tsx`, tambah import `GlassPanel`; ganti `<div className="grid gap-4 sm:grid-cols-2">` pembungkus dua `Link` menjadi:

```tsx
<GlassPanel padding="md">
  <div className="grid gap-4 sm:grid-cols-2">
    <Link
      className="group rounded-2xl border border-border bg-surface p-5 transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md motion-reduce:transform-none"
      href="/org/event"
    >
      ...
    </Link>
    <Link
      className="group rounded-2xl border border-border bg-surface p-5 transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md motion-reduce:transform-none"
      href="/akun"
    >
      ...
    </Link>
  </div>
</GlassPanel>
```

Isi teks/`<p>` kedua link tidak berubah. Tidak ada `GlassPanel` lain di halaman ini (total 1 permukaan glass).

- [ ] **Step 3: Verifikasi**

Run: `bun run check:theme && bunx tsc --noEmit`
Expected: PASS.

Run: `bun run test:e2e -- e2e/navigation.spec.ts e2e/dashboard.spec.ts e2e/support-access.spec.ts`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add app/platform/page.tsx app/org/page.tsx
git commit -m "feat(ui): unify workspace dashboards with StatTile and GlassPanel"
```

---

### Task 4: Halaman daftar memakai `PageHeader`

**Files:**
- Modify: `app/(public)/event/[slug]/daftar/page.tsx`
- Test: e2e `single-entry`, `edit-registration`, `registrant` (tidak diubah)

**Interfaces:**
- Consumes: `PageHeader` dengan prop `back` dari Task 2.
- Produces: tidak ada export baru.

- [ ] **Step 1: Ganti header wizard di halaman daftar**

Di `app/(public)/event/[slug]/daftar/page.tsx`, tambah `PageHeader` ke import `@/components/ui`. Ganti blok `<div className="space-y-2">...</div>` (Link kembali + h1 + p + Alert draft) menjadi:

```tsx
<PageHeader
  back={
    <Link
      className="text-sm text-primary-text underline-offset-4 hover:underline"
      href={`/event/${event.slug}`}
    >
      ← Kembali ke event
    </Link>
  }
  description="Pilih atlet dan kategori, lalu ajukan pendaftaran."
  title={`Daftar: ${event.name}`}
/>
{first(query.draft) ? (
  <Alert tone="success">
    Draft berhasil disimpan. Anda dapat melanjutkan dari halaman
    pendaftaran akun.
  </Alert>
) : null}
```

- [ ] **Step 2: Ganti header status "Pendaftaran ditutup"**

Ganti blok `if (event.status !== "published")` menjadi:

```tsx
if (event.status !== "published") {
  return (
    <PageContainer className="space-y-4 py-16" size="narrow">
      <PageHeader
        description="Event ini tidak sedang membuka pendaftaran."
        title="Pendaftaran ditutup"
      />
      <Link className={buttonClasses()} href={`/event/${event.slug}`}>
        Kembali ke event
      </Link>
    </PageContainer>
  );
}
```

`components/registration/Wizard.tsx` tidak diubah (Stepper, section solid, dan ActionBar sticky sudah sesuai).

- [ ] **Step 3: Verifikasi**

Run: `bun run check:theme && bunx tsc --noEmit`
Expected: PASS.

Run: `bun run test:e2e -- e2e/single-entry.spec.ts e2e/edit-registration.spec.ts e2e/registrant.spec.ts`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add "app/(public)/event/[slug]/daftar/page.tsx"
git commit -m "feat(ui): use PageHeader on registration wizard page"
```

---

### Task 5: Sweep `PageHeader` — halaman akun

**Files:**
- Modify: `app/akun/atlet/[id]/page.tsx`
- Modify: `app/akun/atlet/baru/page.tsx`
- Modify: `app/akun/pendaftaran/[id]/edit/page.tsx`
- Modify: `app/akun/pendaftaran/[id]/dokumen/page.tsx`
- Modify: `app/akun/pendaftaran/[id]/page.tsx`
- Modify: `app/akun/tagihan/[id]/page.tsx`

**Interfaces:**
- Consumes: `PageHeader` (`back`, `title`, `description`, `actions`) dari Task 2.
- Produces: tidak ada export baru.

- [ ] **Step 1: Seragamkan enam header halaman akun**

Ganti blok header bespoke (Link kembali + `<h1>` + paragraf) di tiap file dengan `PageHeader` berikut (tambah `PageHeader` ke import `@/components/ui`; tautan kembali dipertahankan persis teks dan href-nya di slot `back`):

| File | `back` | `title` | `description` | `actions` |
|---|---|---|---|---|
| `app/akun/atlet/[id]/page.tsx` | `← Kembali ke daftar atlet` → `/akun/atlet` | `{athlete.nama}` | — | — |
| `app/akun/atlet/baru/page.tsx` | `← Kembali ke daftar atlet` → `/akun/atlet` | `"Tambah atlet"` | — | — |
| `app/akun/pendaftaran/[id]/edit/page.tsx` | `← Kembali ke pengajuan` → `/akun/pendaftaran/${id}` | `"Edit pengajuan"` | `{detail.event.name}` | — |
| `app/akun/pendaftaran/[id]/dokumen/page.tsx` | `← Kembali ke pengajuan` → `/akun/pendaftaran/${id}` | `"Data & dokumen atlet"` | tiga baris lama dibungkus `<span className="block">`: nama event, `Tanggal event: {formatTanggalID(eventDate, "Belum ditentukan")}`, catatan "Halaman ini hanya melengkapi data identitas dan surat persetujuan. Kategori, kuota, invoice, dan status verifikasi tidak berubah." | — |
| `app/akun/pendaftaran/[id]/page.tsx` | `← Kembali ke pendaftaran saya` → `/akun/pendaftaran` | `{detail.event.name}` | fragmen baris lama dibungkus `<span className="block">`: status pengajuan + invoice, opsional `Nama tim: ...`, opsional `Kontingen: ... · Pelatih: ... · No. pelatih: ...` | tautan aksi lama dipindah ke slot ini dengan teks, kondisi, href, dan class sama: `Lihat surat rekomendasi`, `Edit entri`, `Data & dokumen atlet` |
| `app/akun/tagihan/[id]/page.tsx` | `← Kembali ke akun` → `/akun` | `<span className="break-all">Tagihan {invoice.number}</span>` | `{event.name}` | — |

Styling tautan `back`: `className="text-sm text-primary-text underline-offset-4 hover:underline"`. Jangan mengubah kondisi tampil tautan aksi, `data-testid`, atau teks lain.

- [ ] **Step 2: Verifikasi**

Run: `bun run check:theme && bunx tsc --noEmit`
Expected: PASS.

Run: `bun run test:e2e -- e2e/dashboard.spec.ts e2e/athlete-documents.spec.ts e2e/edit-registration.spec.ts e2e/registrant.spec.ts e2e/recommendation-letter.spec.ts`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add app/akun
git commit -m "feat(ui): standardize account page headers with PageHeader"
```

---

### Task 6: Sweep `PageHeader` — halaman event organizer & detail platform

**Files:**
- Modify: `app/org/event/[id]/audit/page.tsx`
- Modify: `app/org/event/[id]/ekspor/page.tsx`
- Modify: `app/org/event/[id]/kategori/page.tsx`
- Modify: `app/org/event/[id]/verifikasi/page.tsx`
- Modify: `app/org/event/[id]/verifikasi/[submissionId]/page.tsx`
- Modify: `app/org/event/[id]/page.tsx`
- Modify: `app/org/event/baru/page.tsx`
- Modify: `app/platform/penyelenggara/[id]/page.tsx`

**Interfaces:**
- Consumes: `PageHeader` (`back`, `title`, `description`, `actions`) dari Task 2.
- Produces: tidak ada export baru.

- [ ] **Step 1: Seragamkan delapan header halaman organizer/platform**

Ganti blok header bespoke dengan `PageHeader` (tambah `PageHeader` ke import `@/components/ui`; tautan kembali tetap di slot `back` dengan class `text-sm text-primary-text underline-offset-4 hover:underline` dan teks/href persis):

| File | `back` | `title` | `description` | `actions` |
|---|---|---|---|---|
| `app/org/event/[id]/audit/page.tsx` | `← Kembali ke event` → `/org/event/${id}` | `"Audit event"` | `{event.name}` | — |
| `app/org/event/[id]/ekspor/page.tsx` | `← Kembali ke event` → `/org/event/${id}` | `"Ekspor paket"` | `{event.name}` | — |
| `app/org/event/[id]/kategori/page.tsx` | `← Kembali ke event` → `/org/event/${id}` | `"Kategori & biaya"` | `{event.name}` | — |
| `app/org/event/[id]/verifikasi/page.tsx` | `← Kembali ke event` → `/org/event/${id}` | `"Verifikasi pendaftaran"` | `{event.name}` | — |
| `app/org/event/[id]/verifikasi/[submissionId]/page.tsx` | `← Kembali ke antrean` → `/org/event/${id}/verifikasi` | `"Detail pengajuan"` | fragmen `<span className="block">`: `{detail.event.name}` + opsional `Nama tim: ...` | — |
| `app/org/event/[id]/page.tsx` | `← Kembali ke daftar event` → `/org/event` | `<span className="flex flex-wrap items-center gap-3">{event.name}<Badge tone={STATUS_TONE[event.status] ?? "neutral"}>{STATUS_LABEL[event.status] ?? event.status}</Badge></span>` | `<span className="break-all font-mono text-xs text-muted">{event.slug}</span>` | — |
| `app/org/event/baru/page.tsx` | `← Kembali ke daftar event` → `/org/event` | `"Buat event"` | `"Event dibuat sebagai draft. Publikasikan setelah kategori dan biaya lengkap."` | — |
| `app/platform/penyelenggara/[id]/page.tsx` | `← Kembali ke daftar` → `/platform/penyelenggara` | `{organizer.name}` | `<span className="break-all font-mono text-xs text-muted">{organizer.slug}</span>` | `<Badge tone={STATUS_TONE[organizer.status] ?? "neutral"}>{STATUS_LABEL[organizer.status] ?? organizer.status}</Badge>` |

Panel status pending/suspended di `app/org/page.tsx` tidak diubah (bukan header halaman). Jangan mengubah kondisi, teks, atau testid lain.

- [ ] **Step 2: Verifikasi**

Run: `bun run check:theme && bunx tsc --noEmit`
Expected: PASS.

Run: `bun run test:e2e -- e2e/events.spec.ts e2e/verification-queue.spec.ts e2e/audit.spec.ts e2e/export.spec.ts e2e/event-config-bulk.spec.ts e2e/full-flow.spec.ts e2e/support-access.spec.ts`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add app/org app/platform
git commit -m "feat(ui): standardize organizer and platform page headers"
```

---

### Task 7: Verifikasi menyeluruh dan QA visual

**Files:**
- No new files; perbaiki regresi di file yang sudah tersentuh.

- [ ] **Step 1: Audit warna, tipe, unit test, build**

Run: `bun run check:theme && bunx tsc --noEmit && bun test && bun run build`
Expected: `No literal palette colors found.`; tanpa error TypeScript; semua unit test PASS; build sukses tanpa warning baru.

- [ ] **Step 2: E2E terpilih lalu penuh**

Run: `bun run test:e2e -- e2e/navigation.spec.ts e2e/mobile.spec.ts e2e/support-access.spec.ts e2e/dashboard.spec.ts e2e/theme.spec.ts e2e/theme-forms.spec.ts e2e/theme-layout.spec.ts e2e/theme-screenshots.spec.ts e2e/public.spec.ts e2e/showcase.spec.ts e2e/single-entry.spec.ts e2e/edit-registration.spec.ts e2e/registrant.spec.ts e2e/events.spec.ts e2e/verification-queue.spec.ts e2e/full-flow.spec.ts e2e/athlete-documents.spec.ts e2e/recommendation-letter.spec.ts e2e/audit.spec.ts e2e/export.spec.ts e2e/event-config-bulk.spec.ts`
Expected: PASS.

Run: `bun run test:e2e`
Expected: PASS (retry sekali bila dev server stall).

- [ ] **Step 3: QA manual Light/Dark dan responsif**

Periksa rute `/`, `/event`, `/masuk`, `/akun`, `/akun/atlet`, `/akun/pendaftaran`, `/akun/tagihan/<id>`, `/org`, `/org/event`, `/org/event/<id>`, `/org/event/<id>/kategori`, `/org/event/<id>/verifikasi`, `/org/event/<id>/audit`, `/org/event/<id>/ekspor`, `/platform`, `/platform/penyelenggara`, `/platform/penyelenggara/<id>`, `/event/<slug>/daftar` pada lebar 390, 768, 1024, 1280, 1440 di mode terang dan gelap:
- Header: Beranda/Event tampil di semua area; `Dashboard` hanya untuk user login di area publik; logout berfungsi.
- Sidebar workspace: switcher hanya berisi ruang kerja; Escape/klik luar menutup panel; fokus kembali ke tombol; label + nama + badge terbaca; satu ruang kerja tanpa dropdown.
- Drawer mobile: grup Jelajahi, Ruang kerja (daftar langsung), identitas + badge, seksi area; tidak ada scroll horizontal; fokus/Escape benar.
- Mesh halus di atas konten workspace, tidak bocor ke halaman publik, tidak mengganggu kontras; jumlah permukaan glass ≤2 per viewport.
- Form invalid memakai border/ring danger; tabel solid konsisten; `PageHeader` dengan `back` rapi di mobile.
- Toggle tema bertahan setelah reload, tanpa flash; `prefers-reduced-motion` dihormati.

- [ ] **Step 4: Perbaiki temuan dan commit**

Perbaiki regresi di file terkait, ulangi Step 1–3 sampai bersih, lalu:

```bash
git add app components e2e tests docs
git commit -m "fix(ui): resolve aurora workspace QA findings"
```
