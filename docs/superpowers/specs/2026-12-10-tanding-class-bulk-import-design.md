# Desain: Input Kelas Tanding Massal dan Tampilan Bobot

**Tanggal:** 2026-12-10
**Status:** Disetujui

## Tujuan

Mempercepat konfigurasi kelas tanding. Penyelenggara dapat menempel tabel
kelas dari Excel/Word/PDF atau mengetik banyak baris sekaligus. Atlet melihat
bobot kelas saat memilih kategori di wizard.

## Latar belakang

Halaman `app/org/event/[id]/kategori/page.tsx` hanya menyediakan form satu
kelas per submit, diikuti redirect dan reload penuh. Memasukkan 10–30 kelas
berarti 10–30 kali mengisi dan menunggu. Kolom `weight_min` dan `weight_max`
sudah ada sejak migrasi `0001`, dipakai ekspor, dan dibaca aksi create, tetapi
tidak pernah ditampilkan di form. Wizard juga hanya menampilkan nama kelas.

## Pendekatan yang dipertimbangkan

1. **Editor tabel cepat** — banyak baris, satu kali simpan, tanpa reload.
2. **Tempel satu tabel per kategori usia** — parser membaca teks tempelan.
3. **Tempel seluruh dokumen dengan pemecahan grup otomatis.**

Opsi 1 dan 2 dipilih. Opsi 3 ditolak karena pemecahan grup berbasis heuristik
rapuh dan menambah permukaan kesalahan.

## Perilaku

### Editor di halaman konfigurasi

- Di bagian **Kelas tanding** ada editor dengan pilihan kategori usia dan
  target jenkel (Putra / Putri / Putra & Putri).
- Kotak tempel menerima teks dari Excel, Word, atau PDF.
- Tombol **Proses tempelan** mengubah teks menjadi tabel pratinjau yang dapat
  diedit: nama, berat min, berat max, fee override, kuota, centang Putra/Putri.
- Tombol **Tambah baris** menambah baris kosong di tabel yang sama.
- Tombol **Simpan N kelas** mengirim semua baris dalam satu aksi server.
- Duplikat (kategori usia + jenkel + nama, case-insensitive dan spasi
  dinormalkan) ditandai dan dilewati, lalu dilaporkan jumlahnya.
- Baris tidak valid (nama kosong, berat tidak berpasangan, min ≥ max, tanpa
  jenkel) tidak dapat disimpan.

### Parser

Fungsi murni `parseTandingClassText(text)` di
`lib/validation/tanding-class-import.ts`.

- Menormalkan NBSP, en dash/em dash/minus menjadi `-`, dan spasi ganda.
- Mencocokkan `(Under )?(Kelas )?X (min–max Kg)`, termasuk `KG`, `Kg.`, spasi
  di dalam kurung, dan tanda kurung yang hilang pada kolom kanan yang terpotong.
- Menggabungkan kemunculan ganda berdasarkan huruf kelas + rentang berat, lalu
  memilih label terpanjang (`Kelas A` menang atas `A`).
- Menyimpan label tanpa rentang: `Under Kelas A`.
- Mengembalikan `occurrences` untuk penanda "ditemukan sekali" di pratinjau.

### Penyimpanan

- Satu baris pratinjau dengan dua centang menjadi dua record
  `event_tanding_classes` (Putra dan Putri); tidak ada nilai `Keduanya`.
- `weight_min` dan `weight_max` harus berpasangan atau dikosongkan keduanya.
- Maksimal 200 baris per batch.
- Event beku tetap boleh menambah kelas; setiap kelas baru diaudit satu log,
  konsisten dengan `createTandingClass`.
- Kategori usia dapat ditambah massal (satu nama per baris); duplikat
  case-insensitive dilewati dan `order_index` melanjutkan nilai maksimum.

### Tampilan bobot

- Helper `formatClassWeight(min, max)` menghasilkan `24–26 Kg`.
- Wizard menampilkan `Under Kelas A · 24–26 Kg`, baik pada pemilih kategori
  maupun ringkasan tinjauan.
- Tabel kuota halaman publik event menampilkan bobot di samping nama kelas.
- Ringkasan kelas di halaman konfigurasi menampilkan bobot.

### Edit kelas

Form edit per kelas menampilkan berat min/max. Aksi update membaca kedua field,
menolak isian satu sisi, dan menolak min ≥ max. Mengosongkan keduanya menghapus
bobot.

## Non-goals

- Tidak ada import kategori seni pada iterasi ini.
- Tidak ada isian berat badan atlet; atlet hanya memilih kelas.
- Tidak ada file upload PDF/Excel; input berupa tempel teks.
- Tidak ada perubahan skema atau migrasi.
- Tidak ada dependensi runtime baru.

## Keputusan

- Nama kelas = label sumber tanpa rentang; bobot disimpan terstruktur.
- Duplikat dilewati, bukan menggagalkan batch.
- Perbandingan duplikat case-insensitive sesuai spesifikasi
  `(event_id, age_category_id, jenkel, lower(name))`, meski indeks fisiknya
  belum ada; penyaringan dilakukan di aplikasi.
- Parser di modul murni agar dapat dipakai komponen client dan unit test.
- Tidak ada pemetaan kolom kiri/kanan; jumlah kemunculan hanya penanda.

## Test

- Unit parser: varian format, duplikat, label terpotong, "Under", rentang tidak
  valid, header diabaikan.
- Unit bulk: skip duplikat, validasi, audit saat beku, urutan kategori usia.
- Unit update berat: berpasangan, satu sisi ditolak, min ≥ max ditolak.
- E2E: tempel contoh tabel, pratinjau, simpan, kelas dan bobot tampil di
  konfigurasi serta wizard.
- Gerbang: `bun test`, `bunx tsc --noEmit`, `bunx playwright test`,
  `bun run check:theme`.
