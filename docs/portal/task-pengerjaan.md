# Portal Pendaftaran — Implementation Plan

**Status:** Final v1.3
**Tanggal:** 2026-12-03

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membangun portal pendaftaran multi-penyelenggara yang menghasilkan paket ZIP berversi untuk diimpor ke aplikasi skor, sehingga data atlet berpindah tanpa pengetikan ulang.

**Architecture:** Portal Next.js memakai Turso + Drizzle, menyimpan file di Telegram, dan mengekspor ZIP berversi. Sisi impor di aplikasi skor dikerjakan terpisah di repo `trisula_navatara` (lihat `docs/superpowers/plans/2026-12-03-portal-import.md` di repo tersebut).

**Tech Stack:** Next.js 15, TypeScript, Tailwind v4, Drizzle ORM, `@libsql/client` (Turso), Zod, Bun, Playwright.

**Spec:** `docs/portal/spesifikasi-fitur.md` (portal), `docs/portal/kontrak-paket-ekspor.md` (salinan kontrak; sumber kanonik di repo aplikasi skor), `docs/portal/prd.md` (ruang lingkup). Catatan revisi teknis v1.3: `docs/portal/revisi-dokumen-teknis.md`.

## Global Constraints

- NIK wajib, tepat 16 digit angka, disimpan sebagai teks.
- Jenis kelamin hanya `Putra` atau `Putri`.
- Username `^[a-z0-9._-]{3,32}$`, unik global, disimpan lowercase.
- Password minimal 8 karakter; hash scrypt `N=16384, r=8, p=1`, salt 16 byte, key 64 byte.
- Sesi: token 32 byte base64url, disimpan sebagai SHA-256, cookie `portal_session` HttpOnly/Secure/SameSite=Lax, 30 hari.
- Uang selalu integer rupiah.
- Biaya per entry: `fee_override ?? fee_per_entry`, dihitung saat submit dan disimpan sebagai snapshot.
- Atomisitas multi-tabel berasal dari `db.batch([...], "write")`; `RETURNING` tidak dipakai untuk menyusun statement berikutnya dalam batch yang sama (pakai `UPDATE` lalu `INSERT ... SELECT`).
- Semua mutasi memakai `requireOrganizerMutation`; sesi dukungan platform hanya boleh baca.
- Unggah bukti maksimal 4 MB; MIME hanya `image/jpeg`, `image/png`, `application/pdf`.
- Semua operasi multi-tabel memakai `db.batch([...], "write")`.
- Semua mutasi memeriksa otorisasi dari database, bukan dari parameter URL.
- Tidak ada `fs`, timer, atau state proses di portal.
- Tanding: maksimal satu kelas per atlet per event.
- Seni `single`: maksimal satu entri total per atlet per event. Seni `multiple`: maksimal satu entri per kategori.
- Ekspor hanya memuat registrasi `verified` dengan invoice `paid`.
- `export_version` naik satu setiap ekspor dan tidak boleh turun saat impor.
- Tampilan waktu `Asia/Jakarta`; penyimpanan ISO 8601 UTC.
- Batas 5.000 baris per file xlsx.

## Review Focus

- **Kuota tepat penuh saat dua pengajuan bersamaan:** satu harus gagal utuh, `used_count` tidak boleh melebihi `quota`.
- **NIK sama dari dua akun pada saat bersamaan:** satu harus ditolak, tidak boleh ada dua klaim untuk `(event, nik, scope)`.
- **Telegram berhasil tetapi penulisan database gagal (atau sebaliknya):** invoice tidak boleh berstatus `awaiting_verification` tanpa baris `files`, dan tidak boleh ada file yatim tanpa invoice yang menunjuk.
- **Kategori/kelas dinonaktifkan setelah ada pendaftaran:** ekspor tetap memakai nama snapshot yang cocok dengan `config.json`, sehingga paket tetap dapat diimpor.
- **Ekspor ulang setelah data berubah:** `export_version` selalu naik dan paket tetap memenuhi `schema_version` yang sama.

---

# Bagian A — Portal (repo baru `trisula-portal`)

Struktur yang dituju:

```
app/
  (public)/…
  (auth)/…
  akun/…
  org/…
  platform/…
  api/…
actions/
  auth.ts athletes.ts events.ts config.ts registrations.ts verification.ts
  export.ts platform.ts staff.ts organizer.ts invoices.ts
lib/
  db/{client.ts,schema.ts,migrations/}
  auth/{password.ts,session.ts,guards.ts,support-access.ts}
  registration/{eligibility.ts,submit.ts,cancel.ts,release.ts}
  invoice/state.ts
  {telegram.ts,files.ts,rate-limit.ts,quota.ts,claims.ts}
  validation/{auth.ts,event.ts,config.ts,athlete.ts,registration.ts,organizer.ts}
  export/{package.ts,xlsx.ts,manifest.ts}
components/
tests/
e2e/
```

Catatan rute: wizard berada di `app/(public)/event/[slug]/daftar/page.tsx` agar tidak membuat dua definisi segmen `[slug]` di pohon berbeda.

## Fase 0 — Fondasi

### Task A1: Scaffold project

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `.env.example`, `app/layout.tsx`, `app/page.tsx`, `lib/env.ts`, `drizzle.config.ts`
- Test: `tests/unit/env.test.ts`

