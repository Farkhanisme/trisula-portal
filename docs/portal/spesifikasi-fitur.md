# Spesifikasi Fitur — Portal Pendaftaran Trisula Navatara

**Status:** Final v1.3
**Tanggal:** 2026-12-03
**PRD:** [prd.md](./prd.md)
**Kontrak paket:** [kontrak-paket-ekspor.md](./kontrak-paket-ekspor.md)
**Revisi teknis:** [revisi-dokumen-teknis.md](./revisi-dokumen-teknis.md)

---

## 1. Arsitektur & stack

| Bagian | Pilihan |
|---|---|
| Framework | Next.js 15 App Router, TypeScript |
| UI | Tailwind CSS v4, komponen server-first |
| Database | Turso (libSQL) |
| ORM | Drizzle ORM + `@libsql/client` |
| Validasi | Zod di batas server |
| Auth | Username + password, sesi opaque di database |
| File | Telegram Bot API (satu bot, dua channel privat: bukti bayar dan arsip backup) |
| Deploy | Vercel, region Singapura (`sin1`) |
| Package manager | Bun |
| Test | `bun test` untuk logika murni, Playwright untuk alur |

Prinsip:

- Server component untuk baca, route handler/server action untuk tulis.
- Semua mutasi melewati helper otorisasi; tidak ada pengecekan hanya di UI.
- Tidak ada `fs`, state proses, atau timer; cron memanggil endpoint.
- Skema netral SQLite agar bisa pindah ke Postgres.

## 2. Konvensi umum

- **ID:** string ULID (`01J...`), bukan autoincrement. Mudah diurutkan dan aman di URL.
- **Waktu:** ISO 8601 UTC (`2026-12-03T10:00:00.000Z`). Tampilan memakai `Asia/Jakarta`.
- **Uang:** integer rupiah, tanpa desimal.
- **Boolean:** integer 0/1.
- **JSON:** disimpan sebagai TEXT, divalidasi Zod saat dibaca.
- **Nama:** `trim` + rapikan spasi ganda; huruf tidak diubah (sama dengan `normalizeName` aplikasi skor).
- **Jenis kelamin:** hanya `Putra` atau `Putri`; input lain ditolak.
- **NIK:** tepat 16 digit angka, tanpa spasi/titik. Wajib.
- **Tempat lahir:** teks bebas (profil atlet). **Tanggal lahir:** tanggal ISO `YYYY-MM-DD`. Saat ekspor xlsx, keduanya digabung menjadi kolom `ttl` dengan format `Tempat lahir, DD-MM-YYYY`.
- **Username:** huruf kecil, `^[a-z0-9._-]{3,32}$`, unik global.
- **Password:** minimal 8 karakter; disimpan `scrypt$N$r$p$salt_b64$hash_b64`.

## 3. Model data

### 3.1 `users`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | ULID |
| username | TEXT NOT NULL | unik, lowercase |
| password_hash | TEXT NOT NULL | format scrypt |
| display_name | TEXT NOT NULL | nama tampil |
| contact_phone | TEXT | opsional |
| contact_email | TEXT | opsional, bukan untuk login |
| is_platform_admin | INTEGER NOT NULL DEFAULT 0 | 0/1 |
| must_change_password | INTEGER NOT NULL DEFAULT 0 | dipaksa ganti saat login |
| status | TEXT NOT NULL DEFAULT 'active' | `active`/`suspended` |
| last_login_at | TEXT | |
| created_at, updated_at | TEXT NOT NULL | |

### 3.2 `organizers`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| name | TEXT NOT NULL | |
| slug | TEXT NOT NULL UNIQUE | untuk URL |
| description | TEXT | |
| contact_name, contact_phone, contact_email | TEXT | |
| logo_file_id | TEXT | FK `files` |
| status | TEXT NOT NULL DEFAULT 'pending' | `pending`/`approved`/`suspended` |
| suspended_reason | TEXT | |
| approved_by | TEXT | FK `users` |
| approved_at | TEXT | |
| created_at, updated_at | TEXT NOT NULL | |

### 3.3 `organizer_members`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| organizer_id | TEXT NOT NULL | FK `organizers` |
| user_id | TEXT NOT NULL | FK `users`, unik (v1 satu organizer per user) |
| role | TEXT NOT NULL | `owner`/`admin` |
| created_at | TEXT NOT NULL | |

Indeks unik: `(organizer_id, user_id)`, `(user_id)`.

### 3.4 `sessions`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| user_id | TEXT NOT NULL | FK `users` |
| token_hash | TEXT NOT NULL UNIQUE | SHA-256 dari token |
| expires_at | TEXT NOT NULL | 30 hari |
| created_at, last_seen_at | TEXT NOT NULL | |
| ip, user_agent | TEXT | |

### 3.5 `athlete_profiles`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| user_id | TEXT NOT NULL | pemilik profil |
| nik | TEXT NOT NULL | 16 digit |
| nama | TEXT NOT NULL | |
| jenkel | TEXT NOT NULL | `Putra`/`Putri` |
| ttl | TEXT NOT NULL | tempat lahir (tanpa tanggal) |
| sekolah | TEXT | |
| created_at, updated_at | TEXT NOT NULL | |

Indeks unik: `(user_id, nik)`. NIK tidak unik global; konflik antar akun diselesaikan di level event.

