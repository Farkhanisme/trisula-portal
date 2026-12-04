# Design — Restyle UI Trisula Portal (Terang & Gelap)

**Tanggal:** 2026-12-04
**Status:** Menunggu persetujuan
**Topik:** Restyle tampilan + sistem tema terang/gelap
**Hubungan:** Menggantikan gaya gelap-saja yang saat ini hardcoded. Tidak mengubah alur/navigasi.

---

## 1. Intent (kenapa)

Portal ini dipakai user baru yang belum pernah membuka aplikasi. Masalah yang
dilaporkan: tampilan membingungkan dan belum punya mode terang. Tujuan restyle
ini: menyamakan bahasa visual di seluruh aplikasi, membuat hierarki jelas
sehingga user baru tahu harus melihat ke mana, dan menyediakan mode terang
(default) serta gelap.

Fokus fase ini **hanya tampilan**. Struktur navigasi dan alur halaman tidak
diubah (menyusul di fase terpisah).

## 2. Tujuan

1. Satu bahasa visual konsisten di semua area (publik, akun, organizer, platform, auth).
2. Mode **terang** sebagai default untuk pengunjung baru, plus mode **gelap**.
3. Hierarki visual jelas: judul, aksi utama, status, dan teks pendukung mudah dibedakan.
4. Semua warna, jarak, dan tipografi berasal dari token — tidak ada lagi warna hardcoded di halaman.
5. Aksesibilitas terjaga di kedua mode (kontras, fokus keyboard, reduced motion).

## 3. Non-tujuan (di luar fase ini)

- Mengubah struktur navigasi, label menu, atau IA.
- Mengubah alur pendaftaran/verifikasi/pembayaran (logika & urutan halaman tetap).
- Menambah library komponen pihak ketiga (shadcn/Radix). Primitif dibuat sendiri.
- Kustomisasi tema per-organizer.
- Mengganti copy di luar kebutuhan tampilan.

## 4. Anti-tujuan (dianggap gagal walau "jalan")

- Tema berkedip (flash) saat halaman dimuat.
- Ada sisa warna hardcoded `slate-950/amber` yang membuat halaman tampak setengah jalan.
- Inkonsistensi: tombol/kartu/status berbeda gaya antar halaman.
- Kontras tidak lolos di salah satu mode.
- Regresi pada E2E / fungsional.

## 5. Pendekatan

Tiga arah gaya ditimbang: **A. Federasi Modern** (netral + aksen), **B. Arena Gelap**
(dark-first, berani), **C. Editorial Institusional** (monokrom dokumen).

Dipilih **A**, karena aplikasi ini punya dua wajah sekaligus — permukaan publik
untuk promosi dan permukaan kerja yang padat. A memberi keterbacaan di data
padat sekaligus karakter untuk halaman publik. B berisiko di area kerja; C
kurang memberi branding untuk halaman publik.

Di dalam A, nuansa aksen **emas tua (antique gold)** dipilih dari tiga varian
(emas tua / emas cerah / emas+merah). Emas tua terkesan tenang dan resmi.

## 6. Sistem Desain

### 6.1 Token warna semantik

Satu set token; nilai berbeda untuk mode terang dan gelap. Token dipetakan ke
utilitas Tailwind 4 via `@theme inline`.

| Token | Terang | Gelap | Fungsi |
|---|---|---|---|
| `--background` | `#f7f8fa` | `#0a1020` | latar halaman |
| `--surface` | `#ffffff` | `#111a2e` | kartu/permukaan |
| `--surface-2` | `#eef1f6` | `#182338` | permukaan sekunder/sel tabel |
| `--border` | `#e1e6ee` | `#27344e` | garis |
| `--foreground` | `#0e1726` | `#e9eef7` | teks utama |
| `--muted` | `#5b6b82` | `#93a1b8` | teks pendukung |
| `--primary` | `#a86a08` | `#f0b429` | aksi utama/aksen |
| `--primary-hover` | `#8f5a06` | `#f7c548` | hover aksi utama |
| `--primary-foreground` | `#ffffff` | `#231703` | teks di atas primary |
| `--primary-soft` | `#f7e9cb` | `rgba(240,180,41,.14)` | latar aksen lembut |
| `--ring` | `#a86a08` | `#f0b429` | cincin fokus |

Warna status (punya varian soft-bg + teks; keduanya mode):

| Status | Terang (teks) | Gelap (teks) |
|---|---|---|
| Berhasil/Terverifikasi | `#0e8f63` | `#5fd0a3` |
| Menunggu | `#b45309` | `#fbbf24` |
| Ditolak/Bahaya | `#dc2626` | `#f87171` |
| Proses/Info | `#2563eb` | `#60a5fa` |

Status diekspos sebagai token turunan `--color-success`, `--color-warning`,
`--color-danger`, `--color-info`, masing-masing dengan varian `-soft` (latar)
dan `-foreground` (teks), supaya tidak ada angka warna literal di komponen.

### 6.2 Tipografi

