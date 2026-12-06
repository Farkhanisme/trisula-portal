# Portal Mobile-Friendly (Semua Peran) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Semua peran bisa memakai portal di layar 320–414px tanpa scroll horizontal halaman, teks terpotong, atau zoom paksa, tanpa mengubah tampilan desktop.

**Architecture:** Bangun primitif responsif di design system yang ada (`PageContainer`, `MobileNav`, `ResponsiveTable`, `ActionBar`, kontrol form ramah sentuh), lalu migrasikan halaman publik, akun, organizer, dan platform secara bertahap. Desktop (≥1024px) dipertahankan; di bawah `md` tabel menjadi daftar kartu dan navigasi menjadi panel menu.

**Tech Stack:** Next.js 15 (App Router), React 19, Tailwind CSS v4, Bun, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-mobile-friendly-portal-design.md`

## Global Constraints

- Breakpoint acuan: base < 640px, `sm` 640px, `md` 768px, `lg` 1024px.
- Input/select/textarea minimal 16px di bawah `sm`; minimal 44px di bawah `sm`.
- Target sentuh kontrol interaktif minimal 44px.
- Tidak ada scroll horizontal di level halaman; hanya di dalam pembungkus tabel audit (`overflow-x-auto`).
- Tampilan desktop ≥1024px tidak boleh berubah.
- Tanpa dependency runtime baru.
- Ikuti pola Tailwind v4 dan struktur file yang ada.
- Harus lulus: `bun test`, `bunx tsc --noEmit`, `bunx playwright test`, `bun run check:theme`.
- Jangan menjalankan `bun run db:migrate` tanpa sadar: `.env.local` menunjuk Turso remote.
- `e2e/theme-layout.spec.ts` dan `e2e/theme.spec.ts` yang lama harus tetap lulus.

## Review Focus

1. **Lebar 320px / landscape 640×360** — tidak ada overflow halaman dan tidak ada identifier terpotong. Diuji di `e2e/mobile.spec.ts` (Task 1, 4, 7, 10, 12).
2. **Identifier panjang tanpa spasi** (`INV/<slug>/<seq>`, NIK, username, slug) — membungkus, bukan terpotong. Diuji di `e2e/mobile.spec.ts` (Task 7).
3. **iOS auto-zoom saat fokus input** — input ≥16px di bawah 640. Diuji di `e2e/mobile.spec.ts` (Task 1).
4. **Navigasi mobile lewat keyboard/AT** — toggle bisa dibuka, Escape menutup, fokus terlihat. Diuji di `e2e/mobile.spec.ts` (Task 2).
5. **Regresi desktop ≥1024px** — nav dan tabel tetap seperti semula. Diuji di `e2e/mobile.spec.ts` (Task 2, 3, 6).

---

## File Structure

Baru:
- `components/ui/container.tsx` — `PageContainer`.
- `components/ui/responsive-table.tsx` — tabel desktop + daftar kartu mobile.
- `components/ui/action-bar.tsx` — bar aksi sticky bawah.
- `components/nav/MobileNav.tsx` — panel menu mobile.
- `e2e/mobile-fixtures.ts` — seed semua peran, helper `login`, `noHorizontalScroll`.
- `e2e/mobile.spec.ts` — test mobile semua peran.

Dimodifikasi:
- `app/layout.tsx`, `app/globals.css` — viewport, dvh, text-size-adjust.
- `components/ui/button.tsx`, `input.tsx`, `select.tsx`, `textarea.tsx`, `page-header.tsx`, `index.ts`.
- `components/nav/AppNav.tsx`.
- `components/registration/Wizard.tsx`.
- `app/(public)/page.tsx`, `app/(public)/event/page.tsx`, `app/(public)/event/[slug]/page.tsx`, `app/(public)/cara-daftar/page.tsx`.
- `app/(auth)/layout.tsx`, `app/(auth)/masuk/page.tsx`, `app/(auth)/daftar/page.tsx`, `app/(auth)/daftar-penyelenggara/page.tsx`.
- `app/akun/page.tsx`, `app/akun/atlet/page.tsx`, `app/akun/atlet/baru/page.tsx`, `app/akun/atlet/[id]/page.tsx`, `app/akun/pendaftaran/page.tsx`, `app/akun/pendaftaran/[id]/page.tsx`, `app/akun/pendaftaran/[id]/edit/page.tsx`, `app/akun/tagihan/[id]/page.tsx`, `app/akun/password/page.tsx`.
- `app/org/page.tsx`, `app/org/event/page.tsx`, `app/org/event/baru/page.tsx`, `app/org/event/[id]/page.tsx`, `app/org/event/[id]/kategori/page.tsx`, `app/org/event/[id]/verifikasi/page.tsx`, `app/org/event/[id]/verifikasi/[submissionId]/page.tsx`, `app/org/event/[id]/ekspor/page.tsx`, `app/org/event/[id]/audit/page.tsx`, `app/org/staf/page.tsx`, `app/org/profil/page.tsx`.
- `app/platform/page.tsx`, `app/platform/penyelenggara/page.tsx`, `app/platform/penyelenggara/[id]/page.tsx`, `app/platform/audit/page.tsx`.

---

### Task 1: Fondasi kontrol, container, dan viewport

**Files:**
- Create: `components/ui/container.tsx`
- Modify: `components/ui/button.tsx:13-16`, `components/ui/input.tsx:3-4`, `components/ui/select.tsx:3-4`, `components/ui/textarea.tsx:3-4`, `components/ui/index.ts`
- Modify: `app/layout.tsx:1-37`, `app/globals.css:93-108`
- Create: `e2e/mobile-fixtures.ts`
- Create: `e2e/mobile.spec.ts`

**Interfaces:**
- Consumes: —
- Produces:
  - `PageContainer({ size?: "narrow" | "default" | "wide" | "xwide"; className?: string; children: ReactNode })` merender `<main>` dengan `mx-auto w-full space-y-6 px-4 py-8 sm:px-6 sm:py-12` dan max-width sesuai varian.
  - `inputClasses`, `selectClasses`, `textareaClasses` dengan `text-base sm:text-sm` dan `min-h-11 sm:min-h-10`.
  - `buttonClasses` ukuran `sm` minimal 44px di mobile, `md` minimal 44px.
  - `e2e/mobile-fixtures.ts` mengekspor `noHorizontalScroll(page, path)`, `login(page, username)`, `seedMobileFixtures()`, serta konstanta `MF_PASSWORD`, `MF_USERS`, `MF_EVENT_SLUG`.

- [ ] **Step 1: Buat fixture bersama dan test yang gagal**

Buat `e2e/mobile-fixtures.ts` dengan seed semua peran, meniru pola `e2e/full-flow.spec.ts:27-88` memakai id berawalan `mf-`:

```ts
export const MF_PASSWORD = "mobile123";
export const MF_USERS = { admin: "mf.admin", owner: "mf.owner", reg: "mf.reg" };
export const MF_EVENT_SLUG = "mf-event";

