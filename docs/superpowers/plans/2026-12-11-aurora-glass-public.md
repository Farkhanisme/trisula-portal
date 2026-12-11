# Aurora Glass Public Surfaces Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle permukaan publik (beranda, `/event`, detail event, auth, `/cara-daftar`) dan dashboard akun dengan sistem glassmorphism Aurora Glass yang konsisten di Light/Dark, tanpa mengubah API, alur, atau data.

**Architecture:** Tambah token glass/aksen di `app/globals.css`, lalu bangun primitif kecil (`GlassPanel`, `ShowcaseCard`, `StatTile`, `Skeleton`) dan satu client explorer untuk filter event. Halaman publik dirakit ulang memakai primitif dan data nyata; dashboard akun memakai pola stat tile + preview list. Semua warna lewat token, semua copy dan `data-testid` yang diuji e2e dipertahankan.

**Tech Stack:** Next.js 15 App Router, React 19, Tailwind CSS 4, Bun, Playwright, bun:test.

**Spec:** `docs/superpowers/specs/2026-12-11-aurora-glass-public-design.md`

## Global Constraints

- Kerjakan di feature branch/worktree, bukan `main`. Gunakan `superpowers:using-git-worktrees` sebelum task pertama.
- Tanpa dependency baru. Ikon tetap inline SVG dengan stroke 1.8.
- Jangan menyentuh `app/org/**`, `app/platform/**`, `app/(public)/event/[slug]/daftar/**`, action, schema, atau library di luar daftar file tiap task.
- Semua warna lewat token. `bun run check:theme` harus berakhir `No literal palette colors found.`
- Pertahankan `data-testid`: `theme-toggle`, `mobile-nav-toggle`, `mobile-nav-panel`, `page-container`, `responsive-table-desktop`, `responsive-table-mobile`.
- Pertahankan copy yang diuji: `Masuk untuk mendaftar`, `Daftar sekarang`, `Pendaftaran ditutup untuk event ini.`, `Sisa kuota`, heading nama event, dan JSON-LD `SportsEvent`.
- Tema: default terang, kunci `localStorage` `trisula-theme`, skrip anti-flash tidak berubah.
- Glass maksimal 4–6 elemen blur per viewport; tidak ada `backdrop-filter` pada kartu grid.
- Kontras teks ≥4.5:1 di kedua mode; target sentuh ≥44px; tidak ada scroll horizontal di 390px.
- Setiap transform hover memakai `motion-reduce:transform-none`.
- Hormati `prefers-reduced-motion` (sudah global); copy UI berbahasa Indonesia.

## Review Focus

1. **Teks di atas glass mode terang tetap ≥4.5:1** — kombinasi `foreground`/`muted` di atas glass yang ditumpuk ke background; dikunci di Task 1.
2. **Filter tanpa hasil tidak meninggalkan layar kosong** — pengguna mengetik kata kunci yang tidak cocok dan harus mendapat pesan + tombol reset; dikunci di Task 2.
3. **Chip filter dan nama event panjang tidak menimbulkan scroll horizontal di 390px** — dikunci di Task 2.
4. **CTA detail event tetap benar per status login/pendaftaran** — anonim melihat "Masuk untuk mendaftar", registran melihat "Daftar sekarang", event ditutup menampilkan pesan; dikunci di Task 4 lewat `e2e/public.spec.ts`.
5. **Dashboard kosong dan berisi sama-sama terbaca** — tanpa pendaftaran harus ada empty state + CTA; dikunci di Task 6.

---

### Task 1: Token Aurora + utilitas glass + regresi kontras

**Files:**
- Modify: `app/globals.css`
- Modify: `tests/unit/theme-contrast.test.ts`
- Commit: `docs/superpowers/specs/2026-12-11-aurora-glass-public-design.md`, `docs/superpowers/plans/2026-12-11-aurora-glass-public.md`

**Interfaces:**
- Consumes: existing `parseBlock`, `token`, `composite`, `contrastRatio` in the test file.
- Produces: CSS tokens `--surface-elevated`, `--glass`, `--glass-strong`, `--glass-border`, `--glass-shadow`, `--glass-inset`, `--accent-2`, `--accent-2-soft`, `--hero-mesh`, `--overlay-scrim`; Tailwind utilities `bg-glass`, `bg-glass-strong`, `border-glass-border`, `bg-surface-elevated`, `text-accent-2`, `bg-accent-2-soft`; component classes `.glass-surface`, `.glass-surface-strong`, `.hero-mesh`, `.poster-scrim`.

- [ ] **Step 1: Tambah pemeriksaan kontras yang gagal**

Di `tests/unit/theme-contrast.test.ts`, tambahkan ke array `checksFor(block)`:

```ts
{
  label: "accent-2 on background",
  foreground: token(block, "accent-2").rgb,
  background: token(block, "background").rgb,
},
{
  label: "accent-2 on surface",
  foreground: token(block, "accent-2").rgb,
  background: surface,
},
{
  label: "foreground on surface-elevated",
  foreground: token(block, "foreground").rgb,
  background: token(block, "surface-elevated").rgb,
},
{
  label: "muted on surface-elevated",
  foreground: token(block, "muted").rgb,
  background: token(block, "surface-elevated").rgb,
},
{
  label: "foreground on glass over background",
  foreground: token(block, "foreground").rgb,
  background: composite(token(block, "glass"), token(block, "background").rgb),
},
{
  label: "muted on glass over background",
  foreground: token(block, "muted").rgb,
  background: composite(token(block, "glass"), token(block, "background").rgb),
},
{
  label: "foreground on glass-strong over background",
  foreground: token(block, "foreground").rgb,
  background: composite(token(block, "glass-strong"), token(block, "background").rgb),
},
```

- [ ] **Step 2: Jalankan test untuk memastikan gagal**

Run: `bun test tests/unit/theme-contrast.test.ts`
Expected: FAIL dengan `Missing token --accent-2` (atau `--surface-elevated`).

- [ ] **Step 3: Implementasikan token dan kelas glass**

Di `app/globals.css`, tambahkan ke `:root`:

```css
--surface-elevated: #ffffff;
--glass: rgba(255, 255, 255, 0.72);
--glass-strong: rgba(255, 255, 255, 0.86);
--glass-border: rgba(14, 23, 38, 0.1);
--glass-shadow: 0 18px 40px -28px rgba(14, 23, 38, 0.35);
--glass-inset: inset 0 1px 0 rgba(255, 255, 255, 0.65);
--accent-2: #0e7490;
--accent-2-soft: rgba(14, 116, 144, 0.1);
--hero-mesh:
  radial-gradient(1100px 520px at 8% -10%, rgba(168, 106, 8, 0.14), transparent 60%),
  radial-gradient(900px 460px at 92% 0%, rgba(14, 116, 144, 0.1), transparent 55%);
--overlay-scrim: linear-gradient(
  180deg,
  rgba(10, 16, 32, 0) 0%,
  rgba(10, 16, 32, 0.55) 55%,
  rgba(10, 16, 32, 0.88) 100%
);
```

Tambahkan ke `.dark`:

```css
--surface-elevated: #162139;
--glass: rgba(255, 255, 255, 0.055);
--glass-strong: rgba(255, 255, 255, 0.085);
--glass-border: rgba(255, 255, 255, 0.12);
--glass-shadow: 0 24px 60px -32px rgba(0, 0, 0, 0.75);
--glass-inset: inset 0 1px 0 rgba(255, 255, 255, 0.06);
--accent-2: #22d3ee;
--accent-2-soft: rgba(34, 211, 238, 0.14);
--hero-mesh:
  radial-gradient(1100px 520px at 8% -10%, rgba(240, 180, 41, 0.2), transparent 60%),
  radial-gradient(900px 460px at 92% 0%, rgba(34, 211, 238, 0.16), transparent 55%);
```

Di `@theme inline`, tambahkan:

```css
--color-surface-elevated: var(--surface-elevated);
--color-glass: var(--glass);
--color-glass-strong: var(--glass-strong);
--color-glass-border: var(--glass-border);
--color-accent-2: var(--accent-2);
--color-accent-2-soft: var(--accent-2-soft);
```

Tambahkan blok komponen setelah `@layer base`:

```css
@layer components {
  .glass-surface,
  .glass-surface-strong {
    border: 1px solid var(--glass-border);
    box-shadow: var(--glass-shadow), var(--glass-inset);
    -webkit-backdrop-filter: blur(14px);
    backdrop-filter: blur(14px);
  }

  .glass-surface {
    background-color: var(--glass);
  }

  .glass-surface-strong {
    background-color: var(--glass-strong);
  }

  .hero-mesh {
    background-image: var(--hero-mesh);
  }

  .poster-scrim {
    background-image: var(--overlay-scrim);
  }

  @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    .glass-surface,
    .glass-surface-strong {
      background-color: var(--surface-elevated);
    }
  }
}
```

- [ ] **Step 4: Jalankan test dan audit warna**

Run: `bun test tests/unit/theme-contrast.test.ts && bun run check:theme`
Expected: semua test PASS; `No literal palette colors found.`

- [ ] **Step 5: Commit**

```bash
git add app/globals.css tests/unit/theme-contrast.test.ts docs/superpowers/specs/2026-12-11-aurora-glass-public-design.md docs/superpowers/plans/2026-12-11-aurora-glass-public.md
git commit -m "feat(theme): add aurora glass tokens and contrast guards"
```

---

### Task 2: Showcase event + filter di `/event`

**Files:**
- Create: `lib/format/event-status.ts`
- Create: `tests/unit/event-status.test.ts`
- Create: `components/ui/showcase-card.tsx`
- Create: `components/event/EventExplorer.tsx`
- Create: `components/ui/skeleton.tsx`
- Modify: `components/ui/index.ts`
- Modify: `app/(public)/event/page.tsx`
- Create: `app/(public)/event/loading.tsx`
- Create: `e2e/showcase.spec.ts`

