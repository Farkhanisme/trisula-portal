# Poster Event (Satu Poster per Event) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Setiap event bisa mengunggah satu poster yang tampil di halaman publik (daftar & detail) dan dipakai sebagai `og:image`.

**Architecture:** Poster dimodelkan seperti logo: kolom `events.poster_file_id`, jenis file `event_poster`, byte disimpan di Telegram lewat `saveFile()`, dan akses publik memakai cabang `getAuthorizedFile` yang sama. Unggahan lewat route `app/org/event/[id]/poster/route.ts`, dikelola dari halaman detail event organisasi, lalu dibaca `lib/public-events.ts` untuk dirender di halaman publik.

**Tech Stack:** Next.js 15 (App Router), React 19, Drizzle ORM + Turso/libSQL, Bun, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-event-poster-design.md`

## Global Constraints

- Tanpa dependency runtime baru.
- Nama kolom: `poster_file_id` (teks, nullable). Nilai `FileKind`: `"event_poster"`.
- Field form unggah: `poster`. Kode sukses: `?poster=1`. Kode error: `poster_file`, `poster_ukuran`, `poster_mime`.
- Batas ukuran `4 * 1024 * 1024` byte. Mime yang diterima: `image/jpeg`, `image/png`, `image/webp`.
- Akses publik poster mengikuti status event `published`, `registration_closed`, `finished` **dan** organizer `approved`. Event `draft`/`archived` ditolak.
- Poster **opsional**: jangan ubah validasi `publishEvent`.
- Pesan UI persis: `"Poster event berhasil diperbarui."`, `"Pilih file poster terlebih dahulu."`, `"Poster maksimal 4 MB."`, `"Poster harus berupa JPEG, PNG, atau WebP."`.
- Harus lulus: `bun test`, `bunx tsc --noEmit`, `bunx playwright test`.
- Jangan menjalankan `bun run db:migrate` tanpa sadar: `.env.local` menunjuk Turso remote. Migrasi untuk DB itu dilakukan sengaja saat deploy.

## Review Focus

1. **Poster event draft bisa diakses publik** — harus 404. Diuji di `tests/unit/telegram.test.ts` (Task 1, `f8`).
2. **File >4 MB diterima** — harus ditolak `?error=poster_ukuran`. Diuji `e2e/poster.spec.ts` (Task 2).
3. **File non-gambar (PDF) diterima** — harus ditolak `?error=poster_mime`. Diuji `e2e/poster.spec.ts` (Task 2).
4. **Poster tidak muncul di halaman publik** — kartu daftar & detail harus menampilkan `img[alt="Poster event"]` bila ada. Diuji `e2e/public-poster.spec.ts` (Task 3).
5. **Alur logo rusak karena perubahan bersama** — `getAuthorizedFile` dan `/api/files/[id]` dipakai logo juga. Dijaga dengan menjalankan ulang `tests/unit/telegram.test.ts` dan `e2e/logo.spec.ts` (Task 1 & 2, verifikasi).

---

## File Structure

Baru:
- `lib/db/migrations/0004_event_poster.sql` — tambah kolom `poster_file_id`.
- `app/org/event/[id]/poster/route.ts` — route unggah poster.
- `components/event/PosterUpload.tsx` — komponen unggah/preview poster.
- `e2e/poster.spec.ts` — unggah poster (sukses, ukuran, mime, tanpa file).
- `e2e/public-poster.spec.ts` — tampilan poster di halaman publik.

Dimodifikasi:
- `lib/db/schema.ts` — kolom `events.poster_file_id`.
- `lib/db/migrate.ts` — impor & jalankan `0004`.
- `lib/db/migrations/meta/_journal.json` + snapshot — hasil `db:generate`.
- `e2e/global-setup.ts` — daftar migrasi e2e.
- `lib/files.ts` — `FileKind` + cabang akses.
- `app/api/files/[id]/route.ts` — cache publik untuk `event_poster`.
- `lib/validation/event.ts` — konstanta poster.
- `app/org/event/[id]/page.tsx` — render `PosterUpload` + pesan.
- `lib/public-events.ts` — `posterFileId` di tipe & query.
- `app/(public)/event/[slug]/page.tsx` — poster hero + `og:image`.
- `app/(public)/event/page.tsx` — thumbnail poster di kartu.
- `app/layout.tsx` — `metadataBase` untuk URL `og:image` absolut.
- `tests/unit/telegram.test.ts` — seed & tes akses poster.

---

### Task 1: Data model, jenis file, dan akses publik

**Files:**
- Modify: `lib/db/schema.ts:132` (tabel `events`)
- Create: `lib/db/migrations/0004_event_poster.sql` (via `db:generate`)
- Modify: `lib/db/migrations/meta/_journal.json`, `lib/db/migrations/meta/0004_snapshot.json` (via `db:generate`)
- Modify: `lib/db/migrate.ts:1-14`
- Modify: `e2e/global-setup.ts:10-14`
- Modify: `lib/files.ts:14-18` (`FileKind`) dan `lib/files.ts:204` (cabang `event_logo`)
- Modify: `app/api/files/[id]/route.ts:44-46`
- Test: `tests/unit/telegram.test.ts` (`seedFiles` + `describe("otorisasi file")`)

**Interfaces:**
- Consumes: `getAuthorizedFile(fileId, user, db)` yang sudah ada.
- Produces: kolom `events.poster_file_id` (nullable `text`); `FileKind` mencakup `"event_poster"`; `getAuthorizedFile` mengizinkan `event_poster` publik dengan aturan status yang sama seperti `event_logo`.

- [ ] **Step 1: Tambahkan seed & tes akses poster ke `tests/unit/telegram.test.ts`**

Di akhir `seedFiles`, setelah file `f6`, tambahkan dua baris ke array `files`:

```ts
{ ...base, id: "f7", kind: "event_poster", event_id: "e1", organizer_id: "o1" },
{ ...base, id: "f8", kind: "event_poster", event_id: "e2", organizer_id: "o1" },
```

Di dalam `describe("otorisasi file")`, di bawah tes logo event, tambahkan:

```ts
test("poster event publik bisa diakses tanpa login", async () => {
  const file = await getAuthorizedFile("f7", null, db);
  expect(file.id).toBe("f7");
});

