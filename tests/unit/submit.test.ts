import { beforeEach, describe, expect, test } from "bun:test";
import { and, eq } from "drizzle-orm";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import {
  athlete_profiles,
  audit_logs,
  event_age_categories,
  event_athlete_claims,
  event_seni_categories,
  event_tanding_classes,
  events,
  files,
  invoices,
  organizers,
  registrations,
  submissions,
  users,
} from "../../lib/db/schema";
import {
  RegistrationClaimError,
  RegistrationQuotaError,
  RegistrationValidationError,
  saveDraft,
  submitRegistration,
  type AthleteSelection,
} from "../../lib/registration/submit";

const NOW = "2026-06-01T00:00:00.000Z";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);

  await db.insert(users).values([
    {
      id: "u1",
      username: "peserta.satu",
      password_hash: "scrypt$contoh",
      display_name: "Peserta Satu",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "u2",
      username: "peserta.dua",
      password_hash: "scrypt$contoh",
      display_name: "Peserta Dua",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(organizers).values({
    id: "o1",
    name: "Organizer Daftar",
    slug: "organizer-daftar",
    status: "approved",
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(events).values({
    id: "e1",
    organizer_id: "o1",
    slug: "event-daftar",
    name: "Event Daftar",
    status: "published",
    fee_per_entry: 100000,
    registration_open_at: "2020-01-01T00:00:00.000Z",
    registration_close_at: "2099-01-01T00:00:00.000Z",
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(event_age_categories).values({
    id: "ac1",
    event_id: "e1",
    name: "Dewasa",
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(event_tanding_classes).values([
    {
      id: "c1",
      event_id: "e1",
      age_category_id: "ac1",
      jenkel: "Putra",
      name: "Kelas Bebas",
      quota: 10,
      used_count: 0,
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "c4",
      event_id: "e1",
      age_category_id: "ac1",
      jenkel: "Putra",
      name: "Kelas Override",
      fee_override: 75000,
      quota: 10,
      used_count: 0,
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "c-full",
      event_id: "e1",
      age_category_id: "ac1",
      jenkel: "Putra",
      name: "Kelas Penuh",
      quota: 1,
      used_count: 1,
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(event_seni_categories).values([
    {
      id: "s1",
      event_id: "e1",
      age_category_id: "ac1",
      jenkel: "Putra",
      name: "Seni Tunggal",
      kategori_seni: "TUNGGAL",
      team_size: 1,
      quota: 10,
      used_count: 0,
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "s2",
      event_id: "e1",
      age_category_id: "ac1",
      jenkel: "Putra",
      name: "Seni Ganda",
      kategori_seni: "GANDA",
      team_size: 2,
      quota: 10,
      used_count: 0,
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(athlete_profiles).values([
    {
      id: "a1",
      user_id: "u1",
      nik: "1111111111111111",
      nama: "Atlet Satu",
      jenkel: "Putra",
      ttl: "Bandung, 01-01-2010",
      sekolah: "SMP 1",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "a2",
      user_id: "u1",
      nik: "2222222222222222",
      nama: "Atlet Dua",
      jenkel: "Putra",
      ttl: "Bandung, 02-02-2010",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "a3",
      user_id: "u2",
      nik: "3333333333333333",
      nama: "Atlet Tiga",
      jenkel: "Putra",
      ttl: "Bandung, 03-03-2010",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);
});

function selection(
  athleteId: string,
  entries: AthleteSelection["entries"],
): AthleteSelection {
  return { athleteId, entries };
}

async function submit(athletes: AthleteSelection[], userId = "u1") {
  return submitRegistration({
    userId,
    eventId: "e1",
    kontingen: "PAC Uji",
    pelatih: "Pelatih Uji",
    noPelatih: "081200000001",
    teamName: "Tim Uji",
    athletes,
    now: new Date(NOW),
    db,
  });
}

async function setScope(scope: string) {
  await db
    .update(events)
    .set({ registration_scope: scope })
    .where(eq(events.id, "e1"));
}

describe("submit pendaftaran", () => {
  test("menyimpan snapshot, fee, kuota, klaim, invoice, dan audit", async () => {
    const result = await submit([
      selection("a1", [{ discipline: "tanding", classId: "c1" }]),
    ]);

    expect(result.amount).toBe(100000);
    expect(result.invoiceNumber).toBe("INV/event-daftar/1");

    const [submission] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, result.submissionId));
    expect(submission.status).toBe("submitted");
    expect(submission.submitted_at).not.toBeNull();

    const [registration] = await db.select().from(registrations);
    expect(registration.snapshot_nama).toBe("Atlet Satu");
    expect(registration.snapshot_nik).toBe("1111111111111111");
    expect(registration.snapshot_jenkel).toBe("Putra");
    expect(registration.snapshot_ttl).toBe("Bandung, 01-01-2010");
    expect(registration.snapshot_sekolah).toBe("SMP 1");

    const [entry] = await db.select().from(invoices);
    expect(entry.amount).toBe(100000);
    expect(entry.status).toBe("unpaid");

    const [sportClass] = await db
      .select()
      .from(event_tanding_classes)
      .where(eq(event_tanding_classes.id, "c1"));
    expect(sportClass.used_count).toBe(1);

    const claims = await db
      .select()
      .from(event_athlete_claims)
      .where(eq(event_athlete_claims.event_id, "e1"));
    expect(claims).toHaveLength(1);
    expect(claims[0].nik).toBe("1111111111111111");
    expect(claims[0].scope_key).toBe("tanding");

    const logs = await db
      .select()
      .from(audit_logs)
      .where(eq(audit_logs.action, "registration.submit"));
    expect(logs).toHaveLength(1);
  });

  test("kontingen dan pelatih disimpan sekali per pengajuan lalu disalin ke snapshot", async () => {
    const result = await submitRegistration({
      userId: "u1",
      eventId: "e1",
      kontingen: "  PAC Kejajar  ",
      pelatih: "  Pelatih Satu  ",
      noPelatih: "  081234567890  ",
      athletes: [
        selection("a1", [{ discipline: "tanding", classId: "c1" }]),
        selection("a2", [{ discipline: "tanding", classId: "c1" }]),
      ],
      now: new Date(NOW),
      db,
    });

    const [submission] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, result.submissionId));
    expect(submission.kontingen).toBe("PAC Kejajar");
    expect(submission.pelatih).toBe("Pelatih Satu");
    expect(submission.no_pelatih).toBe("081234567890");

    const rows = await db
      .select()
      .from(registrations)
      .where(eq(registrations.submission_id, result.submissionId));
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.snapshot_kontingen).toBe("PAC Kejajar");
      expect(row.snapshot_pelatih).toBe("Pelatih Satu");
      expect(row.snapshot_no_pelatih).toBe("081234567890");
    }
  });

  test("fee memakai override bila ada", async () => {
    const result = await submit([
      selection("a1", [{ discipline: "tanding", classId: "c4" }]),
    ]);

    expect(result.amount).toBe(75000);
  });

  test("kuota penuh menggagalkan seluruh batch", async () => {
    await expect(
      submit([selection("a1", [{ discipline: "tanding", classId: "c-full" }])]),
    ).rejects.toThrow(RegistrationQuotaError);

    expect(await db.select().from(submissions)).toHaveLength(0);
    expect(await db.select().from(registrations)).toHaveLength(0);
    expect(await db.select().from(invoices)).toHaveLength(0);
    expect(
      await db
        .select()
        .from(event_athlete_claims)
        .where(eq(event_athlete_claims.event_id, "e1")),
    ).toHaveLength(0);
  });

  test("klaim NIK bentrok menggagalkan seluruh batch", async () => {
    await submit([selection("a1", [{ discipline: "tanding", classId: "c1" }])]);

    await expect(
      submit([selection("a1", [{ discipline: "tanding", classId: "c1" }])]),
    ).rejects.toThrow(RegistrationClaimError);

    expect(await db.select().from(submissions)).toHaveLength(1);
    expect(await db.select().from(invoices)).toHaveLength(1);
    const [sportClass] = await db
      .select()
      .from(event_tanding_classes)
      .where(eq(event_tanding_classes.id, "c1"));
    expect(sportClass.used_count).toBe(1);
  });

  test("submit pertama membekukan config dan menulis audit freeze", async () => {
    await submit([selection("a1", [{ discipline: "tanding", classId: "c1" }])]);

    const [event] = await db.select().from(events).where(eq(events.id, "e1"));
    expect(event.config_frozen_at).not.toBeNull();

    const freezeLogs = await db
      .select()
      .from(audit_logs)
      .where(eq(audit_logs.action, "event.freeze_config"));
    expect(freezeLogs).toHaveLength(1);
  });

  test("draft tidak mengklaim NIK dan tidak memakai kuota", async () => {
    const draft = await saveDraft({
      userId: "u1",
      eventId: "e1",
      athletes: [selection("a1", [{ discipline: "tanding", classId: "c1" }])],
      now: new Date(NOW),
      db,
    });

    const [submission] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, draft.submissionId));
    expect(submission.status).toBe("draft");

    expect(
      await db
        .select()
        .from(event_athlete_claims)
        .where(eq(event_athlete_claims.event_id, "e1")),
    ).toHaveLength(0);

    const [sportClass] = await db
      .select()
      .from(event_tanding_classes)
      .where(eq(event_tanding_classes.id, "c1"));
    expect(sportClass.used_count).toBe(0);
    expect(await db.select().from(invoices)).toHaveLength(0);
  });

  test("draft menyimpan kontingen dan pelatih per pengajuan", async () => {
    const draft = await saveDraft({
      userId: "u1",
      eventId: "e1",
      kontingen: "PAC Draft",
      pelatih: "Pelatih Draft",
      noPelatih: "081200000000",
      athletes: [selection("a1", [{ discipline: "tanding", classId: "c1" }])],
      now: new Date(NOW),
      db,
    });

    const [submission] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, draft.submissionId));
    expect(submission.kontingen).toBe("PAC Draft");
    expect(submission.pelatih).toBe("Pelatih Draft");
    expect(submission.no_pelatih).toBe("081200000000");

    const [registration] = await db
      .select()
      .from(registrations)
      .where(eq(registrations.submission_id, draft.submissionId));
    expect(registration.snapshot_kontingen).toBe("PAC Draft");
    expect(registration.snapshot_pelatih).toBe("Pelatih Draft");
    expect(registration.snapshot_no_pelatih).toBe("081200000000");
  });

  test("menyimpan ulang draft tanpa field shared tidak menghapus data lama", async () => {
    const draft = await saveDraft({
      userId: "u1",
      eventId: "e1",
      kontingen: "PAC Draft",
      pelatih: "Pelatih Draft",
      noPelatih: "081200000000",
      athletes: [selection("a1", [{ discipline: "tanding", classId: "c1" }])],
      now: new Date(NOW),
      db,
    });

    await saveDraft({
      userId: "u1",
      eventId: "e1",
      submissionId: draft.submissionId,
      athletes: [selection("a1", [{ discipline: "tanding", classId: "c1" }])],
      now: new Date(NOW),
      db,
    });

    const [submission] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, draft.submissionId));
    expect(submission.kontingen).toBe("PAC Draft");
    expect(submission.pelatih).toBe("Pelatih Draft");
    expect(submission.no_pelatih).toBe("081200000000");

    const [registration] = await db
      .select()
      .from(registrations)
      .where(eq(registrations.submission_id, draft.submissionId));
    expect(registration.snapshot_kontingen).toBe("PAC Draft");
    expect(registration.snapshot_pelatih).toBe("Pelatih Draft");
    expect(registration.snapshot_no_pelatih).toBe("081200000000");
  });

  test("submit dari draft memakai submission yang sama", async () => {
    const draft = await saveDraft({
      userId: "u1",
      eventId: "e1",
      athletes: [selection("a1", [{ discipline: "tanding", classId: "c1" }])],
      now: new Date(NOW),
      db,
    });

    const result = await submitRegistration({
      userId: "u1",
      eventId: "e1",
      submissionId: draft.submissionId,
      kontingen: "PAC Uji",
      pelatih: "Pelatih Uji",
      noPelatih: "081200000001",
      athletes: [selection("a1", [{ discipline: "tanding", classId: "c1" }])],
      now: new Date(NOW),
      db,
    });

    expect(result.submissionId).toBe(draft.submissionId);
    expect(await db.select().from(registrations)).toHaveLength(1);
  });

  test("dua submit paralel menghasilkan nomor invoice berbeda dan seq tepat dua", async () => {
    const [first, second] = await Promise.all([
      submit([selection("a1", [{ discipline: "tanding", classId: "c1" }])]),
      submit([selection("a2", [{ discipline: "tanding", classId: "c1" }])]),
    ]);

    const numbers = [first.invoiceNumber, second.invoiceNumber].sort();
    expect(numbers[0]).toBe("INV/event-daftar/1");
    expect(numbers[1]).toBe("INV/event-daftar/2");

    const [event] = await db.select().from(events).where(eq(events.id, "e1"));
    expect(event.invoice_seq).toBe(2);

    const allInvoices = await db.select().from(invoices);
    expect(allInvoices).toHaveLength(2);
  });

  test("seni tim menyimpan anggota dan klaim semua NIK", async () => {
    await submit([
      selection("a1", [
        {
          discipline: "seni",
          seniCategoryId: "s2",
          participantIds: ["a1", "a2"],
        },
      ]),
    ]);

    const [entry] = await db.select().from(registrations);
    expect(entry).toBeDefined();

    const claims = await db
      .select()
      .from(event_athlete_claims)
      .where(eq(event_athlete_claims.scope_key, "seni:single"));
    expect(claims).toHaveLength(2);
  });

  test("submit ditolak bila seleksi tidak punya entry", async () => {
    await expect(
      submit([selection("a1", [])]),
    ).rejects.toThrow();
  });

  test("atlet milik akun lain ditolak", async () => {
    await expect(
      submit(
        [selection("a3", [{ discipline: "tanding", classId: "c1" }])],
        "u1",
      ),
    ).rejects.toThrow();
  });

  test("menyimpan nama tim pada submission", async () => {
    const result = await submitRegistration({
      userId: "u1",
      eventId: "e1",
      teamName: "Tim Tieng",
      kontingen: "PAC Uji",
      pelatih: "Pelatih Uji",
      noPelatih: "081200000001",
      athletes: [selection("a1", [{ discipline: "tanding", classId: "c1" }])],
      now: new Date(NOW),
      db,
    });

    const [submission] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, result.submissionId));
    expect(submission.team_name).toBe("Tim Tieng");
  });

  test("nama tim tersimpan pada draft", async () => {
    const draft = await saveDraft({
      userId: "u1",
      eventId: "e1",
      teamName: "Tim Sembungan",
      athletes: [selection("a1", [{ discipline: "tanding", classId: "c1" }])],
      now: new Date(NOW),
      db,
    });

    const [submission] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, draft.submissionId));
    expect(submission.team_name).toBe("Tim Sembungan");
  });

  test("nama tim dibatasi 100 karakter", async () => {
    const result = await submitRegistration({
      userId: "u1",
      eventId: "e1",
      teamName: "T".repeat(150),
      kontingen: "PAC Uji",
      pelatih: "Pelatih Uji",
      noPelatih: "081200000001",
      athletes: [selection("a1", [{ discipline: "tanding", classId: "c1" }])],
      now: new Date(NOW),
      db,
    });

    const [submission] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, result.submissionId));
    expect(submission.team_name).toHaveLength(100);
  });

  test("event wajib surat menolak submit tanpa surat", async () => {
    await db
      .update(events)
      .set({ recommendation_letter_required: 1 })
      .where(eq(events.id, "e1"));

    await expect(
      submit([selection("a1", [{ discipline: "tanding", classId: "c1" }])]),
    ).rejects.toThrow(/surat rekomendasi/i);
  });

  test("event wajib surat menautkan file surat ke submission", async () => {
    await db
      .update(events)
      .set({ recommendation_letter_required: 1 })
      .where(eq(events.id, "e1"));
    await db.insert(files).values({
      id: "f-letter",
      uploader_user_id: "u1",
      organizer_id: "o1",
      event_id: "e1",
      kind: "recommendation_letter",
      telegram_chat_id: "chat",
      telegram_message_id: "1",
      telegram_file_id: "tg-file",
      mime: "application/pdf",
      size_bytes: 1024,
      sha256: "sha",
      created_at: NOW,
    });

    const result = await submitRegistration({
      userId: "u1",
      eventId: "e1",
      kontingen: "PAC Uji",
      pelatih: "Pelatih Uji",
      noPelatih: "081200000001",
      athletes: [selection("a1", [{ discipline: "tanding", classId: "c1" }])],
      recommendationFileId: "f-letter",
      now: new Date(NOW),
      db,
    });

    const [submission] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, result.submissionId));
    expect(submission.recommendation_file_id).toBe("f-letter");
  });

  test("event opsional tetap bisa submit tanpa surat", async () => {
    const result = await submit([
      selection("a1", [{ discipline: "tanding", classId: "c1" }]),
    ]);
    const [submission] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, result.submissionId));
    expect(submission.recommendation_file_id).toBeNull();
  });

  test("single_entry mengizinkan anggota tim murni", async () => {
    await setScope("single_entry");
    const result = await submit([
      selection("a1", [
        {
          discipline: "seni",
          seniCategoryId: "s2",
          participantIds: ["a1", "a2"],
        },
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
    expect(claims[0].registration_entry_id).toBe(
      claims[1].registration_entry_id,
    );
  });

  test("single_entry menolak atlet tanpa entri yang bukan anggota tim", async () => {
    await setScope("single_entry");
    await expect(
      submit([
        selection("a1", [{ discipline: "tanding", classId: "c1" }]),
        selection("a2", []),
      ]),
    ).rejects.toThrow(RegistrationValidationError);
  });

  test("single_entry menolak atlet dengan tanding dan seni", async () => {
    await setScope("single_entry");
    await expect(
      submit([
        selection("a1", [
          { discipline: "tanding", classId: "c1" },
          {
            discipline: "seni",
            seniCategoryId: "s1",
            participantIds: ["a1"],
          },
        ]),
      ]),
    ).rejects.toThrow(RegistrationValidationError);
  });

  test("nilai cakupan tak dikenal diperlakukan open", async () => {
    await setScope("tidak_dikenal");
    const result = await submit([
      selection("a1", [
        { discipline: "tanding", classId: "c1" },
        {
          discipline: "seni",
          seniCategoryId: "s1",
          participantIds: ["a1"],
        },
      ]),
    ]);
    expect(result.submissionId).toBeTruthy();
  });

  test("single_entry menolak entri kedua lewat pengajuan terpisah", async () => {
    await setScope("single_entry");
    await submit([
      selection("a1", [{ discipline: "tanding", classId: "c1" }]),
    ]);

    await expect(
      submit([selection("a1", [{ discipline: "tanding", classId: "c4" }])]),
    ).rejects.toThrow(/sudah terdaftar|satu kategori/i);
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
      selection("a1", [{ discipline: "tanding", classId: "c4" }]),
    ]);
    expect(second.submissionId).toBeTruthy();
  });

  test("single_entry menolak NIK yang sama dari akun lain", async () => {
    await setScope("single_entry");
    await submit([
      selection("a1", [{ discipline: "tanding", classId: "c1" }]),
    ]);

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
        [selection("a-x", [{ discipline: "tanding", classId: "c4" }])],
        "u2",
      ),
    ).rejects.toThrow(/sudah terdaftar|satu kategori/i);
  });

  test("open tetap membuat baris registrasi untuk anggota tim murni", async () => {
    await setScope("open");
    const draft = await saveDraft({
      userId: "u1",
      eventId: "e1",
      athletes: [
        selection("a1", [
          {
            discipline: "seni",
            seniCategoryId: "s2",
            participantIds: ["a1", "a2"],
          },
        ]),
        selection("a2", []),
      ],
      now: new Date(NOW),
      db,
    });

    const rows = await db
      .select()
      .from(registrations)
      .where(eq(registrations.submission_id, draft.submissionId));
    expect(rows.map((row) => row.athlete_profile_id).sort()).toEqual([
      "a1",
      "a2",
    ]);
  });

  test("open tetap menolak anggota tim murni saat submit", async () => {
    await setScope("open");
    await expect(
      submit([
        selection("a1", [
          {
            discipline: "seni",
            seniCategoryId: "s2",
            participantIds: ["a1", "a2"],
          },
        ]),
        selection("a2", []),
      ]),
    ).rejects.toThrow(RegistrationValidationError);
  });
});
describe("validasi final pendaftaran", () => {
  test("kontingen wajib saat submit, tetapi draft boleh kosong", async () => {
    const draft = await saveDraft({
      userId: "u1",
      eventId: "e1",
      athletes: [selection("a1", [{ discipline: "tanding", classId: "c1" }])],
      now: new Date(NOW),
      db,
    });
    expect(draft.submissionId).toBeTruthy();

    await expect(
      submitRegistration({
        userId: "u1",
        eventId: "e1",
        kontingen: "   ",
        pelatih: "Pelatih Uji",
        noPelatih: "081200000001",
        athletes: [selection("a1", [{ discipline: "tanding", classId: "c1" }])],
        now: new Date(NOW),
        db,
      }),
    ).rejects.toThrow("Kontingen wajib diisi.");
  });

  test("pelatih dan no. pelatih wajib saat submit, draft tetap boleh kosong", async () => {
    const draft = await saveDraft({
      userId: "u1",
      eventId: "e1",
      athletes: [selection("a1", [{ discipline: "tanding", classId: "c1" }])],
      now: new Date(NOW),
      db,
    });
    expect(draft.submissionId).toBeTruthy();

    await expect(
      submitRegistration({
        userId: "u1",
        eventId: "e1",
        kontingen: "PAC Uji",
        pelatih: "   ",
        noPelatih: "   ",
        athletes: [selection("a1", [{ discipline: "tanding", classId: "c1" }])],
        now: new Date(NOW),
        db,
      }),
    ).rejects.toThrow("Pelatih wajib diisi.");

    await expect(
      submitRegistration({
        userId: "u1",
        eventId: "e1",
        kontingen: "PAC Uji",
        pelatih: "   ",
        noPelatih: "   ",
        athletes: [selection("a1", [{ discipline: "tanding", classId: "c1" }])],
        now: new Date(NOW),
        db,
      }),
    ).rejects.toThrow("No. pelatih wajib diisi.");
  });

  test("kelas sekolah wajib dan mengikuti rentang kategori usia", async () => {
    await db.insert(event_age_categories).values({
      id: "ac-pra",
      event_id: "e1",
      name: "Pra Remaja",
      created_at: NOW,
      updated_at: NOW,
    });
    await db.insert(event_tanding_classes).values({
      id: "c-pra",
      event_id: "e1",
      age_category_id: "ac-pra",
      jenkel: "Putra",
      name: "Kelas Pra A",
      quota: 10,
      used_count: 0,
      created_at: NOW,
      updated_at: NOW,
    });

    await expect(
      submit([
        selection("a1", [{ discipline: "tanding", classId: "c-pra" }]),
      ]),
    ).rejects.toThrow(/Kelas sekolah/);

    await db
      .update(athlete_profiles)
      .set({ kelas_sekolah: 4 })
      .where(eq(athlete_profiles.id, "a1"));
    await expect(
      submit([
        selection("a1", [{ discipline: "tanding", classId: "c-pra" }]),
      ]),
    ).rejects.toThrow(/Kelas sekolah/);

    await db
      .update(athlete_profiles)
      .set({ kelas_sekolah: 2 })
      .where(eq(athlete_profiles.id, "a1"));
    const ok = await submit([
      selection("a1", [{ discipline: "tanding", classId: "c-pra" }]),
    ]);
    expect(ok.submissionId).toBeTruthy();
  });

  test("nama tim wajib untuk entri tim seni", async () => {
    await expect(
      submitRegistration({
        userId: "u1",
        eventId: "e1",
        kontingen: "PAC Uji",
        pelatih: "Pelatih Uji",
        noPelatih: "081200000001",
        athletes: [
          selection("a1", [
            {
              discipline: "seni",
              seniCategoryId: "s2",
              participantIds: ["a1", "a2"],
            },
          ]),
        ],
        now: new Date(NOW),
        db,
      }),
    ).rejects.toThrow("Nama tim wajib diisi");
  });
});