export async function seedMobileFixtures(): Promise<void> {
  // users mf-admin/mf-owner/mf-reg (must_change_password 0)
  // organizer mf-org (slug mf-organizer, status approved) + membership owner
  // athlete profile mf-ath (NIK 3434343434343434)
  // event mf-event (slug mf-event, published, fee 100000, seni_mode single)
  // age category mf-age; tanding class mf-class; seni category mf-seni (team_size 1)
}
```

Kolom SQL mengikuti `lib/db/schema.ts:114-228`. Bersihkan id `mf-*` di awal seed (pola `e2e/full-flow.spec.ts:30-53`) agar bisa dijalankan berulang. `login(page, username)` meniru `e2e/full-flow.spec.ts:90-96`.

Lalu buat `e2e/mobile.spec.ts` berisi helper import dan dua test pertama:

```ts
import { expect, test } from "@playwright/test";
import { noHorizontalScroll } from "./mobile-fixtures";

test.describe("kontrol form ramah sentuh", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("input dan tombol memenuhi ukuran minimum", async ({ page }) => {
    await page.goto("/masuk");
    const input = page.locator('input[name="username"]');
    const font = await input.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(font).toBeGreaterThanOrEqual(16);

    const button = page.getByRole("button", { name: "Masuk" });
    const box = await button.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  });
});

