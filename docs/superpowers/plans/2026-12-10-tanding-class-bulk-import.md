# Input Kelas Tanding Massal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Penyelenggara dapat menempel tabel kelas tanding atau mengetik banyak baris sekaligus, dan bobot kelas tampil di konfigurasi, halaman publik, serta wizard.

**Architecture:** Parser teks murni mengubah tempelan menjadi baris kelas; komponen client menampilkan pratinjau yang dapat diedit dan mengirim satu payload ke server action; lib validasi menyimpan secara massal sambil melewati duplikat. Bobot ditampilkan lewat satu helper format.

**Tech Stack:** Next.js App Router, server actions, Drizzle ORM + libSQL, Bun test, Playwright, Tailwind.

**Spec:** `docs/superpowers/specs/2026-12-10-tanding-class-bulk-import-design.md`

## Global Constraints

- Bahasa UI: Indonesia.
- Tanpa dependensi runtime baru.
- Tanpa perubahan skema atau migrasi.
- `weight_min` dan `weight_max` berpasangan atau kosong keduanya.
- Nama kelas disimpan tanpa rentang berat.
- Duplikat: `(event_id, age_category_id, jenkel, lower(name))`, case-insensitive, spasi dinormalkan.
- Maksimal 200 kelas dan 100 kategori usia per batch.
- Event beku tetap boleh menambah kelas; audit satu log per kelas.
- Gerbang: `bun test`, `bunx tsc --noEmit` (maksimal 6 error baseline), `bunx playwright test`, `bun run check:theme`.

## Review Focus

- Tempelan PDF berisi header dan kolom kanan terpotong (`A (26 – 28 Kg)`) — parser harus menghasilkan satu kelas, bukan dua.
- Baris dengan label sama tetapi rentang berbeda (`Under Kelas A` 24–26 vs `Kelas A` 26–28) tidak boleh digabung.
- Kelas yang hanya muncul sekali (mis. Putri lebih sedikit) tidak boleh otomatis dibuat untuk kedua jenkel tanpa penanda.
- Berat satu sisi atau `min ≥ max` harus ditolak sebelum insert.
- Duplikat beda kapitalisasi (`Kelas A` vs `kelas a`) harus dilewati, bukan membuat record baru.

---

### Task 1: Parser dan format bobot

**Files:**
- Create: `lib/format/weight.ts`
- Create: `lib/validation/tanding-class-import.ts`
- Create: `tests/unit/tanding-class-import.test.ts`

**Interfaces:**
- Produces:
  - `formatClassWeight(min?: number | null, max?: number | null): string | null` — `24–26 Kg`, `null` bila salah satu kosong.
  - `type ParsedTandingClass = { key: string; name: string; weightMin: number; weightMax: number; occurrences: number; problem: string | null }`
  - `parseTandingClassText(text: string): ParsedTandingClass[]`

- [ ] **Step 1: Tulis test yang gagal**

```ts
import { describe, expect, test } from "bun:test";
import { formatClassWeight } from "../../lib/format/weight";
import { parseTandingClassText } from "../../lib/validation/tanding-class-import";

const SAMPLE = `NO ATLET
NOMOR LOMBA /
TANDING
1 Putra Seni Tunggal Putri Seni Tunggal
Under Kelas A (24-26 Kg) Under Kelas A (24-26 Kg)
Kelas A (26 – 28 Kg) A (26 – 28 Kg)
Kelas B ( 28 – 30 KG ) B (28 – 30 Kg)`;

describe("parseTandingClassText", () => {
  test("menggabungkan kolom ganda dan memilih label terpanjang", () => {
    const rows = parseTandingClassText(SAMPLE);
    expect(rows.map((row) => row.name)).toEqual([
      "Under Kelas A",
      "Kelas A",
      "Kelas B",
    ]);
    expect(rows.map((row) => [row.weightMin, row.weightMax])).toEqual([
      [24, 26],
      [26, 28],
      [28, 30],
    ]);
    expect(rows.every((row) => row.occurrences === 2)).toBe(true);
  });

  test("menandai kelas yang hanya muncul sekali", () => {
    const rows = parseTandingClassText("Kelas F (70 – 75 Kg)");
    expect(rows).toHaveLength(1);
    expect(rows[0].occurrences).toBe(1);
  });

  test("menandai rentang tidak valid", () => {
    const rows = parseTandingClassText("Kelas Z (80 – 70 Kg)");
    expect(rows[0].problem).toBe("Berat minimum harus lebih kecil dari maksimum");
  });

  test("mengabaikan baris tanpa pola kelas", () => {
    expect(parseTandingClassText("Kelas A\nSeni Tunggal\nNO ATLET")).toEqual(
      [],
    );
  });
});

describe("formatClassWeight", () => {
  test("menggabungkan rentang", () => {
    expect(formatClassWeight(24, 26)).toBe("24–26 Kg");
    expect(formatClassWeight(null, 26)).toBeNull();
    expect(formatClassWeight(24, null)).toBeNull();
  });
});
```

