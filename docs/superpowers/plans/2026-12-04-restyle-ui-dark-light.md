# Restyle UI Trisula Portal (Terang & Gelap) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ganti seluruh tampilan Trisula Portal ke sistem desain "Federasi Modern" (netral + emas tua) dengan mode terang (default) dan gelap.

**Architecture:** Satu set token warna semantik di `app/globals.css` (`:root` terang, `.dark` gelap) dipetakan ke utilitas Tailwind 4 via `@theme inline`. Primitif UI kecil di `components/ui/` memakai token itu. Semua halaman dimigrasikan dari kelas warna literal ke token/primitif. Tema dikendalikan class `dark` di `<html>`, disimpan di `localStorage`, dengan skrip anti-kedip di `<head>`.

**Tech Stack:** Next.js 15 (App Router), React 19, Tailwind CSS 4, `next/font`, Bun, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-04-restyle-ui-dark-light-design.md`

## Global Constraints

- Tailwind CSS 4, Next.js 15, React 19, Bun. **Tanpa dependency runtime baru.**
- Font: Space Grotesk (judul) + Inter (isi) via `next/font`. Jika `next/font/google` gagal fetch saat build, pakai stack sistem sementara dan catat di commit.
- Default tema **terang** untuk semua pengunjung; `prefers-color-scheme` **diabaikan**.
- Kunci penyimpanan `localStorage`: `trisula-theme` dengan nilai `"light"` / `"dark"`.
- Nilai token wajib persis seperti spec: terang `--background #f7f8fa`, `--surface #ffffff`, `--surface-2 #eef1f6`, `--border #e1e6ee`, `--foreground #0e1726`, `--muted #5b6b82`, `--primary #a86a08`, `--primary-hover #8f5a06`, `--primary-foreground #ffffff`, `--primary-soft #f7e9cb`; gelap `--background #0a1020`, `--surface #111a2e`, `--surface-2 #182338`, `--border #27344e`, `--foreground #e9eef7`, `--muted #93a1b8`, `--primary #f0b429`, `--primary-hover #f7c548`, `--primary-foreground #231703`, `--primary-soft rgba(240,180,41,.14)`.
- Status: terang sukses `#0e8f63`, menunggu `#b45309`, bahaya `#dc2626`, info `#2563eb`; gelap sukses `#5fd0a3`, menunggu `#fbbf24`, bahaya `#f87171`, info `#60a5fa`.
- Judul memakai `font-display` (Space Grotesk), isi `font-sans` (Inter).
- **Tidak mengubah** navigasi, label menu, alur halaman, query/aksi, atau teks fungsional. Hanya kelas tampilan.
- Setelah selesai: **nol** kelas warna literal palet (`slate|gray|amber|emerald|red|sky|...`) di `app/**/*.tsx` dan `components/**/*.tsx`.
- Harus lulus: `bunx tsc --noEmit`, `bun run build`, `bun test`, `bunx playwright test`.
- **Jangan deploy/merge sebelum Task 7.** Commit per task boleh berisi halaman yang belum seragam tampilannya, tetapi harus tetap fungsional dan lulus test.

## Review Focus

1. **Pengguna lama dengan `trisula-theme=dark` + refresh** — harus langsung gelap tanpa kedip terang. Diuji di `e2e/theme.spec.ts` (Task 1, persistence).
2. **Pengguna sistem gelap tanpa preferensi tersimpan** — harus tetap melihat mode terang (sistem diabaikan). Diuji di `e2e/theme.spec.ts` (Task 1, `emulateMedia`).
3. **Input/select/textarea di mode gelap** — teks tetap terbaca dan fokus terlihat. Diuji di `e2e/theme-forms.spec.ts` (Task 4).
4. **Tabel padat & wizard di layar kecil** — tidak ada scroll horizontal tingkat halaman. Diuji di `e2e/theme-layout.spec.ts` (Task 7).
5. **Badge/alert status** — tetap terbaca di kedua mode dan selalu menyertakan label teks (bukan hanya warna). Diverifikasi oleh spec yang sudah ada (teks) + screenshot Task 7.

