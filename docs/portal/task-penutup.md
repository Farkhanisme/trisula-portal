# Rencana Penutup Portal Trisula Navatara

> **Untuk agen pelaksana:** SUB-SKILL WAJIB: gunakan `superpowers:subagent-driven-development` (disarankan) atau `superpowers:executing-plans` untuk mengeksekusi rencana ini task-per-task. Langkah memakai checkbox (`- [ ]`).

**Goal:** Menutup celah integrasi dan ketahanan portal agar seluruh fitur yang sudah punya domain/aksi benar-benar tersambung ke UI dan teruji.

**Architecture:** Melanjutkan pola yang ada: domain di `lib/`, Server Action tipis + redirect, halaman App Router, uji unit (`tests/unit`) dan e2e Playwright (`e2e`). Tidak ada perubahan skema database; `schema_version` tetap `1`.

**Tech Stack:** Next.js 15, React 19, TypeScript 5.9, Drizzle ORM + libSQL, Bun test, Playwright, ExcelJS/JSZip/sharp.

**Spec:** `docs/portal/spesifikasi-fitur.md` + rencana induk `docs/portal/task-pengerjaan.md` (v1.3)

## Global Constraints

- Kontrak ekspor `docs/portal/kontrak-paket-ekspor.md` **tidak boleh diubah**; `schema_version` wajib `1`.
- Semua copy UI berbahasa Indonesia; nama aksi audit persis seperti Spec §8 (`registration.correct`, `invoice.verify`, `invoice.reject`, `submission.cancel`, `export.create`, dst.).
- Mutasi memakai `requireOrganizerMutation`/`requireUser`; sesi dukungan (`isSupport`) hanya baca dan tidak boleh melihat form mutasi.
- Operasi multi-tabel yang butuh atomisitas memakai `db.batch([...])`; trigger `QUOTA_FULL` dan unique index adalah penjaga terakhir.
- TDD: tulis test gagal → jalankan → implement → jalankan hijau → commit per task.
- `bun test` hanya memindai `tests/` (via `bunfig.toml`); spec Playwright di `e2e/`.
- Jangan menyentuh salinan kanonik `/home/farkhan/Projects/Developtment/web/pagarnusa/trisula_navatara/...`.

## Review Focus

1. Edit pengajuan saat invoice `rejected` harus boleh, tetapi `awaiting_verification`/`paid` harus ditolak — test di Task 1.
2. Melanjutkan draft lalu submit tidak boleh meninggalkan registrasi/entry yatim atau klaim ganda — test di Task 1.
3. Penandaan tunai independen dari status registrasi (`verified` tetapi invoice belum `paid` tetap bisa ditandai) — test di Task 2.
4. Unggah bukti: Telegram sukses tetapi update invoice gagal tidak boleh meninggalkan baris `files` yatim (satu batch) — test di Task 3.
5. Submit paralel / event berubah saat submit tidak menggandakan registrasi atau nomor invoice — sudah diuji di `tests/unit/submit.test.ts`; pertahankan saat menyentuh `submit.ts`.

---

### Task 1: Edit & lanjutkan pengajuan

**Files:**
- Modify: `components/registration/Wizard.tsx`
- Modify: `actions/registrations.ts`
- Modify: `app/akun/pendaftaran/[id]/page.tsx`
- Create: `app/akun/pendaftaran/[id]/edit/page.tsx`
- Create: `tests/unit/update-submission.test.ts`
- Create: `e2e/edit-registration.spec.ts`

**Interfaces:**
- Consumes: `updateSubmission(submissionId, { userId, athletes, now?, db? }): Promise<{ amount: number }>` (`lib/registration/update.ts`), `saveDraft`/`submitRegistration` (`lib/registration/submit.ts`), `getUserSubmissionDetail(submissionId, userId): Promise<UserSubmissionDetail | null>` (`lib/registration/queries.ts`).
- Produces: `editSubmissionFormAction(previous: RegistrationActionState, formData: FormData): Promise<RegistrationActionState>` (Server Action, sama bentuk dengan `submitRegistrationFormAction`).
- Produces: prop baru `Wizard`: `mode?: "create" | "edit"`, `submissionId?: string`, `initialPayload?: AthleteSelection[]`.
- `initialPayload` memakai bentuk `AthleteSelection` yang sudah ada (`lib/registration/submit.ts`), dengan `participantIds` berisi atlet utama di posisi pertama.