- [ ] **Step 2: Jalankan test untuk memastikan gagal**

Run: `bun test tests/unit/tanding-class-import.test.ts`
Expected: FAIL karena modul belum ada.

- [ ] **Step 3: Implementasikan `formatClassWeight` dan `parseTandingClassText`**

`formatClassWeight` mengembalikan `null` kecuali kedua angka terisi.

Parser:
- Normalisasi `\u00a0` menjadi spasi, semua dash `[–—−]` menjadi `-`, dan rapikan spasi.
- Pola: `/((?:under\s+)?(?:kelas\s+)?[A-Z])\s*\(\s*(\d{1,3})\s*-\s*(\d{1,3})\s*kg\.?\s*\)/gi`.
- Kunci baris: huruf terakhir label (uppercase) + `:` + min + `:` + max.
- Untuk kunci sama: `occurrences` bertambah, `name` menjadi label terpanjang yang sudah dirapikan spasinya.
- `problem` diisi `"Berat minimum harus lebih kecil dari maksimum"` bila `min >= max`, selain itu `null`.
- Urutkan hasil sesuai kemunculan pertama.

- [ ] **Step 4: Jalankan test untuk memastikan lulus**

Run: `bun test tests/unit/tanding-class-import.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/format/weight.ts lib/validation/tanding-class-import.ts tests/unit/tanding-class-import.test.ts
git commit -m "feat(config): parser kelas tanding dari tempelan"
```

---

### Task 2: Penyimpanan massal kelas dan kategori usia

**Files:**
- Modify: `lib/validation/config.ts`
- Create: `tests/unit/config-bulk.test.ts`

**Interfaces:**
- Consumes: `assertConfigMutable`, `assertAgeCategory`, `auditConfigChange` yang sudah ada di `lib/validation/config.ts`.
- Produces:
  - `type BulkTandingClassInput = { name: string; jenkel: string; weightMin?: number | null; weightMax?: number | null; feeOverride?: number | null; quota?: number | null }`
  - `createTandingClassesBulk(input: { eventId: string; ageCategoryId: string; actorUserId: string; rows: BulkTandingClassInput[]; db?: Db }): Promise<{ created: number; skipped: number }>`
  - `createAgeCategoriesBulk(input: { eventId: string; actorUserId: string; names: string[]; db?: Db }): Promise<{ created: number; skipped: number }>`

- [ ] **Step 1: Tulis test yang gagal**

Ikuti pola `tests/unit/submit.test.ts` untuk `createDb(":memory:")` + `migrate(db)` dan seed user/organizer/event. Test minimal:

```ts
test("menyimpan banyak kelas dan melewati duplikat case-insensitive", async () => {
  await createTandingClass({ eventId: "e1", actorUserId: "owner",
    ageCategoryId: "ac1", jenkel: "Putra", name: "kelas a" });
  const result = await createTandingClassesBulk({
    eventId: "e1", actorUserId: "owner", ageCategoryId: "ac1",
    rows: [
      { name: "Kelas A", jenkel: "Putra", weightMin: 24, weightMax: 26 },
      { name: "Kelas B", jenkel: "Putri", weightMin: 26, weightMax: 28 },
    ],
  });
  expect(result).toEqual({ created: 1, skipped: 1 });
});

test("menolak berat satu sisi dan min >= max", async () => {
  await expect(createTandingClassesBulk({ /* rows: [{ name: "X", jenkel: "Putra", weightMin: 30 }] */ }))
    .rejects.toThrow("Berat minimum dan maksimum harus diisi berpasangan");
  await expect(createTandingClassesBulk({ /* rows: [{ name: "Y", jenkel: "Putra", weightMin: 30, weightMax: 30 }] */ }))
    .rejects.toThrow("Berat minimum harus lebih kecil dari maksimum");
});

test("event beku menulis satu audit per kelas baru", async () => {
  // freeze event lewat submission submitted, lalu bulk 2 baris,
  // expect audit_logs bertambah 2 dengan meta entity tanding_class.
});

test("kategori usia massal melewati duplikat dan melanjutkan order_index", async () => {
  const result = await createAgeCategoriesBulk({
    eventId: "e1", actorUserId: "owner",
    names: ["Dewasa", "dewasa", "Remaja", ""],
  });
  expect(result).toEqual({ created: 1, skipped: 1 });
  // kategori baru order_index = max lama + 1
});
```