---

## File Structure

Baru:
- `lib/theme/index.ts` — `THEME_STORAGE_KEY`, `getThemeScript()`.
- `lib/theme/audit.ts` — `findLiteralColors(source): string[]` (dipakai test & CLI).
- `scripts/check-theme-colors.ts` — CLI pemindai warna literal.
- `components/theme/ThemeToggle.tsx` — tombol ganti tema (client).
- `components/ui/button.tsx` — `Button`, `buttonClasses`.
- `components/ui/card.tsx` — `Card`.
- `components/ui/badge.tsx` — `Badge` (tone).
- `components/ui/alert.tsx` — `Alert` (tone).
- `components/ui/input.tsx` — `Input`, `inputClasses`.
- `components/ui/select.tsx` — `Select`, `selectClasses`.
- `components/ui/textarea.tsx` — `Textarea`, `textareaClasses`.
- `components/ui/field.tsx` — `Field`.
- `components/ui/page-header.tsx` — `PageHeader`.
- `components/ui/empty-state.tsx` — `EmptyState`.
- `components/ui/stepper.tsx` — `Stepper`.
- `components/ui/index.ts` — re-export semua.
- `e2e/theme.spec.ts`, `e2e/theme-forms.spec.ts`, `e2e/theme-layout.spec.ts`.
- `tests/unit/theme-colors.test.ts`.

Dimodifikasi:
- `app/globals.css`, `app/layout.tsx`, `package.json`.
- `components/nav/AppNav.tsx`.
- Semua `app/**/page.tsx`, `app/**/layout.tsx`, dan komponen yang memuat kelas warna (lihat daftar per Task).

### Peta penggantian kelas (rujukan semua task migrasi)

| Literal lama | Token baru |
|---|---|
| `bg-slate-950` (body/layout) | `bg-background` |
| `bg-slate-900/60`, `/50`, `/40`, `/80` (kartu, sel) | `bg-surface` atau `bg-surface-2` |
| `bg-slate-800`, `bg-slate-800/80` | `bg-surface-2` |
| `text-slate-100`, `text-slate-200`, `text-white` | `text-foreground` |
| `text-slate-300`, `text-slate-400`, `text-slate-500` | `text-muted` |
| `border-slate-800`, `border-slate-700`, `border-slate-600` | `border-border` |
| `bg-amber-400`, `bg-amber-500` | `bg-primary` |
| `hover:bg-amber-300` | `hover:bg-primary-hover` |
| `text-amber-300`, `text-amber-400`, `text-amber-200`, `text-amber-100` | `text-primary` |
| `text-slate-950` (di atas tombol emas) | `text-primary-foreground` |
| `bg-amber-400/10`, `bg-amber-500/10`, `border-amber-400/*`, `border-amber-500/*` (panel CTA / status menunggu) | `bg-primary-soft` / `bg-warning-soft` + `border-border` |
| `bg-emerald-500/10` + `text-emerald-200` | `bg-success-soft text-success` |
| `bg-red-500/10` + `text-red-200` | `bg-danger-soft text-danger` |
| `bg-sky-500/10` + `text-sky-200` | `bg-info-soft text-info` |
| `bg-amber-500/10` + `text-amber-200` (status menunggu) | `bg-warning-soft text-warning` |

---

## Task 1: Fondasi Tema (token, dark variant, font, anti-kedip, toggle)

**Files:**
- Create: `lib/theme/index.ts`
- Create: `components/theme/ThemeToggle.tsx`
- Create: `e2e/theme.spec.ts`
- Modify: `app/globals.css`
- Modify: `app/layout.tsx`
- Modify: `components/nav/AppNav.tsx` (pasang toggle)