**Interfaces:**
- Produces: `env` object tervalidasi (`TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `APP_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_ARCHIVE_CHAT_ID`, `CRON_SECRET`).
- `ADMIN_USERNAME` dan `ADMIN_PASSWORD` **tidak** masuk `parseEnv` runtime; hanya dibaca `scripts/seed-admin.ts`.

- [ ] **Step 1: Tulis test env**

```ts
test("env menolak variabel wajib yang kosong", () => {
  expect(() => parseEnv({})).toThrow(/TURSO_DATABASE_URL/);
});
test("env tidak mewajibkan ADMIN_USERNAME/ADMIN_PASSWORD", () => {
  expect(() => parseEnv(validEnvWithoutAdmin())).not.toThrow();
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `bun test tests/unit/env.test.ts`
Expected: FAIL karena `parseEnv` belum ada.

- [ ] **Step 3: Scaffold Next.js 15 + TS + Tailwind v4 + Bun, lalu implement `parseEnv`**

`parseEnv(raw: Record<string, string | undefined>)` memakai Zod dan mengembalikan objek bertipe. `.env.example` memuat semua variabel dari Spec §10.

- [ ] **Step 4: Verifikasi build**

Run: `bun run build`
Expected: sukses, tanpa error tipe.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore: scaffold portal next.js + env validation"
```

### Task A2: Skema database + migrasi

**Files:**
- Create: `lib/db/schema.ts`, `lib/db/client.ts`, `lib/db/migrate.ts`, `lib/db/migrations/0001_init.sql`, `tests/unit/schema.test.ts`

**Interfaces:**
- Produces: `createDb(url: string, token?: string)` → Drizzle client; semua tabel Spec §3; `schema` export.
- Produces: `migrate(db)` untuk menerapkan SQL di memori/tes.

- [ ] **Step 1: Tulis test skema**

```ts
test("users.username unik", async () => {
  await migrate(db);
  // insert dua user dengan username sama → throw
});
test("event_athlete_claims unik per (event, nik, scope)", async () => {
  // insert kedua dengan scope sama → throw
});
```

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `bun test tests/unit/schema.test.ts`

- [ ] **Step 3: Implement semua tabel + indeks unik**

Ikuti Spec §3. Indeks nama memakai `lower(name)`. ID TEXT (ULID). Timestamp TEXT.

- [ ] **Step 4: Test lulus + `drizzle-kit generate` bersih**

Run: `bun test tests/unit/schema.test.ts && bunx drizzle-kit generate`

- [ ] **Step 5: Commit**

```bash
git add lib/db tests/unit/schema.test.ts
git commit -m "feat: database schema and unique constraints"
```

### Task A3: Trigger kuota

**Files:**
- Create: `lib/db/migrations/0002_quota_triggers.sql`, `tests/unit/quota.test.ts`

**Interfaces:**
- Produces: trigger `QUOTA_FULL` pada `event_tanding_classes.used_count` dan `event_seni_categories.used_count`.

- [ ] **Step 1: Tulis test**

```ts
test("update used_count melebihi quota gagal", async () => {
  // quota=1, used_count=1, update +1 → reject dengan pesan QUOTA_FULL
});
test("batch yang gagal tidak menyisakan perubahan", async () => {
  // batch [update lain, update kuota gagal] → update lain tidak tersimpan
});
```

- [ ] **Step 2: Jalankan, pastikan gagal**

- [ ] **Step 3: Implement trigger `BEFORE UPDATE OF used_count` dengan `RAISE(ABORT, 'QUOTA_FULL')`**

- [ ] **Step 4: Test lulus**

Run: `bun test tests/unit/quota.test.ts`

- [ ] **Step 5: Commit**

### Task A4: Password, sesi, dan guard

**Files:**
- Create: `lib/auth/password.ts`, `lib/auth/session.ts`, `lib/auth/guards.ts`, `lib/rate-limit.ts`, `tests/unit/auth.test.ts`

**Interfaces:**
- Produces: `hashPassword(pw: string): Promise<string>`, `verifyPassword(pw: string, hash: string): Promise<boolean>`.
- Produces: `createSession(userId: string, meta): Promise<{ token: string; expiresAt: string }>`.
- Produces: `requireUser()`, `requirePlatformAdmin()`, `requireOrganizerMember(eventId?)` (baca; menerima sesi dukungan), `requireOrganizerMutation(eventId?)` (tulis; **selalu menolak** sesi dukungan), `requireEventOwner(eventId)`.
- `requireUser()` menegakkan `must_change_password`: selama nilainya 1, semua halaman selain `/akun/password` dan `/keluar` dialihkan ke `/akun/password`. Enforcement ada di server, bukan `middleware.ts`.
- Produces: `checkLoginRateLimit(username: string, ip: string): Promise<boolean>`; kegagalan yang melewati batas menulis audit `user.login_failed`.

- [ ] **Step 1: Tulis test**

```ts
test("verifyPassword menerima hash yang cocok", async () => { /* ... */ });
test("sesi kedaluwarsa ditolak", async () => { /* ... */ });
test("login gagal ke-11 dalam 15 menit diblokir dan menulis audit user.login_failed", async () => { /* ... */ });
```

- [ ] **Step 2: Jalankan, pastikan gagal**

- [ ] **Step 3: Implement scrypt, token acak + SHA-256, guard dari database, rate limit Turso**

- [ ] **Step 4: Test lulus**

- [ ] **Step 5: Commit**

### Task A5: Halaman auth + seed platform admin

**Files:**
- Create: `app/(auth)/masuk/page.tsx`, `app/(auth)/daftar/page.tsx`, `app/(auth)/daftar-penyelenggara/page.tsx`, `app/(auth)/layout.tsx`, `app/akun/password/page.tsx`, `actions/auth.ts`, `scripts/seed-admin.ts`
- Test: `e2e/auth.spec.ts`

**Interfaces:**
- Consumes: `hashPassword`, `verifyPassword`, `createSession`, `requireUser`.
- Produces: `loginAction`, `logoutAction`, `registerRegistrantAction`, `registerOrganizerAction`, `changePasswordAction(oldPassword, newPassword)`.
- `changePasswordAction`: password lama wajib benar; password baru minimal 8 karakter; semua sesi lain dihapus; sesi saat ini dirotasi; audit `user.change_password`.
- `scripts/seed-admin.ts`: selalu membuat admin dengan `must_change_password = 1`; password awal tidak ditulis ke log. Login pertama diarahkan ke `/akun/password` dan tidak bisa mengakses halaman lain sebelum password diganti.
- Enforcement `must_change_password` ada di `requireUser()` dan layout server (bukan `middleware.ts` Edge) agar tidak ada query Turso per request Edge.

- [ ] **Step 1: Tulis e2e**

```ts
test("daftar lalu login sebagai pendaftar", async ({ page }) => { /* ... */ });
test("password salah menampilkan pesan generik", async ({ page }) => { /* ... */ });
test("ganti password menghapus sesi lain", async ({ page }) => { /* ... */ });
test("admin hasil seed wajib ganti password saat login pertama", async ({ page }) => { /* ... */ });
test("halaman lain dialihkan ke /akun/password saat must_change_password=1", async ({ page }) => { /* ... */ });
test("setelah ganti password must_change_password menjadi 0", async ({ page }) => { /* ... */ });
test("password awal tidak muncul di log", async () => { /* ... */ });
```

- [ ] **Step 2: Jalankan, pastikan gagal**

- [ ] **Step 3: Implement form + action + seed admin** (`bun run seed:admin` membaca `ADMIN_USERNAME`/`ADMIN_PASSWORD`).

- [ ] **Step 4: E2E lulus**

- [ ] **Step 5: Commit**

### Task A6: Layanan file Telegram + proxy

**Files:**
- Create: `lib/telegram.ts`, `lib/files.ts`, `app/api/files/[id]/route.ts`, `tests/unit/telegram.test.ts`
- Test: `e2e/files.spec.ts`

**Interfaces:**
- Produces: `uploadToTelegram({ bytes, filename, mime, caption }): Promise<TelegramRef>`.
- Produces: `saveFile(input): Promise<FileRow>`; `getAuthorizedFile(fileId, user): Promise<FileRow>`.
- Produces: `GET /api/files/[id]` → stream dengan `Content-Type` asli.
- `getAuthorizedFile` mengizinkan akses publik untuk `event_logo` bila event publik dan `organizer_logo` bila organizer `approved`; `payment_proof` hanya untuk pengunggah, anggota organizer event, atau platform admin dengan cookie `support_access` aktif untuk organizer tersebut.

- [ ] **Step 1: Tulis test dengan `fetch` di-mock**

```ts
test("upload mengembalikan file_id dan message_id", async () => { /* ... */ });
test("proxy menolak pengguna yang bukan pemilik/anggota organizer", async () => { /* ... */ });
test("logo publik bisa diakses tanpa login; bukti bayar tetap butuh otorisasi", async () => { /* ... */ });
test("platform admin tanpa support_access ditolak membuka payment_proof", async () => { /* ... */ });
test("token bot tidak pernah muncul di respons", async () => { /* ... */ });
```

- [ ] **Step 2: Jalankan, pastikan gagal**

- [ ] **Step 3: Implement `sendDocument` + `getFile`, SHA-256, otorisasi, cache header**

- [ ] **Step 4: Test lulus**

- [ ] **Step 5: Commit**

### Task A7: Shell UI + navigasi per peran

**Files:**
- Create: `app/(public)/layout.tsx`, `app/akun/layout.tsx`, `app/org/layout.tsx`, `app/platform/layout.tsx`, `components/nav/*`, `app/globals.css`
- Test: `e2e/navigation.spec.ts`

**Interfaces:**
- Consumes: `requireUser` dan guard peran.
- Produces: navigasi yang menyembunyikan menu tanpa izin dan menampilkan nama peran.

- [ ] **Step 1: Tulis e2e navigasi per peran**
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement layout + token desain (warna, tipografi, spacing)**
- [ ] **Step 4: E2E lulus**
- [ ] **Step 5: Commit**

## Fase 1 — Penyelenggara & event

### Task A8: Registrasi penyelenggara & status pending

**Files:**
- Modify: `actions/auth.ts`, `app/(auth)/daftar-penyelenggara/page.tsx`, `app/org/page.tsx`
- Create: `lib/validation/organizer.ts`, `tests/unit/organizer.test.ts`

**Interfaces:**
- Produces: `registerOrganizerAction` membuat user + organizer `pending` + membership `owner` dalam satu batch.
- Produces: `slugifyOrganizerName(name)` dan pembuatan `organizers.slug` unik (`slugify` + suffix `-2`, `-3`, ... bila bentrok) dalam batch yang sama; unique constraint `organizers.slug` menjadi penjaga, ulangi maksimal 3 kali bila bentrok.
- Produces: `assertOrganizerApproved(organizerId)`.

- [ ] **Step 1: Tulis test** — organizer baru berstatus `pending`; tidak bisa membuat event; setelah `approved` bisa; slug dibuat dari nama dan tetap unik saat nama sama.
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Test lulus**
- [ ] **Step 5: Commit**

### Task A9: Persetujuan & penangguhan oleh platform admin

**Files:**
- Create: `app/platform/page.tsx`, `app/platform/penyelenggara/page.tsx`, `app/platform/penyelenggara/[id]/page.tsx`, `actions/platform.ts`, `tests/unit/platform.test.ts`

**Interfaces:**
- Produces: `approveOrganizer(organizerId)`, `suspendOrganizer(organizerId, reason)`, `reactivateOrganizer(organizerId)`, `resetUserPassword(userId)` — password sementara dan `must_change_password=1`.
- Produces: ringkasan `/platform` berisi jumlah organizer (pending/approved/suspended), event aktif, dan pendaftaran terbaru.
- Setiap aksi menulis `audit_logs`: `organizer.approve`, `organizer.suspend`, `organizer.reactivate`, dan `user.reset_password`.

- [ ] **Step 1: Tulis test** — approve mengubah status + audit; suspend memblokir akses `/org`; reactivate menulis audit `organizer.reactivate`; reset password menulis audit `user.reset_password` dan `must_change_password=1`; ringkasan menghitung status dengan benar.
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Test lulus**
- [ ] **Step 5: Commit**

### Task A9b: Akses dukungan platform

**Files:**
- Create: `app/platform/penyelenggara/[id]/dukungan/route.ts`, `lib/auth/support-access.ts`, `tests/unit/support-access.test.ts`
- Modify: `lib/auth/guards.ts`

**Interfaces:**
- Produces: `grantSupportAccess(organizerId, actorUserId, reason)` → cookie bertanda tangan `support_access` (HttpOnly, 30 menit).
- Produces: `readSupportAccess(cookie)` → `{ organizerId, actorUserId } | null`.
- `requireOrganizerMember` menerima cookie dukungan **hanya untuk baca**; `requireOrganizerMutation` selalu menolak cookie dukungan, termasuk Server Action dan route handler mutasi.

- [ ] **Step 1: Tulis test** — tanpa alasan ditolak; audit `support.access` tertulis; cookie kedaluwarsa/tanda tangan salah ditolak; support tidak bisa mengubah data.
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement** dengan HMAC `APP_SECRET`, alasan wajib, dan audit berisi IP.
- [ ] **Step 4: Test lulus**
- [ ] **Step 5: Commit**

### Task A10: Manajemen staf

**Files:**
- Create: `app/org/staf/page.tsx`, `actions/staff.ts`, `tests/unit/staff.test.ts`

**Interfaces:**
- Produces: `createStaff({ username, displayName, password })`, `resetStaffPassword(userId)` — password sementara dan `must_change_password=1`, `removeStaff(userId)`.
- Hanya `owner`; staf tidak bisa mengelola staf.
- Setiap aksi menulis audit `staff.create`, `staff.remove`, dan `user.reset_password`.

- [ ] **Step 1: Tulis test** — owner bisa, admin biasa ditolak; password awal `must_change_password=1`; reset staf juga `must_change_password=1`; audit `staff.create`/`staff.remove`/`user.reset_password` tertulis.
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Test lulus**
- [ ] **Step 5: Commit**

### Task A10b: Profil organizer

**Files:**
- Create: `app/org/profil/page.tsx`, `actions/organizer.ts`, `tests/unit/organizer-profile.test.ts`
- Modify: `lib/files.ts` (kind `organizer_logo`)

**Interfaces:**
- Produces: `updateOrganizerProfile(input)`, `uploadOrganizerLogo(file)`.
- Hanya `owner`; `admin` ditolak.
- Logo maksimal 2 MB; `image/jpeg`/`image/png`/`image/webp`; disimpan sebagai `files.kind = organizer_logo`.
- Audit `organizer.profile_update` dan `organizer.logo_update`.

- [ ] **Step 1: Tulis test** — admin tidak bisa mengubah profil; logo > 2 MB atau MIME di luar daftar ditolak; audit tertulis.
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Test lulus**
- [ ] **Step 5: Commit**

### Task A11: CRUD event + transisi status

**Files:**
- Create: `app/org/event/page.tsx`, `app/org/event/baru/page.tsx`, `app/org/event/[id]/page.tsx`, `actions/events.ts`, `lib/validation/event.ts`, `tests/unit/events.test.ts`

**Interfaces:**
- Produces: `createEvent(input)`, `updateEvent(eventId, input)`, `publishEvent(eventId)`, `closeRegistration(eventId)`, `finishEvent(eventId)`, `archiveEvent(eventId)`.
- Transisi: `draft → published → registration_closed → finished → archived`; `finishEvent` hanya dari `registration_closed`, `archiveEvent` hanya dari `finished`, transisi mundur ditolak.
- Produces: `assertEventPublic(event)`.
- Publish menulis audit `event.publish`.

- [ ] **Step 1: Tulis test** — publish ditolak tanpa kategori; slug unik; event pending organizer tidak publik; publish menulis audit `event.publish`; `finishEvent` dari `published` ditolak; `archiveEvent` dari `finished` berhasil dan event hilang dari publik.
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Test lulus**
- [ ] **Step 5: Commit**

### Task A12: Konfigurasi event + freeze

**Files:**
- Create: `app/org/event/[id]/kategori/page.tsx`, `actions/config.ts`, `lib/validation/config.ts`, `tests/unit/config.test.ts`

**Interfaces:**
- Produces: `createAgeCategory`, `updateAgeCategory`, `deactivateAgeCategory`, `createTandingClass`, `updateTandingClass`, `createSeniCategory`, `updateSeniCategory`, `setSeniMode`.
- Produces: `assertConfigMutable(eventId, patch)`.
- `createSeniCategory` menolak duplikat `(age_category, jenkel, kategori_seni)` dalam event yang sama.
- Perubahan konfigurasi setelah freeze menulis audit `event.config_update`; perubahan biaya mencatat nilai lama/baru.

- [ ] **Step 1: Tulis test**

```ts
test("rename kelas setelah freeze ditolak", async () => { /* ... */ });
test("tambah kelas setelah freeze diizinkan", async () => { /* ... */ });
test("seni_mode tidak bisa diubah setelah pengajuan pertama", async () => { /* ... */ });
test("kategori seni duplikat usia+jenkel+kategori_seni ditolak", async () => { /* ... */ });
test("perubahan biaya setelah freeze menulis audit event.config_update", async () => { /* ... */ });
test("TUNGGAL wajib team_size 1", async () => { /* ... */ });
```

- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Test lulus**
- [ ] **Step 5: Commit**

### Task A13: Halaman publik event + SEO

**Files:**
- Create: `app/(public)/event/page.tsx`, `app/(public)/event/[slug]/page.tsx`, `app/(public)/page.tsx`, `app/(public)/cara-daftar/page.tsx`, `app/sitemap.ts`, `app/robots.ts`
- Test: `e2e/public.spec.ts`

**Interfaces:**
- Consumes: `assertEventPublic`.
- Produces: halaman dengan metadata, JSON-LD `SportsEvent`, daftar kuota tersisa.

- [ ] **Step 1: Tulis e2e** — event draft 404; event published tampil; data atlet/NIK tidak ada di HTML.
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement + `revalidate = 120`**
- [ ] **Step 4: E2E lulus**
- [ ] **Step 5: Commit**

### Task A14: Logo event + validasi publish

**Files:**
- Create: `app/org/event/[id]/logo/route.ts`, `components/event/LogoUpload.tsx`
- Modify: `actions/events.ts`
- Test: `e2e/logo.spec.ts`

**Interfaces:**
- Consumes: `uploadToTelegram`, `saveFile`.
- Produces: `logo_file_id` terisi; publish menolak logo > 2 MB atau MIME di luar `image/jpeg`/`image/png`/`image/webp`.

- [ ] **Step 1: Tulis e2e** — unggah PNG kecil berhasil; WEBP berhasil; PDF ditolak.
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement**
- [ ] **Step 4: E2E lulus**
- [ ] **Step 5: Commit**

## Fase 2 — Pendaftaran & pembayaran

### Task A15: Profil atlet

**Files:**
- Create: `app/akun/atlet/page.tsx`, `app/akun/atlet/baru/page.tsx`, `app/akun/atlet/[id]/page.tsx`, `actions/athletes.ts`, `lib/validation/athlete.ts`, `tests/unit/athletes.test.ts`

**Interfaces:**
- Produces: `createAthlete(input)`, `updateAthlete(id, input)`, `deleteAthlete(id)` (ditolak bila sudah dipakai).
- Produces: `assertNik(value: string): string` (16 digit).

- [ ] **Step 1: Tulis test** — NIK 15 digit ditolak; NIK sama di akun lain boleh; hapus profil terpakai ditolak.
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Test lulus**
- [ ] **Step 5: Commit**

### Task A16: Fungsi kelayakan pendaftaran

**Files:**
- Create: `lib/registration/eligibility.ts`, `tests/unit/eligibility.test.ts`

**Interfaces:**
- Produces: `evaluateSelection({ event, seniMode, athlete, entries, claims, classes, seniCategories }): EligibilityResult`.
- `EligibilityResult = { ok: boolean; errors: Array<{ code: string; message: string; entryIndex?: number }> }`.

- [ ] **Step 1: Tulis test**

```ts
test("tanding dua kelas untuk atlet sama ditolak", () => { /* ... */ });
test("seni single menolak tunggal + beregu", () => { /* ... */ });
test("seni multiple mengizinkan dua kategori berbeda", () => { /* ... */ });
test("anggota tim yang juga terdaftar individual di mode single ditolak", () => { /* ... */ });
test("jenkel tidak cocok ditolak", () => { /* ... */ });
```

- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement fungsi murni tanpa database**
- [ ] **Step 4: Test lulus**
- [ ] **Step 5: Commit**

### Task A17: Wizard pendaftaran + submit atomik

**Files:**
- Create: `app/(public)/event/[slug]/daftar/page.tsx`, `components/registration/Wizard.tsx`, `actions/registrations.ts`, `lib/registration/submit.ts`, `tests/unit/submit.test.ts`

**Interfaces:**
- Consumes: `evaluateSelection`.
- Produces: `saveDraft(input)` — menyimpan submission `draft` tanpa klaim NIK dan tanpa reservasi kuota.
- Produces: `submitRegistration(input)` yang menulis submission, registrations, entries, members, claims, kuota, invoice dalam satu `db.batch`; menerima `submissionId` draft atau membuat baru.
- Fee per entry: `fee_override ?? fee_per_entry`, dihitung saat submit dan disimpan di `registration_entries.fee_amount`; `invoices.amount` = jumlah snapshot.
- Nomor invoice dibuat dengan `UPDATE events SET invoice_seq = invoice_seq + 1` lalu `INSERT INTO invoices ... SELECT ... 'INV/' || slug || '/' || invoice_seq ... FROM events WHERE id = ?`; setelah batch periksa `rowsAffected` dan ulangi maksimal 3 kali bila bukan 1.
- Produces: `recomputeSubmissionStatus(submissionId)`.
- Freeze config pertama menulis audit `event.freeze_config`; submit menulis audit `registration.submit`.

- [ ] **Step 1: Tulis test**

```ts
test("submit menyimpan snapshot dan fee", async () => { /* ... */ });
test("fee memakai override bila ada, jika tidak fee_per_entry", async () => { /* ... */ });
test("kuota penuh menggagalkan seluruh batch", async () => { /* ... */ });
test("klaim NIK bentrok menggagalkan seluruh batch", async () => { /* ... */ });
test("submit pertama membekukan config", async () => { /* ... */ });
test("freeze pertama menulis audit event.freeze_config", async () => { /* ... */ });
test("submit menulis audit registration.submit", async () => { /* ... */ });
test("draft tidak mengklaim NIK dan tidak memakai kuota", async () => { /* ... */ });
test("dua submit paralel menghasilkan nomor invoice berbeda", async () => { /* ... */ });
test("invoice_seq bertambah tepat dua setelah dua submit", async () => { /* ... */ });
```

- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement** — validasi dulu untuk pesan ramah, lalu batch dengan trigger/unique sebagai penjaga.
- [ ] **Step 4: Test lulus**
- [ ] **Step 5: Commit**

### Task A18: Invoice dan unggah bukti

**Files:**
- Create: `app/akun/tagihan/[id]/page.tsx`, `app/api/invoices/[id]/proof/route.ts`, `actions/invoices.ts`, `lib/invoice/state.ts`, `tests/unit/invoice.test.ts`

**Interfaces:**
- Produces: `selectPaymentMethod(invoiceId, "cash" | "transfer")`, `uploadProof(invoiceId, file)`, `markCashPaid(invoiceId)`, `markCashRejected(invoiceId, reason)`.
- `markCashPaid` menulis audit `invoice.verify`; `markCashRejected` mengubah status ke `rejected` dan menulis audit `invoice.reject`.
- Produces: `checkProofRateLimit(userId): Promise<boolean>` — key `proof:<userId>`, jendela 1 jam, batas 10.
- Produces: `assertInvoiceEditable(invoice)` dan transisi status Spec §5.8.

- [ ] **Step 1: Tulis test** — unggah saat `paid` ditolak; unggah ulang saat `rejected` diizinkan dan mengubah status ke `awaiting_verification`; transfer mengubah ke `awaiting_verification`; tunai bisa ditandai `paid`/`rejected` dengan audit; Telegram gagal tidak mengubah invoice; unggahan ke-11 dalam satu jam ditolak 429.
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement** — 4 MB, MIME allowlist, rate limit, SHA-256, `db.batch([insert files, update invoice])`.
- [ ] **Step 4: Test lulus**
- [ ] **Step 5: Commit**

### Task A19: Dashboard pendaftar

**Files:**
- Create: `app/akun/page.tsx`, `app/akun/pendaftaran/page.tsx`, `app/akun/pendaftaran/[id]/page.tsx`, `lib/registration/cancel.ts`
- Modify: `app/akun/password/page.tsx` (halaman minimal dibuat di A5)
- Test: `e2e/registrant.spec.ts`

**Interfaces:**
- Consumes: `recomputeSubmissionStatus`, `assertInvoiceEditable`, `changePasswordAction`.
- Produces: `cancelSubmission` dan `organizerCancelSubmission` di `lib/registration/cancel.ts` agar dipakai ulang oleh A20.
- Produces: `updateSubmission(id, input)` — hanya saat invoice `unpaid` dan belum ada bukti; melepas klaim/kuota lama, mengklaim yang baru, menghitung ulang `amount`, menaikkan `version`, dalam satu batch.
- Produces: `cancelSubmission(id, reason)` — pendaftar hanya boleh jika belum ada registrasi `verified`/`rejected` **dan** invoice `unpaid`/`rejected`; semua registrasi menjadi `cancelled`; melepas semua klaim/kuota; invoice menjadi `cancelled`; menulis audit `submission.cancel` dalam batch yang sama.
- Produces: `organizerCancelSubmission(id, reason, actorId)` — organizer/platform boleh membatalkan walau invoice `paid`/`awaiting_verification`; semua registrasi menjadi `cancelled`, klaim/kuota dilepas, invoice menjadi `cancelled`; refund manual; audit `submission.cancel` mencatat status invoice sebelum/sesudah dan jumlah entry/kuota yang dilepas; jika sudah pernah diekspor, tampilkan peringatan bahwa atlet tidak otomatis terhapus dari aplikasi skor.
- Produces: daftar pengajuan + status invoice + CTA yang sesuai status.

- [ ] **Step 1: Tulis e2e** — pendaftar melihat pengajuannya; tidak bisa membuka pengajuan akun lain; edit setelah bukti diunggah ditolak; batal melepas kuota; semua registrasi menjadi `cancelled`; batal setelah `verified`/`rejected` ditolak; invoice `paid`/`awaiting_verification` → cancel ditolak dan diarahkan ke panitia; invoice `unpaid` → cancel berhasil; cancel menulis audit dengan alasan dan jumlah kuota dilepas; recompute setelah cancel tetap `cancelled`.
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement**
- [ ] **Step 4: E2E lulus**
- [ ] **Step 5: Commit**

## Fase 3 — Verifikasi & ekspor

### Task A20: Antrean verifikasi

**Files:**
- Create: `app/org/event/[id]/verifikasi/page.tsx`, `app/org/event/[id]/verifikasi/[submissionId]/page.tsx`
- Test: `e2e/verification-queue.spec.ts`

**Interfaces:**
- Consumes: `requireOrganizerMember(eventId)` untuk halaman baca, `requireOrganizerMutation(eventId)` untuk aksi batal, dan `organizerCancelSubmission` dari `lib/registration/cancel.ts`.
- Produces: query filter status + pencarian nama/NIK; detail menampilkan bukti lewat `/api/files/[id]`.
- Detail menyediakan aksi "Batalkan pengajuan" dengan alasan wajib. Jika submission sudah pernah diekspor, tampilkan peringatan bahwa atlet tidak otomatis terhapus dari aplikasi skor.

- [ ] **Step 1: Tulis e2e** — organizer event A tidak bisa membuka submission event B; organizer membatalkan submission `paid` dengan alasan, semua registrasi menjadi `cancelled`, invoice menjadi `cancelled`, dan audit `submission.cancel` tertulis; peringatan ekspor tampil bila event sudah pernah diekspor (`last_export_version > 0`).
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement**
- [ ] **Step 4: E2E lulus**
- [ ] **Step 5: Commit**

### Task A21: Verifikasi/tolak registrasi

**Files:**
- Create: `actions/verification.ts`, `lib/registration/release.ts`, `tests/unit/verification.test.ts`

**Interfaces:**
- Produces: `verifyRegistration(id)`, `rejectRegistration(id, reason)`.
- `releaseRegistration` menghapus klaim + mengurangi `used_count` tepat sekali.
- `recomputeSubmissionStatus` memakai definisi `final = verified | rejected` dan aturan `cancelled` terminal dari Spec §3.10.
- Setiap verifikasi/tolak menulis audit `registration.verify`/`registration.reject` dalam batch yang sama.

- [ ] **Step 1: Tulis test** — reject melepas kuota & klaim; reject dua kali tidak mengurangi dua kali; 1 `verified` + 1 `rejected` → submission `completed`; semua `rejected` → `rejected`; 1 `verified` + 1 `submitted` → tetap `submitted`; semua registrasi `cancelled` → submission `cancelled`, bukan `submitted`; submission yang sudah `cancelled` tidak berubah setelah recompute; verify/reject menulis audit.
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement** dengan penjaga transisi status.
- [ ] **Step 4: Test lulus**
- [ ] **Step 5: Commit**

### Task A22: Koreksi kelas/kategori

**Files:**
- Modify: `actions/verification.ts`, `lib/registration/release.ts`
- Create: `components/verification/CorrectEntry.tsx`, `tests/unit/correction.test.ts`

**Interfaces:**
- Produces: `correctEntry(entryId, newCategoryId, actorId)`.
- Satu batch: lepas klaim/kuota lama → klaim/reservasi baru → update snapshot → audit `registration.correct`.

- [ ] **Step 1: Tulis test** — koreksi memindahkan kuota; koreksi ke kategori penuh gagal utuh; snapshot berubah, profil atlet tidak; audit `registration.correct` tertulis.
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Test lulus**
- [ ] **Step 5: Commit**

### Task A23: Verifikasi pembayaran

**Files:**
- Modify: `actions/verification.ts`, `app/org/event/[id]/verifikasi/[submissionId]/page.tsx`
- Create: `components/invoice/ProofViewer.tsx`, `tests/unit/payment-verify.test.ts`

**Interfaces:**
- Produces: `verifyInvoice(invoiceId)`, `rejectInvoice(invoiceId, reason)`.
- `verifyInvoice` hanya dari `awaiting_verification`; `rejectInvoice` mengubah status menjadi `rejected` dan menyimpan alasan; pendaftar dapat mengunggah ulang bukti saat `rejected`.
- Setiap aksi menulis audit `invoice.verify`/`invoice.reject`.

- [ ] **Step 1: Tulis test** — verifikasi ganda ditolak; reject mengubah status ke `rejected`, menyimpan alasan, dan menulis audit; unggah ulang dari `rejected` diizinkan; verify dan reject menulis audit yang sesuai.
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Test lulus**
- [ ] **Step 5: Commit**

### Task A24: Generator paket ekspor

**Files:**
- Create: `lib/export/package.ts`, `lib/export/xlsx.ts`, `lib/export/manifest.ts`, `tests/unit/export.test.ts`

**Interfaces:**
- Produces: `buildExportPackage(eventId, actorId): Promise<{ zip: Uint8Array; version: number; counts: Counts }>`.
- Produces: `recordExport({ eventId, expectedVersion, version, fileName, counts, sha256, actorId })` — satu `db.batch`: `UPDATE events SET last_export_version = last_export_version + 1 WHERE id = ? AND last_export_version = ?` lalu `INSERT INTO event_exports ... SELECT ... FROM events WHERE id = ? AND last_export_version = ?` (parameter terakhir = `version`). Setelah batch, periksa `rowsAffected`; jika bukan 1, ulangi seluruh ekspor dengan versi baru.
- Menghasilkan `manifest.json`, `event.json`, `config.json`, dua xlsx, dan logo bila event punya logo; logo di-resize/dikompres ≤512 KB di dalam ZIP; SHA-256 tiap file dihitung dari file di ZIP.

- [ ] **Step 1: Tulis test** — hanya verified+paid; versi naik; hash cocok; NIK ditulis sebagai teks; baris tim punya NIK kosong; logo 2 MB dikompres menjadi ≤512 KB; ZIP > 4 MB ditolak; dua ekspor paralel mendapat versi berbeda; `recordExport` mengulang saat `rowsAffected` bukan 1; gagal membangun ZIP tidak menaikkan versi; kapasitas 5.000 baris tanding + 5.000 baris seni + logo 2 MB menghasilkan ZIP ≤ 4 MB (jika melebihi, test gagal dan batas baris diturunkan).
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement** memakai ExcelJS, `jszip`, `sharp`/`canvas` untuk resize logo, `node:crypto`; ulangi seluruh ekspor bila `rowsAffected` `recordExport` bukan 1.
- [ ] **Step 4: Test lulus**
- [ ] **Step 5: Commit**

### Task A25: Halaman ekspor

**Files:**
- Create: `app/org/event/[id]/ekspor/page.tsx`, `app/api/events/[id]/export/route.ts`, `actions/export.ts`
- Test: `e2e/export.spec.ts`

**Interfaces:**
- Consumes: `buildExportPackage`, `recordExport`.
- Produces: unduhan ZIP + peringatan bila masih ada yang belum final; audit `export.create`.
- Jika ZIP > 4 MB: kembalikan 413 dengan pesan "Paket melebihi 4 MB. Kecilkan logo atau hubungi panitia."; tidak ada baris `event_exports` dan versi tidak naik.

- [ ] **Step 1: Tulis e2e** — ekspor tanpa data final ditolak; setelah verifikasi+lunas, ZIP terunduh dan `last_export_version` naik; paket > 4 MB ditolak 413.
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement** dengan `maxDuration = 30` dan cek ukuran sebelum respons.
- [ ] **Step 4: E2E lulus**
- [ ] **Step 5: Commit**


---

# Bagian C — Operasional

### Task C1: Cron operasional

**Files:**
- Create: `app/api/cron/backup/route.ts`, `app/api/cron/close-registration/route.ts`, `app/api/cron/cleanup-drafts/route.ts`, `lib/backup.ts`, `tests/unit/cron.test.ts`

**Interfaces:**
- Produces: ketiga endpoint memakai header `Authorization: Bearer <CRON_SECRET>`.
- `backup`: membaca seluruh tabel via `@libsql/client` (dipaginasi) dalam satu read transaction/snapshot agar data konsisten; menulis dump JSON/SQL, gzip, mengirim sebagai dokumen ke `TELEGRAM_ARCHIVE_CHAT_ID`; **tanpa enkripsi pada v1**; mencatat setiap run di `backup_runs` termasuk `failed` (field file kosong, `error_message` wajib) dan menyimpan `telegram_file_id`; bot hanya menghapus pesan dalam batas API dan mengisi `deleted_at`; retensi 14 salinan **tidak dijamin** dan pembersihan pesan lama manual sesuai `docs/DEPLOY.md`; batas 20 MB. Jika snapshot tidak didukung, jalankan pada jam sepi dan catat risiko di `docs/DEPLOY.md`.
- `close-registration`: mengubah event `published` menjadi `registration_closed` bila `registration_close_at` lewat.
- `cleanup-drafts`: menghapus submission `draft` tanpa aktivitas 7 hari beserta baris terkait.

- [ ] **Step 1: Tulis test** — tanpa secret 401; backup memakai channel arsip (bukan channel bukti) dan menulis `backup_runs`; dump gagal → baris `failed` tersimpan dengan field file kosong; upload gagal → baris `failed` tanpa `telegram_message_id`; run sukses menyimpan `telegram_file_id` + `sha256`; dump memakai snapshot konsisten (atau jam sepi + risiko tercatat bila snapshot tidak didukung); bot menghapus pesan dalam batas API dan mengisi `deleted_at`; pesan lebih lama tidak diklaim terhapus otomatis; dump > 20 MB gagal dengan pesan jelas; event lewat tanggal ditutup; draft lama terhapus, draft baru tidak.
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement** + tulis prosedur restore dan pembersihan manual backup di `docs/DEPLOY.md`.
- [ ] **Step 4: Test lulus**
- [ ] **Step 5: Commit**

### Task C2: Audit viewer

**Files:**
- Create: `app/org/event/[id]/audit/page.tsx`, `app/platform/audit/page.tsx`
- Test: `e2e/audit.spec.ts`

**Interfaces:**
- Consumes: `audit_logs`; filter tanggal, aktor, aksi.
- Menampilkan NIK tersamar.

- [ ] **Step 1: Tulis e2e**
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Implement**
- [ ] **Step 4: E2E lulus**
- [ ] **Step 5: Commit**

### Task C3: E2E alur penuh

**Files:**
- Create: `e2e/full-flow.spec.ts`

**Interfaces:**
- Menjalankan: organizer disetujui → event + config → pendaftar → submit → bukti → verifikasi → ekspor.
- Memvalidasi ZIP hasil ekspor terhadap [kontrak-paket-ekspor.md](./kontrak-paket-ekspor.md): `manifest.json`, hash file, jumlah baris, dan NIK sebagai teks.
- Uji impor lintas repo ada di rencana `trisula_navatara` (Task B6).

- [ ] **Step 1: Tulis e2e** — satu atlet tanding dan satu tim seni; verifikasi; ekspor; buka ZIP dan cocokkan manifest + isi xlsx.
- [ ] **Step 2: Jalankan, pastikan gagal**
- [ ] **Step 3: Perbaiki integrasi**
- [ ] **Step 4: E2E lulus**
- [ ] **Step 5: Commit**

### Task C4: Deploy Vercel

**Files:**
- Create: `.github/workflows/ci.yml` (opsional), `docs/DEPLOY.md`

**Interfaces:**
- Environment produksi lengkap; region `sin1`; cron aktif.

- [ ] **Step 1: Dokumentasikan env + langkah** (termasuk `ADMIN_*` opsional dan dua channel Telegram)
- [ ] **Step 2: Deploy preview, jalankan smoke test** (login, buat event, unggah logo)
- [ ] **Step 3: Deploy produksi, jalankan migrasi**
- [ ] **Step 4: Verifikasi cron backup berjalan**
- [ ] **Step 5: Commit**

---

## Self-Review

- **Cakupan spec:** Setiap modul portal di Spec §5 punya task (auth A4–A5 termasuk ganti password dan seed admin, platform A9/A9b, organizer A8–A10/A10b, event A11, config A12, publik A13–A14, atlet A15, pendaftaran A16–A17 dan A19 untuk draft/edit/batal, pembayaran A18 termasuk rate limit bukti, verifikasi A20–A23 termasuk status `cancelled` terminal, ekspor A24–A25 termasuk batas 4 MB, kompresi logo, dan persistensi versi, operasional C1–C4 termasuk backup, retensi, cron tutup pendaftaran, dan pembersihan draft).
- **Konsistensi tipe:** `EligibilityResult`, `submitRegistration`, `recomputeSubmissionStatus`, `releaseRegistration`, `cancelSubmission`, `organizerCancelSubmission`, `buildExportPackage`, `recordExport`, `changePasswordAction`, `checkProofRateLimit`, `grantSupportAccess`, `requireOrganizerMutation`, `finishEvent` dipakai konsisten di task yang menyebutnya.
- **Review Focus:** Kuota → A3/A17; klaim NIK → A2/A17; Telegram+DB → A18; kategori nonaktif → A12/A24; invoice atomik (`UPDATE` + `INSERT ... SELECT`) dan fee snapshot → A17; pembatalan vs invoice → A19/A20; status `cancelled` terminal → A19/A21; versi ekspor (`rowsAffected` + `INSERT ... SELECT`) dan kompresi logo → A24/A25; backup, run gagal, dan retensi → C1; seed admin + `must_change_password` → A5; akses dukungan baca-saja vs mutasi → A9b; slug organizer unik → A8; transisi `finished`/`archived` → A11.
- **Di luar rencana ini:** Task impor paket (B1–B6) dikerjakan di repo `trisula_navatara` dengan kontrak yang sama.
- **Proporsi:** Langkah sengaja berupa test, implementasi, verifikasi, commit; tidak menyalin isi program.