- [ ] **Step 1: Tulis test unit yang gagal untuk `updateSubmission`**

Buat `tests/unit/update-submission.test.ts` dengan seed seperti `tests/unit/submit.test.ts` (user `u1`, organizer approved, event `e1` dengan kelas `c1`/`c3`, submission `s1` `submitted` + invoice `i1` `unpaid`, registrasi `r1` `submitted`, entry `en1` tanding `c1`, klaim `tanding:c1`, `used_count` c1=1).

```ts
test("update memindahkan kuota & klaim, menghitung ulang amount, menaikkan version", async () => {
  const result = await updateSubmission("s1", {
    userId: "u1",
    athletes: [{ athleteId: "a1", entries: [{ discipline: "tanding", classId: "c3" }] }],
    now: new Date(NOW),
    db,
  });
  expect(result.amount).toBe(100000);
  // c1 used 0, c3 used 1, klaim scope tanding:c3, entry snapshot "Kelas C3",
  // invoice.version 2, invoice.amount == amount, snapshot registrasi tidak berubah
});

test("update ditolak saat invoice awaiting_verification atau paid", async () => {
  await db.update(invoices).set({ status: "awaiting_verification", proof_file_id: "f" }).where(eq(invoices.id, "i1"));
  await expect(updateSubmission("s1", { userId: "u1", athletes: [], db })).rejects.toThrow(SubmissionStateError);
});

test("update ditolak bila ada registrasi verified/rejected", async () => {
  await db.update(registrations).set({ status: "verified" }).where(eq(registrations.id, "r1"));
  await expect(updateSubmission("s1", { userId: "u1", athletes: [], db })).rejects.toThrow(SubmissionStateError);
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal/merah**

Run: `bun test tests/unit/update-submission.test.ts`
Expected: FAIL (modul/impor atau assertion belum sesuai; `updateSubmission` belum punya test).

- [ ] **Step 3: Implementasi/perbaiki `updateSubmission` agar test lulus**

Jika ada perbedaan perilaku, sesuaikan `lib/registration/update.ts` (bukan membuat modul baru). Batasi perubahan pada: pemindahan klaim/kuota lama → baru, update snapshot entry, update `invoices.amount` + `version + 1`, dan update `submissions.updated_at`.

- [ ] **Step 4: Jalankan test, pastikan hijau**

Run: `bun test tests/unit/update-submission.test.ts`
Expected: PASS.

- [ ] **Step 5: Tulis test e2e yang gagal untuk edit & resume draft**

Buat `e2e/edit-registration.spec.ts` dengan seed mandiri (organizer approved, event published, kelas `ec1`/`ec2`, dua atlet). Skenario:

1. Registran submit via wizard (kelas `ec1`) → invoice `unpaid`.
2. `page.goto('/akun/pendaftaran/<id>/edit')`, ubah select kelas ke `ec2`, klik **"Simpan perubahan"**.
3. Harapkan redirect `/akun/pendaftaran/<id>?updated=1`; cek DB: klaim `tanding:ec2`, `ec1.used_count` 0, `ec2.used_count` 1, `invoices.version` 2.
4. Unggah bukti; lalu pastikan link **"Edit entri"** hilang dan `page.goto(editUrl)` mengembalikan 404/redirect (entri terkunci).
5. Simpan draft (tanpa invoice), buka lagi halaman edit draft, pilih kelas, klik **"Ajukan pendaftaran"**; cek tepat satu invoice dan tidak ada baris `registration_entry_members`/`registrations` yatim.

Run: `bunx playwright test e2e/edit-registration.spec.ts`
Expected: FAIL (halaman `/edit` belum ada).

- [ ] **Step 6: Ekstensi `Wizard` untuk mode edit**

Di `components/registration/Wizard.tsx`:
- Tambah prop `mode` (default `"create"`), `submissionId`, `initialPayload`.
- Inisialisasi `selectedIds`/`details` dari `initialPayload` (fungsi murni `stateFromPayload(payload)` yang dipakai `useState(() => ...)`).
- Tambah hidden input `mode` dan `submission_id` di form step 3.
- Di mode edit, tombol aksi: "Simpan perubahan" (submitted) atau "Simpan draft"/"Ajukan pendaftaran" (draft).

- [ ] **Step 7: Tambah `editSubmissionFormAction`**

Di `actions/registrations.ts`: baca `mode`, `submission_id`, `payload`, `intent`. Muat submission (pastikan milik `auth.user.id`). Jika `submission.status === "draft"` → `intent === "draft" ? saveDraft({..., submissionId}) : submitRegistration({..., submissionId})`; selain itu → `updateSubmission(submissionId, { userId, athletes })`. Redirect sukses ke `/akun/pendaftaran/{submissionId}?updated=1`; kembalikan `{ error }` dengan pemetaan `messageFor` yang sudah ada plus `SubmissionStateError`.

- [ ] **Step 8: Buat halaman edit**

`app/akun/pendaftaran/[id]/edit/page.tsx`: `requireUser`; `getUserSubmissionDetail(id, auth.user.id)` → `notFound()` bila null. Bila `detail.invoice` ada dan (`status !== "unpaid"` atau `proof_file_id`) → `redirect('/akun/pendaftaran/{id}?error=terkunci')`. Muat atlet user, kelas/kategori aktif event, dan bangun `initialPayload` dari `detail.registrations` (entry → `{ discipline, classId|seniCategoryId, participantIds }`). Render `<Wizard mode="edit" submissionId={id} initialPayload={...} .../>`.

- [ ] **Step 9: Tautkan dari halaman detail**

Di `app/akun/pendaftaran/[id]/page.tsx`, tampilkan link **"Edit entri"** ke `/akun/pendaftaran/{id}/edit` hanya ketika `!locked && !hasVerifiedOrRejected && detail.submission.status !== "cancelled"`.

- [ ] **Step 10: Jalankan seluruh test & commit**

Run: `bun test && bunx playwright test e2e/edit-registration.spec.ts && bun run build`
Expected: semua PASS.

```bash
git add -A
git commit -m "feat: edit and resume registration submissions"
```

---

### Task 2: Penandaan pembayaran tunai (UI)

**Files:**
- Modify: `app/org/event/[id]/verifikasi/[submissionId]/page.tsx`
- Modify: `e2e/verification-queue.spec.ts`

**Interfaces:**
- Consumes: `markCashPaidAction(formData)` dan `markCashRejectedAction(formData)` dari `actions/invoices.ts` (sudah ada; field: `invoice_id`, opsional `reason`, opsional `redirect_to`). Aksi sukses redirect dengan `?cash=paid` / `?cash=rejected`.

- [ ] **Step 1: Tulis test e2e yang gagal**

Tambahkan ke `e2e/verification-queue.spec.ts` seed invoice `method="cash"`, `status="unpaid"` untuk satu submission. Test: buka detail, klik **"Tandai lunas"**, harapkan URL `?cash=paid`, DB `invoices.status = "paid"` + audit `invoice.verify`; lalu pada submission lain klik **"Tolak tunai"** dengan alasan → `?cash=rejected`, `invoices.status = "rejected"`, audit `invoice.reject` berisi alasan.

Run: `bunx playwright test e2e/verification-queue.spec.ts`
Expected: FAIL (tombol belum ada).

- [ ] **Step 2: Render form tunai di detail verifikasi**

Saat `detail.invoice.method === "cash"` dan `status` `unpaid`/`rejected` dan `!context.isSupport`, tampilkan dua form memakai `markCashPaidAction`/`markCashRejectedAction` dengan input tersembunyi `invoice_id`, `redirect_to={path}` dan input `reason` untuk tolak. Tambah kunci pesan `cash=paid`/`cash=rejected` serta `error=status|validasi|akses|gagal`.

- [ ] **Step 3: Jalankan test & commit**

Run: `bunx playwright test e2e/verification-queue.spec.ts && bun run build`
Expected: PASS.

```bash
git add -A
git commit -m "feat: organizer cash payment marking UI"
```

---

### Task 3: Unggah bukti atomik (satu batch)

**Files:**
- Modify: `lib/invoice/state.ts`
- Modify: `tests/unit/invoice.test.ts`

**Interfaces:**
- Mengubah `uploadProof(invoiceId, file, options)` menjadi:
  `options: { userId: string; db?: Db; upload?: (input: { bytes: Uint8Array; filename: string; mime: string; chatId?: string }) => Promise<{ messageId: string; fileId: string; fileUniqueId?: string | null }>; runBatch?: (statements: BatchItem<"sqlite">[]) => Promise<Array<{ rowsAffected?: number }>> }`
- Default `upload` = `uploadToTelegram`; default `runBatch` = `db.batch`.
- File row dibangun di `uploadProof` memakai `ulid()`, `sha256Hex`, dan `TELEGRAM_CHAT_ID`.

- [ ] **Step 1: Tulis test yang gagal (baris `files` + batch)**

Di `tests/unit/invoice.test.ts`:
- Ganti injeksi `saveFile` menjadi `upload: async () => ({ messageId: "2", fileId: "file", fileUniqueId: "unique" })`.
- Tambah assertion: setelah `uploadProof` sukses, `SELECT * FROM files` punya 1 baris `kind = "payment_proof"` dan `invoices.proof_file_id` sama dengan id baris itu.
- Tambah test: injeksi `runBatch` yang melempar → `invoices.status` tetap `unpaid`, `proof_file_id` null, dan `files` kosong.
- Pertahankan test "Telegram gagal tidak mengubah invoice" (upload melempar).

Run: `bun test tests/unit/invoice.test.ts`
Expected: FAIL.

- [ ] **Step 2: Implementasi satu batch**

Di `lib/invoice/state.ts`: hapus pemakaian `saveFile`; setelah validasi + rate limit, panggil `upload(...)` untuk ke Telegram, hitung `sha256`, lalu jalankan satu `runBatch([insert files, update invoices])`. Update invoice menetapkan `method="transfer"`, `status="awaiting_verification"`, `proof_file_id`, `rejection_reason=null`, `version + 1`. Bila batch gagal, tidak ada perubahan yang tersisa.

- [ ] **Step 3: Jalankan test, build, e2e terkait, commit**

Run: `bun test tests/unit/invoice.test.ts && bunx playwright test e2e/registrant.spec.ts && bun run build`
Expected: PASS (route `/api/invoices/[id]/proof` tetap memakai default `upload`).

```bash
git add -A
git commit -m "fix: upload payment proof and invoice update in one batch"
```

---

### Task 4: Uji beban/ukuran ekspor & hapus action mati

**Files:**
- Modify: `lib/export/package.ts`
- Modify: `tests/unit/export.test.ts`
- Delete: `actions/export.ts`

**Interfaces:**
- Tambah seam test-only pada `BuildOptions`: `extraFiles?: Array<{ path: string; bytes: Uint8Array }>`; file ini ikut masuk ZIP dan manifest (dipakai untuk memaksa ZIP > 4 MB di test).
- `assertPackageSize(bytes: Uint8Array): void` sudah ada; tetap dipakai di `buildExportPackage`.

- [ ] **Step 1: Tulis test yang gagal untuk kapasitas & 413**

Di `tests/unit/export.test.ts`:
- `test("kapasitas 5000 baris tanding + 5000 seni tetap <= 4 MB")`: seed 5.000 entry tanding + 5.000 entry seni (loop insert via `db.insert(...).values([...])` per 500 baris), panggil `buildExportPackage`, assert `result.zip.byteLength <= 4 * 1024 * 1024` dan `counts.tanding_rows === 5000`.
- `test("paket yang dipaksa >4 MB ditolak dan versi tidak naik")`: panggil `buildExportPackage("e1","u1",{ db, extraFiles:[{ path:"atasan.xlsx", bytes:new Uint8Array(4*1024*1024+1) }] })`, harapkan `ExportTooLargeError`, dan `events.last_export_version` tetap.

Run: `bun test tests/unit/export.test.ts`
Expected: FAIL.

- [ ] **Step 2: Implementasi seam & jalankan**

Tambahkan penanganan `extraFiles` di `buildExportPackage` (push ke `filesToPackage` sebelum manifest). Pastikan `assertPackageSize` dipanggil setelah ZIP selesai.

Run: `bun test tests/unit/export.test.ts`
Expected: PASS.

- [ ] **Step 3: Hapus action ekspor yang tidak dipakai**

Hapus `actions/export.ts` (halaman ekspor memakai tautan langsung `GET /api/events/[id]/export`). Catat keputusan di ledger Task 5.

- [ ] **Step 4: Verifikasi & commit**

Run: `bun test && bun run build`
Expected: PASS.

```bash
git add -A
git commit -m "test: export capacity and size limits; drop unused export action"
```

---

### Task 5: Sinkronisasi dokumentasi, deviasi yang diterima, & verifikasi akhir

**Files:**
- Modify: `.superpowers/sdd/task-pengerjaan/progress.md`
- Modify: `docs/DEPLOY.md` (bila perlu)

**Interfaces:**
- Tidak ada perubahan kode.

- [ ] **Step 1: Catat deviasi yang diterima di ledger**

Tambahkan baris ledger untuk:
- **Retry submit** didelegasikan ke serialisasi tulis SQLite + penjaga unique/trigger; `submitRegistration` mengembalikan `RegistrationRetryError` bila `rowsAffected != 1` dan tidak loop. Ekspor tetap loop 3×.
- **Pencocokan kategori usia tidak diterapkan** karena `event_age_categories` tidak menyimpan batas usia; kategori usia adalah label yang dipilih pengguna.
- **Backup snapshot** tidak dijamin; sudah dicatat di `docs/DEPLOY.md`.
- `actions/export.ts` dihapus (diganti tautan langsung).

- [ ] **Step 2: Verifikasi penuh**

Run: `bun test`
Expected: semua unit hijau.

Run: `bun run build`
Expected: sukses.

Run: `bun run test:e2e`
Expected: semua spec hijau (termasuk `edit-registration`, `verification-queue` yang diperluas).

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "docs: record accepted deviations and final verification for portal"
```