test.describe("publik tanpa scroll horizontal", () => {
  for (const width of [320, 390]) {
    test(`lebar ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      for (const path of ["/", "/event", "/cara-daftar", "/masuk", "/daftar", "/daftar-penyelenggara"]) {
        await noHorizontalScroll(page, path);
      }
    });
  }
});
```

`noHorizontalScroll` diletakkan di fixture, bukan di spec.

- [ ] **Step 2: Jalankan test dan pastikan gagal**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "kontrol form"`
Expected: FAIL — font input 14 dan tinggi tombol < 44.

- [ ] **Step 3: Implementasi `PageContainer`**

`components/ui/container.tsx`:

```tsx
import type { ReactNode } from "react";

export type ContainerSize = "narrow" | "default" | "wide" | "xwide";

const SIZES: Record<ContainerSize, string> = {
  narrow: "max-w-2xl",
  default: "max-w-3xl",
  wide: "max-w-4xl",
  xwide: "max-w-5xl",
};

export type PageContainerProps = {
  size?: ContainerSize;
  className?: string;
  children: ReactNode;
};

export function PageContainer({ size = "default", className, children }: PageContainerProps) {
  return (
    <main
      className={["mx-auto w-full space-y-6 px-4 py-8 sm:px-6 sm:py-12", SIZES[size], className]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </main>
  );
}
```

- [ ] **Step 4: Naikkan ukuran kontrol**

`button.tsx` — ganti `SIZES`:

```ts
const SIZES: Record<ButtonSize, string> = {
  sm: "min-h-11 px-3 text-sm sm:min-h-9",
  md: "min-h-11 px-4 text-sm",
};
```

`input.tsx`, `select.tsx`, `textarea.tsx` — jadikan `text-base sm:text-sm` dan `min-h-11 sm:min-h-10` (textarea tetap tambah `min-h-[96px]`).

- [ ] **Step 5: Tambah viewport, dvh, dan text-size-adjust**

`app/layout.tsx` — impor `Viewport` dan tambah:

```tsx
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f8fa" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1020" },
  ],
};
```

`app/globals.css` di dalam `@layer base`:

```css
html { -webkit-text-size-adjust: 100%; }
body { min-height: 100dvh; }
```

Ekspor `PageContainer` dari `components/ui/index.ts`.

- [ ] **Step 6: Jalankan test dan verifikasi lulus**

Run: `bunx playwright test e2e/mobile.spec.ts`
Expected: PASS. Lalu `bunx tsc --noEmit` PASS.

- [ ] **Step 7: Commit**

```bash
git add components/ui/container.tsx components/ui/button.tsx components/ui/input.tsx components/ui/select.tsx components/ui/textarea.tsx components/ui/index.ts app/layout.tsx app/globals.css e2e/mobile-fixtures.ts e2e/mobile.spec.ts
git commit -m "feat(ui): fondasi mobile, page container, dan kontrol ramah sentuh"
```

---

### Task 2: Navigasi mobile

**Files:**
- Create: `components/nav/MobileNav.tsx`
- Modify: `components/nav/AppNav.tsx:22-84`
- Modify: `e2e/mobile.spec.ts`

**Interfaces:**
- Consumes: `NavLink`, `NavUser` dari `components/nav/AppNav`, `logoutAction`, `ThemeToggle`, `buttonClasses`.
- Produces: `MobileNav({ links, user })` yang merender tombol `data-testid="mobile-nav-toggle"` dan panel `data-testid="mobile-nav-panel"` dengan `aria-expanded`/`aria-controls`;panel tertutup saat Escape atau link diklik.

- [ ] **Step 1: Tulis test navigasi yang gagal**

Tambahkan ke `e2e/mobile.spec.ts`:

```ts
test.describe("navigasi mobile", () => {
  test("menu terbuka dan tertutup di 390px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/event");
    const toggle = page.getByTestId("mobile-nav-toggle");
    await expect(toggle).toBeVisible();
    await toggle.click();
    await expect(page.getByTestId("mobile-nav-panel")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("mobile-nav-panel")).toBeHidden();
  });

  test("nav desktop tetap di 1024px", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 844 });
    await page.goto("/event");
    await expect(page.getByTestId("mobile-nav-toggle")).toBeHidden();
    await expect(page.getByRole("link", { name: "Beranda" })).toBeVisible();
  });
});
```

- [ ] **Step 2: Jalankan test dan pastikan gagal**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "navigasi mobile"`
Expected: FAIL — `mobile-nav-toggle` tidak ada.

- [ ] **Step 3: Implementasi `MobileNav`**

`components/nav/MobileNav.tsx` (`"use client"`). State `open`; tombol toggle `md:hidden`; panel `md:hidden` berisi daftar `links`, blok `user` (nama + role), form `logoutAction`, dan `ThemeToggle`. Tambahkan `useEffect` untuk menutup saat `Escape`. Panel diberi `aria-controls`-id dan `role="menu"` sesuai pola aksesibilitas yang wajar.

- [ ] **Step 4: Integrasikan ke `AppNav`**

Di `AppNav.tsx`, bungkus nav + blok user dengan `hidden md:flex`, lalu render `<MobileNav links={links} user={user} />` setelah logo. Toggle tema tetap tampil di header desktop dan di panel mobile.

- [ ] **Step 5: Jalankan test dan verifikasi lulus**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "navigasi mobile"`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add components/nav/MobileNav.tsx components/nav/AppNav.tsx e2e/mobile.spec.ts
git commit -m "feat(nav): panel navigasi mobile"
```

---

### Task 3: `ResponsiveTable` + tabel kuota publik

**Files:**
- Create: `components/ui/responsive-table.tsx`
- Modify: `components/ui/index.ts`
- Modify: `app/(public)/event/[slug]/page.tsx:58-96`
- Modify: `e2e/mobile.spec.ts`

**Interfaces:**
- Consumes: —
- Produces:
  - `ResponsiveTableColumn = { key: string; header: ReactNode; className?: string; mobileLabel?: ReactNode; hideOnMobile?: boolean }`
  - `ResponsiveTableRow = { key: string; cells: Record<string, ReactNode>; mobileTitle?: ReactNode; actions?: ReactNode }`
  - `ResponsiveTable({ columns, rows, minWidth?, empty?, ariaLabel? })` merender wrapper desktop `data-testid="responsive-table-desktop"` (`hidden md:block`) dan `<ul data-testid="responsive-table-mobile">` (`md:hidden`).

- [ ] **Step 1: Tulis test tabel yang gagal**