### 3.6 `events`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| organizer_id | TEXT NOT NULL | FK |
| slug | TEXT NOT NULL UNIQUE | |
| name | TEXT NOT NULL | |
| description | TEXT | |
| venue, city | TEXT | |
| event_date, event_end_date | TEXT | `YYYY-MM-DD` |
| registration_open_at, registration_close_at | TEXT | ISO |
| timezone | TEXT NOT NULL DEFAULT 'Asia/Jakarta' | |
| status | TEXT NOT NULL DEFAULT 'draft' | `draft`/`published`/`registration_closed`/`finished`/`archived` |
| logo_file_id | TEXT | FK `files` |
| contact_name, contact_phone | TEXT | |
| rules_text | TEXT | |
| fee_per_entry | INTEGER NOT NULL DEFAULT 0 | rupiah |
| invoice_seq | INTEGER NOT NULL DEFAULT 0 | nomor invoice; dinaikkan atomik saat submit |
| seni_mode | TEXT NOT NULL DEFAULT 'single' | `single`/`multiple` |
| config_frozen_at | TEXT | diisi saat pengajuan pertama |
| last_export_version | INTEGER NOT NULL DEFAULT 0 | |
| created_at, updated_at | TEXT NOT NULL | |

### 3.7 `event_age_categories`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| event_id | TEXT NOT NULL | |
| name | TEXT NOT NULL | |
| order_index | INTEGER NOT NULL DEFAULT 0 | |
| is_active | INTEGER NOT NULL DEFAULT 1 | |
| created_at, updated_at | TEXT NOT NULL | |

Indeks unik: `(event_id, lower(name))`.

### 3.8 `event_tanding_classes`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| event_id | TEXT NOT NULL | |
| age_category_id | TEXT NOT NULL | FK |
| jenkel | TEXT NOT NULL | `Putra`/`Putri` |
| name | TEXT NOT NULL | contoh `A`, `B`, `45-50` |
| weight_min, weight_max | INTEGER | opsional |
| fee_override | INTEGER | opsional |
| quota | INTEGER | NULL = tanpa kuota |
| used_count | INTEGER NOT NULL DEFAULT 0 | |
| is_active | INTEGER NOT NULL DEFAULT 1 | |
| created_at, updated_at | TEXT NOT NULL | |

Indeks unik: `(event_id, age_category_id, jenkel, lower(name))`.

### 3.9 `event_seni_categories`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| event_id | TEXT NOT NULL | |
| age_category_id | TEXT NOT NULL | FK |
| jenkel | TEXT NOT NULL | |
| name | TEXT NOT NULL | nama tampilan, contoh `Tunggal Putri Dewasa` |
| kategori_seni | TEXT NOT NULL | `TUNGGAL`/`GANDA`/`BEREGU`/label kustom uppercase |
| team_size | INTEGER NOT NULL DEFAULT 1 | 1–6 |
| fee_override | INTEGER | |
| quota | INTEGER | |
| used_count | INTEGER NOT NULL DEFAULT 0 | |
| is_active | INTEGER NOT NULL DEFAULT 1 | |
| created_at, updated_at | TEXT NOT NULL | |

Indeks unik: `(event_id, age_category_id, jenkel, kategori_seni)`. Nama tampilan boleh sama selama kombinasi usia+jenkel+kategori_seni berbeda.

Aturan: `TUNGGAL` wajib `team_size = 1`; `GANDA` wajib `2`; `BEREGU` wajib `3`; label kustom 1–6.

### 3.10 `submissions`

Satu pengajuan = satu invoice.

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| event_id | TEXT NOT NULL | |
| user_id | TEXT NOT NULL | pendaftar |
| status | TEXT NOT NULL DEFAULT 'draft' | `draft`/`submitted`/`completed`/`rejected`/`cancelled` |
| team_name | TEXT | nama tim, opsional |
| kontingen, pelatih, no_pelatih | TEXT | data kontingen dan pelatih per pengajuan |
| registrant_name, registrant_username, registrant_phone | TEXT | snapshot pendaftar |
| recommendation_file_id | TEXT | satu surat rekomendasi per pengajuan |
| submitted_at | TEXT | |
| version | INTEGER NOT NULL DEFAULT 1 | |
| created_at, updated_at | TEXT NOT NULL | |

Status registrasi `final` adalah `verified` atau `rejected`. Status `cancelled` bersifat terminal: `recomputeSubmissionStatus` tidak pernah mengubah submission yang sudah `cancelled`. Urutan evaluasi:

1. Submission sudah `cancelled`, atau ada minimal satu registrasi dan semuanya `cancelled` → `cancelled`.
2. Tidak ada registrasi → `draft`.
3. Semua registrasi `rejected` → `rejected`.
4. Minimal satu registrasi `verified` dan seluruh registrasi `final` → `completed`.
5. Semua registrasi `draft` → `draft`.
6. Selain itu → `submitted`.

Pembatalan mandiri oleh pendaftar hanya diizinkan sebelum ada registrasi `verified`/`rejected` **dan** selama invoice berstatus `unpaid` atau `rejected`; semua registrasi menjadi `cancelled`. Jika invoice sudah `awaiting_verification`/`paid`, pendaftar diarahkan menghubungi panitia. Pembatalan oleh organizer/platform juga mengubah semua registrasi menjadi `cancelled`, melepas klaim/kuota, mengubah invoice menjadi `cancelled`, dicatat audit `submission.cancel`, dan refund ditangani manual.

### 3.11 `registrations`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| submission_id | TEXT NOT NULL | FK |
| event_id | TEXT NOT NULL | |
| athlete_profile_id | TEXT NOT NULL | FK |
| snapshot_nama, snapshot_nik, snapshot_jenkel | TEXT NOT NULL | |
| snapshot_ttl, snapshot_sekolah | TEXT | `snapshot_ttl` = tempat lahir |
| snapshot_kontingen, snapshot_pelatih, snapshot_no_pelatih | TEXT | disalin dari data kontingen pengajuan; pengajuan baru wajib mengisi kontingen, pelatih, dan no. pelatih |
| status | TEXT NOT NULL DEFAULT 'draft' | `draft`/`submitted`/`verified`/`rejected`/`cancelled` |
| rejection_reason | TEXT | |
| verified_by, verified_at | TEXT | |
| version | INTEGER NOT NULL DEFAULT 1 | |
| created_at, updated_at | TEXT NOT NULL | |

