# Deploy Portal Trisula Navatara

Dokumen ini menjelaskan cara men-deploy portal ke Vercel dan mengoperasikan
cron, backup, serta prosedur pemulihan.

## 1. Environment

Set variabel berikut di Vercel (Production dan Preview). Jangan commit nilai
rahasia.

| Variabel | Wajib | Fungsi |
|---|---|---|
| `TURSO_DATABASE_URL` | ya | URL libSQL/Turso produksi |
| `TURSO_AUTH_TOKEN` | ya | Token Turso |
| `APP_SECRET` | ya | HMAC sesi dukungan dan secret internal |
| `TELEGRAM_BOT_TOKEN` | ya | Bot pengunggah |
| `TELEGRAM_CHAT_ID` | ya | Channel bukti bayar (privat) |
| `TELEGRAM_ARCHIVE_CHAT_ID` | ya | Channel arsip backup (privat, terpisah dari bukti) |
| `CRON_SECRET` | ya | Bearer token untuk `/api/cron/*` |
| `NEXT_PUBLIC_SITE_URL` | disarankan | URL publik untuk sitemap/robots |
| `ADMIN_USERNAME` | opsional | Username admin awal pada `bun run seed:admin` |
| `ADMIN_PASSWORD` | opsional | Password admin awal (ditampilkan sekali saat seed) |
| `TELEGRAM_API_BASE` | tidak | Hanya untuk mock e2e; jangan diisi di produksi |

Catatan:

- Bot hanya admin di dua channel. Pisahkan bukti bayar dan arsip backup.
- `APP_SECRET` yang dirotasi mematikan semua sesi dukungan aktif.
- `TELEGRAM_API_BASE` tidak dipakai di produksi.
- **Scope environment:** pilih **All Environments** (Production, Preview,
  Development) untuk tujuh variabel wajib. `lib/env.ts` memvalidasi ketujuhnya
  saat request pertama, jadi deployment **Preview** akan gagal 500
  (`ZodError: expected string, received undefined`) bila variabel hanya
  di-scope ke Production.
- Preview boleh memakai database Turso terpisah, tetapi jalankan migrasi
  `0001`–`0008` ke database itu bila dipakai.

## 2. Region

Deploy pada region `sin1` (Singapura) agar dekat dengan Turso dan pengguna.

## 3. Migrasi database

Jalankan migrasi dari mesin dengan secret produksi **sebelum** men-deploy kode:

```bash
# drizzle-kit membaca TURSO_DATABASE_URL/TURSO_AUTH_TOKEN dari environment.
# File env tidak dimuat otomatis, jadi ekspor dulu dari sumber env produksi
# (mis. .env.production.local dari `vercel env pull`):
set -a; . ./.env.production.local; set +a

bun run db:migrate
# sama dengan: bunx drizzle-kit migrate
```

Pastikan environment yang diekspor menunjuk database tujuan, bukan database
lokal. Jika kode baru sudah ter-deploy sebelum migrasi dijalankan, halaman yang
membaca kolom baru (mis. `/akun/atlet`) akan gagal dengan
`SQLITE_ERROR: no such column: kelas_sekolah`; jalankan migrasi lalu cek ulang.

Journal migrasi kini memuat delapan berkas:

- `0001_init.sql` — skema awal.
- `0002_quota_triggers.sql` — trigger kuota (memakai `CREATE TRIGGER IF NOT EXISTS`
  sehingga aman dijalankan ulang).
- `0003_recommendation_letter.sql` — kolom `recommendation_letter_required`,
  `team_name`, dan `recommendation_file_id`.
- `0004_event_poster.sql` — kolom `events.poster_file_id`.
- `0005_bored_patriot.sql` — kolom `events.registration_scope` untuk cakupan
  pendaftaran (`open` atau `single_entry`).
- `0006_absent_skaar.sql` — kolom dokumen atlet (`no_kk`, `alamat`,
  `tanggal_lahir`), snapshot identitas di `registrations`, snapshot pendaftar
  di `submissions`, dan tabel `submission_athlete_consents` untuk surat
  persetujuan wali per atlet per pengajuan. Migrasi ini juga mengisi nama dan
  username pendaftar pada pengajuan lama.
- `0007_typical_thunderbird.sql` — kolom `submissions.kontingen`,
  `submissions.pelatih`, dan `submissions.no_pelatih` agar data kontingen dan
  pelatih cukup diisi sekali per pengajuan.
- `0008_light_invisible_woman.sql` — kolom `athlete_profiles.kelas_sekolah`,
  `event_age_categories.pool_enabled`, `registrations.snapshot_kelas_sekolah`,
  serta normalisasi dan pembersihan duplikat `event_athlete_claims.scope_key`.

Jika database sudah pernah dibuat sebelum penambahan journal `0002`, trigger
tetap akan dibuat saat `drizzle-kit migrate` dijalankan (tidak error karena
`IF NOT EXISTS`).

Setelah migrasi, verifikasi:

1. `__drizzle_migrations` bertambah sesuai jumlah berkas baru (total delapan
   baris untuk instalasi baru).
2. Kolom dan tabel baru tersedia:

   ```sql
   SELECT poster_file_id, registration_scope FROM events LIMIT 1;
   SELECT no_kk, alamat, tanggal_lahir, kelas_sekolah FROM athlete_profiles LIMIT 1;
   SELECT pool_enabled FROM event_age_categories LIMIT 1;
   SELECT snapshot_kelas_sekolah FROM registrations LIMIT 1;
   SELECT registrant_name, registrant_username, registrant_phone,
          kontingen, pelatih, no_pelatih
   FROM submissions LIMIT 1;
   SELECT COUNT(*) FROM submission_athlete_consents;
   ```