**Interfaces:**
- Consumes: `PublicEventRow` from `lib/public-events.ts` (structurally); `Badge`; `formatTanggalID`; `EmptyState` (already supports `action`).
- Produces:
  - `eventStatusLabel(status: string): string`
  - `eventStatusTone(status: string): "success" | "warning" | "neutral"`
  - `type ShowcaseEvent = { id: string; slug: string; name: string; organizerName: string; eventDate: string | null; venue: string | null; city: string | null; status: string; posterFileId: string | null }`
  - `ShowcaseCard({ event, featured?, className? }: { event: ShowcaseEvent; featured?: boolean; className?: string })`
  - `EventExplorer({ events }: { events: ShowcaseEvent[] })`
  - `Skeleton({ className }: { className?: string })`

- [ ] **Step 1: Tulis test label status yang gagal**

Buat `tests/unit/event-status.test.ts`:

```ts
import { expect, test } from "bun:test";
import { eventStatusLabel, eventStatusTone } from "../../lib/format/event-status";

test("label status event publik", () => {
  expect(eventStatusLabel("published")).toBe("Pendaftaran dibuka");
  expect(eventStatusLabel("registration_closed")).toBe("Pendaftaran ditutup");
  expect(eventStatusLabel("finished")).toBe("Event selesai");
  expect(eventStatusLabel("lain")).toBe("lain");
});

test("tone status event", () => {
  expect(eventStatusTone("published")).toBe("success");
  expect(eventStatusTone("registration_closed")).toBe("warning");
  expect(eventStatusTone("finished")).toBe("neutral");
  expect(eventStatusTone("lain")).toBe("neutral");
});
```

- [ ] **Step 2: Jalankan test untuk memastikan gagal**

Run: `bun test tests/unit/event-status.test.ts`
Expected: FAIL karena modul `lib/format/event-status` belum ada.

- [ ] **Step 3: Implementasikan helper**

Buat `lib/format/event-status.ts` dengan signature di Interfaces dan copy persis seperti test.

- [ ] **Step 4: Jalankan test helper**

Run: `bun test tests/unit/event-status.test.ts`
Expected: PASS (2 test).

- [ ] **Step 5: Tulis e2e showcase yang gagal**

Buat `e2e/showcase.spec.ts`. Seed di `beforeAll` mengikuti pola `e2e/public.spec.ts` (organizer approved + event), bersihkan di `afterAll`. Fixtures:

```ts
const EVENT = { slug: "showcase-terbuka", name: "Kejuaraan Showcase Terbuka" }; // published, 2026-08-17, GOR Trisula, Bandung
const SECOND = { slug: "showcase-kedua", name: "Kejuaraan Showcase Kedua" }; // published, 2026-09-01
const CLOSED = { slug: "showcase-ditutup", name: "Event Showcase Ditutup" }; // registration_closed
```

Test:

```ts
test("event tampil sebagai showcase dan bisa difilter", async ({ page }) => {
  await page.goto("/event");
  await expect(page.getByRole("link", { name: new RegExp(EVENT.name) })).toBeVisible();
  await page.getByRole("button", { name: "Ditutup", exact: true }).click();
  await expect(page.getByRole("link", { name: new RegExp(CLOSED.name) })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(EVENT.name) })).toHaveCount(0);
  await page.getByRole("button", { name: "Semua", exact: true }).click();
  await page.getByLabel("Cari event").fill("tidak-ada-yang-cocok");
  await expect(page.getByText("Tidak ada event yang cocok")).toBeVisible();
  await page.getByRole("button", { name: "Reset filter" }).click();
  await expect(page.getByRole("link", { name: new RegExp(EVENT.name) })).toBeVisible();
});

test("filter tetap muat di 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/event");
  await page.getByRole("button", { name: "Dibuka", exact: true }).click();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
```

- [ ] **Step 6: Jalankan e2e untuk memastikan gagal**

Run: `bun run test:e2e -- e2e/showcase.spec.ts`
Expected: FAIL karena kontrol filter belum ada.

- [ ] **Step 7: Implementasikan `Skeleton`, `ShowcaseCard`, dan `EventExplorer`**

`Skeleton`: `div` dengan `aria-hidden="true"`, `animate-pulse rounded-xl bg-surface-2`, className digabung.

`ShowcaseCard`: server/client-safe (tanpa API server). Struktur:
- `<Link>` dengan `data-testid="showcase-card"`, `group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface transition hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transform-none`.
- Poster bila `posterFileId`: wrapper `relative aspect-[4/5] overflow-hidden bg-surface-2`, `<img src={/api/files/${id}} alt={`Poster ${event.name}`} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]">`; badge status di pojok dengan `absolute left-3 top-3` + `Badge` (tone dari helper).
- Bila tanpa poster: panel `aspect-[4/5]` dengan `hero-mesh` dan huruf inisial event (`text-4xl font-semibold text-primary-text`).
- Body: penyelenggara (uppercase kecil `text-primary-text`), nama (`font-display text-lg font-semibold`), tanggal + lokasi (`text-sm text-muted`), CTA teks "Lihat detail" dengan panah SVG.
- `featured` menaikkan radius `rounded-3xl` dan tinggi minimum; tidak mengubah testid.