### 3.12 `registration_entries`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| registration_id | TEXT NOT NULL | FK |
| discipline | TEXT NOT NULL | `tanding`/`seni` |
| tanding_class_id | TEXT | terisi untuk tanding |
| seni_category_id | TEXT | terisi untuk seni |
| snapshot_category_name | TEXT NOT NULL | nama kelas/kategori saat diajukan |
| snapshot_age_category | TEXT NOT NULL | |
| snapshot_jenkel | TEXT NOT NULL | |
| fee_amount | INTEGER NOT NULL | snapshot biaya |
| team_name | TEXT | untuk seni tim |
| created_at, updated_at | TEXT NOT NULL | |

Aturan: tepat satu dari `tanding_class_id`/`seni_category_id` terisi, sesuai `discipline`.

### 3.13 `registration_entry_members`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| entry_id | TEXT NOT NULL | FK |
| athlete_profile_id | TEXT NOT NULL | FK |
| position | INTEGER NOT NULL | 1–6 |
| snapshot_nama, snapshot_nik | TEXT NOT NULL | |

Hanya untuk seni tim. Individu tidak punya baris di sini.

### 3.14 `event_athlete_claims`

Mencegah satu atlet terdaftar ganda di event yang sama.

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| event_id | TEXT NOT NULL | |
| nik | TEXT NOT NULL | |
| scope_key | TEXT NOT NULL | `tanding`, `seni:ALL`, `seni:<category_id>` |
| registration_entry_id | TEXT NOT NULL | FK |
| created_at | TEXT NOT NULL | |

Indeks unik: `(event_id, nik, scope_key)`.

- Tanding: selalu `tanding` (satu kelas per atlet).
- Seni `single`: `seni:ALL` (satu entri total, termasuk tim).
- Seni `multiple`: `seni:<category_id>` (satu entri per kategori).

### 3.15 `invoices`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| submission_id | TEXT NOT NULL UNIQUE | satu invoice per pengajuan |
| number | TEXT NOT NULL UNIQUE | `INV/<slug>/<seq>` |
| amount | INTEGER NOT NULL | rupiah |
| method | TEXT | `cash`/`transfer`/NULL |
| status | TEXT NOT NULL DEFAULT 'unpaid' | `unpaid`/`awaiting_verification`/`paid`/`rejected`/`cancelled` |
| proof_file_id | TEXT | FK `files` |
| rejection_reason | TEXT | |
| paid_at | TEXT | |
| verified_by, verified_at | TEXT | |
| version | INTEGER NOT NULL DEFAULT 1 | |
| created_at, updated_at | TEXT NOT NULL | |

Invoice `paid` atau `awaiting_verification` tidak bisa dibatalkan oleh pendaftar. Pembatalan dan refund ditangani manual oleh organizer/platform dengan audit `submission.cancel`.

### 3.16 `files`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| uploader_user_id | TEXT | |
| organizer_id, event_id | TEXT | untuk otorisasi |
| kind | TEXT NOT NULL | `payment_proof`/`event_logo`/`organizer_logo` |
| telegram_chat_id | TEXT NOT NULL | |
| telegram_message_id | TEXT NOT NULL | |
| telegram_file_id | TEXT NOT NULL | |
| telegram_file_unique_id | TEXT | |
| mime | TEXT NOT NULL | `image/jpeg`/`image/png`/`image/webp`/`application/pdf` (webp hanya untuk logo) |
| size_bytes | INTEGER NOT NULL | ≤ 4 MB |
| sha256 | TEXT NOT NULL | |
| created_at | TEXT NOT NULL | |

### 3.17 `audit_logs`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| actor_user_id | TEXT | |
| actor_role | TEXT | |
| organizer_id, event_id | TEXT | |
| action | TEXT NOT NULL | mis. `registration.verify` |
| target_type, target_id | TEXT | |
| meta_json | TEXT | |
| ip | TEXT | |
| created_at | TEXT NOT NULL | |

Aksi wajib dicatat: `organizer.approve`, `organizer.suspend`, `organizer.reactivate`, `organizer.profile_update`, `organizer.logo_update`, `user.reset_password`, `user.change_password`, `user.login_failed`, `staff.create`, `staff.remove`, `event.publish`, `event.config_update`, `event.freeze_config`, `registration.submit`, `registration.verify`, `registration.reject`, `registration.correct`, `submission.cancel`, `invoice.verify`, `invoice.reject`, `export.create`, `support.access`.

### 3.18 `rate_limits`

| Kolom | Tipe | Catatan |
|---|---|---|
| key | TEXT PK | mis. `login:<username>:<ip>` |
| window_start | INTEGER NOT NULL | epoch detik |
| count | INTEGER NOT NULL | |
| updated_at | TEXT NOT NULL | |

### 3.19 `event_exports`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| event_id | TEXT NOT NULL | |
| version | INTEGER NOT NULL | |
| file_name | TEXT NOT NULL | |
| counts_json | TEXT NOT NULL | |
| sha256 | TEXT NOT NULL | hash ZIP |
| generated_by | TEXT NOT NULL | |
| generated_at | TEXT NOT NULL | |

Indeks unik: `(event_id, version)`. Baris ditulis dengan `INSERT ... SELECT` dari `events.last_export_version` dalam batch yang sama dengan kenaikan versi (§5.10).

