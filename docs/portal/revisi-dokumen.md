# Daftar Revisi Dokumen Portal

**Status:** Disetujui dan diterapkan (v1.1)  
**Tanggal:** 2026-12-03  
**Ruang lingkup:** `docs/portal/prd.md`, `docs/portal/spesifikasi-fitur.md`, `docs/portal/kontrak-paket-ekspor.md`, `docs/portal/task-pengerjaan.md`  
**Tujuan:** menutup kontradiksi, ambiguitas, dan celah cakupan yang ditemukan saat pembacaan dokumen v1.0.

> Catatan: `kontrak-paket-ekspor.md` adalah salinan. Setiap perubahan pada file itu wajib disalin ke repo `trisula_navatara/docs/portal/kontrak-paket-ekspor.md` dalam rilis yang sama.

> **Catatan historis:** Bagian "Usulan" di dokumen ini adalah catatan proses. Keputusan yang berlaku ada di tabel "Keputusan final" dan di dokumen utama (kini v1.3). Opsi enkripsi (item 7) dan tabel master kategori seni (item 9) **tidak dipilih**.

---

## Ringkasan

| No | Topik | Dokumen utama | Prioritas | Jenis | Perlu keputusan produk |
|---|---|---|---|---|---|
| 1 | Batas ZIP 20 MB vs batas respons Vercel | kontrak §2, spec §5.10, task A25 | P0 | Kontradiksi teknis | Ya |
| 2 | Aturan file yang tidak tercantum di `manifest.files` | kontrak §3 | P1 | Ambigu | Ya |
| 3 | `seni_mode = single` tidak ditegakkan importer | kontrak §5, §7, §10 | P1 | Celah validasi | Ya |
| 4 | Nomor invoice belum atomik | spec §3.6, §3.15, §5.7; task A17 | P0 | Celah konkurensi | Tidak |
| 5 | Cakupan task yang belum ada | task A5, A9, A10, A18, A19, A24, A25 | P1 | Celah cakupan | Sebagian |
| 6 | Env `ADMIN_USERNAME`/`ADMIN_PASSWORD` | spec §10; task A1, A5 | P2 | Celah dokumentasi | Tidak |
| 7 | Strategi backup dan enkripsi | spec §10; task C1 | P1 | Celah teknis & privasi | Ya |
| 8 | Jumlah channel Telegram | PRD §7, §11; spec §10 | P2 | Inkonsistensi | Ya |
| 9 | Penulisan kategori seni di aplikasi skor | kontrak §5, §9.3, §10 | P1 | Ambigu lintas repo | Ya |
| 10 | Definisi status registrasi "final" | spec §3.10, §5.9; task A21 | P2 | Ambigu | Tidak |

---

## 1. Batas ZIP 20 MB vs batas respons Vercel

**Lokasi**

- `kontrak-paket-ekspor.md` §2: "Maksimal 20 MB."
- `spesifikasi-fitur.md` §5.10 dan §6: `GET /api/events/[id]/export`.
- `task-pengerjaan.md` Task A25: route ekspor dengan `maxDuration = 30`.

**Masalah**

Route ekspor mengembalikan ZIP langsung dari Serverless Function Vercel. Batas body respons Serverless Function Vercel berada di sekitar 4,5 MB. `maxDuration` hanya mengatur waktu, bukan ukuran. Paket 20 MB berisiko gagal diunduh atau dipotong.

**Usulan revisi**

Pilih salah satu:

**Opsi A — rekomendasi untuk v1: turunkan batas paket menjadi 4 MB.**

- Ubah kontrak §2 menjadi: "Maksimal 4 MB."
- Tambahkan aturan di spec §5.10: "Sebelum mengirim respons, route memeriksa `zip.byteLength <= 4 * 1024 * 1024`. Jika melebihi, kembalikan 413 dengan pesan: 'Paket melebihi 4 MB. Kecilkan logo atau hubungi panitia.'"
- Tambahkan test di A24/A25: paket normal lolos; paket > 4 MB ditolak dengan pesan yang dapat dibaca.
- Catat batas ini di PRD §11.