`EventExplorer` (client):
```tsx
"use client";
type FilterValue = "all" | "published" | "registration_closed" | "finished";
```
State `query` dan `status`. Filter case-insensitive pada `name`, `organizerName`, `city`, `venue`. Render:
- `<label htmlFor="event-search" className="sr-only">Cari event</label>` + `<Input id="event-search" type="search" placeholder="Cari nama event, penyelenggara, atau kota" value={query} onChange=... />`.
- Chip `Button`/`button` dengan `aria-pressed`, `data-testid="event-filter-<value>"`, label: Semua, Dibuka, Ditutup, Selesai; wrapper `flex flex-wrap gap-2`.
- `<p aria-live="polite" data-testid="event-result-count">{filtered.length} event</p>`.
- Grid `grid gap-4 sm:grid-cols-2 lg:grid-cols-3` dengan `ShowcaseCard`.
- Bila `filtered.length === 0`: `<EmptyState action={<button className={buttonClasses({ variant: "secondary" })} onClick={reset}>Reset filter</button>}>Tidak ada event yang cocok dengan filter.</EmptyState>`.

Update `components/ui/index.ts` untuk mengekspor `Skeleton` dan `ShowcaseCard`.

- [ ] **Step 8: Pakai explorer di `/event` dan tambah loading**

`app/(public)/event/page.tsx`: pertahankan metadata, heading, dan deskripsi. Bila `events.length === 0` tampilkan `EmptyState` dengan CTA "Lihat cara daftar"; selain itu `<EventExplorer events={events} />` dengan wrapper `PageContainer size="xwide"`.

`app/(public)/event/loading.tsx`: skeleton header + grid 6 `Skeleton` setinggi `aspect-[4/5]` + dua baris teks. Tidak perlu client.

- [ ] **Step 9: Jalankan test terkait**

Run: `bun test tests/unit/event-status.test.ts && bun run test:e2e -- e2e/showcase.spec.ts e2e/public.spec.ts e2e/theme-layout.spec.ts`
Expected: PASS.

- [ ] **Step 10: Commit**

```bash
git add lib/format/event-status.ts tests/unit/event-status.test.ts components/ui/showcase-card.tsx components/ui/skeleton.tsx components/event/EventExplorer.tsx components/ui/index.ts app/\(public\)/event/page.tsx app/\(public\)/event/loading.tsx e2e/showcase.spec.ts
git commit -m "feat(public): add event showcase with client filters"
```

---

### Task 3: Beranda Aurora Glass

**Files:**
- Create: `components/ui/glass-panel.tsx`
- Create: `lib/public-events-summary.ts`
- Create: `tests/unit/public-events-summary.test.ts`
- Modify: `app/(public)/page.tsx`
- Modify: `e2e/showcase.spec.ts`
- Modify: `components/ui/index.ts`

**Interfaces:**
- Consumes: `ShowcaseCard`, `eventStatusLabel`, `formatTanggalID`, `listPublicEvents`.
- Produces:
  - `GlassPanel({ variant = "panel", padding = "md", className, ...props }: HTMLAttributes<HTMLDivElement> & { variant?: "panel" | "spotlight"; padding?: "sm" | "md" | "lg" })`
  - `summarizeEvents<T extends { status: string; eventDate: string | null; organizerName: string }>(events: T[], today?: string): { total: number; open: number; organizers: number; nextOpen: T | null }`

- [ ] **Step 1: Tulis test ringkasan event yang gagal**

Buat `tests/unit/public-events-summary.test.ts`:

```ts
import { expect, test } from "bun:test";
import { summarizeEvents } from "../../lib/public-events-summary";

const base = { eventDate: "2026-08-17", organizerName: "Org A" };

test("menghitung event dibuka, penyelenggara unik, dan event berikutnya", () => {
  const events = [
    { ...base, status: "published" },
    { ...base, status: "registration_closed", organizerName: "Org B" },
    { ...base, status: "published", eventDate: "2026-09-01" },
  ];
  const summary = summarizeEvents(events, "2026-07-01");
  expect(summary.total).toBe(3);
  expect(summary.open).toBe(2);
  expect(summary.organizers).toBe(2);
  expect(summary.nextOpen?.eventDate).toBe("2026-08-17");
});

test("mengabaikan event tanpa tanggal untuk nextOpen", () => {
  const summary = summarizeEvents(
    [{ status: "published", eventDate: null, organizerName: "Org A" }],
    "2026-07-01",
  );
  expect(summary.nextOpen).toBeNull();
});
```

- [ ] **Step 2: Jalankan test untuk memastikan gagal**

Run: `bun test tests/unit/public-events-summary.test.ts`
Expected: FAIL karena modul belum ada.

- [ ] **Step 3: Implementasikan helper dan `GlassPanel`**

`summarizeEvents` generik sesuai Interfaces: `open` menghitung `status === "published"`, `organizers` memakai `Set`, `nextOpen` adalah event `published` bertanggal ≥ `today` (default `new Date().toISOString().slice(0, 10)`) dengan tanggal paling awal, atau `null`.

