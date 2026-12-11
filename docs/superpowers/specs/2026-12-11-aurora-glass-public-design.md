# Design — Aurora Glass: Permukaan Publik + Dashboard Akun

**Tanggal:** 2026-12-11
**Status:** Disetujui
**Cakupan:** halaman publik + dashboard akun sebagai pola
**Topik:** Restyle visual Light/Dark dengan glassmorphism terukur

---

## 1. Intent

Portal sudah memiliki token Light/Dark, skrip anti-flash, toggle persisten
(`trisula-theme`), dan primitif UI. Permukaan publiknya masih datar: hero teks
dan kartu polos. Restyle ini menaikkan kualitas visual ke bahasa
*high-contrast + glassmorphism* yang terukur, sehingga event mudah dipindai dan
portal terasa modern — tanpa mengubah alur, API, atau data.

## 2. Goals

1. Satu bahasa visual untuk beranda, `/event`, detail event, auth,
   `/cara-daftar`, dan dashboard akun.
2. Light/Dark sama-sama disengaja: glass bersih di terang, aksen neon terukur
   di gelap.
3. Showcase event, spotlight, panel status/filter interaktif, preview data
   dengan state loading/kosong/hover/focus.
4. Semua warna lewat token; `bun run check:theme` tetap lolos.

## 3. Non-goals

- Halaman org/platform, wizard pendaftaran, logika invoice/verifikasi.
- Navigasi/IA baru, copy bisnis baru, library komponen/ikon baru.
- Toggle tema baru atau perubahan mekanisme penyimpanan tema.

## 4. Anti-goals

- Glass di semua kartu sehingga blur bertumpuk, lambat, dan "kotor".
- Teks di atas poster tanpa scrim.
- Klaim data palsu (jumlah atlet, countdown) — hanya data nyata dari
  `listPublicEvents`/`getPublicQuota`.
- Mengubah `data-testid`, teks CTA yang diuji e2e, atau JSON-LD `SportsEvent`.
- Warna hardcoded atau arbitrary color di TSX.

## 5. Pendekatan

- **A. Aurora Glass (dipilih):** emas Trisula tetap primary; cyan-ion sebagai
  aksen sekunder; glass hanya di lapisan depth; kartu grid tetap solid.
- **B. Neon Arena (ditolak):** dampak tinggi, tetapi kontras/light mode rawan
  dan menabrak brand emas.
- **Editorial sharp (ditolak):** bertentangan dengan permintaan glassmorphism.

## 6. Sistem desain

### 6.1 Token baru (`app/globals.css`, dipetakan via `@theme inline`)

| Token | Light | Dark |
|---|---|---|
| `--surface-elevated` | `#ffffff` | `#162139` |
| `--glass` | `rgba(255,255,255,.72)` | `rgba(255,255,255,.055)` |
| `--glass-strong` | `rgba(255,255,255,.86)` | `rgba(255,255,255,.085)` |
| `--glass-border` | `rgba(14,23,38,.10)` | `rgba(255,255,255,.12)` |
| `--glass-shadow` | `0 18px 40px -28px rgba(14,23,38,.35)` | `0 24px 60px -32px rgba(0,0,0,.75)` |
| `--glass-inset` | `inset 0 1px 0 rgba(255,255,255,.65)` | `inset 0 1px 0 rgba(255,255,255,.06)` |
| `--accent-2` | `#0e7490` | `#22d3ee` |
| `--accent-2-soft` | `rgba(14,116,144,.10)` | `rgba(34,211,238,.14)` |
| `--hero-mesh` | radial gradient emas+cyan ≤10% | radial gradient emas+cyan ≤22% |
| `--overlay-scrim` | gradient gelap untuk teks di poster | sama |

Token `--primary*`, status, `--muted`, dan `--border` **tidak diubah** agar
halaman lain aman.

### 6.2 Aturan glass

- Maksimal 4–6 elemen blur per viewport: navbar, panel status hero, spotlight,
  filter bar. Kartu showcase memakai `bg-surface` solid + border + hover lift.
- `backdrop-filter: blur(14px)`, border 1px, inset highlight.
- Fallback `@supports not (backdrop-filter)` → `--surface-elevated` solid.
- Glass hanya di atas `--hero-mesh`/poster, bukan latar polos.
- Light: opacity 72–86%, border bertint gelap, tanpa glow.
  Dark: opacity 5,5–8,5%, border terang tipis.
- Teks di atas poster selalu memakai `--overlay-scrim`.

### 6.3 Tipografi & ritme

Space Grotesk + Inter tetap. Display hero `clamp(2.5rem, 6vw, 4.25rem)`,
tracking ketat; angka statistik `tabular-nums`; label kapital hanya untuk
eyebrow/penyelenggara. Ritme 4/8px, radius kartu 16px, kontrol 10px.

### 6.4 Gerak

Transisi 150–220ms ease-out; hover `translateY(-2px)` + border; tanpa scale
atau animasi layout. `prefers-reduced-motion` global dipertahankan.

## 7. Komponen

Baru di `components/ui/`:

- `GlassPanel` — varian `panel | spotlight`, fallback solid.
- `ShowcaseCard` — poster lazy (aspect 4/5), scrim, badge status, penyelenggara,
  nama, tanggal/lokasi, aksi cepat.
- `StatTile` — label, nilai, hint, tone.
- `Skeleton` — untuk `loading.tsx`.

Baru di `components/event/`:

- `EventExplorer` (client) — pencarian + chip status (`aria-pressed`), hitung
  hasil live; state lokal, tanpa ubah URL/server.

Diubah minimal: `AppNav`/`MobileNav` (permukaan glass, struktur & testid tetap),
`ResponsiveTable` (hover baris).

## 8. Komposisi halaman

- **Beranda:** hero 2 kolom (copy + panel status glass berisi jumlah event
  dibuka, tanggal terdekat, 2 event terdekat) → spotlight event pertama
  (poster + scrim + info) → grid 3 showcase → 3 langkah "cara daftar" → trust
  strip (multi-penyelenggara, verifikasi, ekspor paket) → CTA.
- **`/event`:** header + pencarian/chip + jumlah hasil → grid 1/2/3 kolom →
  empty state "tidak ada hasil" dengan reset; state "belum ada event".
- **Detail event:** header + panel info glass (status, tanggal, lokasi, biaya,
  jendela pendaftaran) + poster; deskripsi; tabel kategori tanding & seni
  (ResponsiveTable, hover); CTA dengan teks dan kondisi yang sama
  (`Masuk untuk mendaftar`, `Daftar sekarang`,
  `Pendaftaran ditutup untuk event ini.`). JSON-LD tidak disentuh.
- **Auth & cara-daftar:** panel glass di atas mesh; form/step tetap primitif
  yang ada.
- **Dashboard akun (pola):** sapaan + 3 `StatTile` (pendaftaran, menunggu
  verifikasi, tagihan belum lunas) + preview pendaftaran terbaru dengan badge +
  quick actions + empty state. Hitungan memakai `listUserSubmissions` tanpa
  limit lalu di-slice — perubahan query baca, bukan logika bisnis.

## 9. Aksesibilitas

Target kontras teks ≥4.5:1 di kedua mode (diukur lewat unit test token), ikon
≥3:1, focus ring 2px `--ring` + offset, target sentuh ≥44px, chip filter bisa
keyboard, tidak ada scroll horizontal di 390px (display clamp, `min-w-0`, chip
`overflow-x-auto`).

## 10. File tersentuh

`app/globals.css`; `app/(public)/page.tsx`, `event/page.tsx`,
`event/[slug]/page.tsx`, `cara-daftar/page.tsx`; `app/(auth)/layout.tsx`;
`app/akun/page.tsx` + `loading.tsx`; `event/loading.tsx`;
`components/ui/*` baru + `index.ts`; `components/event/EventExplorer.tsx`;
`components/nav/AppNav.tsx`, `MobileNav.tsx`;
`lib/format/event-status.ts`, `lib/format/currency.ts`,
`lib/public-events-summary.ts`, `lib/registration/summary.ts`;
`tests/unit/*`; `e2e/showcase.spec.ts`, `e2e/dashboard.spec.ts`.

## 11. Risiko & mitigasi

| Risiko | Mitigasi |
|---|---|
| Blur berat di mobile | Batasi jumlah glass, tanpa blur di kartu grid, fallback `@supports` |
| Glass terang terlihat kotor/silau | Putih 72–86% + border tint, tanpa neon, uji di atas mesh & poster |
| Teks poster tidak terbaca | Scrim + badge solid |
| E2E regresi | Pertahankan copy/testid; jalankan `public`, `theme*`, `mobile`, `navigation` |
| Warna literal lolos | Semua via token; `bun run check:theme` |
| Scroll horizontal 390px | Uji theme-layout; clamp & min-w-0 |
| Query dashboard lebih berat | Satu query baca tanpa limit; data pengguna berskala kecil |

## 12. Verifikasi

`bun run check:theme` → `bun test` → `bun run build` → e2e terpilih (`public`,
`theme`, `theme-forms`, `theme-layout`, `theme-screenshots`, `mobile`,
`navigation`, `showcase`, `dashboard`) → manual 375/768/1280/1440 × light/dark
(toggle, reload, anti-flash, keyboard, reduced motion, kontras).

## 13. Keputusan

1. Dashboard pola = **akun**, bukan org.
2. Aksen sekunder **cyan-ion**, bukan neon lime.
3. Filter client-side lokal, tanpa URL state.
4. Tanpa dependency baru (ikon inline SVG).
5. Halaman org/platform tidak disentuh selain nav bersama.
6. Biaya per entry ditampilkan di panel info detail event.

## 14. Revisi saat implementasi (2026-12-11)

- Navbar dibuat solid, bukan glass; `backdrop-filter` dibatasi ke panel status hero
  dan spotlight (dua permukaan) agar tetap terbaca dan tidak menumpuk blur.
- Bagian "tiga langkah" di beranda dihapus; trust strip menjadi satu panel tiga
  kolom, bukan tiga kartu identik.
- `StatTile` memakai titik warna sebagai aksen, bukan garis kiri berwarna.
- Poster event memakai fallback inisial bila file poster hilang atau gagal dimuat.
- Poster detail memakai `object-contain` agar poster utuh, tidak ter-crop.
- Daftar "Event mendatang" dan "Berikutnya" hanya menampilkan event `published`
  bertanggal hari ini atau setelahnya.
- Error boundary ditambahkan untuk grup publik, `/event`, dan `/akun`; loading
  dashboard memakai `Suspense`, bukan `loading.tsx` segmen, agar `notFound()` dan
  redirect pada rute anak tetap benar.
- Label pencarian event dibuat terlihat; aturan `cursor: pointer` global untuk
  kontrol yang dapat digunakan.

