# Portal Mobile-Friendly (Semua Peran) — Design

**Tanggal:** 2026-12-06
**Status:** Disetujui untuk dijadikan acuan implementasi

## Intent

Portal pendaftaran ini dipakai pendaftar lewat HP, sementara halaman
organizer dan platform admin juga perlu bisa dioperasikan di layar kecil.
Saat ini sebagian halaman sudah responsif (grid `sm:grid-cols-*`) dan ada
e2e anti-scroll horizontal untuk 5 halaman publik di 390px, tetapi pola
navigasi, tabel, dan ukuran kontrol belum ramah sentuh, terutama di halaman
akun, organizer, dan platform.

## Goals

- Semua peran (pendaftar, organizer, platform admin) bisa menyelesaikan
  tugas inti di lebar 320–414px tanpa scroll horizontal halaman, tanpa teks
  terpotong, dan tanpa zoom paksa saat mengisi form.
- Tampilan desktop (≥1024px) tetap seperti sekarang.
- Satu pola konsisten untuk navigasi mobile, tabel, form, dan aksi.

## Non-Goals

- Bukan redesain visual/brand; warna, font, dan struktur desktop tidak
  berubah.
- Bukan aplikasi native atau PWA.
- Tidak mengubah alur bisnis, skema data, atau API.
- Tidak menambah dependency runtime baru.

## Constraints

- Next.js 15 (App Router), React 19, Tailwind CSS v4, Bun.
- Breakpoint acuan: base < 640px, `sm` 640px, `md` 768px, `lg` 1024px.
- Input/select/textarea minimal 16px di bawah `sm` agar iOS Safari tidak
  auto-zoom saat fokus.
- Target sentuh minimal 44px untuk kontrol interaktif di perangkat sentuh.
- Scroll horizontal hanya boleh terjadi di dalam pembungkus tabel yang
  memang padat (log audit), bukan di level halaman.
- Harus lulus: `bun test`, `bunx tsc --noEmit`, `bunx playwright test`,
  `bun run check:theme`.
- Jangan menjalankan `bun run db:migrate` tanpa sadar: `.env.local`
  menunjuk Turso remote.

## Approaches

1. **Patch terarah** — hanya perbaiki nav, tabel, kontrol, dan lebar tetap
   yang paling merusak. Risiko paling kecil, tetapi halaman admin tetap
   sempit dan hasilnya tidak konsisten.
2. **Primitif responsif + sapu seluruh halaman (dipilih)** — bangun
   `PageContainer`, `MobileNav`, `ResponsiveTable`, `ActionBar`, dan
   perombakan kontrol, lalu migrasikan semua halaman. Konsisten, memakai
   design system yang ada, mudah diuji; perlu regression test desktop.
3. **Redesain mobile-first** — bottom navigation, wizard multi-layar,
   halaman mobile khusus. UX terbaik, tetapi perubahan besar dan risiko
   regresi tinggi.

Dipilih **Opsi 2** dengan sedikit elemen Opsi 3 hanya di alur pendaftaran
(action bar sticky, kartu atlet bisa dilipat, ringkasan biaya sticky).

## Keputusan yang Diambil

- `md` (768px) menjadi titik ganti navigasi dan tabel.
- Halaman daftar akun/organizer/platform memakai kartu di mobile; hanya log
  audit yang tetap tabel dengan `overflow-x-auto`.
- Header tidak sticky; hanya action bar form yang sticky.
- Lebar konten dipertahankan lewat varian `PageContainer`, bukan angka baru.
- Ganti `overflow-hidden` pada pembungkus tabel menjadi pola tabel desktop +
  daftar kartu mobile.

## Bagaimana

### 1. Fondasi

- `components/ui/container.tsx` — `PageContainer` dengan varian lebar
  `narrow` (max-w-2xl), `default` (max-w-3xl), `wide` (max-w-4xl),
  `xwide` (max-w-5xl), padding `px-4 py-8 sm:px-6 sm:py-12`,
  `space-y-6`.
- `components/nav/MobileNav.tsx` — panel menu untuk < `md`; berisi link,
  nama/role, dan tombol Keluar. `AppNav` tetap merender nav desktop.
- `components/ui/responsive-table.tsx` — komponen server; desktop tabel,
  mobile daftar kartu berlabel. Props `columns`, `rows`, `minWidth`,
  `empty`, `ariaLabel`.
- `components/ui/action-bar.tsx` — bar aksi sticky bawah dengan padding
  aman `env(safe-area-inset-bottom)`.
- `components/ui/button.tsx` — ukuran `sm` minimal 44px di < `sm`;
  `md` minimal 44px.
- `components/ui/input.tsx`, `select.tsx`, `textarea.tsx` — `text-base`
  di < `sm`, `sm:text-sm`, minimal 44px di < `sm`.
- `app/layout.tsx` — `viewport` export eksplisit.
- `app/globals.css` — `-webkit-text-size-adjust: 100%`, `min-height: 100dvh`.
- String panjang (invoice, NIK, username, slug) memakai `break-words`/`break-all`.

### 2. Per peran

- **Publik & auth:** poster event jadi thumbnail di mobile, tabel kuota
  jadi kartu, heading `text-3xl sm:text-4xl`, kartu auth `p-5 sm:p-6`.
- **Pendaftar:** wizard dengan kartu atlet yang bisa dilipat, action bar
  sticky, ringkasan total di action bar, checkbox 20px, `inputMode`/
  `autocomplete`; daftar atlet dan pendaftaran jadi kartu; detail
  pendaftaran menghapus `w-72!`; tagihan menumpuk vertikal.
- **Organizer:** nav mobile; daftar event, staf, dan verifikasi jadi kartu;
  form kategori dari grid 6 kolom menjadi `sm:grid-cols-2 lg:grid-cols-3`
  dan bisa dilipat; `w-24` menjadi `w-full sm:w-24`; log audit memakai
  `min-w`.
- **Platform admin:** statistik 2 kolom di mobile; daftar penyelenggara
  jadi kartu; detail penyelenggara form full-width; audit tetap tabel
  dengan `min-w`.

### 3. Pengujian

- Perluas test mobile (`e2e/mobile.spec.ts`) ke semua peran di lebar
  320/360/390/414/768: tidak ada overflow halaman, kontrol utama ≥44px,
  input ≥16px di < 640, dan kartu mobile terlihat pada halaman tabel.
- E2E lama (`e2e/theme-layout.spec.ts`, `e2e/theme.spec.ts`) tetap lulus.
- Regression desktop: screenshot/suite desktop lama tidak berubah.

## Risks

- **Regresi desktop** saat mengubah kelas bersama. Dijaga dengan
  mempertahankan kelas desktop dan menjalankan suite lama.
- **Kehilangan informasi** saat tabel menjadi kartu. Dijaga dengan
  `columns` eksplisit dan `mobileLabel` untuk setiap kolom.
- **Form di dalam tabel** (reset password, hapus staf) harus tetap valid
  saat dipindah ke kartu; tidak boleh ada `<form>` bersarang.
- **Action bar sticky menutupi konten**; beri jarak bawah dan safe-area.
- **iOS auto-zoom**; input minimal 16px di < 640.

## Yang Diserahkan ke Builder

- Detail markup kartu per halaman mengikuti informasi yang ada di tabel.
- Urutan atribut dan penamaan variabel mengikuti pola file sekitar.
- Penambahan seed/fixture e2e mengikuti pola `e2e/full-flow.spec.ts`.