`GlassPanel` memakai `glass-surface`/`glass-surface-strong`, radius `rounded-2xl`/`rounded-3xl`, padding map `sm: p-4`, `md: p-5`, `lg: p-6 sm:p-8`. Ekspor dari `components/ui/index.ts`.

- [ ] **Step 4: Jalankan test helper**

Run: `bun test tests/unit/public-events-summary.test.ts`
Expected: PASS (2 test).

- [ ] **Step 5: Tambah assertion beranda yang gagal**

Di `e2e/showcase.spec.ts` tambahkan:

```ts
test("beranda menampilkan panel status, spotlight, dan showcase", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("home-status-panel")).toBeVisible();
  await expect(page.getByTestId("event-spotlight")).toBeVisible();
  await expect(page.getByTestId("showcase-card")).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Lihat semua event" })).toBeVisible();
  const toggle = page.getByTestId("theme-toggle");
  await toggle.click();
  await expect(page.locator("html")).toHaveClass(/dark/);
});
```

- [ ] **Step 6: Jalankan e2e untuk memastikan gagal**

Run: `bun run test:e2e -- e2e/showcase.spec.ts`
Expected: FAIL karena testid beranda belum ada.

- [ ] **Step 7: Rakit ulang beranda**

`app/(public)/page.tsx`:
- `const events = await listPublicEvents();` dan `const summary = summarizeEvents(events);`.
- Hero: `<section className="hero-mesh relative overflow-hidden border-b border-border/60">`, di dalamnya `<PageContainer size="wide" className="space-y-0 py-12 sm:py-16 lg:py-20">` dengan grid `lg:grid-cols-[1.15fr_0.85fr] lg:items-center`.
- Kiri: eyebrow `Trisula Navatara`, h1 "Portal Pendaftaran" (`text-[clamp(2.5rem,6vw,4.25rem)] font-semibold tracking-tight`), paragraf `max-w-xl`, CTA "Lihat event", "Masuk", "Cara daftar" (copy tetap).
- Kanan: `<GlassPanel data-testid="home-status-panel" padding="lg">` berisi 3 stat (`Event publik`, `Pendaftaran dibuka`, `Penyelenggara` dengan `tabular-nums`), tanggal event berikutnya via `formatTanggalID(summary.nextOpen?.eventDate)`, daftar ringkas 2 event terdekat (nama + tanggal, bila ada), dan tautan "Semua event".
- Spotlight: pilih `events.find(e => e.status === "published" && e.posterFileId) ?? events.find(e => e.status === "published") ?? events[0]`. Bila ada, `<section data-testid="event-spotlight">` dengan `GlassPanel variant="spotlight"` berisi poster (`poster-scrim` untuk area teks) di kiri dan info + `Badge` status + CTA "Lihat detail event" di kanan; layout `lg:grid-cols-[0.8fr_1.2fr]`.
- Grid: `events.filter(e => e.id !== spotlight?.id).slice(0, 3)` dengan heading "Event mendatang" + tautan "Lihat semua event"; kartu `ShowcaseCard`. Bila kosong, `EmptyState` dengan CTA.
- Langkah: 3 item bernomor (Buat akun, Lengkapi profil atlet, Pilih event & kategori) dengan ikon inline SVG, tautan ke `/cara-daftar`.
- Trust strip: 3 item (Multi-penyelenggara, Verifikasi panitia, Ekspor paket berversi) memakai `GlassPanel` ringan atau kartu solid; tanpa klaim angka.
- Pertahankan `metadata`, `revalidate = 120`, dan tidak ada client component baru selain toggle yang sudah ada.

- [ ] **Step 8: Jalankan test terkait**

Run: `bun test tests/unit/public-events-summary.test.ts && bun run test:e2e -- e2e/showcase.spec.ts e2e/theme.spec.ts e2e/theme-layout.spec.ts`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add components/ui/glass-panel.tsx components/ui/index.ts lib/public-events-summary.ts tests/unit/public-events-summary.test.ts app/\(public\)/page.tsx e2e/showcase.spec.ts
git commit -m "feat(public): build aurora glass homepage"
```

---

### Task 4: Detail event dengan panel info dan tabel rapi

**Files:**
- Create: `lib/format/currency.ts`
- Create: `tests/unit/format-currency.test.ts`
- Modify: `app/(public)/event/[slug]/page.tsx`
- Modify: `components/ui/responsive-table.tsx`
- Modify: `e2e/public.spec.ts`

**Interfaces:**
- Consumes: `eventStatusLabel`, `eventStatusTone`, `GlassPanel`, `buttonClasses`, `getPublicQuota`.
- Produces: `formatRupiah(value: number): string` (contoh `150000` → `"Rp 150.000"`).

- [ ] **Step 1: Tulis test format mata uang yang gagal**

Buat `tests/unit/format-currency.test.ts`:

```ts
import { expect, test } from "bun:test";
import { formatRupiah } from "../../lib/format/currency";