**Interfaces:**
- Consumes: —
- Produces:
  - `THEME_STORAGE_KEY: "trisula-theme"`
  - `getThemeScript(): string` — JS inline yang menambahkan `class="dark"` ke `<html>` bila localStorage = `"dark"`.
  - `ThemeToggle(): JSX.Element` — tombol client dengan `aria-label="Ganti tema"` dan `data-testid="theme-toggle"`.
  - Utilitas token: `bg-background`, `bg-surface`, `bg-surface-2`, `border-border`, `text-foreground`, `text-muted`, `bg-primary`, `text-primary`, `text-primary-foreground`, `bg-primary-soft`, `bg-success-soft`, `text-success`, `bg-warning-soft`, `text-warning`, `bg-danger-soft`, `text-danger`, `bg-info-soft`, `text-info`, `font-display`.

- [ ] **Step 1: Tulis test e2e yang gagal** — `e2e/theme.spec.ts`

```ts
import { expect, test } from "@playwright/test";

test("default terang walau sistem gelap", async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: "dark" });
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await ctx.close();
});

test("toggle ke gelap, tersimpan, dan bertahan setelah reload", async ({ page }) => {
  await page.goto("/");
  const toggle = page.getByTestId("theme-toggle");
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  expect(await page.evaluate(() => localStorage.getItem("trisula-theme"))).toBe("dark");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await toggle.click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  expect(await page.evaluate(() => localStorage.getItem("trisula-theme"))).toBe("light");
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `bunx playwright test e2e/theme.spec.ts`
Expected: FAIL — `getByTestId("theme-toggle")` tidak ditemukan.

- [ ] **Step 3: Tulis token & variabel di `app/globals.css`**

Ganti isi file dengan struktur berikut (nilai token persis sesuai Global Constraints):

```css
@import "tailwindcss";

@custom-variant dark (&:where(.dark, .dark *));

:root {
  --background: #f7f8fa;
  --surface: #ffffff;
  --surface-2: #eef1f6;
  --border: #e1e6ee;
  --foreground: #0e1726;
  --muted: #5b6b82;
  --primary: #a86a08;
  --primary-hover: #8f5a06;
  --primary-foreground: #ffffff;
  --primary-soft: #f7e9cb;
  --ring: #a86a08;
  --success: #0e8f63;
  --success-soft: rgba(16, 160, 110, 0.12);
  --warning: #b45309;
  --warning-soft: rgba(217, 119, 6, 0.12);
  --danger: #dc2626;
  --danger-soft: rgba(220, 38, 38, 0.1);
  --info: #2563eb;
  --info-soft: rgba(37, 99, 235, 0.1);
  color-scheme: light;
}

.dark {
  --background: #0a1020;
  --surface: #111a2e;
  --surface-2: #182338;
  --border: #27344e;
  --foreground: #e9eef7;
  --muted: #93a1b8;
  --primary: #f0b429;
  --primary-hover: #f7c548;
  --primary-foreground: #231703;
  --primary-soft: rgba(240, 180, 41, 0.14);
  --ring: #f0b429;
  --success: #5fd0a3;
  --success-soft: rgba(16, 160, 110, 0.18);
  --warning: #fbbf24;
  --warning-soft: rgba(217, 119, 6, 0.18);
  --danger: #f87171;
  --danger-soft: rgba(220, 38, 38, 0.16);
  --info: #60a5fa;
  --info-soft: rgba(37, 99, 235, 0.18);
  color-scheme: dark;
}