**Opsi B — jika 20 MB tetap wajib: tambahkan object storage.**

- Simpan ZIP di object storage privat (S3/R2/Vercel Blob privat) dan kembalikan URL unduhan berumur pendek (presigned URL).
- Route Vercel hanya menulis metadata dan mengembalikan `302`, bukan body ZIP.
- Tambahkan env storage, task baru, dan aturan retensi file.
- Kontrak tetap 20 MB.

**Dampak jika tidak diperbaiki:** ekspor gagal pada event besar, tepat saat fitur paling penting dipakai.

**Keputusan:** Opsi A — batas paket 4 MB, tolak lebih dengan pesan 413.

---

## 2. Aturan file yang tidak tercantum di `manifest.files`

**Lokasi**

- `kontrak-paket-ekspor.md` §3, butir terakhir: "File yang tidak tercantum di `files` diabaikan, kecuali namanya tidak dikenal → tolak."

**Masalah**

Kalimat ini kontradiktif: file tak tercantum "diabaikan", tetapi nama tak dikenal "ditolak". Importer di kedua repo bisa mengimplementasikan perilaku berbeda.

**Usulan revisi**

Ganti butir tersebut dengan aturan eksplisit:

> ZIP hanya boleh berisi `manifest.json` dan file yang tercantum pada `files`. Importer menolak seluruh paket jika:
>
> 1. ada file yang tercantum di `files` tetapi tidak ada di ZIP;
> 2. ada file di ZIP yang tidak tercantum di `files`; atau
> 3. ada nama file di luar allowlist: `manifest.json`, `event.json`, `config.json`, `atlet_tanding.xlsx`, `atlet_seni.xlsx`, `logo.png`, `logo.jpg`, `logo.jpeg`, `logo.webp`.
>
> `manifest.json` tidak di-hash dan tidak perlu tercantum di `files`.

**Alternatif longgar** (jika ingin toleran terhadap file tambahan di masa depan): file tak tercantum diabaikan **hanya jika** namanya ada di allowlist di atas; nama di luar allowlist tetap ditolak. Namun opsi ketat lebih mudah diuji dan lebih aman.

**Dampak jika tidak diperbaiki:** paket yang sama bisa diterima di satu implementasi dan ditolak di implementasi lain.

**Keputusan:** Tolak ketat; ZIP hanya boleh berisi `manifest.json` dan file yang tercantum di `files`.

---

## 3. `seni_mode = single` tidak ditegakkan importer

**Lokasi**

- `kontrak-paket-ekspor.md` §5: "`seni_mode` disertakan untuk dokumentasi; importer tidak mengubah perilaku berdasarkan nilai ini."
- `kontrak-paket-ekspor.md` §7: aturan duplikat hanya `nik + kategori_seni`; single mode disebut "portal sudah mencegah".
- `kontrak-paket-ekspor.md` §10: perluasan importer seni.

**Masalah**

Jika portal punya bug atau paket dimodifikasi, satu atlet bisa muncul di dua kategori seni berbeda pada paket `single`. Importer saat ini tidak akan menolaknya karena hanya memeriksa duplikat per kategori. Ini melanggar aturan global `seni_mode = single` (satu entri total per atlet per event).

**Usulan revisi**

- Ubah §5 menjadi: "`seni_mode` disertakan agar importer dapat memvalidasi aturan duplikat. Importer tidak menyimpan nilai ini sebagai konfigurasi event."
- Tambahkan di §7:
  > Jika `seni_mode = single`, satu NIK hanya boleh muncul pada satu baris `atlet_seni`. NIK anggota tim (`anggota_*_nik`) juga dihitung. Pelanggaran menggagalkan seluruh paket.
  >
  > Jika `seni_mode = multiple`, NIK yang sama tidak boleh muncul dua kali pada `kategori_seni` yang sama, termasuk sebagai anggota tim.