### 3.20 `backup_runs`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | TEXT PK | |
| created_at | TEXT NOT NULL | |
| telegram_chat_id | TEXT | channel arsip; kosong bila gagal sebelum channel diketahui |
| telegram_message_id | TEXT | nullable; kosong bila upload gagal |
| telegram_file_id | TEXT | nullable; dibutuhkan untuk restore (`getFile`) |
| file_name | TEXT | nullable; kosong bila dump gagal |
| size_bytes | INTEGER NOT NULL DEFAULT 0 | 0 bila dump gagal |
| sha256 | TEXT | nullable; kosong bila dump gagal |
| status | TEXT NOT NULL | `success`/`failed` |
| error_message | TEXT | wajib untuk `failed` |
| deleted_at | TEXT | kapan pesan Telegram dihapus (bot/manual); kosong bila pesan masih ada atau tidak pernah dibuat |

Retensi: metadata seluruh run disimpan (ukurannya kecil). Bot hanya menghapus pesan Telegram yang masih dalam batas API (`deleteMessage` ±48 jam) dan mengisi `deleted_at`; pesan yang lebih lama dibersihkan manual sesuai `docs/DEPLOY.md`. Retensi otomatis 14 salinan **tidak dijamin**; baris dengan `telegram_message_id` terisi dan `deleted_at IS NULL` menandai pesan yang masih ada di channel.

## 4. Autentikasi & sesi