`mf-event` sudah di-seed oleh `seedMobileFixtures()` (Task 1). Tambahkan ke `e2e/mobile.spec.ts`, dengan `test.beforeAll(seedMobileFixtures)` bila belum ada:

```ts
test.describe("tabel responsif", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("kuota event tampil sebagai kartu di mobile", async ({ page }) => {
    await page.goto("/event/mf-event");
    await expect(page.getByTestId("responsive-table-mobile").first()).toBeVisible();
    await expect(page.getByTestId("responsive-table-desktop").first()).toBeHidden();
  });
});
```

- [ ] **Step 2: Jalankan test dan pastikan gagal**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "tabel responsif"`
Expected: FAIL — testid tidak ada.

- [ ] **Step 3: Implementasi `ResponsiveTable`**

`components/ui/responsive-table.tsx` — komponen server tanpa hook. Desktop: `<div data-testid="responsive-table-desktop" className="hidden overflow-hidden rounded-2xl border border-border md:block"><div className="overflow-x-auto"><table aria-label={ariaLabel} className={"w-full text-left text-sm " + minWidth}>…`. Mobile: `<ul data-testid="responsive-table-mobile" className="space-y-3 md:hidden">`; setiap kartu menampilkan `mobileTitle`, lalu `<dl>` label/nilai dari kolom yang tidak `hideOnMobile` (`mobileLabel ?? header`), lalu `actions` di bawah `border-t`.

- [ ] **Step 4: Pakai di kuota event publik**

Di `app/(public)/event/[slug]/page.tsx`, ganti isi `QuotaTable` memakai `ResponsiveTable` dengan kolom `ageCategory`, `name`, `jenkel`, `remaining`; `mobileTitle` = nama kategori; kolom `ageCategory` diberi `mobileLabel="Kategori usia"`.

- [ ] **Step 5: Jalankan test dan verifikasi lulus**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "tabel responsif"`
Expected: PASS. Tambahkan juga pemeriksaan desktop di 1024px: `responsive-table-desktop` terlihat.

- [ ] **Step 6: Commit**

```bash
git add components/ui/responsive-table.tsx components/ui/index.ts "app/(public)/event/[slug]/page.tsx" e2e/mobile.spec.ts
git commit -m "feat(ui): komponen tabel responsif dan kartu kuota publik"
```

---

### Task 4: Halaman publik dan auth

**Files:**
- Modify: `app/(public)/page.tsx:19`, `app/(public)/event/page.tsx:19-82`, `app/(public)/cara-daftar/page.tsx:36-46`
- Modify: `app/(auth)/layout.tsx:6-20`, `app/(auth)/masuk/page.tsx`, `app/(auth)/daftar/page.tsx`, `app/(auth)/daftar-penyelenggara/page.tsx`
- Modify: `e2e/mobile.spec.ts`

**Interfaces:**
- Consumes: `PageContainer`.
- Produces: halaman publik/auth memakai padding dan heading responsif.

- [ ] **Step 1: Tambah test yang gagal**

Tambahkan ke `e2e/mobile.spec.ts` (menggantikan `describe` publik Task 1 bila perlu):

```ts
test.describe("halaman publik", () => {
  for (const width of [320, 360, 390, 414]) {
    test(`tanpa overflow di ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      for (const path of ["/", "/event", "/cara-daftar"]) {
        await noHorizontalScroll(page, path);
      }
    });
  }

  test.use({ viewport: { width: 390, height: 844 } });
  test("poster di kartu event tidak memenuhi layar", async ({ page }) => {
    await page.goto("/event");
    const poster = page.locator("img[alt='Poster event']").first();
    if (await poster.count()) {
      const box = await poster.boundingBox();
      expect(box?.height ?? 0).toBeLessThanOrEqual(240);
    }
  });
});
```

- [ ] **Step 2: Jalankan test dan pastikan gagal**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "halaman publik"`
Expected: test poster FAIL bila tinggi > 240px.

- [ ] **Step 3: Sesuaikan halaman publik**

- `app/(public)/page.tsx`: `PageContainer size="wide"`; `h1` menjadi `text-3xl sm:text-5xl`.
- `app/(public)/event/page.tsx`: `PageContainer size="xwide"`; `h1 text-3xl sm:text-4xl`; poster `max-h-56 w-full object-cover sm:max-h-none sm:aspect-[3/4]`.
- `app/(public)/cara-daftar/page.tsx`: `PageContainer`; `h1 text-3xl sm:text-4xl`.

- [ ] **Step 4: Sesuaikan halaman auth**

`app/(auth)/layout.tsx`: `px-4 py-10 sm:px-6 sm:py-16`; kartu `p-5 sm:p-6`. Heading halaman masuk/daftar/daftar-penyelenggara menjadi `text-lg sm:text-xl` bila perlu dan form tetap `space-y-4`.

- [ ] **Step 5: Jalankan test dan verifikasi lulus**