- **Judul/display:** Space Grotesk (500/600/700).
- **Isi/UI:** Inter (400/500/600).
- Dimuat via `next/font` (di-host sendiri, tanpa request runtime ke Google).
- Skala: h1 `clamp(1.75rem, 4vw, 2.4rem)`, h2 `1.35rem`, h3 `1.05rem`,
  body `0.95rem` (tinggi baris 1.5–1.6), kecil `0.82rem`, label `0.72rem`.
- Label kecil **bukan** serba huruf kapital; huruf kapital ber-tracking hanya
  untuk nama penyelenggara/penanda bagian, dipakai hemat.

### 6.3 Bentuk & ruang

- Radius berbeda menurut hierarki: kartu `14–16px`, kontrol `10px`, pill `999px`.
- Bayangan sangat tipis pada kartu; garis `1px` `--border` sebagai pemisah utama.
- Kontainer lebar maksimum, konten rata kiri, padding halaman `px-6 py-12`.
- Jarak antar-seksi konsisten (`space-y-6`).

### 6.4 Komponen primitif (dibuat sendiri)

`Button` (primary/secondary/ghost/danger; ukuran sm/md), `Card`, `Input`,
`Select`, `Textarea`, `Field` (label + pesan error per kolom), `Badge`/`StatusPill`,
`Alert` (info/berhasil/menunggu/bahaya), `Stepper`, `Table` wrapper, `EmptyState`,
`PageHeader`. Semua memakai token; tidak ada nilai warna literal di dalamnya.

## 7. Perilaku tema (terang/gelap)

- **Default: terang** untuk semua pengunjung, termasuk yang belum punya preferensi.
  Preferensi sistem (`prefers-color-scheme`) **diabaikan** — default selalu terang.
- Toggle di header (client component), tampil juga di header publik agar pengunjung
  baru bisa mencoba mode gelap. Pilihan disimpan di `localStorage`
  (`trisula-theme = "light" | "dark"`).
- Untuk mencegah kedip: skrip inline kecil di `<head>` yang menambahkan
  `class="dark"` ke `<html>` bila pilihan tersimpan = gelap, sebelum paint.
  Karena default terang, pengunjung baru tidak berkedip.
- `color-scheme` di-set agar kontrol bawaan browser (scrollbar, select) ikut sesuai.
- Tidak ada override per-halaman: tema berlaku global.

## 8. Cara implementasi (garis besar)

1. `app/globals.css`: definisikan variabel `:root` (terang) dan `.dark` (gelap);
   petakan ke `@theme inline` (`--color-background`, `--color-foreground`,
   `--color-primary`, dst.); tambahkan `@custom-variant dark` untuk mode berbasis
   class; pertahankan `::selection`.
2. `app/layout.tsx`: muat font via `next/font`, pasang skrip anti-kedip,
   set `<body>` memakai `bg-background text-foreground`.
3. Tambah komponen: `ThemeToggle`, dan folder `components/ui/` berisi primitif.
4. Migrasi seluruh `app/**/*.tsx` dan `components/**/*.tsx` dari kelas warna
   literal (`slate-*`, `amber-*`) ke token semantik + primitif.
5. Bersihkan sisa kelas lama dan pastikan tidak ada `slate-950`/`amber-` tersisa
   di halaman.

## 9. Cakupan file

- `app/globals.css`, `app/layout.tsx`.
- 5 layout: `(public)`, `(auth)`, `akun`, `org`, `platform`.
- ±37 halaman `app/**/page.tsx`.
- 7 komponen `components/**/*.tsx`.
- Baru: `components/theme/ThemeToggle.tsx`, `components/ui/*`.

## 10. Risiko & mitigasi

| Risiko | Mitigasi |
|---|---|
| Ada warna lama yang terlewat | Inventaris kelas lewat grep; audit akhir "nol sisa literal". |
| Kedip tema saat load | Skrip inline pre-paint + default terang. |
| Regresi E2E/fungsional | Jalankan `bun test` + `bun run test:e2e` (mode terang); uji manual mode gelap. |
| Kontras gagal | Cek rasio teks/latar kedua mode; status pakai soft-bg + teks kuat. |
| Radius/bayangan jadi seragam (tampak generik) | Radius & bayangan dibedakan per hierarki di panduan komponen. |

## 11. Yang diserahkan ke builder

- Ukuran tepat & nama utility Tailwind untuk tiap primitif.
- Detail hover/disabled/focus tiap tombol.
- Struktur folder final `components/ui/`.
- Urutan migrasi halaman (mana lebih dulu).
- Penyelesaian teknis mode gelap Tailwind 4 bila ada kendala versi.

## 12. Keputusan yang sudah diambil

- Arah gaya **A**, aksen **emas tua**.
- Default **terang**; toggle tersimpan di `localStorage`.
- Font **Space Grotesk + Inter** via `next/font`.
- Cakupan **seluruh halaman** + komponen; **tanpa** perubahan navigasi/alur.