- [ ] **Step 2: Jalankan test untuk memastikan gagal**

Run: `bun test tests/unit/config-bulk.test.ts`
Expected: FAIL karena fungsi belum ada.

- [ ] **Step 3: Implementasikan kedua fungsi di `lib/validation/config.ts`**

Aturan kelas:
- `rows.length === 0` atau `> 200` → `ConfigValidationError`.
- `assertAgeCategory` sekali.
- Setiap baris: nama `trim` + spasi dirapikan; jenkel harus `Putra`/`Putri`; berat berpasangan; `min > 0`, `min < max`; fee/quota bilangan bulat ≥ 0.
- Dedupe dalam payload dengan kunci `jenkel|lower(name)`.
- Ambil nama yang sudah ada untuk `event_id + age_category_id`; lewati yang bentrok case-insensitive.
- `assertConfigMutable` sekali dengan `type: "create"`, `entity: "tanding_class"`.
- Satu `insert` multi-values untuk semua baris diterima; `id: ulid()`, timestamp sama.
- Bila `frozen`, tulis audit per baris dengan `entity: "tanding_class"`, `action: "create"`, `id` baris.
- Kembalikan `{ created, skipped }`.

Aturan kategori usia:
- `names.length === 0` atau `> 100` → `ConfigValidationError`.
- Rapikan nama, buang kosong, dedupe case-insensitive terhadap payload dan semua kategori event (aktif maupun nonaktif).
- `order_index` mulai dari `max(order_index) + 1`, naik per baris.
- `assertConfigMutable` sekali; audit per baris saat beku.

- [ ] **Step 4: Jalankan test untuk memastikan lulus**

Run: `bun test tests/unit/config-bulk.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/validation/config.ts tests/unit/config-bulk.test.ts
git commit -m "feat(config): simpan kelas dan kategori usia secara massal"
```

---

### Task 3: Validasi berat pada edit kelas

**Files:**
- Modify: `lib/validation/config.ts:445-500` (`updateTandingClass`)
- Modify: `tests/unit/config-bulk.test.ts`

**Interfaces:**
- Consumes: `updateTandingClass(eventId, classId, { actorUserId, weightMin?, weightMax? })`.
- Produces: perilaku update yang menolak berat satu sisi dan `min >= max`, serta mengizinkan pengosongan keduanya dengan `null`.

- [ ] **Step 1: Tulis test yang gagal**

```ts
test("update berat menolak satu sisi dan min >= max", async () => {
  await expect(updateTandingClass("e1", "c1", { actorUserId: "owner", weightMin: 30 }))
    .rejects.toThrow("Berat minimum dan maksimum harus diisi berpasangan");
  await expect(updateTandingClass("e1", "c1", { actorUserId: "owner", weightMin: 30, weightMax: 30 }))
    .rejects.toThrow("Berat minimum harus lebih kecil dari maksimum");
});

test("update berat bisa mengosongkan keduanya", async () => {
  const row = await updateTandingClass("e1", "c1", {
    actorUserId: "owner", weightMin: null, weightMax: null,
  });
  expect(row.weight_min).toBeNull();
  expect(row.weight_max).toBeNull();
});
```

- [ ] **Step 2: Jalankan test untuk memastikan gagal**