- Tambahkan di §10:
  > Validasi `seni_mode`: kumpulkan seluruh NIK dari kolom `nik` dan `anggota_*_nik`; untuk `single`, tolak jika ada NIK yang muncul lebih dari sekali; untuk `multiple`, tolak jika ada pasangan `(nik, kategori_seni)` yang berulang.

**Catatan:** aturan ini mengikuti model klaim portal (`event_athlete_claims`) yang memakai `seni:ALL` untuk single dan `seni:<category_id>` untuk multiple.

**Dampak jika tidak diperbaiki:** data ganda masuk ke aplikasi skor dan baru ketahuan saat pertandingan.

**Keputusan:** Ya; importer memvalidasi `seni_mode` termasuk NIK anggota tim.

---

## 4. Nomor invoice belum atomik

**Lokasi**

- `spesifikasi-fitur.md` §3.6: `events.invoice_seq`.
- `spesifikasi-fitur.md` §3.15: `invoices.number` = `INV/<slug>/<seq>`.
- `spesifikasi-fitur.md` §5.7: langkah 4 "Insert invoice".
- `task-pengerjaan.md` Task A17: submit atomik.

**Masalah**

Tidak ada langkah yang menjelaskan bagaimana `invoice_seq` dinaikkan. Jika dua submit berjalan bersamaan dan sama-sama membaca nilai yang sama, dua invoice bisa mendapat nomor yang sama. `invoices.number` unik, jadi salah satu batch akan gagal — tetapi pesan errornya tidak ramah dan pengguna bisa kehilangan pengajuan.

**Usulan revisi**

Tambahkan di spec §5.7 setelah langkah 4:

> Nomor invoice dibuat dalam batch yang sama:
>
> 1. `UPDATE events SET invoice_seq = invoice_seq + 1 WHERE id = ? RETURNING invoice_seq`
> 2. `number = 'INV/' || slug || '/' || seq`
>
> `slug` yang dipakai adalah slug event pada saat invoice dibuat. Perubahan slug setelahnya tidak mengubah nomor invoice lama.

Tambahkan test di A17:

- dua submit paralel menghasilkan dua nomor invoice berbeda;
- `invoice_seq` bertambah tepat dua;
- tidak ada invoice dengan nomor sama.

**Catatan:** `RETURNING` didukung libSQL/SQLite modern. Jika target kompatibilitas ingin lebih konservatif, gunakan tabel counter terpisah dengan `UPDATE ... WHERE` dan cek jumlah baris.

> **v1.3:** pola `RETURNING` di atas **diganti**. `db.batch` tidak bisa memakai hasil `RETURNING` untuk menyusun statement berikutnya; implementasi memakai `UPDATE` lalu `INSERT ... SELECT` dalam batch yang sama. Lihat [revisi-dokumen-teknis.md](./revisi-dokumen-teknis.md) §1.

**Dampak jika tidak diperbaiki:** kegagalan submit sporadis dan nomor invoice tidak deterministik.

**Keputusan:** Diterapkan; nomor invoice dinaikkan atomik dalam batch submit.

---

## 5. Cakupan task yang belum ada

Beberapa kewajiban di spec belum punya task eksplisit. Tambahkan task berikut.

### 5a. Profil organizer + logo (`/org/profil`)

**Lokasi:** spec §5.3; task A10.

**Masalah:** spec mewajibkan profil organizer (nama, deskripsi, kontak, logo), tetapi tidak ada task yang membangun halaman/action-nya. `files.kind` juga hanya berisi `payment_proof` dan `event_logo`.

**Usulan:**

- Tambahkan `organizer_logo` ke `files.kind` di spec §3.16.
- Tambahkan Task A10b "Profil organizer":
  - `app/org/profil/page.tsx`
  - `actions/organizer.ts`: `updateOrganizerProfile(input)`, `uploadOrganizerLogo(file)`
  - Hanya `owner`; `admin` ditolak.
  - Audit `organizer.profile_update` dan `organizer.logo_update` (tambahkan ke daftar audit §3.17).