Run: `bunx playwright test e2e/mobile.spec.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add "app/(public)/page.tsx" "app/(public)/event/page.tsx" "app/(public)/cara-daftar/page.tsx" "app/(auth)/layout.tsx" "app/(auth)/masuk/page.tsx" "app/(auth)/daftar/page.tsx" "app/(auth)/daftar-penyelenggara/page.tsx" e2e/mobile.spec.ts
git commit -m "feat(public): halaman publik dan auth ramah mobile"
```

---

### Task 5: Wizard pendaftaran + `ActionBar`

**Files:**
- Create: `components/ui/action-bar.tsx`
- Modify: `components/ui/index.ts`
- Modify: `components/registration/Wizard.tsx:260-677`
- Modify: `e2e/mobile.spec.ts`

**Interfaces:**
- Consumes: `ResponsiveTable` tidak dipakai di sini.
- Produces: `ActionBar({ children, className })` — pembungkus `sticky bottom-3 z-30` dengan `pb-[calc(0.75rem+env(safe-area-inset-bottom))]`, `md:static md:border-0 md:p-0 md:shadow-none`.

- [ ] **Step 1: Tulis test wizard yang gagal**

Tambahkan `describe` yang login sebagai `mf.reg`, buka `/event/mf-event/daftar`, pilih atlet, lanjut ke langkah 2, lalu:

```ts
const bar = page.getByTestId("action-bar");
await expect(bar).toBeVisible();
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
const box = await bar.boundingBox();
expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(844);
```

Juga assert checkbox atlet memiliki `boundingBox().height >= 20`.

- [ ] **Step 2: Jalankan test dan pastikan gagal**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "wizard"`
Expected: FAIL — `action-bar` tidak ada.

- [ ] **Step 3: Implementasi `ActionBar`**

`components/ui/action-bar.tsx`:

```tsx
export type ActionBarProps = { children: ReactNode; className?: string };