test("format rupiah tanpa desimal", () => {
  expect(formatRupiah(150000)).toBe("Rp 150.000");
  expect(formatRupiah(0)).toBe("Rp 0");
});
```

- [ ] **Step 2: Jalankan test untuk memastikan gagal**

Run: `bun test tests/unit/format-currency.test.ts`
Expected: FAIL karena modul belum ada.

- [ ] **Step 3: Implementasikan `formatRupiah`**

Gunakan `Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 })` dan normalisasi NBSP (`\u00a0`) menjadi spasi biasa.

Run: `bun test tests/unit/format-currency.test.ts`
Expected: PASS.

- [ ] **Step 4: Tambah assertion detail event yang gagal**

Di `e2e/public.spec.ts`, pada test "event published tampil dengan info dan sisa kuota", tambahkan:

```ts
await expect(page.getByTestId("event-summary")).toBeVisible();
await expect(page.getByTestId("event-summary")).toContainText("GOR Trisula");
```

- [ ] **Step 5: Jalankan e2e untuk memastikan gagal**

Run: `bun run test:e2e -- e2e/public.spec.ts`
Expected: FAIL karena `event-summary` belum ada.

- [ ] **Step 6: Rakit ulang detail event**

`app/(public)/event/[slug]/page.tsx`:
- Pertahankan JSON-LD, `notFound`, pemanggilan `getPublicQuota`, dan seluruh copy CTA/kondisi.
- Header: breadcrumb "← Semua event"; grid `lg:grid-cols-[1.1fr_0.9fr]` dengan kiri judul (`h1` nama event), eyebrow penyelenggara, dan deskripsi; kanan `<GlassPanel data-testid="event-summary" variant="spotlight">` berisi `Badge` status (tone helper), tanggal (`formatTanggalID`), lokasi, `Biaya per entry` via `formatRupiah(event.feePerEntry)`, jendela pendaftaran bila ada, cakupan, dan surat rekomendasi.
- Poster: bila ada, tampil di kolom kiri dengan `rounded-2xl border border-border object-cover`; tanpa poster tidak merusak layout.
- Blok CTA yang sudah ada dipindah ke dalam panel atau tepat di bawahnya; jangan ubah teks/kondisi.
- Kategori: heading "Kategori tanding" dan "Kategori seni" dengan jumlah baris (`Badge` netral) + `QuotaTable` yang sudah ada.
- `ResponsiveTable`: tambahkan `transition-colors hover:bg-surface-2/60` pada `<tr>` body (berlaku semua tabel, tanpa ubah API).

- [ ] **Step 7: Jalankan test terkait**

Run: `bun test tests/unit/format-currency.test.ts && bun run test:e2e -- e2e/public.spec.ts e2e/theme-layout.spec.ts`
Expected: PASS, termasuk test anonim/registran/ditutup.

- [ ] **Step 8: Commit**

```bash
git add lib/format/currency.ts tests/unit/format-currency.test.ts app/\(public\)/event/\[slug\]/page.tsx components/ui/responsive-table.tsx e2e/public.spec.ts
git commit -m "feat(public): restyle event detail with glass summary"
```

---

### Task 5: Auth shell dan cara daftar

**Files:**
- Modify: `app/(auth)/layout.tsx`
- Modify: `app/(public)/cara-daftar/page.tsx`
- Modify: `e2e/showcase.spec.ts`

**Interfaces:**
- Consumes: `GlassPanel`.
- Produces: `data-testid="auth-shell"` pada panel form auth.

- [ ] **Step 1: Tambah assertion auth shell yang gagal**

Di `e2e/showcase.spec.ts`:

```ts
test("shell auth memakai panel glass dan toggle tema tetap ada", async ({ page }) => {
  await page.goto("/masuk");
  await expect(page.getByTestId("auth-shell")).toBeVisible();
  await expect(page.getByTestId("theme-toggle")).toBeVisible();
});
```

- [ ] **Step 2: Jalankan e2e untuk memastikan gagal**

Run: `bun run test:e2e -- e2e/showcase.spec.ts`
Expected: FAIL karena `auth-shell` belum ada.

- [ ] **Step 3: Restyle shell auth**

`app/(auth)/layout.tsx`: tambahkan wrapper `hero-mesh` pada `<main>` (atau div latar absolut), pertahankan toggle di kanan atas, heading "Trisula Navatara"/"Portal Pendaftaran", dan ganti `<section>` menjadi `<GlassPanel data-testid="auth-shell" padding="lg" className="shadow-xl">`. Pastikan `min-h-screen` + padding tidak menimbulkan overflow 390px.

- [ ] **Step 4: Restyle cara daftar**

`app/(public)/cara-daftar/page.tsx`: pertahankan copy dan 5 langkah. Ubah daftar menjadi timeline: setiap langkah `<li>` memakai `GlassPanel` atau kartu solid dengan nomor di lingkaran `bg-primary-button text-primary-foreground`, garis penghubung `border-border`; CTA tetap "Buat akun" dan "Lihat event". Tambahkan `hero-mesh` pada header section bila tidak mengganggu keterbacaan.

- [ ] **Step 5: Jalankan test terkait**

Run: `bun run test:e2e -- e2e/showcase.spec.ts e2e/theme-layout.spec.ts e2e/theme-forms.spec.ts e2e/mobile.spec.ts`
Expected: PASS (termasuk input 16px dan target 44px).

- [ ] **Step 6: Commit**

```bash
git add app/\(auth\)/layout.tsx app/\(public\)/cara-daftar/page.tsx e2e/showcase.spec.ts
git commit -m "feat(auth): apply glass shell to auth and guide pages"
```

---

### Task 6: Dashboard akun sebagai pola

**Files:**
- Create: `components/ui/stat-tile.tsx`
- Create: `lib/registration/summary.ts`
- Create: `tests/unit/registration-summary.test.ts`
- Modify: `app/akun/page.tsx`
- Create: `app/akun/loading.tsx`
- Create: `e2e/dashboard.spec.ts`
- Modify: `components/ui/index.ts`

**Interfaces:**
- Consumes: `listUserSubmissions`, `GlassPanel`, `Badge`, `EmptyState`, `buttonClasses`.
- Produces:
  - `StatTile({ label, value, hint?, tone?, className?, ...props }: HTMLAttributes<HTMLDivElement> & { label: string; value: ReactNode; hint?: ReactNode; tone?: "neutral" | "primary" | "success" | "warning" | "danger" })`
  - `summarizeSubmissions(rows: Array<{ status: string; invoiceStatus: string | null }>): { total: number; awaiting: number; unpaid: number }`

- [ ] **Step 1: Tulis test ringkasan pendaftaran yang gagal**

Buat `tests/unit/registration-summary.test.ts`:

```ts
import { expect, test } from "bun:test";
import { summarizeSubmissions } from "../../lib/registration/summary";

