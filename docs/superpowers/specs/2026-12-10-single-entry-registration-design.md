# Design — Cakupan Pendaftaran Event (Bebas Lintas Kategori vs Satu Entri)

**Tanggal:** 2026-12-10
**Status:** Diimplementasikan (2026-12-10)
**Implementasi:** commit terakhir `b974c77` (wizard satu kategori + E2E); gerbang penuh diverifikasi.
**Topik:** Penyelenggara mengatur apakah satu atlet boleh terdaftar di lebih dari satu kategori pada satu event
**Hubungan:** Melengkapi `seni_mode`; memakai pola pembekuan konfigurasi yang sudah ada.

---

## 1. Intent (kenapa)

Saat ini setiap atlet otomatis boleh terdaftar di **satu kelas tanding + kategori seni**
sesuai `seni_mode`. Tidak ada cara bagi penyelenggara untuk mewajibkan atlet hanya
mengambil **satu entri total** (satu kelas tanding *atau* satu kategori seni). Sebagian
kejuaraan memang melarang atlet turun di dua nomor sekaligus, sehingga penyelenggara
harus menegakkannya manual dan sering menemukan pelanggaran baru saat verifikasi.

## 2. Tujuan

1. Penyelenggara memilih cakupan pendaftaran saat membuat event:
   - **Bebas lintas kategori** (perilaku sekarang), atau
   - **Hanya satu entri per atlet**.
2. Aturan berlaku **per atlet per event**, dihitung dari seluruh entri lintas disiplin.
3. Keikutsertaan sebagai **anggota tim seni** ikut dihitung sebagai entri atlet tersebut.
4. Aturan ditegakkan **event-wide** — lintas pengajuan dan lintas akun (berdasarkan NIK),
   bukan hanya di dalam satu pengajuan.
5. Aturan ditegakkan di server saat submit (bukan hanya di UI).
6. Pilihan bisa diubah sampai pengajuan pertama (submitted), lalu terkunci — sama
   seperti `seni_mode`.

## 3. Non-tujuan

- Batas per kategori/usia/kontingen di luar "satu entri total".
- Perubahan aturan biaya (`fee_per_entry` tetap per entri).
- Pengaturan global lintas event atau per penyelenggara.
- UI admin platform untuk mengubah aturan ini.
- Perubahan format ekspor di luar metadata event.

## 4. Anti-tujuan (dianggap gagal walau "jalan")

- Event lama berubah perilaku tanpa diminta (default harus **bebas**).
- Aturan hanya ditegakkan di browser; request langsung tetap bisa lolos.
- Aturan hanya dicek dalam satu pengajuan sehingga bisa diakali lewat pengajuan kedua.
- Atlet yang sudah menjadi anggota tim seni masih bisa didaftarkan ke tanding pada
  mode satu entri.
- Cakupan bisa diubah setelah ada pengajuan berstatus `submitted`.
- Menambah dependency runtime baru atau mengubah skema di luar satu kolom baru.

## 5. Constraints

- SQLite/Turso: perubahan skema hanya satu `ALTER TABLE ... ADD COLUMN` dengan default.
- `seni_mode` yang ada tetap berlaku; pada mode satu entri, `seni_mode` praktis tidak
  menambah izin (maksimal satu entri tetap menang).
- Validasi kelayakan adalah fungsi murni `evaluateSelection` yang sudah punya unit test.
- Pembekuan memakai `assertConfigMutable` / `isFrozen`: beku bila
  `events.config_frozen_at` terisi atau sudah ada submission berstatus `submitted`.
- Aturan event-wide memakai tabel `event_athlete_claims` yang sudah mencerminkan entri
  aktif per NIK: klaim dibuat saat submit, dihapus saat update/cancel/reject/release.
- Pengajuan dianggap mengunci bila `submissions.status` ∈
  {`submitted`, `verified`, `completed`}. `draft`, `cancelled`, dan `rejected` tidak
  mengunci.
- Identitas lintas akun memakai **NIK** (`snapshot_nik` / klaim), karena NIK adalah
  penanda yang sudah dipakai mekanisme klaim event.