@theme inline {
  --color-background: var(--background);
  --color-surface: var(--surface);
  --color-surface-2: var(--surface-2);
  --color-border: var(--border);
  --color-foreground: var(--foreground);
  --color-muted: var(--muted);
  --color-primary: var(--primary);
  --color-primary-hover: var(--primary-hover);
  --color-primary-foreground: var(--primary-foreground);
  --color-primary-soft: var(--primary-soft);
  --color-ring: var(--ring);
  --color-success: var(--success);
  --color-success-soft: var(--success-soft);
  --color-warning: var(--warning);
  --color-warning-soft: var(--warning-soft);
  --color-danger: var(--danger);
  --color-danger-soft: var(--danger-soft);
  --color-info: var(--info);
  --color-info-soft: var(--info-soft);
  --font-sans: var(--font-inter), ui-sans-serif, system-ui, sans-serif;
  --font-display: var(--font-space-grotesk), ui-sans-serif, system-ui, sans-serif;
}

body { background-color: var(--background); color: var(--foreground); }
::selection { background-color: var(--primary); color: var(--primary-foreground); }

@layer base {
  h1, h2, h3, h4 {
    font-family: var(--font-space-grotesk), ui-sans-serif, system-ui, sans-serif;
  }
}
```

Catatan: `color-scheme` sudah di-set di `:root`/`.dark`; pastikan computed `color-scheme` = `light`/`dark` sesuai test.

- [ ] **Step 4: Buat `lib/theme/index.ts`**

```ts
export const THEME_STORAGE_KEY = "trisula-theme";

export function getThemeScript(): string {
  return `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="dark"){document.documentElement.classList.add("dark");}}catch(e){}})();`;
}
```

- [ ] **Step 5: Muat font + skrip anti-kedip di `app/layout.tsx`**

```tsx
import { Inter, Space_Grotesk } from "next/font/google";
import { getThemeScript } from "@/lib/theme";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});
```

`<html lang="id" className={`${inter.variable} ${spaceGrotesk.variable}`}>`, dan di dalamnya letakkan
`<head><script dangerouslySetInnerHTML={{ __html: getThemeScript() }} /></head>`.
`<body className="min-h-screen bg-background font-sans text-foreground antialiased">` (hapus `bg-slate-950 text-slate-100`).

- [ ] **Step 6: Buat `components/theme/ThemeToggle.tsx`**

Client component (`"use client"`) yang: state `dark` diinisialisasi dari `document.documentElement.classList.contains("dark")` di `useEffect`; `toggle()` membalik class `dark` pada `document.documentElement` dan menulis `localStorage[THEME_STORAGE_KEY]`; render `<button type="button" aria-label="Ganti tema" data-testid="theme-toggle">` dengan ikon matahari/bulan inline SVG. Gaya tombol memakai token (`border-border text-muted hover:text-foreground`).

- [ ] **Step 7: Pasang `<ThemeToggle />` di `AppNav`**

Letakkan di grup kanan (`ml-auto`), sebelum nama pengguna/tombol masuk. Tambahkan juga di `app/(auth)/layout.tsx` (pojok kanan atas) agar halaman auth punya toggle.

- [ ] **Step 8: Jalankan test, pastikan lulus**

Run: `bunx playwright test e2e/theme.spec.ts`
Expected: PASS (2 test).

- [ ] **Step 9: Typecheck & build**

Run: `bunx tsc --noEmit && bun run build`
Expected: PASS.

- [ ] **Step 10: Commit**

```bash
git add app/globals.css app/layout.tsx lib/theme/index.ts components/theme/ThemeToggle.tsx components/nav/AppNav.tsx "app/(auth)/layout.tsx" e2e/theme.spec.ts
git commit -m "feat(ui): theme tokens, light/dark mode, and toggle"
```

---

## Task 2: Primitif UI + alat audit warna

**Files:**
- Create: `lib/theme/audit.ts`
- Create: `scripts/check-theme-colors.ts`
- Create: `tests/unit/theme-colors.test.ts`
- Create: `components/ui/{button,card,badge,alert,input,select,textarea,field,page-header,empty-state,stepper,index}.tsx`
- Modify: `package.json` (script `check:theme`)

**Interfaces:**
- Consumes: token Task 1.
- Produces:
  - `findLiteralColors(source: string): string[]` — mengembalikan kelas warna literal yang terlarang.
  - `buttonClasses(opts?: { variant?: "primary"|"secondary"|"ghost"|"danger"; size?: "sm"|"md"; className?: string }): string`
  - `Button: (props: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ...; size?: ... }) => JSX.Element`
  - `Card`, `Badge({ tone?: "neutral"|"success"|"warning"|"danger"|"info" })`, `Alert({ tone?: ... })`, `Input`, `Select`, `Textarea`, `Field({ label, htmlFor?, error?, children })`, `PageHeader({ eyebrow?, title, description?, actions? })`, `EmptyState({ children, action? })`, `Stepper({ steps: string[]; current: number })`.
  - `inputClasses`, `selectClasses`, `textareaClasses: string`.

- [ ] **Step 1: Tulis test yang gagal** — `tests/unit/theme-colors.test.ts`

```ts
import { expect, test } from "bun:test";
import { findLiteralColors } from "../../lib/theme/audit";