- Atur akses publik di spec §9: `organizer_logo` boleh publik jika organizer `approved`; `event_logo` publik jika event publik.
- Test: admin tidak bisa mengubah profil; logo > 2 MB atau MIME di luar daftar ditolak; logo organizer tampil di halaman publik yang berhak.

### 5b. Akses dukungan platform (`support.access`)

**Lokasi:** spec §5.2; task A9.

**Masalah:** spec mewajibkan tombol "Akses dukungan" yang mencatat `support.access` beserta alasan, tetapi tidak ada task/route/action.

**Usulan:**

- Tambahkan Task A9b "Akses dukungan":
  - `POST /platform/penyelenggara/[id]/dukungan` dengan `reason` wajib.
  - Tulis audit `support.access` dengan `organizer_id`, `actor_user_id`, `reason`, `ip`.
  - Set cookie bertanda tangan `support_access` (HttpOnly, 30 menit) berisi `organizer_id` dan `actor_user_id`.
  - Guard `requireOrganizerMember` menerima sesi dukungan **hanya untuk baca**; semua mutasi tetap ditolak.
- Test: tanpa alasan ditolak; audit tertulis; cookie kedaluwarsa ditolak; support tidak bisa mengubah data.

### 5c. Aksi ganti password (`/akun/password`)

**Lokasi:** spec §4, §6; task A19.

**Masalah:** halaman `/akun/password` dibuat di A19, tetapi action `changePassword` tidak disebut.

**Usulan:**

- Tambahkan `changePasswordAction(oldPassword, newPassword)` di A5 atau A19.
- Aturan: password lama wajib benar; password baru minimal 8 karakter; semua sesi **lain** dihapus; sesi saat ini tetap valid atau diterbitkan ulang.
- Audit `user.change_password` (tambahkan ke §3.17).
- Test: password lama salah ditolak; sesi lain tidak bisa dipakai setelah ganti.

### 5d. Rate limit unggah bukti

**Lokasi:** spec §9: 10 unggahan per pengguna per jam; task A18.

**Masalah:** aturan ada di spec, tetapi tidak ada task/test.

**Usulan:**

- Tambahkan ke A18: `checkProofRateLimit(userId)` memakai `rate_limits` dengan key `proof:<userId>`; jendela 1 jam; batas 10.
- Test: unggahan ke-11 dalam satu jam ditolak 429; unggahan ke-1 jam berikutnya diterima.

### 5e. Persistensi `event_exports` dan `last_export_version`

**Lokasi:** spec §3.19, §5.10; task A24/A25.

**Masalah:** spec mewajibkan penulisan `event_exports` dan kenaikan `last_export_version`, tetapi interface `buildExportPackage` tidak menyebut penulisan database.

**Usulan:**

- Tambahkan `recordExport(...)` yang menulis `event_exports` dan menaikkan `last_export_version` dalam satu batch.
- Gunakan `UPDATE events SET last_export_version = last_export_version + 1 WHERE id = ? RETURNING last_export_version` agar dua ekspor bersamaan mendapat versi berbeda.
- Test: dua ekspor paralel menghasilkan versi berbeda; jika pembuatan ZIP gagal, tidak ada baris `event_exports` dan versi tidak naik.

> **v1.3:** `RETURNING` diganti `UPDATE` + `INSERT ... SELECT event_exports` dan pemeriksaan `rowsAffected`; lihat [revisi-dokumen-teknis.md](./revisi-dokumen-teknis.md) §1.

### 5f. Tambahan kecil

- `/platform` ringkasan (spec §5.2) belum punya task; tambahkan ke A9 atau task terpisah.
- Akses publik logo lewat `/api/files/[id]` perlu aturan eksplisit di A6/A14: logo publik tidak memerlukan login, tetapi hanya untuk event/organizer yang berstatus publik.