- Mode satu entri harus mendukung **anggota tim murni** (atlet yang hanya menjadi
  anggota tim tanpa entri sendiri); struktur saat ini mewajibkan setiap atlet terpilih
  punya minimal satu entri sendiri.
- Tanpa dependency baru; tanpa perubahan pada alur auth.

## 6. Approaches

- **A. Kolom baru `events.registration_scope` + pemilih kategori tunggal di wizard** —
  satu sumber kebenaran per event, validasi server di `evaluateSelection`, UI wizard
  menyesuaikan diri. **Dipilih.**
- B. Dua bagian wizard (tanding & seni) yang saling mengunci tanpa menggabungkan
  pilihan — diff UI lebih kecil, tetapi membingungkan di mobile dan rawan salah paham
  saat ada anggota tim seni. Ditolak.
- C. Aturan per kategori / JSON aturan fleksibel — terlalu berat untuk satu aturan
  level event. Ditolak.

## 7. Keputusan

### 7.1 Data model

- Kolom baru: `events.registration_scope` — `text not null default 'open'`.
- Nilai valid: `'open'` dan `'single_entry'`.
- Tipe bersama `RegistrationScope` beserta parser/label diletakkan di modul kecil
  `lib/registration/scope.ts` agar dipakai server, form, dan wizard.
- Migrasi baru `0005_registration_scope.sql`
  (`ALTER TABLE events ADD registration_scope text NOT NULL DEFAULT 'open';`),
  ditambahkan ke `lib/db/migrate.ts` dan daftar migrasi `e2e/global-setup.ts`.
  Gunakan `bun run db:generate` lalu periksa SQL yang dihasilkan; jangan menulis
  ulang snapshot secara manual.
- Event lama otomatis `'open'`.

### 7.2 Semantik aturan

- "Entri atlet" = satu baris `registration_entries` tempat atlet tersebut terlibat:
  - entri tanding dengan `athleteId` = atlet, atau
  - entri seni dengan atlet sebagai pemilik **atau** tercantum di `participantIds`.
- Pada `single_entry`, total entri atlet **di seluruh event** harus **≤ 1**.
- Anggota tim seni memakai jatah entri atlet tersebut. Contoh: A membuat tim seni
  A+B; B tidak boleh ikut tanding maupun kategori seni lain. B juga tidak perlu punya
  entri sendiri (lihat 7.3).
- Aturan dihitung per atlet; satu submission boleh berisi banyak atlet, masing-masing
  dengan satu entri.
- Cakupan event-wide dihitung dari klaim aktif: klaim milik NIK yang sama pada event
  yang sama, dari pengajuan berstatus `submitted`/`verified`/`completed`, di luar
  pengajuan yang sedang diedit.
- Berlaku saat **submit** (fungsi `assertEligibility` → `evaluateSelection`). Draft
  tetap boleh disimpan seperti sekarang; aturan baru muncul saat submit.

### 7.3 Validasi server

- `EligibilityInput` mendapat field wajib `registrationScope: "open" | "single_entry"`.
- **Dalam satu proposal** (`evaluateSelection`): hitung total entri per atlet lintas
  disiplin, termasuk peserta tim seni. Bila `single_entry` dan total > 1:
  - kode: `SATU_ENTRI_SAJA`
  - pesan: `Atlet hanya boleh terdaftar di satu kategori pada event ini`
  - `entryIndex` bila entri pemicu bisa ditentukan.
- **Lintas pengajuan** (`assertEligibility` di `lib/registration/submit.ts`): sebelum
  menulis, hitung klaim `event_athlete_claims` untuk NIK yang terlibat, event yang
  sama, di luar `excludeEntryIds` pengajuan yang sedang diedit. Gabungkan dengan klaim
  yang akan dibuat proposal. Bila `single_entry` dan total > 1 → error
  `SATU_ENTRI_SAJA`. `KLAIM_NIK_TERPAKAI` tetap khusus untuk benturan kategori yang
  sama.
- Saat mengedit, `update.ts` meneruskan ID entri lama sebagai `excludeEntryIds` agar
  entri pengajuan itu sendiri tidak dihitung dua kali.