test("poster event draft ditolak untuk publik", async () => {
  await expect(getAuthorizedFile("f8", null, db)).rejects.toThrow(
    FileAccessDeniedError,
  );
});
```

- [ ] **Step 2: Jalankan tes untuk memastikan gagal**

Run: `bun test tests/unit/telegram.test.ts`
Expected: FAIL — `getAuthorizedFile("f7", ...)` melempar `FileAccessDeniedError` karena `event_poster` belum ditangani.

- [ ] **Step 3: Tambahkan kolom skema**

Di `lib/db/schema.ts`, pada objek `events`, tepat setelah `logo_file_id: text("logo_file_id"),` tambahkan:

```ts
poster_file_id: text("poster_file_id"),
```

- [ ] **Step 4: Tambahkan jenis file & cabang akses**

Di `lib/files.ts`:

```ts
export type FileKind =
  | "payment_proof"
  | "event_logo"
  | "event_poster"
  | "organizer_logo"
  | "recommendation_letter";
```

Ubah kondisi cabang logo di `getAuthorizedFile` menjadi:

```ts
if (file.kind === "event_logo" || file.kind === "event_poster") {
```

(Badan cabang tidak berubah; hanya kondisi yang diperluas. Perbarui komentar di atas fungsi bila perlu.)

- [ ] **Step 5: Izinkan cache publik di `/api/files/[id]`**

Di `app/api/files/[id]/route.ts`, ganti `isPublicLogo` menjadi:

```ts
const isPublicImage =
  file.kind === "event_logo" ||
  file.kind === "event_poster" ||
  file.kind === "organizer_logo";
```

Gunakan `isPublicImage` pada `Cache-Control`.

- [ ] **Step 6: Buat migrasi**

Run: `bun run db:generate`
Expected: file baru `lib/db/migrations/0004_event_poster.sql` berisi `ALTER TABLE \`events\` ADD \`poster_file_id\` text;`, serta `meta/_journal.json` dan snapshot ikut diperbarui.

Jika `db:generate` gagal karena snapshot lama tidak lengkap, buat `lib/db/migrations/0004_event_poster.sql` manual dengan isi `ALTER TABLE \`events\` ADD \`poster_file_id\` text;` dan tambahkan entri journal `{ "idx": 4, "version": "6", "when": <epoch-ms>, "tag": "0004_event_poster", "breakpoints": true }`. Catat kondisi ini di commit.

- [ ] **Step 7: Daftarkan migrasi di runner test & e2e**

Di `lib/db/migrate.ts` tambahkan impor dan eksekusi:

```ts
import eventPosterSql from "./migrations/0004_event_poster.sql" with { type: "text" };
// ...
await db.$client.executeMultiple(eventPosterSql);
```

Di `e2e/global-setup.ts`, tambahkan `"0004_event_poster.sql"` ke array `migrationFiles`.

- [ ] **Step 8: Jalankan tes untuk memastikan lulus**

Run: `bun test tests/unit/telegram.test.ts tests/unit/migrations.test.ts tests/unit/events.test.ts`
Expected: PASS semua.

Run: `bunx tsc --noEmit`
Expected: tidak ada error tipe.

- [ ] **Step 9: Commit**

```bash
git add lib/db/schema.ts lib/db/migrations lib/db/migrate.ts e2e/global-setup.ts lib/files.ts "app/api/files/[id]/route.ts" tests/unit/telegram.test.ts
git commit -m "feat(event): add event_poster file kind and public access"
```

---

### Task 2: Alur unggah poster untuk penyelenggara

**Files:**
- Modify: `lib/validation/event.ts:14-19`
- Create: `app/org/event/[id]/poster/route.ts`
- Create: `components/event/PosterUpload.tsx`
- Modify: `app/org/event/[id]/page.tsx:42-63` (pesan) dan `:162-166` (render)
- Test: `e2e/poster.spec.ts`

**Interfaces:**
- Consumes: `events.poster_file_id`, `FileKind "event_poster"`, `saveFile` (Task 1); `requireOrganizerMutation(eventId, path)`.
- Produces: `POST /org/event/[id]/poster` menerima `multipart/form-data` dengan field `poster`, sukses redirect `?poster=1`. Komponen `PosterUpload({ eventId: string; posterFileId: string | null; disabled?: boolean })`.

- [ ] **Step 1: Tulis tes e2e poster**

Buat `e2e/poster.spec.ts` dengan mengkloning `e2e/logo.spec.ts`, lalu terapkan perubahan persis berikut:

- Konstanta: `PASSWORD = "poster12345"`, `OWNER = { id: "poster-owner", username: "poster.owner" }`, `ORGANIZER = { id: "poster-org" }`, `EVENT = { id: "poster-event", slug: "event-poster" }`. Seed event: nama `'Event Poster'`, `'draft'`, `fee_per_entry` 150000.
- Ganti nama fungsi seed menjadi `seedPoster` dan `beforeAll`.
- `upload()` menargetkan `input[name="poster"]` dan tombol `"Unggah poster"`.
- Tes sukses PNG: URL `/poster=1$`, teks `"Poster event berhasil diperbarui."`, `img[alt="Poster event"]` terlihat; query DB `SELECT kind FROM files WHERE event_id = ?` → `"event_poster"`, dan `SELECT poster_file_id FROM events WHERE id = ?` terisi.
- Tes WEBP: URL `/poster=1$`.
- Tes PDF: URL `/error=poster_mime$` dan teks `"Poster harus berupa JPEG, PNG, atau WebP."`.

Tambahkan satu tes baru untuk batas ukuran:

```ts
test("unggah poster lebih dari 4 MB ditolak", async ({ page }) => {
  await login(page);
  await page.goto(`/org/event/${EVENT.id}`);
  await upload(page, {
    name: "poster.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(4 * 1024 * 1024 + 1),
  });
  await expect(page).toHaveURL(/error=poster_ukuran$/, { timeout: 20_000 });
  await expect(page.getByText("Poster maksimal 4 MB.")).toBeVisible();
});
```

- [ ] **Step 2: Jalankan tes untuk memastikan gagal**

Run: `bunx playwright test e2e/poster.spec.ts`
Expected: FAIL — route `/org/event/[id]/poster` belum ada (404) sehingga tidak redirect `?poster=1`.

- [ ] **Step 3: Tambahkan konstanta ukuran & mime**

Di `lib/validation/event.ts`, setelah konstanta logo:

```ts
export const EVENT_POSTER_MAX_BYTES = 4 * 1024 * 1024;
export const EVENT_POSTER_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
```

- [ ] **Step 4: Buat route unggah poster**

Buat `app/org/event/[id]/poster/route.ts` dengan mengkloning `app/org/event/[id]/logo/route.ts`, lalu ubah:

- Impor konstanta poster: `EVENT_POSTER_MAX_BYTES`, `EVENT_POSTER_MIME_TYPES`.
- `const file = formData.get("poster");`
- Kode gagal: `poster_file`, `poster_ukuran`, `poster_mime`.
- `kind: "event_poster"`.
- Update kolom: `.set({ poster_file_id: row.id, updated_at: new Date().toISOString() })`.
- Sebelum update, ambil slug event untuk revalidasi publik:
  ```ts
  const [event] = await db
    .select({ slug: events.slug })
    .from(events)
    .where(eq(events.id, id))
    .limit(1);
  ```
- Setelah update: `revalidatePath(\`/org/event/${id}\`)`, `revalidatePath("/event")`, dan bila `event?.slug` ada `revalidatePath(\`/event/${event.slug}\`)`.
- Redirect akhir: `redirect(\`/org/event/${id}?poster=1\`)`.

- [ ] **Step 5: Buat komponen `PosterUpload`**

Buat `components/event/PosterUpload.tsx` (kloning `components/event/LogoUpload.tsx`) dengan:

- Props: `{ eventId: string; posterFileId: string | null; disabled?: boolean }`.
- Judul: `Poster event`.
- Preview jika ada: `<img alt="Poster event" className="aspect-[3/4] w-40 rounded-xl border border-border object-cover" src={\`/api/files/${posterFileId}\`} />`; jika tidak, placeholder `Belum ada`.
- Form: `action={\`/org/event/${eventId}/poster\`}`, `encType="multipart/form-data"`, `method="post"`.
- Input: `name="poster"`, `accept="image/jpeg,image/png,image/webp"`, `required`, `type="file"`.
- Tombol: `Unggah poster`.
- Teks bantuan: `Maksimal 4 MB, format JPEG, PNG, atau WebP. Poster tampil besar di halaman publik event.`

- [ ] **Step 6: Pasang di halaman detail event organisasi**

Di `app/org/event/[id]/page.tsx`:

- Impor `PosterUpload`.
- Tambahkan ke `MESSAGES`:
  ```ts
  poster: { tone: "ok", text: "Poster event berhasil diperbarui." },
  poster_file: { tone: "error", text: "Pilih file poster terlebih dahulu." },
  poster_ukuran: { tone: "error", text: "Poster maksimal 4 MB." },
  poster_mime: { tone: "error", text: "Poster harus berupa JPEG, PNG, atau WebP." },
  ```
- Tambahkan `"poster"` ke array pencarian `messageKey`.
- Render tepat setelah `<LogoUpload ... />`:
  ```tsx
  <PosterUpload
    disabled={context.isSupport || event.status === "archived"}
    eventId={event.id}
    posterFileId={event.poster_file_id}
  />
  ```

- [ ] **Step 7: Jalankan tes untuk memastikan lulus**

Run: `bunx playwright test e2e/poster.spec.ts e2e/logo.spec.ts`
Expected: PASS semua.

Run: `bunx tsc --noEmit`
Expected: tidak ada error tipe.

- [ ] **Step 8: Commit**

```bash
git add lib/validation/event.ts "app/org/event/[id]/poster/route.ts" components/event/PosterUpload.tsx "app/org/event/[id]/page.tsx" e2e/poster.spec.ts
git commit -m "feat(event): add poster upload for organizers"
```

---

### Task 3: Tampilkan poster di halaman publik

**Files:**
- Modify: `lib/public-events.ts:13-31` (tipe) dan `:48-76`, `:87-105` (query)
- Modify: `app/(public)/event/[slug]/page.tsx:26-39` (metadata) dan `:141-170` (hero)
- Modify: `app/(public)/event/page.tsx:39-71` (kartu)
- Modify: `app/layout.tsx:14-18` (`metadataBase`)
- Test: `e2e/public-poster.spec.ts`

**Interfaces:**
- Consumes: `events.poster_file_id` (Task 1), `/api/files/[id]` publik (Task 1).
- Produces: `PublicEventRow.posterFileId: string | null`; `listPublicEvents` & `getPublicEventBySlug` mengisi field tersebut.

- [ ] **Step 1: Tulis tes e2e tampilan publik**

Buat `e2e/public-poster.spec.ts`:

```ts
import { createClient } from "@libsql/client";
import { expect, test } from "@playwright/test";
import path from "node:path";

const NOW = "2026-12-06T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;
const EVENT = { id: "poster-pub", slug: "poster-publik", name: "Event Poster Publik" };

async function seed() {
  const client = createClient({ url: dbFile });
  await client.execute("DELETE FROM files WHERE id = 'poster-pub-file'");
  await client.execute("DELETE FROM events WHERE id = ?", [EVENT.id]);
  await client.execute("DELETE FROM organizers WHERE id = 'poster-pub-org'");
  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES ('poster-pub-org', 'Organizer Poster', 'organizer-poster-pub', 'approved', ?, ?)`,
    args: [NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO events
      (id, organizer_id, slug, name, status, fee_per_entry, poster_file_id, created_at, updated_at)
      VALUES (?, 'poster-pub-org', ?, ?, 'published', 150000, 'poster-pub-file', ?, ?)`,
    args: [EVENT.id, EVENT.slug, EVENT.name, NOW, NOW],
  });
  await client.execute({
    sql: `INSERT INTO files
      (id, organizer_id, event_id, kind, telegram_chat_id, telegram_message_id,
       telegram_file_id, telegram_file_unique_id, mime, size_bytes, sha256, created_at)
      VALUES ('poster-pub-file', 'poster-pub-org', ?, 'event_poster', '-1001', '77',
       'mock-file', 'mock-unique', 'image/png', 10, 'sha', ?)`,
    args: [EVENT.id, NOW],
  });
  await client.close();
}

test.beforeAll(seed);

test("poster tampil di kartu daftar event publik", async ({ page }) => {
  await page.goto("/event");
  const card = page.locator(`a[href="/event/${EVENT.slug}"]`);
  await expect(card.locator('img[alt="Poster event"]')).toBeVisible();
});

test("poster tampil di halaman detail event", async ({ page }) => {
  await page.goto(`/event/${EVENT.slug}`);
  await expect(page.locator('img[alt="Poster event"]')).toBeVisible();
});
```

- [ ] **Step 2: Jalankan tes untuk memastikan gagal**

Run: `bunx playwright test e2e/public-poster.spec.ts`
Expected: FAIL — poster tidak dirender (belum ada `posterFileId` / `img`).

- [ ] **Step 3: Tambahkan `posterFileId` ke data publik**

Di `lib/public-events.ts`:

- Tambah `posterFileId: string | null;` ke `PublicEventRow` (setelah `logoFileId`).
- Di `listPublicEvents`, tambahkan `posterFileId: events.poster_file_id,` pada objek `select` (setelah `logoFileId`).
- Di `getPublicEventBySlug`, lakukan hal yang sama.

- [ ] **Step 4: Render poster di halaman detail + `og:image`**

Di `app/(public)/event/[slug]/page.tsx`:

- Di `generateMetadata` → `openGraph`, tambahkan:
  ```ts
  images: event.posterFileId
    ? [{ url: `/api/files/${event.posterFileId}` }]
    : undefined,
  ```
- Di JSX, tepat setelah blok informasi event (`</div>` yang menutup blok judul/tanggal) dan sebelum `<section>` "Tentang event"/deskripsi, tambahkan:
  ```tsx
  {event.posterFileId ? (
    <img
      alt="Poster event"
      className="w-full rounded-2xl border border-border object-cover"
      src={`/api/files/${event.posterFileId}`}
    />
  ) : null}
  ```

- [ ] **Step 5: Render thumbnail di kartu daftar**

Di `app/(public)/event/page.tsx`, di dalam `<Link>` kartu, sebelum `<div>` judul organizer, tambahkan:

```tsx
{event.posterFileId ? (
  <img
    alt="Poster event"
    className="aspect-[3/4] w-full rounded-xl border border-border object-cover"
    src={`/api/files/${event.posterFileId}`}
  />
) : null}
```

- [ ] **Step 6: Tambahkan `metadataBase` untuk `og:image` absolut**

Di `app/layout.tsx`, ubah `export const metadata` menjadi:

```ts
export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  ),
  title: "Portal Pendaftaran Trisula Navatara",
  description:
    "Portal pendaftaran multi-penyelenggara untuk kejuaraan Trisula Navatara.",
};
```

- [ ] **Step 7: Jalankan tes untuk memastikan lulus**

Run: `bunx playwright test e2e/public-poster.spec.ts e2e/public.spec.ts`
Expected: PASS semua.

Run: `bunx tsc --noEmit`
Expected: tidak ada error tipe.

- [ ] **Step 8: Commit**

```bash
git add lib/public-events.ts "app/(public)/event/page.tsx" "app/(public)/event/[slug]/page.tsx" app/layout.tsx e2e/public-poster.spec.ts
git commit -m "feat(event): show poster on public event pages"
```

---

### Task 4: Verifikasi menyeluruh

**Files:** (tidak ada perubahan kode; hanya verifikasi)

- [ ] **Step 1: Jalankan seluruh unit test**

Run: `bun test`
Expected: PASS semua.

- [ ] **Step 2: Jalankan seluruh e2e test**

Run: `bunx playwright test`
Expected: PASS semua.

- [ ] **Step 3: Cek tipe**

Run: `bunx tsc --noEmit`
Expected: tidak ada error.

- [ ] **Step 4: Catat hasil**

Tulis ringkas hasil perintah di atas pada deskripsi PR/commit terakhir. Jangan klaim selesai tanpa output yang terlihat.
```