test("menandai kelas warna literal", () => {
  expect(findLiteralColors('className="bg-slate-950 text-amber-400 border-slate-800"')).toEqual([
    "bg-slate-950",
    "text-amber-400",
    "border-slate-800",
  ]);
});

test("menandai aksen putih/hitam", () => {
  expect(findLiteralColors('className="bg-white text-black"')).toEqual(["bg-white", "text-black"]);
});

test("mengizinkan token semantik", () => {
  expect(
    findLiteralColors('className="bg-background text-foreground border-border bg-primary-soft text-success"'),
  ).toEqual([]);
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `bun test tests/unit/theme-colors.test.ts`
Expected: FAIL — modul `lib/theme/audit` tidak ada.

- [ ] **Step 3: Implementasi `lib/theme/audit.ts`**

```ts
const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const PREFIX =
  "bg|text|border|ring|divide|from|via|to|fill|stroke|shadow|outline|decoration|placeholder|accent|caret";

const PATTERN = new RegExp(
  `\\b(?:${PREFIX})(?:-[trblxyse])?-(?:(?:${PALETTE})(?:-\\d{2,3})?|white|black)(?:\\/\\d+)?\\b`,
  "g",
);

export function findLiteralColors(source: string): string[] {
  return source.match(PATTERN) ?? [];
}
```

- [ ] **Step 4: Jalankan test, pastikan lulus**

Run: `bun test tests/unit/theme-colors.test.ts`
Expected: PASS (3 test).

- [ ] **Step 5: Buat CLI `scripts/check-theme-colors.ts`**

Walk argumen path (default `app` dan `components`), baca file `.tsx`, jalankan `findLiteralColors`, cetak `file:line: [kelas]`, keluar dengan kode 1 bila ada temuan. Tambahkan ke `package.json`: `"check:theme": "bun scripts/check-theme-colors.ts"`.

- [ ] **Step 6: Buktikan CLI mendeteksi pelanggaran**

Run: `bun run check:theme "app/(public)/page.tsx"`
Expected: exit 1, mencetak kelas `slate-*`/`amber-*` di file itu (belum dimigrasikan — memang diharapkan).

- [ ] **Step 7: Buat primitif di `components/ui/`**

Implementasikan signature di atas memakai token. `Button`/`buttonClasses` memakai `rounded-[10px]`, `primary` = `bg-primary text-primary-foreground hover:bg-primary-hover`, `secondary` = `border border-border text-foreground hover:bg-surface-2`, `ghost` = `text-muted hover:text-foreground`, `danger` = `border border-danger/40 text-danger hover:bg-danger-soft`. `Badge` tone memakai pasangan `bg-*-soft text-*`. Semua `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`.

- [ ] **Step 8: Typecheck & test**

Run: `bunx tsc --noEmit && bun test tests/unit/theme-colors.test.ts`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add lib/theme/audit.ts scripts/check-theme-colors.ts tests/unit/theme-colors.test.ts components/ui package.json
git commit -m "feat(ui): shared primitives and literal-color audit"
```

---

## Task 3: Migrasi permukaan publik + auth

**Files (modify):**
- `app/(public)/layout.tsx`, `app/(public)/page.tsx`, `app/(public)/event/page.tsx`, `app/(public)/event/[slug]/page.tsx`, `app/(public)/event/[slug]/daftar/page.tsx`, `app/(public)/cara-daftar/page.tsx`
- `app/(auth)/layout.tsx`, `app/(auth)/masuk/page.tsx`, `app/(auth)/daftar/page.tsx`, `app/(auth)/daftar-penyelenggara/page.tsx`
- `components/nav/AppNav.tsx`, `components/registration/Wizard.tsx`

**Interfaces:**
- Consumes: token Task 1, primitif Task 2, peta penggantian di atas.
- Produces: permukaan publik/auth memakai token; tidak ada perubahan markup semantik (heading/link/tombol tetap sama).

- [ ] **Step 1: Migrasikan `AppNav` dan kedua layout**

Ganti warna literal → token; gunakan `buttonClasses` untuk CTA. Pertahankan `getByRole("banner")`, `getByRole("link", { name: "Masuk"/"Daftar" })`, dan tombol `Keluar`.

- [ ] **Step 2: Migrasikan halaman publik**

Home, daftar event, detail event, wizard, cara-daftar. Pertahankan heading dan teks yang diuji (`Daftar sekarang`, `Masuk untuk mendaftar`, `Pilih atlet`, `Sisa kuota`). Gunakan `Card`, `Badge`, `Alert`, `Button`/`buttonClasses`, `PageHeader`.

- [ ] **Step 3: Migrasikan halaman auth**

Form masuk/daftar/daftar-penyelenggara memakai `Field`, `Input`, `Alert`, `Button`. Pertahankan `name="username"`, `name="password"`, `button[type="submit"]`.

- [ ] **Step 4: Audit warna untuk file tugas ini**

Run: `bun run check:theme "app/(public)" "app/(auth)" components/nav components/registration`
Expected: exit 0, tanpa temuan.

- [ ] **Step 5: Typecheck + e2e publik/auth/navigasi**

Run: `bunx tsc --noEmit && bunx playwright test e2e/public.spec.ts e2e/navigation.spec.ts e2e/auth.spec.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add "app/(public)" "app/(auth)" components/nav/AppNav.tsx components/registration/Wizard.tsx
git commit -m "refactor(ui): migrate public and auth surfaces to design tokens"
```

---

## Task 4: Migrasi permukaan akun/atlet + form theme test

**Files (modify):**
- `app/akun/layout.tsx`, `app/akun/page.tsx`, `app/akun/password/page.tsx`
- `app/akun/atlet/page.tsx`, `app/akun/atlet/baru/page.tsx`, `app/akun/atlet/[id]/page.tsx`
- `app/akun/pendaftaran/page.tsx`, `app/akun/pendaftaran/[id]/page.tsx`, `app/akun/pendaftaran/[id]/edit/page.tsx`
- `app/akun/tagihan/[id]/page.tsx`
- `components/invoice/ProofViewer.tsx`
- Create: `e2e/theme-forms.spec.ts`

**Interfaces:**
- Consumes: token, primitif, peta penggantian.
- Produces: permukaan akun memakai token; form memakai `Field`/`Input`/`Select`/`Textarea`.

- [ ] **Step 1: Migrasikan semua file akun** (peta penggantian). Pertahankan teks yang diuji: `Pendaftaran saya`, `Lihat tagihan`, `Transfer bank`, `Unggah bukti`, `Menunggu verifikasi`, `Batalkan pengajuan`, `name="reason"`, `input[name="proof"]`.

- [ ] **Step 2: Tulis test form mode gelap** — `e2e/theme-forms.spec.ts`

```ts
import { expect, test } from "@playwright/test";

test("input tetap terbaca di mode gelap", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("trisula-theme", "dark"));
  await page.goto("/masuk");
  await expect(page.locator("html")).toHaveClass(/dark/);
  const input = page.locator('input[name="username"]');
  await expect(input).toBeVisible();
  const bg = await input.evaluate((el) => getComputedStyle(el).backgroundColor);
  const fg = await input.evaluate((el) => getComputedStyle(el).color);
  expect(bg).not.toBe(fg);
  await input.focus();
  const outline = await input.evaluate((el) => {
    const s = getComputedStyle(el);
    return s.outlineStyle !== "none" || s.boxShadow !== "none";
  });
  expect(outline).toBe(true);
});
```

- [ ] **Step 3: Jalankan test, pastikan lulus**

Run: `bunx playwright test e2e/theme-forms.spec.ts`
Expected: PASS.

- [ ] **Step 4: Audit warna**

Run: `bun run check:theme app/akun components/invoice`
Expected: exit 0.

- [ ] **Step 5: Typecheck + e2e registrant**

Run: `bunx tsc --noEmit && bunx playwright test e2e/registrant.spec.ts e2e/edit-registration.spec.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add app/akun components/invoice e2e/theme-forms.spec.ts
git commit -m "refactor(ui): migrate account and athlete surfaces"
```

---

## Task 5: Migrasi permukaan organizer

**Files (modify):**
- `app/org/layout.tsx`, `app/org/page.tsx`, `app/org/profil/page.tsx`, `app/org/staf/page.tsx`
- `app/org/event/page.tsx`, `app/org/event/baru/page.tsx`, `app/org/event/[id]/page.tsx`, `app/org/event/[id]/kategori/page.tsx`
- `app/org/event/[id]/verifikasi/page.tsx`, `app/org/event/[id]/verifikasi/[submissionId]/page.tsx`
- `app/org/event/[id]/ekspor/page.tsx`, `app/org/event/[id]/audit/page.tsx`
- `components/verification/CorrectEntry.tsx`, `components/org/ResetStaffPasswordForm.tsx`, `components/event/LogoUpload.tsx`

**Interfaces:**
- Consumes: token, primitif, peta penggantian.
- Produces: permukaan organizer memakai token; status badge memakai tone.

- [ ] **Step 1: Migrasikan layout & dashboard organizer.**

- [ ] **Step 2: Migrasikan event: daftar, baru, detail, kategori.** Pertahankan label status (`Draft`, `Publikasi`, `Pendaftaran ditutup`, `Selesai`, `Arsip`) dan teks `Buat event`.

- [ ] **Step 3: Migrasikan verifikasi, ekspor, audit, dan komponen terkait.** Pertahankan heading/teks yang diuji (mis. `Verifikasi`, `Ekspor`, tombol aksi verifikasi).

- [ ] **Step 4: Audit warna**

Run: `bun run check:theme app/org components/verification components/org components/event`
Expected: exit 0.

- [ ] **Step 5: Typecheck + e2e organizer**

Run: `bunx tsc --noEmit && bunx playwright test e2e/verification-queue.spec.ts e2e/export.spec.ts e2e/audit.spec.ts e2e/logo.spec.ts e2e/full-flow.spec.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add app/org components/verification components/org components/event
git commit -m "refactor(ui): migrate organizer surfaces"
```

---

## Task 6: Migrasi permukaan platform

**Files (modify):**
- `app/platform/layout.tsx`, `app/platform/page.tsx`
- `app/platform/penyelenggara/page.tsx`, `app/platform/penyelenggara/[id]/page.tsx`
- `app/platform/audit/page.tsx`
- `components/platform/ResetPasswordForm.tsx`

**Interfaces:**
- Consumes: token, primitif, peta penggantian.
- Produces: permukaan platform memakai token.

- [ ] **Step 1: Migrasikan semua file platform.** Pertahankan teks yang diuji: `Ringkasan platform`, navigasi `Penyelenggara`, `Audit`.

- [ ] **Step 2: Audit warna**

Run: `bun run check:theme app/platform components/platform`
Expected: exit 0.

- [ ] **Step 3: Typecheck + e2e platform/support**

Run: `bunx tsc --noEmit && bunx playwright test e2e/support-access.spec.ts e2e/files.spec.ts`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add app/platform components/platform
git commit -m "refactor(ui): migrate platform surfaces"
```