3. Halaman `/` dan `/event` mengembalikan HTTP 200 (bukan 500).

### 3.1 Data produksi setelah migrasi

Migrasi bersifat aditif dan tidak menghapus data lama. Kolom dokumen pada atlet
lama bernilai kosong sampai dilengkapi. Setelah kode baru terpasang:

1. Official/manajer membuka `/akun` dan mengisi nomor HP/WhatsApp pendaftar.
2. Official melengkapi tempat lahir, alamat, dan tanggal lahir setiap atlet di
   `/akun/atlet`.
3. Untuk pengajuan yang sudah diajukan atau terkunci, official membuka
   **Data & dokumen atlet** dari detail pengajuan
   (`/akun/pendaftaran/<id>/dokumen`) dan mengunggah surat persetujuan wali
   untuk setiap atlet yang saat tanggal event masih di bawah 18 tahun.
4. Organizer melihat data dan dokumen di halaman verifikasi; tombol verifikasi
   entri minor tetap nonaktif sampai surat persetujuan tersedia.
5. Pengajuan baru diblokir sampai nomor HP/WhatsApp, kontingen, pelatih,
   no. pelatih, alamat, tanggal lahir, dan surat persetujuan minor lengkap.

Sebelum migrasi produksi, buat backup database. Jalankan `bun run db:migrate`
lebih dulu, lalu deploy kode baru agar aplikasi tidak membaca kolom yang belum
ada.

Seed admin awal (opsional) sekali:

```bash
bun run seed:admin
```

Password admin ditampilkan sekali dan wajib diganti saat login pertama
(`must_change_password = 1`).

## 4. Cron

Endpoint cron dilindungi header `Authorization: Bearer <CRON_SECRET>`:

| Endpoint | Fungsi |
|---|---|
| `GET /api/cron/backup` | Dump semua tabel, gzip, kirim ke channel arsip, catat `backup_runs` |
| `GET /api/cron/maintenance` | Tutup event `published` yang `registration_close_at` lewat **dan** hapus submission `draft` tanpa aktivitas 7 hari |
| `GET /api/cron/close-registration` | Hanya menutup event (untuk pemanggilan manual/eksternal) |
| `GET /api/cron/cleanup-drafts` | Hanya menghapus draft (untuk pemanggilan manual/eksternal) |

Di Vercel Hobby (maksimal 2 cron, sekali sehari), `vercel.json` menjadwalkan:

| Endpoint | Schedule (UTC) | Setara WIB |
|---|---|---|
| `/api/cron/backup` | `0 19 * * *` | 02:00 |
| `/api/cron/maintenance` | `0 20 * * *` | 03:00 |

Status event “pendaftaran ditutup” karena itu diperbarui sekali sehari. Ini
tidak membuka pendaftaran terlambat: submit tetap divalidasi terhadap
`registration_close_at` di server.

Jika ingin `close-registration` berjalan tiap jam, gunakan Vercel Pro lalu
tambahkan `{ "path": "/api/cron/close-registration", "schedule": "0 * * * *" }`,
atau panggil endpoint itu dari penjadwal eksternal:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://<host>/api/cron/close-registration
```

Pastikan `CRON_SECRET` terpasang; Vercel otomatis mengirim header
`Authorization: Bearer <CRON_SECRET>` pada request Cron.

## 5. Backup & retensi

- Backup menulis dump JSON ter-gzip ke channel arsip dan mencatat setiap run di
  `backup_runs` (sukses maupun `failed` dengan `error_message`).
- Batas ukuran dump 20 MB. Bila melebihi, run ditandai `failed` dan tidak
  dikirim.
- Bot menghapus pesan yang masih berada dalam jendela 48 jam API Telegram dan
  mengisi `deleted_at`. Pesan yang lebih lama **tidak dihapus otomatis**.
- Retensi 14 salinan **tidak dijamin** oleh sistem. Bersihkan pesan lama secara
  manual di channel arsip sesuai kebutuhan, lalu sesuaikan/abaikan baris
  `backup_runs` terkait.
- **Snapshot:** portal membaca tiap tabel dengan paginasi pada satu koneksi
  libSQL. Bila backend tidak menyediakan snapshot konsisten untuk seluruh
  pembacaan, jalankan backup pada jam sepi dan catat risikonya di sini.

## 6. Restore

1. Unduh file `backup-<tanggal>.json.gz` dari channel arsip.
2. Dekompres: `gzip -d backup-<tanggal>.json.gz`.
3. Pulihkan ke database target dengan urutan tabel mengikuti dependensi
   (users, organizers, organizer_members, athlete_profiles, events,
   event_age_categories, event_tanding_classes, event_seni_categories,
   submissions, registrations, registration_entries,
   registration_entry_members, event_athlete_claims, invoices, files,
   audit_logs, event_exports).
4. Perbarui `last_export_version` dan `invoice_seq` bila perlu setelah restore.
5. Verifikasi login admin dan satu event publik.

## 7. Smoke test pasca-deploy

1. Login admin platform, ganti password bila diminta.
2. Setujui satu organizer percobaan.
3. Buat event, unggah logo, publikasikan.
4. Jalankan cron `close-registration` manual dan pastikan respons 200.
5. Jalankan cron `backup` manual dan pastikan baris `backup_runs` `success`
   muncul.

## 8. CI

Workflow opsional di `.github/workflows/ci.yml` menjalankan `bun install`,
`bun test`, `bun run build`, dan `bunx playwright install --with-deps chromium`
untuk e2e pada PR.