Run: `bun test tests/unit/config-bulk.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementasikan validasi di `updateTandingClass`**

Hitung nilai akhir: `nextMin = input.weightMin !== undefined ? input.weightMin : current.weight_min`, `nextMax` serupa. Tolak bila tepat salah satu `null`, atau keduanya terisi dan `nextMin >= nextMax`. Pesan error sama dengan Task 2.

- [ ] **Step 4: Jalankan test**

Run: `bun test tests/unit/config-bulk.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/validation/config.ts tests/unit/config-bulk.test.ts
git commit -m "feat(config): validasi berat berpasangan saat edit kelas"
```

---

### Task 4: Server actions

**Files:**
- Modify: `actions/config.ts`
- Modify: `lib/registration/queries.ts` bila perlu tipe (tidak diharapkan)

**Interfaces:**
- Consumes: `createTandingClassesBulk`, `createAgeCategoriesBulk`, `BulkTandingClassInput`, `ConfigValidationError`, `ConfigFrozenError`, `ConfigDuplicateError`.
- Produces:
  - `createTandingClassesBulkAction(input: { eventId: string; ageCategoryId: string; rows: BulkTandingClassInput[] }): Promise<{ ok: true; created: number; skipped: number } | { ok: false; message: string }>`
  - `createAgeCategoriesBulkAction(formData: FormData): Promise<void>` (redirect `?saved=1` / `?error=...`)
  - `updateTandingClassAction` membaca `weight_min`/`weight_max`.

- [ ] **Step 1: Implementasikan aksi bulk kelas**

Gunakan `requireOrganizerMutation(input.eventId)`. Panggil lib, `revalidatePath(basePath(eventId))`, kembalikan hasil. Tangkap `ConfigValidationError`, `ConfigFrozenError`, `ConfigDuplicateError`, `EventConfigForbiddenError`, `EventConfigNotFoundError` menjadi `{ ok: false, message }`; error tak dikenal dilempar ulang.

- [ ] **Step 2: Implementasikan aksi bulk kategori usia**

FormData `names` dipecah per baris (`/\r?\n/`), lalu panggil `createAgeCategoriesBulk` dengan guard pola `guard(path)` yang sudah ada. Redirect `?saved=1`; error lewat `mapError`.

- [ ] **Step 3: Update aksi edit kelas**

```ts
const hasWeight = formData.has("weight_min") && formData.has("weight_max");
const weightMin = hasWeight ? optionalNumber(formData, "weight_min") : undefined;
const weightMax = hasWeight ? optionalNumber(formData, "weight_max") : undefined;
```

Teruskan ke `updateTandingClass`.

- [ ] **Step 4: Verifikasi tipe**

Run: `bunx tsc --noEmit`
Expected: tidak ada error baru selain 6 baseline.

- [ ] **Step 5: Commit**

```bash
git add actions/config.ts
git commit -m "feat(config): aksi simpan massal dan isian berat"
```

---

### Task 5: Editor tempel di halaman konfigurasi

**Files:**
- Create: `components/event/TandingClassBulkEditor.tsx`
- Modify: `app/org/event/[id]/kategori/page.tsx`

**Interfaces:**
- Consumes: `parseTandingClassText`, `formatClassWeight`, `createTandingClassesBulkAction`.
- Produces: komponen client dengan props:
  ```ts
  type Props = {
    eventId: string;
    ageCategories: { id: string; name: string }[];
    existingClasses: { ageCategoryId: string; jenkel: string; name: string }[];
    disabled?: boolean;
  };
  ```

- [ ] **Step 1: Implementasikan komponen**

Perilaku:
- State: `ageCategoryId`, `target` (`Keduanya` default), `text`, `rows`, `busy`, `message`.
- `Proses tempelan` memanggil parser, memetakan ke baris editor dengan centang jenkel sesuai target; baris yang sudah ada di `existingClasses` (case-insensitive, spasi dinormalkan) ditandai `duplicate`.
- Tabel input: nama, berat min, berat max, fee, kuota, centang Putra/Putri, tombol hapus.
- `Tambah baris` menambah baris kosong sesuai target.
- Tombol simpan menampilkan `Simpan N kelas`; N = baris valid unik yang belum duplikat, sudah dikali jenkel tercentang.
- Validasi klien: nama wajib, berat berpasangan, min < max, minimal satu jenkel.
- Sukses: tampilkan `X kelas ditambahkan, Y dilewati.`, kosongkan tabel, `router.refresh()`.
- Gagal: tampilkan pesan dari aksi.
- `disabled` membuat semua kontrol nonaktif (sesi dukungan).

Gunakan `Alert` dari `components/ui` untuk pesan, kelas input yang sama dengan halaman konfigurasi.

- [ ] **Step 2: Pasang di halaman konfigurasi**

Di bagian **Kelas tanding**, sebelum daftar kelas, render editor dengan `ageCategories` aktif dan `existingClasses` dari `tandingClasses`. Jangan hapus form tambah satu kelas yang lama.

Tambahkan juga form kategori usia massal di bagian **Kategori usia**:

```tsx
<form action={createAgeCategoriesBulkAction} className="...">
  <input name="event_id" type="hidden" value={id} />
  <textarea name="names" aria-label="Nama kategori baru per baris" ... />
  <Button size="sm" type="submit">Tambah banyak kategori</Button>