---

## Task 7: Audit akhir, verifikasi mobile, screenshot, dan suite penuh

**Files:**
- Create: `e2e/theme-layout.spec.ts`
- Create: `e2e/theme-screenshots.spec.ts`
- Verify: semua file (tidak ada perubahan warna baru kecuali perbaikan).

**Interfaces:**
- Consumes: seluruh hasil Task 1–6.
- Produces: bukti akhir (nol warna literal, test penuh lulus, screenshot kedua mode).

- [ ] **Step 1: Audit warna menyeluruh**

Run: `bun run check:theme`
Expected: exit 0, `No literal palette colors found.` (atau pesan sejenis).

- [ ] **Step 2: Tulis test layout mobile** — `e2e/theme-layout.spec.ts`

```ts
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

for (const theme of ["light", "dark"] as const) {
  test(`tidak ada scroll horizontal di ${theme}`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("trisula-theme", t), theme);
    for (const path of ["/", "/event", "/cara-daftar", "/masuk", "/daftar"]) {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${path} (${theme})`).toBeLessThanOrEqual(1);
    }
  });
}
```

- [ ] **Step 3: Jalankan test layout**

Run: `bunx playwright test e2e/theme-layout.spec.ts`
Expected: PASS.

- [ ] **Step 4: Screenshot kedua mode + cek error konsol** — `e2e/theme-screenshots.spec.ts`

```ts
import { expect, test } from "@playwright/test";