test("menghitung total, menunggu verifikasi, dan tagihan belum lunas", () => {
  const summary = summarizeSubmissions([
    { status: "submitted", invoiceStatus: "unpaid" },
    { status: "draft", invoiceStatus: null },
    { status: "verified", invoiceStatus: "paid" },
  ]);
  expect(summary).toEqual({ total: 3, awaiting: 1, unpaid: 1 });
});
```

- [ ] **Step 2: Jalankan test untuk memastikan gagal**

Run: `bun test tests/unit/registration-summary.test.ts`
Expected: FAIL karena modul belum ada.

- [ ] **Step 3: Implementasikan helper dan `StatTile`**

`summarizeSubmissions`: `awaiting` = `status === "submitted"`, `unpaid` = `invoiceStatus === "unpaid"`.

`StatTile`: kartu `rounded-2xl border border-border bg-surface p-4`, label `text-xs font-medium uppercase tracking-wide text-muted`, nilai `mt-1 text-2xl font-semibold tabular-nums text-foreground` dengan aksen tone (garis kiri `border-l-2` atau teks tone), hint `mt-1 text-xs text-muted`, dan spread `...props` agar `data-testid` dari pemanggil terpasang. Ekspor dari `components/ui/index.ts`.

Run: `bun test tests/unit/registration-summary.test.ts`
Expected: PASS.

- [ ] **Step 4: Tulis e2e dashboard yang gagal**

Buat `e2e/dashboard.spec.ts` mengikuti pola login `e2e/public.spec.ts`. Seed user ber-password, organizer approved, 1 event, 2 submissions (satu `submitted` + invoice `unpaid`, satu `draft`), dan satu user tanpa submission. Test:

```ts
test("dashboard menampilkan stat tile dan pendaftaran terbaru", async ({ page }) => {
  await login(page, USER.username, PASSWORD);
  await expect(page.getByTestId("stat-total")).toContainText("2");
  await expect(page.getByTestId("stat-awaiting")).toContainText("1");
  await expect(page.getByTestId("stat-unpaid")).toContainText("1");
  await expect(page.getByText("Kejuaraan Dashboard")).toBeVisible();
  await expect(page.getByRole("link", { name: "Pendaftaran saya" })).toBeVisible();
});

test("dashboard kosong memberi arahan", async ({ page }) => {
  await login(page, EMPTY_USER.username, PASSWORD);
  await expect(page.getByText("Belum ada pendaftaran")).toBeVisible();
  await expect(page.getByRole("link", { name: "Lihat event" })).toBeVisible();
});
```

- [ ] **Step 5: Jalankan e2e untuk memastikan gagal**

Run: `bun run test:e2e -- e2e/dashboard.spec.ts`
Expected: FAIL karena stat tile/empty state baru belum ada.

- [ ] **Step 6: Rakit ulang dashboard**

`app/akun/page.tsx`:
- `const submissions = await listUserSubmissions(auth.user.id);` (tanpa limit), `const summary = summarizeSubmissions(submissions);`, `const recent = submissions.slice(0, 5);`.
- Pertahankan alert password/daftar, `PageHeader` (eyebrow "Akun", sapaan), dan semua tautan aksi.
- Stat grid `grid gap-3 sm:grid-cols-3`: `StatTile data-testid="stat-total"` ("Total pendaftaran", `summary.total`, hint "Semua status", tone primary), `stat-awaiting` ("Menunggu verifikasi", tone warning), `stat-unpaid` ("Tagihan belum lunas", tone danger).
- Quick actions: kartu tautan "Profil atlet", "Pendaftaran saya", "Ganti password" dengan ikon inline SVG dan hover lift.
- Preview "Pendaftaran terbaru": list kartu dengan nama event, status badge (map status → tone: submitted warning, verified/success, rejected/danger, completed/success, draft/cancelled neutral), status invoice, tautan ke `/akun/pendaftaran/{id}`. Bila kosong: `EmptyState` dengan teks "Belum ada pendaftaran..." dan aksi "Lihat event" ke `/event`.

`app/akun/loading.tsx`: skeleton sapaan + 3 kotak stat + 3 baris list.

- [ ] **Step 7: Jalankan test terkait**

Run: `bun test tests/unit/registration-summary.test.ts && bun run test:e2e -- e2e/dashboard.spec.ts e2e/theme-layout.spec.ts e2e/theme.spec.ts`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add components/ui/stat-tile.tsx components/ui/index.ts lib/registration/summary.ts tests/unit/registration-summary.test.ts app/akun/page.tsx app/akun/loading.tsx e2e/dashboard.spec.ts
git commit -m "feat(account): apply showcase pattern to account dashboard"
```