</form>
```

Sembunyikan saat `readOnly`.

- [ ] **Step 3: Jalankan typecheck dan unit test**

Run: `bunx tsc --noEmit && bun test`
Expected: 6 error baseline, semua unit test lulus.

- [ ] **Step 4: Commit**

```bash
git add components/event/TandingClassBulkEditor.tsx "app/org/event/[id]/kategori/page.tsx"
git commit -m "feat(config): editor tempel dan simpan kelas massal"
```

---

### Task 6: Tampilkan bobot di konfigurasi, publik, dan wizard

**Files:**
- Modify: `app/org/event/[id]/kategori/page.tsx` (ringkasan kelas)
- Modify: `lib/public-events.ts` (`QuotaRow` + query)
- Modify: `app/(public)/event/[slug]/page.tsx` (tabel kuota)
- Modify: `app/(public)/event/[slug]/daftar/page.tsx` (mapping wizard)
- Modify: `components/registration/Wizard.tsx` (`WizardClass`, label pilihan)
- Modify: `tests/unit/tanding-class-import.test.ts` bila perlu

**Interfaces:**
- Consumes: `formatClassWeight`.
- Produces:
  - `WizardClass` bertambah `weightMin: number | null; weightMax: number | null`.
  - `QuotaRow` bertambah `weightMin: number | null; weightMax: number | null`.
  - Helper lokal `classLabel(sportClass)` → `"{ageCategory} · {name}"` + ` · {formatClassWeight(...)}` bila ada.

- [ ] **Step 1: Tampilkan di wizard**

Tambahkan field ke `WizardClass` dan mapping di `daftar/page.tsx` (`row.weight_min`, `row.weight_max`). Ganti label opsi dan ringkasan tinjauan agar memakai helper yang menyertakan bobot. Pertahankan teks "sisa N" pada opsi.

- [ ] **Step 2: Tampilkan di halaman publik**

Tambahkan `weightMin`/`weightMax` ke select `getPublicQuota` dan `QuotaRow`; tampilkan bobot di samping nama kelas pada `QuotaTable`.

- [ ] **Step 3: Tampilkan di ringkasan konfigurasi**

Pada daftar kelas tanding di halaman konfigurasi, tambahkan bobot setelah nama, misalnya `Kelas A · 24–26 Kg`.

- [ ] **Step 4: Verifikasi**

Run: `bunx tsc --noEmit && bun test`
Expected: bersih selain baseline.

- [ ] **Step 5: Commit**

```bash
git add "app/org/event/[id]/kategori/page.tsx" lib/public-events.ts "app/(public)/event/[slug]/page.tsx" "app/(public)/event/[slug]/daftar/page.tsx" components/registration/Wizard.tsx
git commit -m "feat(event): tampilkan bobot kelas di konfigurasi dan pendaftaran"
```

---

### Task 7: E2E dan gerbang penuh

**Files:**
- Create: `e2e/event-config-bulk.spec.ts`

**Interfaces:**
- Consumes: editor dan tampilan dari Task 5–6.

- [ ] **Step 1: Tulis E2E**

Seed langsung ke `e2e.db` seperti `e2e/single-entry.spec.ts`: user organizer + `organizer_members` role owner, event `published` dengan jendela pendaftaran terbuka, satu kategori usia `Dewasa`, satu atlet. Login organizer, buka `/org/event/{id}/kategori`, lalu:

1. Pilih kategori usia dan target `Putra & Putri`.
2. Tempel contoh:
   ```
   Under Kelas A (24-26 Kg) Under Kelas A (24-26 Kg)
   Kelas A (26 – 28 Kg) A (26 – 28 Kg)
   Kelas B (28 – 30 Kg) B (28 – 30 Kg)
   ```
3. Klik `Proses tempelan`; pastikan tabel pratinjau berisi 3 baris.
4. Klik tombol `Simpan 6 kelas`; pastikan pesan sukses muncul.
5. Pastikan daftar menampilkan `Under Kelas A` dan `24–26 Kg`.
6. Buka `/event/{slug}` dan pastikan tabel kuota menampilkan `24–26 Kg`.
7. Login atlet, buka `/event/{slug}/daftar`, pilih atlet, dan pastikan opsi kelas memuat `· 24–26 Kg`.

- [ ] **Step 2: Jalankan E2E baru**

Run: `bunx playwright test e2e/event-config-bulk.spec.ts`
Expected: PASS.

- [ ] **Step 3: Jalankan semua gerbang**

```bash
bun test
bunx tsc --noEmit
bunx playwright test
bun run check:theme
```

Expected: unit lulus, tsc hanya 6 error baseline, Playwright lulus (retry 1 boleh untuk flaky dev server), tema bersih.

- [ ] **Step 4: Commit**

```bash
git add e2e/event-config-bulk.spec.ts
git commit -m "test(e2e): tempel dan simpan kelas tanding massal"
```