for (const theme of ["light", "dark"] as const) {
  test(`screenshot ${theme} tanpa error konsol`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.addInitScript((t) => localStorage.setItem("trisula-theme", t), theme);
    const pages: [string, string][] = [
      ["home", "/"],
      ["event", "/event"],
      ["masuk", "/masuk"],
    ];
    for (const [name, path] of pages) {
      await page.goto(path);
      await page.screenshot({ path: `test-results/theme/${theme}-${name}.png`, fullPage: true });
    }
    expect(errors).toEqual([]);
  });
}
```

Run: `bunx playwright test e2e/theme-screenshots.spec.ts`
Expected: PASS; screenshot tersimpan di `test-results/theme/`. Periksa manual: kontras, badge status (label teks), tombol, fokus.

- [ ] **Step 5: Suite penuh**

Run: `bunx tsc --noEmit && bun run build && bun test && bunx playwright test`
Expected: semua PASS.

- [ ] **Step 6: Bersihkan sisa token lama**

Pastikan `--color-brand-*`/`--color-ink-*` hanya dipertahankan bila masih dipakai; hapus yang tidak terpakai. Pastikan `AppNav`/layout tidak menyisakan `bg-slate-950`.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore(ui): final theme audit, mobile checks, and screenshots"
```

---

## Catatan eksekusi

- **Urutan wajib:** Task 1 → 2 → 3 → 4 → 5 → 6 → 7. Primitif (Task 2) dibutuhkan semua migrasi.
- **Jangan mengubah** query, aksi, atau teks fungsional; hanya kelas tampilan dan pembungkus primitif.
- Bila `next/font/google` gagal saat build (tanpa jaringan), ganti sementara ke stack sistem, catat di commit, dan lanjutkan; jangan tambah dependency.
- Setiap task harus lulus `bunx tsc --noEmit` sebelum commit.
- Branch belum layak deploy sampai Task 7 selesai.
