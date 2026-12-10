# Cakupan Pendaftaran Event Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Penyelenggara dapat memilih apakah atlet boleh bebas lintas kategori atau hanya satu entri total per event, dengan penegakan server yang berlaku lintas pengajuan dan lintas akun.

**Architecture:** Satu kolom baru `events.registration_scope` (`open` | `single_entry`, default `open`) menjadi sumber kebenaran. Validasi dibagi dua: fungsi murni `evaluateSelection` memeriksa konflik di dalam satu proposal, sedangkan `assertClaimsAvailable` memeriksa klaim NIK aktif lintas pengajuan. Wizard menyesuaikan diri dengan menampilkan pemilih kategori gabungan pada mode `single_entry`.

**Tech Stack:** Next.js App Router, React server/client components, Drizzle ORM + SQLite/Turso, Bun test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-10-single-entry-registration-design.md`

## Global Constraints

- Default `registration_scope` = `open`; event lama berperilaku persis seperti sekarang.
- Perubahan skema hanya satu `ALTER TABLE events ADD COLUMN registration_scope text NOT NULL DEFAULT 'open'`.
- Tanpa dependency runtime baru.
- Mode `single_entry`: total entri per atlet per event ≤ 1, dihitung dari entri tanding dan seni; keanggotaan tim seni dihitung sebagai entri anggota.
- Aturan lintas pengajuan memakai NIK dan hanya menghitung pengajuan berstatus `submitted`, `verified`, `completed`. `draft`, `cancelled`, `rejected` tidak mengunci.
- Cakupan bisa diubah sampai pengajuan pertama berstatus `submitted`; setelah itu server menolak dengan pesan `Cakupan pendaftaran tidak bisa diubah setelah pengajuan pertama`.
- Kode error baru: `SATU_ENTRI_SAJA` dengan pesan `Atlet hanya boleh terdaftar di satu kategori pada event ini`.
- Label UI: `Bebas lintas kategori` dan `Hanya satu entri per atlet`.
- Semua copy UI berbahasa Indonesia.
- Gerbang wajib hijau: `bun test`, `bunx tsc --noEmit` (maksimal 6 error baseline yang sudah ada), `bunx playwright test`, `bun run check:theme`.
- Migrasi produksi dijalankan dengan env diekspor: `set -a; . ./.env.local; set +a; bun run db:migrate`. Jangan menjalankannya sebagai bagian build.

## Review Focus

- Event lama tanpa nilai eksplisit harus terbaca `open` dan tidak mengubah alur pendaftaran.
- NIK yang sudah punya entri aktif di pengajuan lain harus ditolak walau memakai akun berbeda.
- Anggota tim seni murni (tanpa entri sendiri) harus bisa disubmit, tetapi atlet tanpa entri dan bukan anggota tim mana pun harus tetap ditolak.
- Draft lama dengan lebih dari satu entri saat cakupan diubah ke `single_entry`: wizard mempertahankan entri pertama dan memberi peringatan; server tetap menolak sampai data dirapikan.
- Nilai `registration_scope` tak dikenal (mis. hasil edit manual DB) harus jatuh ke `open`, bukan membuat halaman error.

---

### Task 1: Kosakata Cakupan + Migrasi `0005`

**Files:**
- Create: `lib/registration/scope.ts`
- Create: `tests/unit/registration-scope.test.ts`
- Create: `lib/db/migrations/0005_*.sql` (nama dihasilkan `bun run db:generate`)
- Modify: `lib/db/schema.ts` (tabel `events`, setelah `seni_mode`)
- Modify: `lib/db/migrate.ts`
- Modify: `e2e/global-setup.ts`

**Interfaces:**
- Produces: `type RegistrationScope = "open" | "single_entry"`, `parseRegistrationScope(value: unknown): RegistrationScope | null`, `registrationScopeLabel(value: unknown): string`.
- Produces: kolom `events.registration_scope` bertipe `text` not-null default `'open'`.

- [ ] **Step 1: Write the failing test**

Buat `tests/unit/registration-scope.test.ts`:

```ts
import { describe, expect, test } from "bun:test";
import {
  parseRegistrationScope,
  registrationScopeLabel,
} from "../../lib/registration/scope";