**Keputusan:** Diterapkan; tambah A9b, A10b, dan perluasan A18/A19/A24/A25/C1.

---

## 6. Env `ADMIN_USERNAME`/`ADMIN_PASSWORD`

**Lokasi**

- `spesifikasi-fitur.md` §10: tabel environment tidak memuat kedua variabel ini.
- `task-pengerjaan.md` Task A5: `bun run seed:admin` membaca `ADMIN_USERNAME`/`ADMIN_PASSWORD`.
- Task A1: `parseEnv` memvalidasi env runtime.

**Masalah**

Seed admin membutuhkan env yang tidak terdokumentasi. Jika dimasukkan ke `parseEnv` runtime, aplikasi produksi bisa gagal start hanya karena variabel seed tidak ada.

**Usulan revisi**

- Tambahkan ke spec §10:
  - `ADMIN_USERNAME` — opsional; hanya untuk `seed:admin`.
  - `ADMIN_PASSWORD` — opsional; hanya untuk `seed:admin`; wajib diganti setelah login pertama.
- Tegaskan: `parseEnv` runtime **tidak** mewajibkan kedua variabel ini; `scripts/seed-admin.ts` memvalidasinya sendiri.
- Tambahkan keduanya ke `.env.example` dengan komentar "hanya untuk seed".
- Tambahkan `PORTAL_VERSION` bila manifest membutuhkannya; jika tidak, ambil dari `package.json`.

**Dampak jika tidak diperbaiki:** dokumentasi deployment tidak lengkap; risiko build gagal.

**Keputusan:** Diterapkan; `ADMIN_*` opsional hanya untuk `seed:admin` dan tidak masuk `parseEnv` runtime.

---

## 7. Strategi backup dan enkripsi

**Lokasi**

- `spesifikasi-fitur.md` §10 "Backup": `POST /api/cron/backup` menjalankan `turso db dump` (atau ekspor tabel via query), mengirim ke Telegram, menyimpan 14 salinan.
- `spesifikasi-fitur.md` §9: "Backup harian dienkripsi saat disimpan? Minimal: akses ke channel arsip dibatasi..."
- `task-pengerjaan.md` Task C1.

**Masalah**

1. `turso db dump` adalah perintah Turso CLI; belum tentu tersedia di runtime Vercel.
2. Belum ada keputusan apakah backup dienkripsi.
3. Retensi "14 salinan" tidak punya metadata untuk menghapus salinan lama; menghapus pesan Telegram membutuhkan `message_id`.
4. Backup berisi NIK dan data pribadi; mengirimnya ke channel tanpa enkripsi menambah risiko.

**Usulan revisi**

Pilih salah satu pendekatan:

**Opsi A — backup di Vercel dengan ekspor logis (rekomendasi jika tetap serverless):**

- Ganti `turso db dump` dengan ekspor tabel via `@libsql/client` (JSON/SQL dump) lalu gzip.
- Tambahkan `BACKUP_ENCRYPTION_KEY`; enkripsi AES-256-GCM sebelum upload. **(tidak dipilih — v1 tanpa enkripsi)**
- Tambahkan tabel `backup_runs`:
  - `id`, `created_at`, `telegram_message_id`, `size_bytes`, `sha256`, `status`, `error_message`.
- Simpan 14 baris terakhir; hapus pesan Telegram lama dengan `deleteMessage` dan hapus barisnya.
- Jika ukuran > 20 MB, gagal dengan pesan jelas dan catat di audit/log.

**Opsi B — pindahkan backup ke GitHub Actions/VPS:**

- Jalankan `turso db dump` di luar Vercel, enkripsi, unggah ke channel arsip.
- Endpoint `/api/cron/backup` dihapus atau hanya menjadi health check.
- Lebih andal untuk dump besar, tetapi menambah satu sistem terjadwal.

**Tambahan wajib untuk kedua opsi:**