export function ActionBar({ children, className }: ActionBarProps) {
  return (
    <div
      data-testid="action-bar"
      className={[
        "sticky bottom-3 z-30 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface/95 p-3 shadow-lg backdrop-blur",
        "pb-[calc(0.75rem+env(safe-area-inset-bottom))]",
        "md:static md:border-0 md:bg-transparent md:p-0 md:pb-0 md:shadow-none md:backdrop-blur-none",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </div>
  );
}
```

- [ ] **Step 4: Pakai `ActionBar` di ketiga langkah Wizard**

- Langkah 1: bungkus tombol “Lanjut pilih kategori” dengan `ActionBar`.
- Langkah 2: bawa tombol “Kembali”/“Lanjut tinjau” ke dalam `ActionBar`.
- Langkah 3: bawa tombol simpan/ajukan ke dalam `ActionBar`, tampilkan total biaya `Rp …` di sisi kiri.
- Perbesar checkbox: tambah `className="h-5 w-5 shrink-0"` pada semua `<input type="checkbox">`; file input diberi `w-full`; input “No. pelatih” diberi `inputMode="tel"` dan `autoComplete="tel"`.

- [ ] **Step 5: Jalankan test dan verifikasi lulus**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "wizard"` dan `bunx playwright test e2e/full-flow.spec.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add components/ui/action-bar.tsx components/ui/index.ts components/registration/Wizard.tsx e2e/mobile.spec.ts
git commit -m "feat(wizard): action bar sticky dan kontrol sentuh yang lebih besar"
```

---

### Task 6: Daftar akun (atlet, pendaftaran) memakai `ResponsiveTable`

**Files:**
- Modify: `app/akun/page.tsx:46`, `app/akun/atlet/page.tsx:71-131`, `app/akun/pendaftaran/page.tsx:47-102`
- Modify: `app/akun/password/page.tsx:27` (container)
- Modify: `e2e/mobile.spec.ts`

**Interfaces:**
- Consumes: `PageContainer`, `ResponsiveTable`.
- Produces: halaman daftar akun menampilkan kartu di < `md`, tabel di ≥ `md`.

- [ ] **Step 1: Tulis test yang gagal**

Sebagai `mf.reg` di 390px, buka `/akun/atlet` dan `/akun/pendaftaran`; assert `responsive-table-mobile` terlihat dan `responsive-table-desktop` tersembunyi. Di 1024px kebalikannya.

- [ ] **Step 2: Jalankan test dan pastikan gagal**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "daftar akun"`
Expected: FAIL.

- [ ] **Step 3: Migrasikan tabel**

- `app/akun/atlet/page.tsx`: `ResponsiveTable` kolom `nama` (title + sekolah), `nik` (mono, `break-all`), `jenkel`, `aksi` (`mobileLabel` “Aksi”; `actions` = Edit + Hapus).
- `app/akun/pendaftaran/page.tsx`: `ResponsiveTable` kolom `event` (title + tim), `status`, `invoice`, `aksi` (link tagihan).
- `app/akun/page.tsx` dan `app/akun/password/page.tsx`: ganti `<main>` menjadi `PageContainer` (`default`/`narrow`).

- [ ] **Step 4: Jalankan test dan verifikasi lulus**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "daftar akun"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/akun/page.tsx app/akun/atlet/page.tsx app/akun/pendaftaran/page.tsx app/akun/password/page.tsx e2e/mobile.spec.ts
git commit -m "feat(akun): daftar atlet dan pendaftaran responsif"
```

---

### Task 7: Detail akun, edit, dan tagihan

**Files:**
- Modify: `app/akun/pendaftaran/[id]/page.tsx:94`, `app/akun/pendaftaran/[id]/edit/page.tsx:121`
- Modify: `app/akun/atlet/baru/page.tsx:26`, `app/akun/atlet/[id]/page.tsx`
- Modify: `app/akun/tagihan/[id]/page.tsx:85`
- Modify: `e2e/mobile.spec.ts`

**Interfaces:**
- Consumes: `PageContainer`.
- Produces: tidak ada lebar tetap (`w-72!`) yang melebihi viewport; invoice membungkus.

- [ ] **Step 1: Tulis test yang gagal**

Di 320px, buka detail pendaftaran yang bisa dibatalkan dan tagihan, assert tidak ada overflow dan input alasan membungkus:

```ts
const reason = page.locator('input[name="reason"]');
const box = await reason.boundingBox();
expect(box?.width ?? 0).toBeLessThanOrEqual(320 - 32);
```

Tambahkan juga assert elemen invoice tidak lebih lebar dari viewport.

- [ ] **Step 2: Jalankan test dan pastikan gagal**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "detail akun"`
Expected: FAIL — `w-72!` melebihi viewport di 320px.

- [ ] **Step 3: Ubah lebar tetap dan penumpukan**

- `[id]/page.tsx`: `PageContainer size="wide"`; ganti `className="w-72!"` menjadi `className="w-full sm:w-72"`; beri `break-all` pada nomor invoice di teks dan heading.
- `[id]/edit/page.tsx`, `atlet/baru/page.tsx`, `atlet/[id]/page.tsx`, `tagihan/[id]/page.tsx`: ganti `<main>` menjadi `PageContainer`; form pembayaran dan file tetap `flex-wrap` dan file input tambah `w-full sm:w-auto`.

- [ ] **Step 4: Jalankan test dan verifikasi lulus**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "detail akun"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "app/akun/pendaftaran/[id]/page.tsx" "app/akun/pendaftaran/[id]/edit/page.tsx" app/akun/atlet/baru/page.tsx "app/akun/atlet/[id]/page.tsx" "app/akun/tagihan/[id]/page.tsx" e2e/mobile.spec.ts
git commit -m "feat(akun): detail, edit, dan tagihan ramah mobile"
```

---

### Task 8: Daftar organizer (event, staf, verifikasi)

**Files:**
- Modify: `app/org/event/page.tsx:100-144`, `app/org/staf/page.tsx:121-162`, `app/org/event/[id]/verifikasi/page.tsx:152-208`
- Modify: `app/org/page.tsx:60-88`
- Modify: `e2e/mobile.spec.ts`

**Interfaces:**
- Consumes: `PageContainer`, `ResponsiveTable`.
- Produces: daftar organizer menampilkan kartu di < `md`.

- [ ] **Step 1: Tulis test yang gagal**

Sebagai `mf.owner` di 390px, buka `/org/event`, `/org/staf`, `/org/event/mf-event/verifikasi`; assert `responsive-table-mobile` terlihat.

- [ ] **Step 2: Jalankan test dan pastikan gagal**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "daftar organizer"`
Expected: FAIL.

- [ ] **Step 3: Migrasikan tabel dan container**

- `app/org/event/page.tsx`: `ResponsiveTable` kolom `nama` (slug mono `break-all`), `status` (Badge), `pendaftar`, `aksi` (link Kelola).
- `app/org/staf/page.tsx`: `ResponsiveTable` kolom `nama`, `username` (mono), `peran`, `aksi`; `actions` berisi `ResetStaffPasswordForm` dan form hapus (tidak boleh ada `<form>` bersarang).
- `app/org/event/[id]/verifikasi/page.tsx`: `ResponsiveTable` kolom `atlet`, `pengajuan` (Badge), `invoice`, `aksi`.
- `app/org/page.tsx`: `PageContainer size="xwide"`.

- [ ] **Step 4: Jalankan test dan verifikasi lulus**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "daftar organizer"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/org/page.tsx app/org/event/page.tsx app/org/staf/page.tsx "app/org/event/[id]/verifikasi/page.tsx" e2e/mobile.spec.ts
git commit -m "feat(org): daftar event, staf, dan verifikasi responsif"
```

---

### Task 9: Detail dan konfigurasi organizer

**Files:**
- Modify: `app/org/event/[id]/page.tsx:118-192`, `app/org/event/baru/page.tsx:41-70`, `app/org/profil/page.tsx:112`
- Modify: `app/org/event/[id]/kategori/page.tsx:166,204,213,233,299,353,419`
- Modify: `e2e/mobile.spec.ts`

**Interfaces:**
- Consumes: `PageContainer`.
- Produces: grid kategori `grid gap-2 sm:grid-cols-2 lg:grid-cols-3`; kolom “Urutan” `w-full sm:w-24`.

- [ ] **Step 1: Tulis test yang gagal**

Di `/org/event/mf-event/kategori` pada 390px, hitung kolom efektif form kelas tanding dengan membaca `getComputedStyle(form).gridTemplateColumns` → harus 1 nilai. Pada 1024px → 3 nilai.

- [ ] **Step 2: Jalankan test dan pastikan gagal**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "konfigurasi organizer"`
Expected: FAIL — masih `sm:grid-cols-6`.

- [ ] **Step 3: Ubah grid dan container**

- `kategori/page.tsx`: semua `sm:grid-cols-6` menjadi `sm:grid-cols-2 lg:grid-cols-3`; `sm:col-span-2` tetap; `w-24` menjadi `w-full sm:w-24`.
- `event/[id]/page.tsx`: `PageContainer size="wide"`; slug `break-all`; form `sm:grid-cols-2` tetap.
- `event/baru/page.tsx`, `profil/page.tsx`: `PageContainer size="wide"`.

- [ ] **Step 4: Jalankan test dan verifikasi lulus**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "konfigurasi organizer"` dan `bunx playwright test e2e/full-flow.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "app/org/event/[id]/page.tsx" app/org/event/baru/page.tsx app/org/profil/page.tsx "app/org/event/[id]/kategori/page.tsx" e2e/mobile.spec.ts
git commit -m "feat(org): detail event dan konfigurasi kategori ramah mobile"
```

---

### Task 10: Verifikasi detail, ekspor, dan log audit organizer

**Files:**
- Modify: `app/org/event/[id]/verifikasi/[submissionId]/page.tsx:209`, `app/org/event/[id]/ekspor/page.tsx:79`
- Modify: `app/org/event/[id]/audit/page.tsx:108-138`
- Modify: `e2e/mobile.spec.ts`

**Interfaces:**
- Consumes: `PageContainer`.
- Produces: tabel audit memakai `min-w-[720px]` di dalam `overflow-x-auto`; tidak ada overflow halaman.

- [ ] **Step 1: Tulis test yang gagal**

Di 320/390px, buka verifikasi detail, ekspor, dan audit; assert tidak ada overflow halaman. Pada audit, assert `scrollWidth > clientWidth` hanya untuk elemen `overflow-x-auto` pembungkus tabel.

- [ ] **Step 2: Jalankan test dan pastikan gagal**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "verifikasi organizer"`
Expected: FAIL.

- [ ] **Step 3: Sesuaikan halaman**

- `verifikasi/[submissionId]/page.tsx` dan `ekspor/page.tsx`: `PageContainer`; grid `sm:grid-cols-2` tetap; form setujui/tolak `flex-wrap`.
- `audit/page.tsx`: `PageContainer size="xwide"`; tabel dapat `min-w-[720px]`; `metaJson` tetap `truncate`.

- [ ] **Step 4: Jalankan test dan verifikasi lulus**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "verifikasi organizer"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "app/org/event/[id]/verifikasi/[submissionId]/page.tsx" "app/org/event/[id]/ekspor/page.tsx" "app/org/event/[id]/audit/page.tsx" e2e/mobile.spec.ts
git commit -m "feat(org): verifikasi detail, ekspor, dan audit ramah mobile"
```

---

### Task 11: Platform dashboard dan daftar penyelenggara

**Files:**
- Modify: `app/platform/page.tsx:12-86`, `app/platform/penyelenggara/page.tsx:43-116`
- Modify: `e2e/mobile.spec.ts`

**Interfaces:**
- Consumes: `PageContainer`, `ResponsiveTable`.
- Produces: statistik `grid-cols-2 sm:grid-cols-2 lg:grid-cols-4`; daftar penyelenggara kartu di < `md`.

- [ ] **Step 1: Tulis test yang gagal**

Sebagai `mf.admin` di 390px, buka `/platform` dan `/platform/penyelenggara`; assert statistik 2 kolom dan `responsive-table-mobile` terlihat.

- [ ] **Step 2: Jalankan test dan pastikan gagal**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "platform"`
Expected: FAIL.

- [ ] **Step 3: Sesuaikan halaman**

- `platform/page.tsx`: `PageContainer size="xwide"`; grid statistik `grid-cols-2 sm:grid-cols-2 lg:grid-cols-4`; tabel pendaftaran terbaru memakai `ResponsiveTable`.
- `platform/penyelenggara/page.tsx`: `PageContainer size="xwide"`; `ResponsiveTable` kolom `nama` (slug mono), `status` (Badge), `aksi`; `actions` berisi Setujui/Aktifkan/Kelola.

- [ ] **Step 4: Jalankan test dan verifikasi lulus**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "platform"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/platform/page.tsx app/platform/penyelenggara/page.tsx e2e/mobile.spec.ts
git commit -m "feat(platform): dashboard dan daftar penyelenggara responsif"
```

---

### Task 12: Detail penyelenggara dan audit platform

**Files:**
- Modify: `app/platform/penyelenggara/[id]/page.tsx:104-193`
- Modify: `app/platform/audit/page.tsx:32-100`
- Modify: `e2e/mobile.spec.ts`

**Interfaces:**
- Consumes: `PageContainer`, `ResponsiveTable`.
- Produces: form penangguhan/akses dukungan full-width; tabel audit `min-w-[720px]`.

- [ ] **Step 1: Tulis test yang gagal**

Di 320px, buka `/platform/penyelenggara/mf-org` dan `/platform/audit`; assert tidak ada overflow halaman; input alasan ≤ lebar viewport; akun organizer memakai kartu mobile.

- [ ] **Step 2: Jalankan test dan pastikan gagal**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "detail platform"`
Expected: FAIL.

- [ ] **Step 3: Sesuaikan halaman**

- `penyelenggara/[id]/page.tsx`: `PageContainer size="wide"`; `w-72`/`w-80` tetap dengan `w-full` pada mobile (`max-w-full` dipertahankan); daftar akun organizer memakai `ResponsiveTable`.
- `audit/page.tsx`: `PageContainer size="xwide"`; tabel `min-w-[720px]`.

- [ ] **Step 4: Jalankan test dan verifikasi lulus**

Run: `bunx playwright test e2e/mobile.spec.ts --grep "detail platform"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "app/platform/penyelenggara/[id]/page.tsx" app/platform/audit/page.tsx e2e/mobile.spec.ts
git commit -m "feat(platform): detail penyelenggara dan audit ramah mobile"
```

---

### Task 13: Sapuan mobile lengkap dan regresi

**Files:**
- Modify: `e2e/mobile.spec.ts`

**Interfaces:**
- Consumes: semua primitif dari Task 1–12 dan fixture `e2e/mobile-fixtures.ts`.
- Produces: suite mobile lengkap untuk semua peran.

- [ ] **Step 1: Pastikan seed dipakai oleh semua test**

Tambahkan `test.beforeAll(async () => { await seedMobileFixtures(); })` di level file `e2e/mobile.spec.ts` bila belum ada, dan pastikan setiap test yang butuh login memakai `login(page, MF_USERS.<peran>)`. Tidak ada seed baru; fixture sudah lengkap sejak Task 1.

- [ ] **Step 2: Tambah sapuan semua peran**

Untuk lebar `[320, 360, 390, 414, 768]`, jalankan `noHorizontalScroll` pada:
- anonim: `/`, `/event`, `/event/mf-event`, `/cara-daftar`, `/masuk`, `/daftar`, `/daftar-penyelenggara`
- `mf.reg`: `/akun`, `/akun/atlet`, `/akun/atlet/baru`, `/akun/pendaftaran`, `/akun/password`, `/event/mf-event/daftar`
- `mf.owner`: `/org`, `/org/event`, `/org/event/baru`, `/org/event/mf-event`, `/org/event/mf-event/kategori`, `/org/event/mf-event/verifikasi`, `/org/event/mf-event/audit`, `/org/profil`, `/org/staf`
- `mf.admin`: `/platform`, `/platform/penyelenggara`, `/platform/penyelenggara/mf-org`, `/platform/audit`

Tambahkan test landscape `640×360` untuk route publik dan `/org/event`.

- [ ] **Step 3: Tambah test regresi desktop**

Pada 1024px: nav desktop terlihat, `mobile-nav-toggle` tersembunyi, `responsive-table-desktop` terlihat pada `/akun/atlet`, `/org/event`, dan `/platform/penyelenggara`.

- [ ] **Step 4: Jalankan seluruh suite**

Run: `bunx playwright test`
Expected: PASS (termasuk `e2e/theme-layout.spec.ts`, `e2e/theme.spec.ts`, `e2e/full-flow.spec.ts`).

- [ ] **Step 5: Jalankan verifikasi tambahan**

Run: `bun test`, `bunx tsc --noEmit`, `bun run check:theme`
Expected: semua PASS.

- [ ] **Step 6: Commit**

```bash
git add e2e/mobile.spec.ts
git commit -m "test(mobile): sapuan semua peran, landscape, dan regresi desktop"
```

---

## Self-Review

**Spec coverage:** Fondasi (Task 1–3), publik & auth (Task 4), pendaftar/wizard (Task 5–7), organizer (Task 8–10), platform (Task 11–12), pengujian menyeluruh (Task 13). Semua bagian spec punya task.

**Review Focus:** Setiap butir punya test di task terkait (320px di Task 1/4/7/10/12, identifier panjang di Task 7/9, iOS zoom di Task 1, aksesibilitas nav di Task 2, regresi desktop di Task 2/3/6/13).

**Type consistency:** `PageContainer`, `ResponsiveTable`, `ActionBar`, `MobileNav` punya signature di atas dan dipakai konsisten di task berikutnya.

**Proportion:** Plan menyebut signature, kelas, dan test; body panjang hanya pada komponen kecil yang tidak bisa ditentukan dari test.