describe("registration scope", () => {
  test("menerima open dan single_entry", () => {
    expect(parseRegistrationScope("open")).toBe("open");
    expect(parseRegistrationScope("single_entry")).toBe("single_entry");
  });

  test("menolak nilai lain", () => {
    expect(parseRegistrationScope("bebas")).toBeNull();
    expect(parseRegistrationScope(null)).toBeNull();
    expect(parseRegistrationScope(1)).toBeNull();
  });

  test("label Indonesia dengan fallback open", () => {
    expect(registrationScopeLabel("open")).toBe("Bebas lintas kategori");
    expect(registrationScopeLabel("single_entry")).toBe("Hanya satu entri per atlet");
    expect(registrationScopeLabel("rusak")).toBe("Bebas lintas kategori");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/unit/registration-scope.test.ts`
Expected: FAIL karena modul `lib/registration/scope.ts` belum ada.

- [ ] **Step 3: Implement `lib/registration/scope.ts`**

```ts
export type RegistrationScope = "open" | "single_entry";

export function parseRegistrationScope(value: unknown): RegistrationScope | null {
  return value === "open" || value === "single_entry" ? value : null;
}

export function registrationScopeLabel(value: unknown): string {
  return (parseRegistrationScope(value) ?? "open") === "single_entry"
    ? "Hanya satu entri per atlet"
    : "Bebas lintas kategori";
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/unit/registration-scope.test.ts`
Expected: PASS.

- [ ] **Step 5: Tambahkan kolom ke schema**

Di `lib/db/schema.ts`, pada definisi `events`, tambahkan tepat setelah `seni_mode`:

```ts
registration_scope: text("registration_scope").notNull().default("open"),
```

- [ ] **Step 6: Generate migrasi**

Run: `bun run db:generate`
Expected: terbentuk `lib/db/migrations/0005_*.sql`, snapshot baru, dan entri baru di `meta/_journal.json`.

Periksa isi SQL: harus memuat `ALTER TABLE \`events\` ADD \`registration_scope\` text DEFAULT 'open' NOT NULL;` (atau ekuivalen). Jangan menulis snapshot manual.

- [ ] **Step 7: Daftarkan migrasi untuk test & e2e**

Di `lib/db/migrate.ts` tambahkan import (ganti nama file sesuai hasil generate) dan panggilan `executeMultiple` setelah migrasi poster:

```ts
import registrationScopeSql from "./migrations/0005_registration_scope.sql" with { type: "text" };
```

```ts
await db.$client.executeMultiple(registrationScopeSql);
```

Di `e2e/global-setup.ts`, tambahkan nama file yang sama ke array `migrationFiles`.

- [ ] **Step 8: Verifikasi migrasi dan scope**

Run: `bun test tests/unit/registration-scope.test.ts tests/unit/migrations.test.ts`
Expected: PASS (file SQL dan journal konsisten).

- [ ] **Step 9: Commit**

```bash
git add lib/registration/scope.ts tests/unit/registration-scope.test.ts lib/db/schema.ts lib/db/migrations lib/db/migrate.ts e2e/global-setup.ts
git commit -m "feat(db): tambah kolom registration_scope pada event"
```

---

### Task 2: Simpan Cakupan Saat Membuat Event

**Files:**
- Modify: `lib/validation/event.ts` (`CreateEventInput`, `createEvent`)
- Modify: `actions/events.ts` (`createEventAction`)
- Modify: `app/org/event/baru/page.tsx`
- Test: `tests/unit/events.test.ts`

**Interfaces:**
- Consumes: `RegistrationScope`, `parseRegistrationScope` dari Task 1.
- Produces: `CreateEventInput.registrationScope?: RegistrationScope`; baris event menyimpan nilai tersebut; default `open`.

- [ ] **Step 1: Write the failing test**

Tambahkan di `tests/unit/events.test.ts` dalam `describe("event", ...)`:

```ts
test("createEvent menyimpan cakupan pendaftaran", async () => {
  const created = await create({ registrationScope: "single_entry" });
  const row = await event(created.eventId);
  expect(row.registration_scope).toBe("single_entry");
});

test("createEvent default cakupan open", async () => {
  const created = await create();
  const row = await event(created.eventId);
  expect(row.registration_scope).toBe("open");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/unit/events.test.ts`
Expected: FAIL — `registrationScope` belum ada di tipe input / nilai tersimpan masih default tetapi tipe error.

- [ ] **Step 3: Implement service**

Di `lib/validation/event.ts`:
- impor `parseRegistrationScope` dan `type RegistrationScope` dari `../registration/scope`;
- tambahkan `registrationScope?: RegistrationScope;` pada `CreateEventInput`;
- di values `insert(events)`, tambahkan:

```ts
registration_scope:
  parseRegistrationScope(input.registrationScope) ?? "open",
```

- [ ] **Step 4: Wire action dan form**

Di `actions/events.ts`, impor `parseRegistrationScope` dan tambahkan pada objek `createEvent`:

```ts
registrationScope: parseRegistrationScope(field(formData, "registration_scope")) ?? "open",
```

Di `app/org/event/baru/page.tsx`, tambahkan satu blok `label` (boleh `sm:col-span-2`) setelah field biaya:

```tsx
<label className={labelClass}>
  <span className="block font-medium text-foreground">Cakupan pendaftaran</span>
  <Select defaultValue="open" name="registration_scope">
    <option value="open">Bebas lintas kategori</option>
    <option value="single_entry">Hanya satu entri per atlet</option>
  </Select>
  <span className="block text-xs text-muted">
    Bebas: atlet boleh ikut tanding dan seni sekaligus. Satu entri: atlet hanya
    boleh terdaftar di satu kelas tanding atau satu kategori seni.
  </span>
</label>
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `bun test tests/unit/events.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add lib/validation/event.ts actions/events.ts app/org/event/baru/page.tsx tests/unit/events.test.ts
git commit -m "feat(event): pilih cakupan pendaftaran saat membuat event"
```

---

### Task 3: Ubah Cakupan Sampai Pengajuan Pertama

**Files:**
- Modify: `lib/validation/config.ts` (`ConfigPatch`, `assertConfigMutable`, `setRegistrationScope`)
- Modify: `actions/config.ts` (`setRegistrationScopeAction`)
- Modify: `app/org/event/[id]/kategori/page.tsx`
- Test: `tests/unit/config.test.ts`

**Interfaces:**
- Consumes: `RegistrationScope`, `parseRegistrationScope`, `registrationScopeLabel` dari Task 1.
- Produces: `setRegistrationScope(eventId: string, scope: RegistrationScope, options: { actorUserId: string; db?: Db }): Promise<typeof events.$inferSelect>`, dan server action `setRegistrationScopeAction(formData: FormData): Promise<void>`.

- [ ] **Step 1: Write the failing tests**

Tambahkan di `tests/unit/config.test.ts` dalam `describe("konfigurasi event", ...)`, impor `setRegistrationScope` terlebih dahulu:

```ts
test("setRegistrationScope mengubah nilai sebelum beku", async () => {
  await setRegistrationScope("e1", "single_entry", { actorUserId: "owner", db });
  const [row] = await db.select().from(events).where(eq(events.id, "e1"));
  expect(row.registration_scope).toBe("single_entry");
});

test("setRegistrationScope menolak nilai tak dikenal", async () => {
  await expect(
    setRegistrationScope("e1", "bebas" as never, { actorUserId: "owner", db }),
  ).rejects.toThrow(ConfigValidationError);
});

test("setRegistrationScope terkunci setelah pengajuan pertama", async () => {
  await setRegistrationScope("e1", "single_entry", { actorUserId: "owner", db });
  await db.insert(submissions).values({
    id: "s-scope",
    event_id: "e1",
    user_id: "outsider",
    status: "submitted",
    submitted_at: NOW,
    created_at: NOW,
    updated_at: NOW,
  });

  await expect(
    setRegistrationScope("e1", "open", { actorUserId: "owner", db }),
  ).rejects.toThrow(ConfigFrozenError);

  const [row] = await db.select().from(events).where(eq(events.id, "e1"));
  expect(row.registration_scope).toBe("single_entry");
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `bun test tests/unit/config.test.ts`
Expected: FAIL — `setRegistrationScope` belum diekspor.

- [ ] **Step 3: Implement config service**

Di `lib/validation/config.ts`:
- tambahkan `"registration_scope"` ke union `ConfigPatch["type"]`;
- di `assertConfigMutable`, sebelum aturan rename:

```ts
if (patch.type === "registration_scope") {
  throw new ConfigFrozenError(
    "Cakupan pendaftaran tidak bisa diubah setelah pengajuan pertama",
  );
}
```

- tambahkan fungsi yang meniru `setSeniMode`:

```ts
export async function setRegistrationScope(
  eventId: string,
  scope: RegistrationScope,
  options: ActorOptions,
) {
  if (parseRegistrationScope(scope) === null) {
    throw new ConfigValidationError("Cakupan pendaftaran tidak dikenal");
  }

  const db = options.db ?? getDb();
  const { event } = await assertConfigMutable(eventId, {
    actorUserId: options.actorUserId,
    type: "registration_scope",
    entity: "event",
    db,
  });

  if (event.registration_scope === scope) {
    return event;
  }

  const [row] = await db
    .update(events)
    .set({ registration_scope: scope, updated_at: new Date().toISOString() })
    .where(eq(events.id, eventId))
    .returning();

  return row;
}
```

Tidak ada audit khusus untuk perubahan ini (mengikuti `setSeniMode`).

- [ ] **Step 4: Implement action**

Di `actions/config.ts`, impor `setRegistrationScope` dan tipe `RegistrationScope`, lalu tambahkan:

```ts
export async function setRegistrationScopeAction(formData: FormData): Promise<void> {
  const eventId = field(formData, "event_id");
  const path = basePath(eventId);
  const context = await guard(path);
  if (!eventId) redirect("/org/event");

  const scope = field(formData, "registration_scope") as RegistrationScope;

  try {
    await setRegistrationScope(eventId, scope, { actorUserId: context.user.id });
  } catch (error) {
    mapError(error, path);
  }

  revalidatePath(path);
  redirect(`${path}?saved=1`);
}
```

- [ ] **Step 5: Tampilkan di halaman kategori**

Di `app/org/event/[id]/kategori/page.tsx`:
- impor `setRegistrationScopeAction` dan `registrationScopeLabel`;
- ubah pesan `frozen` menjadi: `"Konfigurasi sudah dibekukan; rename, seni_mode, dan cakupan pendaftaran tidak bisa diubah."`;
- tambahkan section baru tepat setelah section "Mode seni", mengikuti pola yang sama:

```tsx
<section className="space-y-3 rounded-2xl border border-border bg-surface p-5">
  <h2 className="text-lg font-semibold text-foreground">Cakupan pendaftaran</h2>
  <p className="text-sm text-muted">
    Bebas lintas kategori: atlet boleh ikut tanding dan seni sekaligus. Satu
    entri per atlet: atlet hanya boleh terdaftar di satu kelas tanding atau satu
    kategori seni. Tidak bisa diubah setelah pengajuan pertama.
  </p>
  {readOnly ? (
    <p className="text-sm text-muted">
      {registrationScopeLabel(event.registration_scope)}
    </p>
  ) : (
    <form action={setRegistrationScopeAction} className="flex items-end gap-2">
      <input name="event_id" type="hidden" value={id} />
      <label className="space-y-1 text-xs text-muted">
        <span className="block font-medium text-foreground">Cakupan</span>
        <select
          className={inputClass}
          defaultValue={event.registration_scope}
          name="registration_scope"
        >
          <option value="open">Bebas lintas kategori</option>
          <option value="single_entry">Hanya satu entri per atlet</option>
        </select>
      </label>
      <Button size="sm" type="submit">
        Simpan cakupan
      </Button>
    </form>
  )}
</section>
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `bun test tests/unit/config.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add lib/validation/config.ts actions/config.ts "app/org/event/[id]/kategori/page.tsx" tests/unit/config.test.ts
git commit -m "feat(event): atur cakupan pendaftaran sampai pengajuan pertama"
```

---

### Task 4: Aturan Murni Satu Entri di `evaluateSelection`

**Files:**
- Modify: `lib/registration/eligibility.ts`
- Modify: `lib/registration/submit.ts` (`assertEligibility`)
- Test: `tests/unit/eligibility.test.ts`

**Interfaces:**
- Consumes: `RegistrationScope`, `parseRegistrationScope` dari Task 1.
- Produces: `EligibilityInput` wajib punya `registrationScope: RegistrationScope`; error baru `SATU_ENTRI_SAJA`.

- [ ] **Step 1: Write the failing tests**

Di `tests/unit/eligibility.test.ts`:
- tambahkan `registrationScope: "open"` pada objek default di helper `evaluate`;
- tambahkan test berikut:

```ts
test("single_entry menolak tanding + seni pada atlet yang sama", () => {
  const result = evaluate({
    registrationScope: "single_entry",
    entries: [
      { discipline: "tanding", athleteId: "a1", classId: "c1" },
      { discipline: "seni", athleteId: "a1", seniCategoryId: "s1", participantIds: ["a1"] },
    ],
  });
  expect(codes(result)).toContain("SATU_ENTRI_SAJA");
});

test("single_entry menolak dua kategori seni walau seniMode multiple", () => {
  const result = evaluate({
    registrationScope: "single_entry",
    seniMode: "multiple",
    entries: [
      { discipline: "seni", athleteId: "a1", seniCategoryId: "s1", participantIds: ["a1"] },
      { discipline: "seni", athleteId: "a1", seniCategoryId: "s2", participantIds: ["a1", "a2"] },
    ],
  });
  expect(codes(result)).toContain("SATU_ENTRI_SAJA");
});

test("single_entry menolak anggota tim yang juga terdaftar tanding", () => {
  const result = evaluate({
    registrationScope: "single_entry",
    entries: [
      { discipline: "seni", athleteId: "a1", seniCategoryId: "s2", participantIds: ["a1", "a2"] },
      { discipline: "tanding", athleteId: "a2", classId: "c1" },
    ],
  });
  expect(codes(result)).toContain("SATU_ENTRI_SAJA");
});

test("single_entry mengizinkan tepat satu entri", () => {
  const result = evaluate({
    registrationScope: "single_entry",
    entries: [
      { discipline: "tanding", athleteId: "a1", classId: "c1" },
    ],
  });
  expect(result.ok).toBe(true);
});

test("open tetap meloloskan tanding + seni", () => {
  const result = evaluate({
    registrationScope: "open",
    entries: [
      { discipline: "tanding", athleteId: "a1", classId: "c1" },
      { discipline: "seni", athleteId: "a1", seniCategoryId: "s1", participantIds: ["a1"] },
    ],
  });
  expect(result.ok).toBe(true);
});
```

Gunakan helper `codes` yang sudah ada di file tersebut.

- [ ] **Step 2: Run tests to verify they fail**

Run: `bun test tests/unit/eligibility.test.ts`
Expected: FAIL — `registrationScope` belum ada di `EligibilityInput` dan kode `SATU_ENTRI_SAJA` belum dihasilkan.

- [ ] **Step 3: Implement aturan murni**

Di `lib/registration/eligibility.ts`:
- impor `type RegistrationScope` dari `./scope`;
- tambahkan `registrationScope: RegistrationScope;` ke `EligibilityInput`;
- buat `const entryCount = new Map<string, number>();`
- di cabang tanding, setelah validasi kelas, tambahkan `entryCount` untuk `entry.athleteId`;
- di cabang seni, di dalam loop `participantIds`, tambahkan `entryCount` untuk setiap `participantId`;
- setelah loop entri dan sebelum aturan lama, tambahkan:

```ts
if (input.registrationScope === "single_entry") {
  for (const [, total] of entryCount) {
    if (total > 1) {
      errors.push(
        error(
          "SATU_ENTRI_SAJA",
          "Atlet hanya boleh terdaftar di satu kategori pada event ini",
        ),
      );
    }
  }
}
```

Aturan lama tetap dijalankan.

- [ ] **Step 4: Teruskan scope dari server**

Di `lib/registration/submit.ts` fungsi `assertEligibility`, hitung:

```ts
const registrationScope =
  parseRegistrationScope(config.event.registration_scope) ?? "open";
```

lalu tambahkan `registrationScope` ke objek `evaluateSelection({ ... })`. Impor `parseRegistrationScope`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `bun test tests/unit/eligibility.test.ts tests/unit/submit.test.ts`
Expected: PASS (submit test lama tetap lolos karena default `open`).

- [ ] **Step 6: Commit**

```bash
git add lib/registration/eligibility.ts lib/registration/submit.ts tests/unit/eligibility.test.ts
git commit -m "feat(registration): tolak lebih dari satu entri pada mode single_entry"
```

---

### Task 5: Anggota Tim Murni + Validasi Entri Server

**Files:**
- Modify: `lib/registration/submit.ts` (`assertSelectionsHaveEntries`, `planEntries`)
- Modify: `lib/registration/update.ts` (pemanggilan `assertSelectionsHaveEntries`)
- Test: `tests/unit/submit.test.ts`

**Interfaces:**
- Consumes: `RegistrationScope` dari Task 1.
- Produces: `assertSelectionsHaveEntries(athletes: AthleteSelection[], scope: RegistrationScope): void`; `planEntries` tidak membuat baris registrasi untuk atlet yang hanya menjadi anggota tim.

- [ ] **Step 1: Write the failing tests**

Di `tests/unit/submit.test.ts`, tambahkan helper:

```ts
async function setScope(scope: string) {
  await db.update(events).set({ registration_scope: scope }).where(eq(events.id, "e1"));
}
```

lalu tambahkan test:

```ts
test("single_entry mengizinkan anggota tim murni", async () => {
  await setScope("single_entry");
  const result = await submit([
    selection("a1", [
      { discipline: "seni", seniCategoryId: "s2", participantIds: ["a1", "a2"] },
    ]),
    selection("a2", []),
  ]);

  const rows = await db
    .select()
    .from(registrations)
    .where(eq(registrations.submission_id, result.submissionId));
  expect(rows).toHaveLength(1);
  expect(rows[0].athlete_profile_id).toBe("a1");

  const claims = await db
    .select()
    .from(event_athlete_claims)
    .where(eq(event_athlete_claims.event_id, "e1"));
  expect(claims.map((claim) => claim.nik).sort()).toEqual([
    "1111111111111111",
    "2222222222222222",
  ]);
  expect(claims[0].registration_entry_id).toBe(claims[1].registration_entry_id);
});

test("single_entry menolak atlet tanpa entri yang bukan anggota tim", async () => {
  await setScope("single_entry");
  await expect(
    submit([selection("a1", [
      { discipline: "tanding", classId: "c1" },
    ]), selection("a2", [])]),
  ).rejects.toThrow(RegistrationValidationError);
});

test("single_entry menolak atlet dengan tanding dan seni", async () => {
  await setScope("single_entry");
  await expect(
    submit([
      selection("a1", [
        { discipline: "tanding", classId: "c1" },
        { discipline: "seni", seniCategoryId: "s1", participantIds: ["a1"] },
      ]),
    ]),
  ).rejects.toThrow(RegistrationValidationError);
});

test("nilai cakupan tak dikenal diperlakukan open", async () => {
  await setScope("tidak_dikenal");
  const result = await submit([
    selection("a1", [
      { discipline: "tanding", classId: "c1" },
      { discipline: "seni", seniCategoryId: "s1", participantIds: ["a1"] },
    ]),
  ]);
  expect(result.submissionId).toBeTruthy();
});
```

Catatan: hapus variabel `members` yang tidak dipakai; cukup assert klaim NIK seperti di atas. Sesuaikan import `event_athlete_claims` bila belum ada (sudah ada di file).

- [ ] **Step 2: Run tests to verify they fail**

Run: `bun test tests/unit/submit.test.ts`
Expected: FAIL — atlet dengan nol entri ditolak `ENTRY_KOSONG`, dan `assertSelectionsHaveEntries` belum menerima `scope`.

- [ ] **Step 3: Implement validasi**

Di `lib/registration/submit.ts`:

```ts
export function assertSelectionsHaveEntries(
  athletes: AthleteSelection[],
  scope: RegistrationScope,
): void {
  const teamMemberIds = new Set<string>();
  for (const selection of athletes) {
    for (const entry of selection.entries) {
      if (entry.discipline === "seni") {
        for (const id of entry.participantIds) teamMemberIds.add(id);
      }
    }
  }

  const invalid = athletes.filter(
    (selection) =>
      selection.entries.length === 0 &&
      (scope === "open" || !teamMemberIds.has(selection.athleteId)),
  );

  if (athletes.length === 0 || invalid.length > 0) {
    throw new RegistrationValidationError([
      {
        code: "ENTRY_KOSONG",
        message: "Setiap atlet harus memilih minimal satu kategori",
      },
    ]);
  }
}
```

Di `planEntries`, hitung peserta tim sebelum mapping, lalu ubah `return athletes.map(...)` menjadi `return athletes.filter(...).map(...)` dengan body map lama tidak berubah:

```ts
const teamParticipantIds = new Set<string>();
for (const selection of athletes) {
  for (const entry of selection.entries) {
    if (entry.discipline === "seni") {
      for (const id of entry.participantIds) teamParticipantIds.add(id);
    }
  }
}

return athletes
  .filter(
    (selection) =>
      selection.entries.length > 0 ||
      !teamParticipantIds.has(selection.athleteId),
  )
  .map((selection) => {
    // body lama planEntries, tanpa perubahan
  });
```

- [ ] **Step 4: Update call sites**

Di `lib/registration/submit.ts` (`submitRegistration`) dan `lib/registration/update.ts`, panggil:

```ts
assertSelectionsHaveEntries(
  input.athletes,
  parseRegistrationScope(config.event.registration_scope) ?? "open",
);
```

Impor `parseRegistrationScope` di kedua file.

- [ ] **Step 5: Run tests to verify they pass**

Run: `bun test tests/unit/submit.test.ts tests/unit/update-submission.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add lib/registration/submit.ts lib/registration/update.ts tests/unit/submit.test.ts
git commit -m "feat(registration): dukung anggota tim murni pada mode satu entri"
```

---

### Task 6: Penegakan Lintas Pengajuan Berbasis Klaim NIK

**Files:**
- Modify: `lib/registration/submit.ts` (`assertClaimsAvailable`)
- Test: `tests/unit/submit.test.ts`
- Test: `tests/unit/update-submission.test.ts`

**Interfaces:**
- Consumes: `SATU_ENTRI_SAJA`, kolom `registration_scope`, klaim `event_athlete_claims`.
- Produces: `assertClaimsAvailable` mengembalikan error `SATU_ENTRI_SAJA` bila NIK sudah punya entri aktif di luar `excludeEntryIds`.

- [ ] **Step 1: Write the failing test**

Di `tests/unit/submit.test.ts`:

```ts
test("single_entry menolak entri kedua lewat pengajuan terpisah", async () => {
  await setScope("single_entry");
  await submit([selection("a1", [{ discipline: "tanding", classId: "c1" }])]);

  await expect(
    submit([selection("a1", [{ discipline: "tanding", classId: "c2" }])]),
  ).rejects.toThrow(/satu kategori/i);
});

test("pengajuan rejected tidak mengunci entri baru", async () => {
  await setScope("single_entry");
  const first = await submit([
    selection("a1", [{ discipline: "tanding", classId: "c1" }]),
  ]);

  await db
    .update(submissions)
    .set({ status: "rejected" })
    .where(eq(submissions.id, first.submissionId));

  const second = await submit([
    selection("a1", [{ discipline: "tanding", classId: "c2" }]),
  ]);
  expect(second.submissionId).toBeTruthy();
});

test("single_entry menolak NIK yang sama dari akun lain", async () => {
  await setScope("single_entry");
  await submit([selection("a1", [{ discipline: "tanding", classId: "c1" }])]);

  await db.insert(athlete_profiles).values({
    id: "a-x",
    user_id: "u2",
    nik: "1111111111111111",
    nama: "Atlet Lintas Akun",
    jenkel: "Putra",
    ttl: "Bandung, 04-04-2010",
    created_at: NOW,
    updated_at: NOW,
  });

  await expect(
    submit(
      [selection("a-x", [{ discipline: "tanding", classId: "c2" }])],
      "u2",
    ),
  ).rejects.toThrow(/satu kategori/i);
});
```

Di `tests/unit/update-submission.test.ts`, tambahkan satu test yang mengedit pengajuan `single_entry` tanpa mengubah kategori dan memastikan tidak terkena `SATU_ENTRI_SAJA` (gunakan fixture yang sudah ada; set `events.registration_scope = 'single_entry'` sebelum submit pertama).

- [ ] **Step 2: Run tests to verify they fail**

Run: `bun test tests/unit/submit.test.ts tests/unit/update-submission.test.ts`
Expected: FAIL — pengajuan kedua masih lolos.

- [ ] **Step 3: Implement pengecekan klaim**

Di `lib/registration/submit.ts`, di dalam `assertClaimsAvailable`, setelah blok `existing` dan sebelum `return`:

```ts
const scope = parseRegistrationScope(config.event.registration_scope) ?? "open";

if (scope === "single_entry") {
  const activeClaims = await db
    .select({
      nik: event_athlete_claims.nik,
      entryId: event_athlete_claims.registration_entry_id,
    })
    .from(event_athlete_claims)
    .innerJoin(
      registration_entries,
      eq(event_athlete_claims.registration_entry_id, registration_entries.id),
    )
    .innerJoin(
      registrations,
      eq(registration_entries.registration_id, registrations.id),
    )
    .innerJoin(submissions, eq(registrations.submission_id, submissions.id))
    .where(
      and(
        eq(event_athlete_claims.event_id, config.event.id),
        inArray(event_athlete_claims.nik, niks),
        inArray(submissions.status, ["submitted", "verified", "completed"]),
      ),
    );

  const claimed = new Set(
    activeClaims
      .filter((claim) => !exclude.has(claim.entryId))
      .map((claim) => claim.nik),
  );
  const proposedNiks = new Set(proposed.map((item) => item.nik));

  for (const nik of claimed) {
    if (!proposedNiks.has(nik)) continue;
    errors.push({
      code: "SATU_ENTRI_SAJA",
      message: "Atlet hanya boleh terdaftar di satu kategori pada event ini",
    });
  }
}
```

Kembalikan `[...claimErrorsLama, ...errors]`; jangan mengubah aturan `KLAIM_NIK_TERPAKAI`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `bun test tests/unit/submit.test.ts tests/unit/update-submission.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/registration/submit.ts tests/unit/submit.test.ts tests/unit/update-submission.test.ts
git commit -m "feat(registration): tegakkan satu entri lintas pengajuan lewat klaim NIK"
```

---

### Task 7: Modul State Wizard yang Sadar Cakupan

**Files:**
- Create: `lib/registration/wizard-state.ts`
- Create: `tests/unit/wizard-state.test.ts`
- Modify: `components/registration/Wizard.tsx` (gunakan modul baru)

**Interfaces:**
- Consumes: `RegistrationScope`.
- Produces: `type AthleteState`, `emptyState(): AthleteState`, `stateFromPayload(payload: AthleteSelection[] | undefined, scope: RegistrationScope): { ids: string[]; details: Record<string, AthleteState>; trimmed: boolean }`.

- [ ] **Step 1: Write the failing test**

Buat `tests/unit/wizard-state.test.ts`:

```ts
import { describe, expect, test } from "bun:test";
import { stateFromPayload } from "../../lib/registration/wizard-state";

const payload = [
  {
    athleteId: "a1",
    entries: [
      { discipline: "tanding" as const, classId: "c1" },
      { discipline: "seni" as const, seniCategoryId: "s1", participantIds: ["a1"] },
    ],
  },
];

describe("stateFromPayload", () => {
  test("open mempertahankan semua entri", () => {
    const state = stateFromPayload(payload, "open");
    expect(state.trimmed).toBe(false);
    expect(state.details.a1.tandingClassId).toBe("c1");
    expect(state.details.a1.seni).toEqual({ s1: [] });
  });

  test("single_entry mempertahankan entri pertama dan menandai trimmed", () => {
    const state = stateFromPayload(payload, "single_entry");
    expect(state.trimmed).toBe(true);
    expect(state.details.a1.tandingClassId).toBe("c1");
    expect(state.details.a1.seni).toEqual({});
  });

  test("anggota tim murni tetap terpilih dengan entri kosong", () => {
    const state = stateFromPayload(
      [
        {
          athleteId: "a1",
          entries: [
            { discipline: "seni", seniCategoryId: "s2", participantIds: ["a1", "a2"] },
          ],
        },
        { athleteId: "a2", entries: [] },
      ],
      "single_entry",
    );
    expect(state.ids).toEqual(["a1", "a2"]);
    expect(state.details.a2.seni).toEqual({});
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/unit/wizard-state.test.ts`
Expected: FAIL — modul belum ada.

- [ ] **Step 3: Implement modul**

Pindahkan `AthleteState`, `emptyState`, dan `stateFromPayload` dari `Wizard.tsx` ke `lib/registration/wizard-state.ts`. Tambahkan parameter `scope` dan perilaku:

```ts
const entries =
  scope === "single_entry" ? selection.entries.slice(0, 1) : selection.entries;
if (entries.length !== selection.entries.length) trimmed = true;
```

Kembalikan `{ ids, details, trimmed }`. Ekspor `AthleteState` dan `emptyState`.

- [ ] **Step 4: Refactor Wizard memakai modul**

Di `components/registration/Wizard.tsx`, hapus definisi lokal lalu impor `{ emptyState, stateFromPayload, type AthleteState }`. Untuk sementara panggil `stateFromPayload(initialPayload, "open")`; Task 9 menambahkan prop `registrationScope` dan mengganti literal tersebut.

- [ ] **Step 5: Run test to verify it passes**

Run: `bun test tests/unit/wizard-state.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add lib/registration/wizard-state.ts tests/unit/wizard-state.test.ts components/registration/Wizard.tsx
git commit -m "refactor(registration): ekstrak state wizard yang sadar cakupan"
```

---

### Task 8: Tampilkan Cakupan di Halaman Publik + Ekspor

**Files:**
- Modify: `lib/public-events.ts` (`PublicEventRow`, `listPublicEvents`, `getPublicEventBySlug`)
- Modify: `app/(public)/event/[slug]/page.tsx`
- Modify: `lib/export/package.ts` (metadata `config.json`)
- Test: `tests/unit/public-events.test.ts` (baru)

**Interfaces:**
- Consumes: `registrationScopeLabel`.
- Produces: `PublicEventRow.registrationScope: string`; detail event menampilkan label; paket ekspor memuat `registration_scope`.

- [ ] **Step 1: Write the failing test**

Buat `tests/unit/public-events.test.ts` dengan fixture minimal (users, organizers, events):

```ts
import { beforeEach, describe, expect, test } from "bun:test";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import { events, organizers, users } from "../../lib/db/schema";
import { getPublicEventBySlug } from "../../lib/public-events";

const NOW = "2026-12-10T00:00:00.000Z";
let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);
  await db.insert(users).values({
    id: "u-public",
    username: "public.user",
    password_hash: "scrypt$contoh",
    display_name: "Public User",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(organizers).values({
    id: "o-public",
    name: "Organizer Public",
    slug: "organizer-public",
    status: "approved",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(events).values({
    id: "e-public",
    organizer_id: "o-public",
    slug: "event-public",
    name: "Event Public",
    status: "published",
    registration_scope: "single_entry",
    created_at: NOW,
    updated_at: NOW,
  });
});

describe("public event scope", () => {
  test("getPublicEventBySlug mengembalikan registrationScope", async () => {
    const row = await getPublicEventBySlug("event-public", db);
    expect(row?.registrationScope).toBe("single_entry");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/unit/public-events.test.ts`
Expected: FAIL — `registrationScope` belum dipetakan.

- [ ] **Step 3: Implement pemetaan**

Di `lib/public-events.ts`:
- tambahkan `registrationScope: string;` ke `PublicEventRow`;
- tambahkan `registrationScope: events.registration_scope,` pada kedua `select` (`listPublicEvents` dan `getPublicEventBySlug`).

- [ ] **Step 4: Tampilkan di halaman detail**

Di `app/(public)/event/[slug]/page.tsx`, impor `registrationScopeLabel`, lalu tepat setelah baris "Surat rekomendasi kontingen":

```tsx
<p className="text-sm text-muted">
  Cakupan pendaftaran:{" "}
  <span className="font-medium text-foreground">
    {registrationScopeLabel(event.registrationScope)}
  </span>
</p>
```

- [ ] **Step 5: Sertakan di paket ekspor**

Di `lib/export/package.ts`, objek `config.json` tambahkan:

```ts
registration_scope: event.registration_scope,
```

- [ ] **Step 6: Run test + typecheck**

Run: `bun test tests/unit/public-events.test.ts && bunx tsc --noEmit`
Expected: test PASS; tsc hanya 6 error baseline.

- [ ] **Step 7: Commit**

```bash
git add lib/public-events.ts "app/(public)/event/[slug]/page.tsx" lib/export/package.ts tests/unit/public-events.test.ts
git commit -m "feat(public): tampilkan cakupan pendaftaran event dan ekspor"
```

---

### Task 9: Wizard Satu Pemilih + Rekonstruksi Halaman Edit + E2E

**Files:**
- Modify: `components/registration/Wizard.tsx`
- Modify: `app/(public)/event/[slug]/daftar/page.tsx`
- Modify: `app/akun/pendaftaran/[id]/edit/page.tsx`
- Create: `e2e/single-entry.spec.ts`

**Interfaces:**
- Consumes: `RegistrationScope`, `parseRegistrationScope`, `stateFromPayload`, `registrationScopeLabel`.
- Produces: `WizardProps.registrationScope: RegistrationScope`; pada mode `single_entry`, langkah 2 memakai satu select berlabel aksesibel `Pilih satu kategori`.

- [ ] **Step 1: Teruskan scope dari halaman**

Di `app/(public)/event/[slug]/daftar/page.tsx` dan `app/akun/pendaftaran/[id]/edit/page.tsx`, impor `parseRegistrationScope`, lalu tambahkan prop:

```tsx
registrationScope={parseRegistrationScope(event.registrationScope) ?? "open"}
```

atau untuk halaman edit:

```tsx
registrationScope={parseRegistrationScope(detail.event.registration_scope) ?? "open"}
```

- [ ] **Step 2: Rekonstruksi anggota tim murni di halaman edit**

Di `app/akun/pendaftaran/[id]/edit/page.tsx`, setelah `initialPayload` dihitung dari `detail.registrations`, tambahkan:

```ts
const scope = parseRegistrationScope(detail.event.registration_scope) ?? "open";
const registeredAthleteIds = new Set(
  detail.registrations.map((row) => row.registration.athlete_profile_id),
);
const teamMembers = new Map<string, AthleteSelection>();

if (scope === "single_entry") {
  for (const { entries } of detail.registrations) {
    for (const { members } of entries) {
      for (const member of members) {
        const id = member.athlete_profile_id;
        if (registeredAthleteIds.has(id) || teamMembers.has(id)) continue;
        teamMembers.set(id, {
          athleteId: id,
          kontingen: null,
          pelatih: null,
          noPelatih: null,
          entries: [],
        });
      }
    }
  }
}

const wizardPayload = [...initialPayload, ...teamMembers.values()];
```

Gunakan `wizardPayload` sebagai `initialPayload` prop.

- [ ] **Step 3: Tambahkan prop dan UI mode satu entri di Wizard**

Di `components/registration/Wizard.tsx`:
- tambahkan `registrationScope: RegistrationScope;` ke `WizardProps` dan destructuring;
- gunakan `stateFromPayload(initialPayload, registrationScope)`;
- jika `initial.trimmed`, tampilkan:

```tsx
<Alert tone="warning">
  Pilihan sebelumnya melebihi aturan satu entri per atlet. Hanya entri pertama
  yang dipertahankan; periksa kembali sebelum mengajukan.
</Alert>
```

- tambahkan helper di dalam komponen:

```ts
function singleValue(detail: AthleteState): string {
  if (detail.tandingClassId) return `tanding:${detail.tandingClassId}`;
  const seniId = Object.keys(detail.seni)[0];
  return seniId ? `seni:${seniId}` : "";
}

function setSingleEntry(id: string, value: string) {
  if (!value) {
    patchDetail(id, { tandingClassId: "", seni: {} });
    return;
  }
  const [kind, categoryId] = value.split(":");
  if (kind === "tanding") {
    patchDetail(id, { tandingClassId: categoryId, seni: {} });
    return;
  }
  patchDetail(id, { tandingClassId: "", seni: { [categoryId]: [] } });
}
```

- di langkah 2, hitung peta keanggotaan tim:

```ts
const membership = new Map<string, { ownerId: string; categoryId: string }>();
for (const [ownerId, detail] of Object.entries(details)) {
  if (!selectedIds.includes(ownerId)) continue;
  for (const [categoryId, memberIds] of Object.entries(detail.seni)) {
    for (const memberId of memberIds) {
      membership.set(memberId, { ownerId, categoryId });
    }
  }
}
```

- render per atlet:
  - jika `registrationScope === "single_entry"`, `membership.has(athlete.id)`, dan `singleValue(detail) === ""`, tampilkan teks read-only `Terdaftar sebagai anggota tim {labelKategori} milik {namaPemilik}.` dan jangan render pemilih.
  - selain itu, pada mode `single_entry`, ganti select tanding + daftar checkbox seni dengan satu `<select aria-label="Pilih satu kategori">`. Opsi pertama `value=""` berlabel `Pilih kategori`; opsi tanding memakai `value={`tanding:${id}`}` berlabel `Tanding · {ageCategory} · {name} (sisa {remaining})`; opsi seni memakai `value={`seni:${id}`}` berlabel `Seni · {ageCategory} · {name} · {kategoriSeni}`. `onChange` memanggil `setSingleEntry`.
  - bila kategori seni yang dipilih berukuran tim > 1, render daftar anggota yang sudah ada dengan `others`. Nonaktifkan checkbox anggota bila `memberDetail` punya entri sendiri atau `membership.get(member.id)` menunjuk tim lain; tampilkan petunjuk `· kosongkan kategorinya dulu` atau `· sudah masuk tim lain`. Checkbox yang sudah tercentang tetap bisa dilepas (jangan disable).

Mode `open` tetap memakai UI lama tanpa perubahan. Pada mode `single_entry`, tampilkan `Alert` sebelum daftar atlet: `Event ini hanya mengizinkan satu kategori per atlet. Keikutsertaan sebagai anggota tim seni juga dihitung sebagai entri atlet tersebut.` Gunakan tone `warning` bila `info` tidak tersedia.

- [ ] **Step 4: Tulis E2E**

Buat `e2e/single-entry.spec.ts` dengan pola `seed()` seperti `e2e/registrant.spec.ts` (langsung ke `e2e.db`), tetapi:
- organizer + event `scope-event`, slug `scope-event`, `status='published'`, `registration_scope='single_entry'`, jendela pendaftaran `2020..2099`;
- satu akun atlet dengan dua kelas tanding (`sc-c1`, `sc-c2`) dan satu kategori seni tunggal (`sc-s1`);
- user kedua dengan NIK berbeda untuk kebersihan data.

Test:

```ts
test("event single_entry hanya menampilkan satu pemilih kategori", async ({ page }) => {
  await page.goto("/event/scope-event");
  await expect(page.getByText("Hanya satu entri per atlet")).toBeVisible();

  await login(page, USER.username);
  await page.goto("/event/scope-event/daftar");
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();

  const picker = page.getByLabel("Pilih satu kategori");
  await expect(picker).toBeVisible();
  await expect(page.getByText("Kelas tanding (maksimal satu)")).toHaveCount(0);
});

test("entri kedua pada kategori lain ditolak", async ({ page }) => {
  await login(page, USER.username);
  await submitScope(page, "sc-c1");
  await page.goto("/event/scope-event/daftar");
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();
  await page.getByLabel("Pilih satu kategori").selectOption("tanding:sc-c2");
  await page.getByRole("button", { name: "Lanjut tinjau" }).click();
  await page.getByRole("button", { name: "Ajukan pendaftaran" }).click();
  await expect(
    page.getByText("Atlet hanya boleh terdaftar di satu kategori pada event ini"),
  ).toBeVisible();
});
```

`submitScope` memilih `tanding:sc-c1`, lanjut tinjau, ajukan, dan menunggu `/akun?daftar=1`.

- [ ] **Step 5: Jalankan unit, tsc, dan e2e terarah**

Run: `bun test && bunx tsc --noEmit && bunx playwright test e2e/single-entry.spec.ts`
Expected: unit PASS; tsc 6 error baseline; 2 e2e PASS.

- [ ] **Step 6: Commit**

```bash
git add components/registration/Wizard.tsx "app/(public)/event/[slug]/daftar/page.tsx" "app/akun/pendaftaran/[id]/edit/page.tsx" e2e/single-entry.spec.ts
git commit -m "feat(wizard): pemilih satu kategori dan rekonstruksi anggota tim"
```

---

### Task 10: Dokumentasi Deploy + Gerbang Penuh

**Files:**
- Modify: `docs/DEPLOY.md`
- Modify: `docs/superpowers/specs/2026-12-10-single-entry-registration-design.md` (status implementasi, opsional)

**Interfaces:**
- Tidak ada interface baru.

- [ ] **Step 1: Perbarui daftar migrasi di `docs/DEPLOY.md`**

Pada §3, ganti daftar "ketiga berkas" dengan empat berkas terkini termasuk `0004_event_poster.sql` dan `0005_*.sql`, dan jelaskan:
- `drizzle-kit migrate` membaca `TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN`; `.env.local` tidak dimuat otomatis, jadi ekspor env dulu;
- jalankan sebelum deploy kode;
- verifikasi `__drizzle_migrations` bertambah dan kolom baru ada.

- [ ] **Step 2: Jalankan gerbang penuh**

Run: `bun test`
Expected: semua unit PASS.

Run: `bunx tsc --noEmit`
Expected: hanya 6 error baseline (`e2e/full-flow.spec.ts`, `tests/unit/cron.test.ts`, `tests/unit/export.test.ts` 2, `tests/unit/telegram.test.ts`, `tests/unit/theme-contrast.test.ts`).

Run: `bunx playwright test`
Expected: seluruh suite PASS, termasuk `single-entry.spec.ts` dan spec mobile/theme lama.

Run: `bun run check:theme`
Expected: bersih.

- [ ] **Step 3: Perbarui status spec**

Ubah baris `**Status:**` pada design doc menjadi `Diimplementasikan (2026-12-10)` dan tambahkan satu baris catatan commit terakhir.

- [ ] **Step 4: Commit**

```bash
git add docs/DEPLOY.md docs/superpowers/specs/2026-12-10-single-entry-registration-design.md
git commit -m "docs(deploy): catat migrasi 0004/0005 dan verifikasi produksi"
```

---

## Deploy Notes

- Migrasi `0004_event_poster` belum diterapkan ke Turso produksi saat rencana ini ditulis; situs produksi masih 500 sampai migrasi itu dijalankan dengan env yang diekspor.
- Setelah Task 10, jalankan `set -a; . ./.env.local; set +a; bun run db:migrate` untuk menerapkan `0004` dan `0005` sekaligus, lalu verifikasi:
  - `events.poster_file_id` dan `events.registration_scope` ada;
  - `__drizzle_migrations` memuat 5 baris;
  - `/` dan `/event` mengembalikan 200.