- Dokumentasikan prosedur restore di `docs/DEPLOY.md`.
- Test C1: tanpa secret 401; enkripsi/dekripsi benar; retensi menghapus salinan ke-15; kegagalan upload tidak mencatat `backup_runs` sukses.

**Dampak jika tidak diperbaiki:** backup tidak berjalan di produksi, atau data pribadi tersimpan tanpa perlindungan yang disepakati.

**Keputusan:** Opsi A — ekspor logis via `@libsql/client` dari Vercel, gzip, kirim ke channel arsip Telegram. **Tanpa enkripsi pada v1**; risiko dicatat dan mitigasi channel privat diterapkan.

---

## 8. Jumlah channel Telegram

**Lokasi**

- `prd.md` §7: "Channel Telegram per penyelenggara (v1 satu bot + satu channel)."
- `spesifikasi-fitur.md` §10: `TELEGRAM_CHAT_ID` (bukti bayar) dan `TELEGRAM_ARCHIVE_CHAT_ID` (backup).

**Masalah**

PRD menyebut satu channel, spec memakai dua. Ini bisa membingungkan saat setup bot dan deployment.

**Usulan revisi**

- Ubah PRD §7 menjadi: "Channel Telegram per penyelenggara (v1 satu bot platform + dua channel privat: bukti bayar dan arsip backup; tidak ada channel per penyelenggara)."
- Ubah PRD §11 asumsi agar konsisten.
- Tambahkan di spec §10: "Bot harus menjadi admin di kedua channel. `TELEGRAM_CHAT_ID` untuk bukti bayar; `TELEGRAM_ARCHIVE_CHAT_ID` untuk backup."
- Tambahkan test C1 yang memastikan backup memakai channel arsip, bukan channel bukti.

**Dampak jika tidak diperbaiki:** salah konfigurasi channel; bukti bayar dan backup tercampur.

**Keputusan:** Ya, dua channel dikonfirmasi: bukti bayar dan arsip backup.

---

## 9. Penulisan kategori seni di aplikasi skor

**Lokasi**

- `kontrak-paket-ekspor.md` §5: `seni_categories` di `config.json`.
- `kontrak-paket-ekspor.md` §9.3: langkah 3 hanya menulis `kategori_usia` dan `tanding_kelas`.
- `kontrak-paket-ekspor.md` §10: importer seni menulis `kategori_seni` ke `peserta_seni`.

**Masalah**

Belum jelas apakah `seni_categories` dari `config.json` perlu ditulis sebagai master data di aplikasi skor, atau hanya dipakai untuk validasi/pratinjau. Jika tidak ditulis, kategori seni hanya berupa teks di `peserta_seni`; jika ditulis, perlu tabel dan aturan impor ulang.

**Usulan revisi**

- Tambahkan di §9.3 langkah 3b:
  > Jika aplikasi skor memiliki tabel master kategori seni, tulis `seni_categories` dari `config.json` (usia, jenkel, nama, `kategori_seni`, `team_size`, `active`). Jika tidak, `seni_categories` hanya dipakai untuk validasi dan pratinjau. **(tidak dipilih — hanya validasi)**
- Tambahkan di §5:
  > Setiap baris `atlet_seni` harus cocok dengan salah satu `config.seni_categories` berdasarkan `age_category`, `jenkel`, dan `kategori_seni`. Jumlah anggota harus sama dengan `team_size`.
- Tambahkan di §9.2 daftar konflik: "kategori seni tidak ditemukan di `config.json`".
- Tambahkan di §10 butir validasi yang sesuai.

**Dampak jika tidak diperbaiki:** importer bisa menerima baris seni yang tidak cocok dengan config, atau sebaliknya menolak baris valid.

**Keputusan:** Validasi saja; tidak ada tabel master kategori seni. `kategori_seni` disimpan sebagai teks di `peserta_seni`.

---

## 10. Definisi status registrasi "final"

**Lokasi**