---

## Catatan Keseluruhan Rencana

- Task 1 adalah fondasi; Task 2–3 independen dan bisa dikerjakan berurutan setelahnya. Task 4 independen. Task 5 terakhir.
- Tidak ada perubahan skema/migrasi, sehingga risiko regresi kuota/klaim tetap terjaga di Task 1 dan 3.
- Setelah seluruh task selesai, portal dapat disebut selesai untuk cakupan rencana induk; sisa pekerjaan non-kode adalah deploy Vercel (manual, `docs/DEPLOY.md`) dan pembukaan PR (butuh remote).

## Self-Review

- **Spec coverage:** Edit/pembatalan (Spec §5.7, §5.9) → Task 1; pembayaran tunai (§5.8) → Task 2; bukti satu batch (§5.8) → Task 3; ekspor batas 4 MB + kapasitas (§5.10) → Task 4; dokumentasi/deviasi → Task 5.
- **Step scan:** setiap langkah menghasilkan satu aksi terverifikasi; tidak ada "handle edge cases".
- **Type consistency:** `AthleteSelection`, `RegistrationActionState`, `updateSubmission`, `BuildExportOptions`, `uploadProof` konsisten dengan kode yang ada.
- **Review Focus:** kelima baris punya test di task masing-masing (paralel submit sudah ada di `submit.test.ts`).
- **Proporsi:** rencana memuat signature + test, bukan transkrip implementasi.