---

### Task 7: Navbar glass bersama

**Files:**
- Modify: `components/nav/AppNav.tsx`
- Modify: `components/nav/MobileNav.tsx`

**Interfaces:**
- Consumes: existing `ThemeToggle`, `buttonClasses`, `NavLink`, `NavUser`.
- Produces: no new exports; structure/testid unchanged.

- [ ] **Step 1: Restyle `AppNav`**

Header menjadi `sticky top-0 z-30 border-b border-border/70 bg-background/70 backdrop-blur-xl`. Logo: pertahankan teks "Trisula" dan tanda berlian; beri `text-primary` + `shadow`. Link desktop tetap `rounded-full px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-foreground`. Kelompok kanan tetap berisi `ThemeToggle`, identitas user, tombol Keluar, atau Masuk/Daftar. Jangan ubah urutan/struktur mobilenya.

- [ ] **Step 2: Restyle panel mobile**

Panel tetap `absolute inset-x-0 top-full z-40` dengan `bg-background/95 backdrop-blur-xl`; beri `max-h-[calc(100dvh-4rem)] overflow-y-auto` dan padding aman. Jangan ubah `data-testid`, `aria-*`, atau handler Escape/pointer.

- [ ] **Step 3: Jalankan test terkait**

Run: `bun run test:e2e -- e2e/navigation.spec.ts e2e/theme.spec.ts e2e/theme-layout.spec.ts e2e/mobile.spec.ts`
Expected: PASS; tidak ada scroll horizontal, toggle tetap persisten, menu mobile tetap bisa dibuka/ditutup.

- [ ] **Step 4: Commit**

```bash
git add components/nav/AppNav.tsx components/nav/MobileNav.tsx
git commit -m "feat(nav): polish shared navigation with glass surface"
```

---

### Task 8: Verifikasi menyeluruh dan QA visual

**Files:**
- No new files; fix regressions in files already touched.

- [ ] **Step 1: Audit warna dan tipe**

Run: `bun run check:theme && bunx tsc --noEmit`
Expected: `No literal palette colors found.` dan tidak ada error TypeScript.

- [ ] **Step 2: Unit test dan build**

Run: `bun test && bun run build`
Expected: semua PASS; build sukses tanpa warning baru.

- [ ] **Step 3: E2E terpilih lalu penuh**

Run: `bun run test:e2e -- e2e/showcase.spec.ts e2e/dashboard.spec.ts e2e/public.spec.ts e2e/theme.spec.ts e2e/theme-forms.spec.ts e2e/theme-layout.spec.ts e2e/theme-screenshots.spec.ts e2e/mobile.spec.ts e2e/navigation.spec.ts`
Expected: PASS.

Run: `bun run test:e2e`
Expected: PASS (retry sekali bila ada stall dev server).

- [ ] **Step 4: QA manual Light/Dark**

Untuk setiap rute `/`, `/event`, `/event/<slug>`, `/cara-daftar`, `/masuk`, `/daftar`, `/akun`:
- Lebar 375, 768, 1280, 1440; cek tidak ada teks/tombol terpotong atau tabrakan.
- Light: glass tidak silau/kotor; border dan divider terlihat; teks muted tetap terbaca.
- Dark: aksen emas/cyan terukur; tidak ada blok yang terlalu menyala.
- Toggle tema: ganti → reload → pilihan bertahan; tidak ada flash; `html` class dan `color-scheme` benar.
- Keyboard: Tab melewati toggle, chip filter, kartu, CTA dengan focus ring terlihat.
- Reduced motion: tidak ada animasi hover/scale.
- Periksa screenshot `test-results/theme/{light,dark}-{home,event,masuk}.png`.

- [ ] **Step 5: Perbaiki temuan dan commit**

Perbaiki regresi di file terkait, ulangi Step 1–4 sampai bersih, lalu:

```bash
git add app components lib tests e2e docs
git commit -m "fix(ui): resolve aurora glass QA findings"
```