- Aturan lama (`TANDING_GANDA`, `SENI_SINGLE_LIMIT`, `SENI_DUPLIKAT`, kecocokan
  jenkel, kuota, klaim NIK per kategori) tetap berjalan dan tidak digantikan.
- `assertEligibility` mengambil scope dari `config.event.registration_scope` dan
  meneruskannya ke `evaluateSelection`.

#### Anggota tim murni

- `assertSelectionsHaveEntries` diubah agar, **hanya pada `single_entry`**, atlet
  dengan nol entri sendiri tetap sah bila ia tercantum di `participantIds` milik atlet
  lain pada payload yang sama.
- `planEntries` tidak membuat baris `registrations` untuk anggota tim murni; atlet itu
  hanya tercatat di `registration_entry_members` milik entri pemilik tim.
- Validasi `validateAthletes` tetap memastikan semua anggota tim milik akun yang sama.
- Halaman edit merekonstruksi atlet dari `registrations` **dan**
  `registration_entry_members`: anggota tim murni masuk ke `initialPayload` dengan
  `entries: []` dan ikut terpilih di langkah 1.
- Tim tetap dihitung sekali untuk biaya; keanggotaan tidak menambah `fee_amount`.
- Klaim NIK tetap dibuat untuk setiap peserta (pemilik + anggota), sehingga aturan
  event-wide otomatis menghitung keanggotaan tim.

### 7.4 Form buat event

- Tambah select **Cakupan pendaftaran** di `app/org/event/baru/page.tsx`:
  - `open` — label "Bebas lintas kategori", bantuan "Atlet boleh ikut tanding dan
    seni sekaligus."
  - `single_entry` — label "Hanya satu entri per atlet", bantuan "Atlet hanya boleh
    terdaftar di satu kelas tanding atau satu kategori seni."
- `createEventAction` dan `createEvent` menerima `registrationScope` (default `open`).

### 7.5 Mengubah setelah event dibuat

- Section baru **Cakupan pendaftaran** di `app/org/event/[id]/kategori/page.tsx`,
  berdampingan dengan "Mode seni".
- Action baru `setRegistrationScopeAction` → `setRegistrationScope` di
  `lib/validation/config.ts`, dengan `assertConfigMutable` tipe `registration_scope`.
- Setelah beku: nilai ditampilkan sebagai teks (read-only) dan perubahan ditolak
  dengan pesan `Cakupan pendaftaran tidak bisa diubah setelah pengajuan pertama`.
- Tidak ada audit khusus untuk perubahan cakupan, mengikuti `setSeniMode` yang juga
  tidak menulis audit di luar periode beku.

### 7.6 Wizard pendaftaran

- Prop baru `registrationScope` diteruskan dari:
  - halaman publik `app/(public)/event/[slug]/daftar/page.tsx`,
  - halaman edit `app/akun/pendaftaran/[id]/edit/page.tsx`.
- Mode `open`: UI langkah 2 tidak berubah (bagian "Kelas tanding" + "Kategori seni").
- Mode `single_entry`: langkah 2 menampilkan **satu daftar pilihan gabungan** per atlet
  ("Pilih satu kategori"): seluruh kelas tanding yang cocok jenkel dan seluruh kategori
  seni yang cocok jenkel. Tidak ada opsi "Tidak ikut" untuk atlet yang belum menjadi
  anggota tim; setiap atlet terpilih wajib memilih tepat satu.
  - Memilih satu opsi mengosongkan pilihan lain untuk atlet itu.
  - Kategori seni tim tetap menampilkan pemilih anggota seperti sekarang.
  - Atlet yang terpilih sebagai anggota tim seni milik atlet lain menampilkan status
    read-only "Terdaftar sebagai anggota tim <kategori>" dan tidak bisa memilih opsi
    lain; perubahan dilakukan di kartu pemilik tim.
  - Checkbox anggota tim **disabling** untuk atlet yang sudah punya entri sendiri pada
    mode ini, dengan petunjuk "Kosongkan kategori atlet ini dulu". Tidak ada
    penghapusan otomatis; pengguna yang memutuskan.
  - Atlet yang sudah menjadi anggota satu tim tidak bisa dicentang sebagai anggota tim
    lain (dicek di UI dan server).