- `spesifikasi-fitur.md` §3.10: "`completed` bila semua registrasi final dan minimal satu `verified`; `rejected` bila semua `rejected`."
- `spesifikasi-fitur.md` §5.9: hitung ulang status submission.
- `task-pengerjaan.md` Task A21.

**Masalah**

Kata "final" tidak didefinisikan. Apakah `submitted` dianggap final? Apakah `cancelled` dianggap final? Ini memengaruhi kapan submission menjadi `completed`/`rejected`.

**Usulan revisi**

Tambahkan definisi dan tabel transisi di spec §3.10:

> Status registrasi `final` adalah `verified` atau `rejected`.
>
> - `completed`: minimal satu registrasi `verified` dan semua registrasi `final`.
> - `rejected`: semua registrasi `rejected`.
> - `submitted`: ada registrasi `submitted`/`draft`, atau belum semua registrasi `final`.
> - `cancelled`: pendaftar membatalkan submission sebelum ada registrasi `verified`/`rejected`.
>
> Pembatalan setelah ada registrasi `verified`/`rejected` tidak diizinkan; gunakan koreksi/tolak oleh organizer.

Tambahkan test di A21/A19:

- 1 `verified` + 1 `rejected` → submission `completed`;
- semua `rejected` → submission `rejected`;
- 1 `verified` + 1 `submitted` → submission tetap `submitted`;
- cancel setelah `verified` ditolak.

**Dampak jika tidak diperbaiki:** status dashboard dan syarat ekspor tidak konsisten.

**Keputusan:** Diterapkan; `final = verified | rejected`, dan pembatalan ditolak setelah ada status final.

---

## Keputusan final

| No | Pertanyaan | Keputusan |
|---|---|---|
| 1 | Batas ukuran ZIP v1 | **4 MB**, tolak lebih |
| 2 | File di luar `manifest.files` | **Tolak ketat** |
| 3 | Validasi `seni_mode` di importer | **Ya**, termasuk NIK anggota tim |
| 7 | Backup | **Vercel ekspor logis**, kirim ke channel arsip |
| 7 | Enkripsi backup | **Tidak** pada v1; risiko dicatat |
| 8 | Channel Telegram | **Dua**: bukti bayar + arsip |
| 9 | Master kategori seni | **Validasi saja**, tanpa tabel master |

---

## Urutan penerapan yang disarankan

1. **Sebelum implementasi Fase 0:** item 4 (invoice), item 6 (env), item 10 (status).
2. **Sebelum Fase 1:** item 5a (profil organizer), 5b (support access), 8 (channel).
3. **Sebelum Fase 2:** item 5c (ganti password), 5d (rate limit bukti).
4. **Sebelum Fase 3:** item 1 (batas ZIP), 5e (persistensi ekspor), 7 (backup).
5. **Sebelum Task B (repo skor):** item 2 (file manifest), 3 (`seni_mode`), 9 (kategori seni). Sinkronkan kontrak ke repo `trisula_navatara` dalam rilis yang sama.

---

## File yang perlu diubah

| File | Bagian |
|---|---|
| `docs/portal/prd.md` | §7, §11 |
| `docs/portal/spesifikasi-fitur.md` | §3.6, §3.10, §3.16, §3.17, §5.2, §5.3, §5.7, §5.10, §9, §10 |
| `docs/portal/kontrak-paket-ekspor.md` | §2, §3, §5, §7, §9.3, §10 |
| `docs/portal/task-pengerjaan.md` | A1, A5, A9, A10, A17, A18, A19, A24, A25, C1; tambah A9b dan A10b |
| `trisula_navatara/docs/portal/kontrak-paket-ekspor.md` | Salinan kanonik; samakan dengan perubahan kontrak |

Template xlsx di `docs/referensi/` tidak perlu diubah: urutan kolom `Atlet` sudah sesuai kontrak. Kolom tambahan seni (`kategori_seni`, `nama_tim`, `anggota_*`) memang didefinisikan oleh kontrak, bukan oleh template.