- **Hash password:** scrypt `N=16384, r=8, p=1`, salt 16 byte, key 64 byte.
- **Login:** username lowercase + password. Pesan gagal generik: "Username atau password salah."
- **Sesi:** token acak 32 byte base64url; yang disimpan hanya SHA-256. Cookie `portal_session`, `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, 30 hari. Diperbarui `last_seen_at` saat dipakai.
- **Rate limit login:** maksimal 10 kegagalan per kombinasi username+IP dalam 15 menit. Setelah itu tolak dengan pesan generik dan catat audit `user.login_failed`.
- **Logout:** hapus baris sesi + cookie.
- **Ganti password:** wajib password lama; password baru minimal 8 karakter. Semua sesi lain dihapus; sesi saat ini dirotasi (token lama diganti, cookie baru diterbitkan); `must_change_password` menjadi 0. Catat audit `user.change_password`.
- **Reset manual:** platform admin membuat password sementara, ditampilkan sekali, `must_change_password=1`. Owner dapat melakukan hal yang sama untuk stafnya.
- **Otorisasi baca vs tulis:** `requireOrganizerMember(eventId)` dipakai untuk halaman baca dan menerima sesi dukungan; `requireOrganizerMutation(eventId)` dipakai untuk semua Server Action/route mutasi dan **selalu menolak** sesi dukungan; `requireEventOwner(eventId)` untuk aksi khusus owner. Route memanggil `requireUser`/`requirePlatformAdmin` lebih dulu bila perlu. Kepemilikan diperiksa dari database, bukan dari parameter URL.
- **`must_change_password`:** ditegakkan di `requireUser()` dan layout server (bukan `middleware.ts` Edge). Selama `must_change_password = 1`, semua halaman selain `/akun/password` dan `/keluar` dialihkan ke `/akun/password`.
- **CSRF:** `SameSite=Lax` + pemeriksaan `Origin` pada semua POST/PUT/PATCH/DELETE.

## 5. Modul & alur

### 5.1 Akun & login

- `/daftar`: username, password, nama tampil, nomor HP (opsional). Membuat akun pendaftar.
- `/daftar-penyelenggara`: data akun + nama organisasi + kontak. Membuat akun owner + organizer `pending` + membership dalam satu batch.
- `/masuk`, `/keluar`, `/akun/password`.
- Akun `suspended` tidak bisa login; pesan mengarah ke panitia.

### 5.2 Platform admin

- `/platform`: ringkasan jumlah organizer (pending/approved/suspended), event aktif, dan pendaftaran terbaru.
- `/platform/penyelenggara`: daftar dengan status; aksi setujui, tangguhkan (alasan wajib), aktifkan kembali.
- `/platform/penyelenggara/[id]`: profil, daftar event, reset password owner.
- **Akses dukungan:** `POST /platform/penyelenggara/[id]/dukungan` menerima `reason` wajib, menulis audit `support.access` (`organizer_id`, aktor, alasan, IP), lalu menerbitkan cookie bertanda tangan `support_access` (HttpOnly, 30 menit).
  - `requireOrganizerMember` menerima sesi dukungan hanya untuk baca.
  - `requireOrganizerMutation` **selalu menolak** sesi dukungan, termasuk Server Action dan route handler mutasi.
  - Cookie kedaluwarsa atau tanda tangan tidak valid ditolak.
  - Platform admin tanpa cookie dukungan aktif tidak bisa membuka `payment_proof`; akses file mengikuti §9.

### 5.3 Penyelenggara & staf

- `/org`: dashboard; jika organizer `pending`, tampilkan layar menunggu.
- `/org/profil`: nama, deskripsi, kontak, dan logo. Hanya `owner` yang boleh mengubah; `admin` ditolak.
  - Logo disimpan sebagai `files.kind = organizer_logo`, maksimal 2 MB, `image/jpeg`/`image/png`/`image/webp`.
  - Perubahan profil dicatat `organizer.profile_update`; perubahan logo dicatat `organizer.logo_update`.
- `/org/staf`: owner membuat staf (username, nama, password awal), reset password, hapus staf.
- Staf tidak dapat mengelola staf atau mengubah profil organizer.

### 5.4 Event

- `/org/event`: daftar event + status + jumlah pendaftar.
- `/org/event/baru`: nama, slug (otomatis dari nama, bisa diedit), tanggal, lokasi, kontak, deskripsi, aturan, logo.
- `/org/event/[id]`: tab Info, Kategori, Biaya & Kuota, Publikasi.
- Transisi status: `draft → published → registration_closed → finished → archived`; transisi mundur ditolak.
  - `finishEvent`: hanya dari `registration_closed`.
  - `archiveEvent`: hanya dari `finished`; event `archived` tidak bisa menerima pendaftaran dan tidak tampil publik.
  - Koreksi data setelah `finished` tetap boleh lewat verifikasi; status event tidak kembali ke `registration_closed`.
- **Publish** hanya boleh jika: minimal satu kategori usia dengan minimal satu kelas tanding atau kategori seni; `fee_per_entry` terisi; jendela pendaftaran valid; slug unik.
- Event otomatis `registration_closed` saat `registration_close_at` lewat (dicek saat halaman dibuka dan oleh cron harian).
- Event publik hanya jika organizer `approved` dan event `published`/`registration_closed`/`finished`.

### 5.5 Konfigurasi event

- Kategori usia: nama + urutan; bisa nonaktif.
- Kelas tanding: kategori usia, jenkel, nama, berat min/max (opsional), kuota (opsional), biaya override (opsional).
- Kategori seni: kategori usia, jenkel, nama tampilan, `kategori_seni`, `team_size`, kuota, biaya override.
- Biaya per entry: `fee_amount = fee_override ?? fee_per_entry`, dihitung saat submit dan disimpan sebagai snapshot di `registration_entries.fee_amount`; `invoices.amount` adalah jumlah snapshot tersebut.
- Kombinasi `(kategori usia, jenkel, kategori_seni)` unik dalam satu event; nama tampilan boleh sama.
- `seni_mode`: `single` atau `multiple`; tidak bisa diubah setelah pengajuan pertama.
- **Freeze:** saat pengajuan pertama berstatus `submitted`, isi `config_frozen_at` dan catat `event.freeze_config`.
  - Setelah freeze: tidak boleh rename atau hapus kategori/kelas yang sudah ada; boleh menambah baru; boleh menonaktifkan; perubahan biaya boleh tetapi dicatat dan hanya berlaku untuk entry baru.
- Penghapusan selalu soft delete (`is_active=0`) bila sudah dirujuk.

### 5.6 Profil atlet

- `/akun/atlet`: daftar atlet milik akun.
- Tambah/edit: nama, NIK, jenkel, tempat lahir, tanggal lahir, alamat, sekolah, dan kelas sekolah. Nomor KK tidak dipakai lagi.
- NIK divalidasi 16 digit dan unik per akun.
- Profil dapat dipakai di banyak event.
- Profil yang sudah dipakai di pendaftaran tidak bisa dihapus; hanya bisa diedit (snapshot lama tidak berubah).

### 5.7 Pendaftaran

**Wizard** di `app/(public)/event/[slug]/daftar/page.tsx` (URL `/event/[slug]/daftar`):

1. Pilih atlet (yang sudah ada atau buat baru).
2. Isi kontingen, pelatih, dan no. pelatih sekali untuk pengajuan ini. Nilainya
   berlaku untuk semua atlet dan disalin ke snapshot registrasi.
3. Pilih kategori per atlet:
   - Tanding: satu kelas, hanya kelas aktif yang jenkel dan kategori usianya cocok.
   - Seni: satu atau beberapa kategori sesuai `seni_mode`.
   - Tim: pilih anggota sesuai `team_size`; anggota harus profil milik akun.
4. Tinjau ringkasan + total biaya.
5. Ajukan.

**Validasi saat submit (server, wajib):**

- Akun aktif, event milik organizer `approved`, status `published`, dalam jendela pendaftaran.
- Semua atlet milik akun; NIK valid; jenkel cocok dengan kategori.
- Kelas/kategori aktif dan milik event.
- `seni_mode`: `single` → maksimal satu entri seni total per atlet; `multiple` → maksimal satu per kategori.
- Tanding: maksimal satu kelas per atlet per event.
- Anggota tim lengkap sesuai `team_size`, tidak ada duplikat dalam satu tim.
- Kuota tersedia (cek awal untuk pesan ramah; trigger database menjadi penjaga terakhir).
- Klaim NIK belum dipakai.

**Transaksi submit (satu `db.batch([...], "write")`):**

1. Hitung `fee_amount = fee_override ?? fee_per_entry` per entry dan jumlahkan menjadi `amount` invoice.
2. Insert/update submission + registrations + entries (dengan `fee_amount`) + members (snapshot).
3. Insert klaim NIK untuk setiap atlet dan anggota tim.
4. Update `used_count` +1 dengan kondisi kuota.
5. Insert invoice (`unpaid`) dengan nomor yang dihitung di dalam SQL. `RETURNING` tidak dipakai untuk menyusun statement berikutnya dalam batch yang sama:
   - `UPDATE events SET invoice_seq = invoice_seq + 1 WHERE id = ?`
   - `INSERT INTO invoices (id, submission_id, number, amount, status, ...) SELECT ?, ?, 'INV/' || slug || '/' || invoice_seq, ?, 'unpaid', ... FROM events WHERE id = ?`
   - Statement `UPDATE` wajib mendahului `INSERT ... SELECT`.
   - `slug` yang dipakai adalah slug event saat invoice dibuat; perubahan slug setelahnya tidak mengubah nomor invoice lama.
6. Set `submitted_at`, status `submitted`; freeze config bila pertama.
7. Insert audit `registration.submit`.

Setelah batch, periksa `rowsAffected` hasil `UPDATE` dan `INSERT` invoice. Jika bukan 1, ulangi submit maksimal 3 kali (mis. event berubah bersamaan). Jika salah satu statement gagal (unique klaim, trigger kuota, unique nomor invoice), `db.batch(..., "write")` membatalkan seluruh transaksi dan pengguna menerima pesan spesifik. Trigger `RAISE(ABORT)` hanya membatalkan transaksi; atomisitas tetap berasal dari batch.

**Draft:** submission `draft` boleh disimpan tanpa klaim/kuota; submit menjalankan validasi penuh. Draft kedaluwarsa dihapus cron setelah 7 hari.

**Surat rekomendasi kontingen:**

- Event menyimpan `recommendation_letter_required` (`0` opsional, `1` wajib; default `0`). Pengaturan hanya bisa diubah selama event belum punya pendaftaran (`config_frozen_at` kosong).
- Submission menyimpan `team_name` (opsional) dan `recommendation_file_id` (satu surat per pengajuan, berlaku untuk semua atlet dalam pengajuan itu).
- Pendaftar mengunggah PDF/JPG/PNG maksimal 4 MB; file dikirim ke Telegram dan dicatat sebagai `files.kind = "recommendation_letter"`.
- Jika event mewajibkan, submit ditolak tanpa surat. Jika opsional, surat boleh kosong.
- Surat dapat diganti selama pengajuan masih editable (invoice `unpaid`/`rejected`, belum ada bukti bayar).
- Akses file: pengunggah, anggota organizer event, atau platform admin dengan support-access aktif. Tidak publik.
- Surat rekomendasi **tidak** disertakan dalam paket ekspor ke aplikasi skor.

### 5.8 Pembayaran

- Invoice dibuat saat submit; `method` NULL sampai pendaftar memilih.
- **Tunai:** `method=cash`; status tetap `unpaid`; pendaftar melihat instruksi bayar ke panitia; organizer menandai `paid` atau `rejected`.
- **Transfer:** `method=transfer`; unggah bukti lewat `/api/invoices/[id]/proof`.
  - Maksimal 4 MB; `image/jpeg`, `image/png`, `application/pdf`.
  - Kompres gambar di browser sebelum unggah (target ≤ 2 MB).
  - Rate limit: maksimal 10 unggahan per pengguna per jam (`rate_limits`, key `proof:<userId>`); ke-11 ditolak 429.
  - Server menghitung SHA-256, mengirim ke Telegram, lalu menyimpan `files` + update invoice (`awaiting_verification`) dalam satu batch.
  - Jika Telegram gagal, tidak ada baris `files`/perubahan invoice.
- Bukti bisa diunggah ulang saat `unpaid` atau `rejected`.
- Organizer memverifikasi: `paid` (set `paid_at`, `verified_by`) atau `rejected` (alasan wajib).
- **Kunci edit:** setelah bukti diunggah (`awaiting_verification`), entry tidak bisa diubah; organizer harus menolak bukti dulu. Setelah `paid`, entry tidak bisa diubah; koreksi hanya oleh organizer dengan audit.
- Perubahan entry saat `unpaid` menghitung ulang `amount` dan menaikkan `version` invoice.
- **Pembatalan:** pendaftar hanya bisa membatalkan submission bila invoice `unpaid` atau `rejected`. Jika invoice `awaiting_verification`/`paid`, pendaftar diarahkan menghubungi panitia; organizer/platform membatalkan secara manual: semua registrasi menjadi `cancelled`, klaim/kuota dilepas, invoice menjadi `cancelled`, audit `submission.cancel`, dan refund ditangani manual (tidak otomatis). Jika submission sudah pernah diekspor, pembatalan tidak menghapus atlet dari aplikasi skor; organizer harus menghapus/menyesuaikan manual di aplikasi skor.

### 5.9 Verifikasi

- Antrean `/org/event/[id]/verifikasi`: filter status pendaftaran, status invoice, dan pencarian nama/NIK.
- Detail pengajuan menampilkan: atlet, entri, kategori, biaya, invoice, bukti, riwayat audit.
- **Verifikasi registrasi:** status `verified`; tidak mensyaratkan invoice lunas, tetapi ekspor mensyaratkan keduanya.
- **Tolak registrasi:** alasan wajib; lepas klaim NIK dan kuota; status `rejected`.
- **Koreksi:** ganti kelas/kategori; validasi ulang; lepas klaim/kuota lama dan klaim/reservasi baru dalam satu batch; update snapshot; audit `registration.correct`. Diizinkan setelah pendaftaran ditutup.
- Setelah aksi, hitung ulang status submission.
- Kuota dan klaim dilepas hanya sekali; transisi status dijaga agar tidak dobel.

### 5.10 Ekspor

- `/org/event/[id]/ekspor`.
- Syarat: minimal satu registrasi `verified` dengan invoice `paid`.
- Peringatan jika masih ada pendaftaran `submitted` atau invoice belum lunas.
- **Versi dan pencatatan atomik:**
  1. Baca `last_export_version` saat ini (`expectedVersion`).
  2. Bangun ZIP dengan `version = expectedVersion + 1`.
  3. Dalam satu `db.batch([...], "write")`:
     - `UPDATE events SET last_export_version = last_export_version + 1 WHERE id = ? AND last_export_version = ?`
     - `INSERT INTO event_exports (id, event_id, version, ...) SELECT ?, id, last_export_version, ... FROM events WHERE id = ? AND last_export_version = ?` dengan parameter terakhir = `version` baru.
     - Indeks unik `(event_id, version)` menjadi penjaga kedua.
  4. Setelah batch, periksa `rowsAffected` kedua statement. Jika bukan 1 (ada ekspor bersamaan), buang ZIP lama dan ulangi dari langkah 1.
- **Batas ukuran:** jika `zip.byteLength > 4 × 1024 × 1024`, jangan kirim body; kembalikan 413 dengan pesan "Paket melebihi 4 MB. Kecilkan logo atau hubungi panitia." Tidak ada baris `event_exports` dan versi tidak naik.
- **Logo:** logo event di dalam ZIP di-resize/dikompres menjadi maksimal 512 KB agar paket muat. File asli di tabel `files` portal tidak diubah; hash di manifest dihitung dari file yang benar-benar ada di ZIP.
- Isi dan aturan lengkap ada di [kontrak-paket-ekspor.md](./kontrak-paket-ekspor.md).
- Setelah ekspor, verifikasi tambahan tidak masuk paket lama; perlu ekspor ulang.

## 6. Rute & halaman

### Publik

| Rute | Isi |
|---|---|
| `/` | Profil produk, fitur, CTA daftar event |
| `/event` | Daftar event publik |
| `/event/[slug]` | Detail event: kategori, kuota tersisa, biaya, jadwal, kontak, aturan, CTA daftar |
| `/event/[slug]/daftar` | Wizard pendaftaran (butuh login); file berada di `app/(public)/event/[slug]/daftar` |
| `/cara-daftar` | Panduan langkah + FAQ |
| `/masuk`, `/daftar`, `/daftar-penyelenggara` | Auth |
| `/sitemap.xml`, `/robots.txt` | SEO |

### Pendaftar

| Rute | Isi |
|---|---|
| `/akun` | Ringkasan pendaftaran & tagihan |
| `/akun/atlet`, `/akun/atlet/baru`, `/akun/atlet/[id]` | Profil atlet |
| `/akun/pendaftaran`, `/akun/pendaftaran/[id]` | Status, detail, koreksi selama diizinkan |
| `/akun/tagihan/[id]` | Invoice, metode, unggah bukti |
| `/akun/password` | Ganti password |

### Penyelenggara

| Rute | Isi |
|---|---|
| `/org` | Dashboard |
| `/org/profil`, `/org/staf` | Organisasi & staf |
| `/org/event`, `/org/event/baru`, `/org/event/[id]` | Event |
| `/org/event/[id]/verifikasi`, `/org/event/[id]/verifikasi/[submissionId]` | Verifikasi |
| `/org/event/[id]/ekspor` | Ekspor |
| `/org/event/[id]/audit` | Audit event (filter tanggal, aktor, aksi) |

### Platform

| Rute | Isi |
|---|---|
| `/platform` | Ringkasan |
| `/platform/penyelenggara`, `/platform/penyelenggara/[id]` | Persetujuan & dukungan |
| `/platform/audit` | Audit platform (filter tanggal, aktor, aksi) |

### API internal

| Rute | Fungsi |
|---|---|
| `POST /api/auth/login`, `POST /api/auth/logout` | Sesi |
| `POST /api/invoices/[id]/proof` | Unggah bukti (multipart) |
| `GET /api/files/[id]` | Proxy file ber-otorisasi |
| `GET /api/events/[id]/export` | Unduh ZIP |
| `POST /api/cron/backup` | Backup harian (CRON_SECRET) |
| `POST /api/cron/close-registration` | Tutup pendaftaran otomatis |
| `POST /api/cron/cleanup-drafts` | Hapus draft kedaluwarsa |
| `POST /platform/penyelenggara/[id]/dukungan` | Akses dukungan baca-saja (alasan wajib) |

Mutasi form lain memakai Server Action dengan validasi Zod dan otorisasi yang sama.

## 7. Kuota, klaim NIK, dan konkurensi

- Penghitung kuota ada di `used_count` pada baris kelas/kategori.
- Reservasi: `UPDATE ... SET used_count = used_count + 1 WHERE id = ? AND (quota IS NULL OR used_count < quota)`.
- Penjaga terakhir: trigger SQLite `BEFORE UPDATE OF used_count` yang `RAISE(ABORT, 'QUOTA_FULL')` bila melebihi kuota. Atomisitas berasal dari `db.batch(..., "write")` yang berjalan sebagai satu transaksi; trigger hanya membatalkan transaksi tersebut.
- Klaim NIK dijaga unique index; pelanggaran menggagalkan batch.
- Semua operasi multi-tabel memakai `db.batch([...], "write")`.
- Kolom `version` pada invoice/registrasi dipakai untuk optimistic check: update menyertakan `WHERE version = ?`; jika 0 baris, minta pengguna memuat ulang.
- `invoice_seq` dinaikkan dengan `UPDATE events SET invoice_seq = invoice_seq + 1`; nomor invoice dibuat oleh `INSERT ... SELECT` yang membaca `slug` dan `invoice_seq` di transaksi yang sama. `RETURNING` hanya dipakai untuk memeriksa hasil setelah batch, bukan untuk menyusun statement berikutnya.
- `last_export_version` dinaikkan dengan optimistic check `WHERE last_export_version = ?`; insert `event_exports` memakai `INSERT ... SELECT` dengan kondisi versi yang sama. Jika `rowsAffected` bukan 1, ekspor diulang dengan versi baru.
- Tidak ada `SELECT ... FOR UPDATE`; jangan mengandalkan baca-lalu-tulis tanpa kondisi.

## 8. Audit log

- Ditulis di batch yang sama dengan aksi utamanya.
- Tidak dapat diedit/dihapus dari UI.
- Viewer `/org/event/[id]/audit` dan `/platform/audit` dengan filter tanggal, aktor, aksi.
- Metadata tidak boleh memuat password atau isi file; NIK boleh dalam bentuk 6 digit terakhir + mask.

## 9. Keamanan & privasi

- NIK, TTL, dan bukti bayar adalah data pribadi. Tidak pernah tampil di halaman publik.
- File `payment_proof` hanya bisa diakses: pengunggah, anggota organizer event terkait, atau platform admin yang sedang memegang cookie `support_access` aktif untuk organizer tersebut (alasan wajib, audit `support.access`). Platform admin tanpa cookie dukungan ditolak.
- File `event_logo` publik hanya jika event berstatus publik. File `organizer_logo` publik hanya jika organizer berstatus `approved`.
- Akses dukungan platform bersifat **baca-saja**; semua mutasi tetap ditolak selama cookie dukungan aktif.
- Token bot Telegram hanya di server; URL file Telegram tidak pernah dikirim ke browser.
- Rate limit unggah bukti: 10 per pengguna per jam.
- Log tidak memuat password, token sesi, atau NIK penuh.
- Semua query data event menyertakan `organizer_id`/`event_id` dari sesi, bukan dari input pengguna.
- **Backup arsip tidak dienkripsi pada v1.** File backup berisi NIK dan hash password. Mitigasi: channel arsip privat dan terpisah dari bukti bayar, bot hanya admin di dua channel, akses channel dibatasi, dan file diberi nama bertanggal. Enkripsi ditunda ke v2.

## 10. Deployment & operasional

### Environment

| Variabel | Fungsi |
|---|---|
| `TURSO_DATABASE_URL` | URL libSQL |
| `TURSO_AUTH_TOKEN` | Token Turso |
| `APP_SECRET` | Kunci internal (hash tambahan, cron) |
| `TELEGRAM_BOT_TOKEN` | Bot pengunggah |
| `TELEGRAM_CHAT_ID` | Channel bukti bayar |
| `TELEGRAM_ARCHIVE_CHAT_ID` | Channel backup |
| `CRON_SECRET` | Autentikasi endpoint cron |
| `ADMIN_USERNAME` | Opsional; hanya untuk `seed:admin` |
| `ADMIN_PASSWORD` | Opsional; hanya untuk `seed:admin`; wajib diganti setelah login pertama |

`ADMIN_USERNAME` dan `ADMIN_PASSWORD` **tidak** diwajibkan oleh `parseEnv` runtime; `scripts/seed-admin.ts` memvalidasinya sendiri. Keduanya dicantumkan di `.env.example` dengan komentar "hanya untuk seed". Bot harus menjadi admin di kedua channel Telegram.

### Vercel

- Region function `sin1`.
- `maxDuration = 30` untuk route unggah dan ekspor.
- Halaman publik memakai `revalidate` (60–300 detik).
- Cron harian: backup, tutup pendaftaran, bersihkan draft.
- Tidak ada akses `fs`; unggahan langsung diteruskan ke Telegram.

### Backup

- `POST /api/cron/backup` (header `Authorization: Bearer <CRON_SECRET>`) membaca seluruh tabel lewat `@libsql/client` secara dipaginasi dalam satu read transaction/snapshot agar data konsisten, menulis dump JSON/SQL, lalu mengompresnya dengan gzip. Jika snapshot tidak didukung, jalankan pada jam sepi dan catat risiko di `docs/DEPLOY.md`.
- File dikirim sebagai dokumen ke `TELEGRAM_ARCHIVE_CHAT_ID` melalui `sendDocument`.
- **Tidak ada enkripsi pada v1**; channel arsip wajib privat dan terpisah dari channel bukti bayar.
- Setiap hasil dicatat di `backup_runs`: `telegram_message_id`, `telegram_file_id`, ukuran, SHA-256, status (`success`/`failed`), dan pesan error. Kolom file boleh kosong bila run gagal sebelum dump/upload berhasil.
- Simpan metadata seluruh run di `backup_runs`; `deleted_at` menandai pesan yang sudah dihapus.
- Bot hanya menghapus pesan Telegram yang masih dalam batas API (`deleteMessage` ±48 jam). Pesan yang lebih lama dibersihkan manual sesuai prosedur `docs/DEPLOY.md`; retensi otomatis 14 salinan **tidak dijamin**.
- Batas file 20 MB; jika dump lebih besar, backup gagal dengan status `failed` dan pesan yang jelas.
- Prosedur restore (unduh → ekstrak → replay ke Turso baru) didokumentasikan di `docs/DEPLOY.md`.

### Migrasi ke VPS

- Ganti cron Vercel dengan cron sistem.
- Tidak ada perubahan kode aplikasi; hanya cara menjalankan dan menjadwalkan.
- Opsional: pindahkan file dari Telegram ke object storage tanpa mengubah tabel `files` (cukup tambah kolom `storage`).

## 11. Pendekatan yang dipilih

| Opsi | Keputusan | Alasan |
|---|---|---|
| **Paket file ZIP** | **Dipilih** | Aplikasi skor sering offline/self-hosted; satu kali ketik di portal; importer yang sudah teruji dipakai ulang |
| Ekspor config dari aplikasi skor | Ditolak | Penyelenggara harus menyiapkan aplikasi skor dulu; config mudah basi |
| API langsung portal ↔ aplikasi skor | Ditolak | Butuh endpoint publik, auth, dan penanganan gagal sinkron; instance skor tidak selalu online |

## 12. Bukan bagian dari spesifikasi ini

- Perubahan di aplikasi skor (task impor paket B1–B6 dikerjakan di repo `trisula_navatara`; lihat [kontrak-paket-ekspor.md](./kontrak-paket-ekspor.md)).
- Template penilaian, juri, jadwal, gelanggang.
- Payment gateway dan refund.
- Notifikasi email/WhatsApp.