- Bila data awal (draft) dibuat saat event masih `open` lalu cakupan diubah ke
  `single_entry`, `stateFromPayload` mempertahankan **entri pertama** per atlet secara
  deterministik dan menampilkan peringatan bahwa pilihan lain dihapus karena aturan
  berubah. Server tetap menolak sampai pengajuan dirapikan/di-submit ulang.
- Peringatan/teks bantuan di step 2 menjelaskan aturan event.

### 7.7 Halaman publik & ekspor

- Halaman detail event menampilkan aturan cakupan di area informasi
  ("Bebas lintas kategori" / "Satu entri per atlet").
- Metadata paket ekspor (`lib/export/package.ts`) menyertakan `registration_scope`
  agar arsip menjelaskan aturan yang berlaku.
- `PublicEventRow` / `listPublicEvents` / `getPublicEventBySlug` menyertakan
  `registrationScope`.

## 8. Rencana pengujian

- **Unit (`tests/unit/eligibility.test.ts`)**
  - `single_entry` menolak tanding + seni pada atlet yang sama (`SATU_ENTRI_SAJA`).
  - `single_entry` menolak dua kategori seni walau `seniMode = "multiple"`.
  - `single_entry` menolak anggota tim seni yang juga terdaftar tanding.
  - `single_entry` mengizinkan tepat satu entri.
  - `single_entry` mengizinkan anggota tim murni (nol entri sendiri, tercantum di
    `participantIds` atlet lain).
  - `single_entry` menolak atlet terpilih yang tidak punya entri dan tidak menjadi
    anggota tim mana pun.
  - `open` tetap meloloskan kombinasi yang sekarang valid (regresi).
- **Unit submit/claims** — aturan event-wide menolak NIK yang sudah punya klaim aktif
  di kategori lain pada event yang sama; entri dari pengajuan yang sedang diedit
  dikecualikan; pengajuan `cancelled`/`rejected` tidak mengunci; `draft` tidak
  mengunci.
- **Unit config** — `setRegistrationScope` menolak nilai tak dikenal dan menolak
  perubahan setelah beku (tanpa mengharapkan audit baru).
- **Unit event** — `createEvent` menyimpan `registration_scope`; default `open`.
- **E2E**
  - Organizer membuat event `single_entry`, mengisi kategori, publikasi, lalu wizard
    pendaftar hanya menampilkan satu pemilih kategori.
  - Submit satu entri berhasil; event `open` lama tetap bisa tanding + seni.
  - Anggota tim seni murni berhasil disubmit dan tampil di detail/verifikasi.
  - Percobaan entri kedua lewat pengajuan terpisah ditolak.
  - Perubahan cakupan sebelum submit berhasil; setelah submit ditolak/ditampilkan
    read-only.
- **Gerbang yang ada tetap hijau:** `bun test`, `bunx tsc --noEmit` (tanpa error baru),
  `bunx playwright test`, `bun run check:theme`.

## 9. Migrasi & deploy

- Sebelum deploy kode: jalankan migrasi ke database produksi dengan env diekspor
  (`set -a; . ./.env.local; set +a; bun run db:migrate`), lalu verifikasi
  `events.registration_scope` ada dan `__drizzle_migrations` bertambah.
- Default `open` menjaga event yang sudah ada.
- Catat langkah ini di `docs/DEPLOY.md` (daftar migrasi sebelumnya masih menyebut
  tiga berkas dan belum memuat 0004/0005).

## 10. Yang diserahkan ke builder

- Penempatan visual, urutan opsi, dan copy final label/bantuan.
- Cara menampilkan status anggota tim read-only di kartu atlet.
- Apakah ringkasan "1 entri dipilih" perlu ditampilkan.
- Detail gaya mengikuti komponen yang sudah ada (`Field`, `Select`, `Alert`,
  `ResponsiveTable` bila perlu); tidak perlu komponen baru yang besar.
