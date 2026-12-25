import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import {
  athlete_profiles,
  event_age_categories,
  event_athlete_claims,
  event_tanding_classes,
  events,
  files,
  invoices,
  organizer_members,
  organizers,
  registration_entries,
  registrations,
  submissions,
  users,
} from "../../lib/db/schema";
import {
  SubmissionNotFoundError,
  SubmissionStateError,
  updateSubmission,
} from "../../lib/registration/update";

const NOW = "2026-06-01T00:00:00.000Z";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);

  await db.insert(users).values([
    {
      id: "u1",
      username: "ubah.satu",
      password_hash: "scrypt$contoh",
      display_name: "Pendaftar",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "u2",
      username: "ubah.dua",
      password_hash: "scrypt$contoh",
      display_name: "Lain",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);
  await db.insert(organizers).values({
    id: "o1",
    name: "Organizer Ubah",
    slug: "organizer-ubah",
    status: "approved",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(organizer_members).values({
    id: "m1",
    organizer_id: "o1",
    user_id: "u1",
    role: "owner",
    created_at: NOW,
  });
  await db.insert(events).values({
    id: "e1",
    organizer_id: "o1",
    slug: "event-ubah",
    name: "Event Ubah",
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
      name: "Kelas C1",
      quota: 5,
      used_count: 1,
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "c3",
      event_id: "e1",
      age_category_id: "ac1",
      jenkel: "Putra",
      name: "Kelas C3",
      quota: 5,
      used_count: 0,
      created_at: NOW,
      updated_at: NOW,
    },
  ]);
  await db.insert(athlete_profiles).values({
    id: "a1",
    user_id: "u1",
    nik: "1111111111111111",
    nama: "Atlet Satu",
    jenkel: "Putra",
    ttl: "Bandung, 01-01-2010",
    sekolah: "SMP 1",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(submissions).values({
    id: "s1",
    event_id: "e1",
    user_id: "u1",
    kontingen: "PAC Awal",
    pelatih: "Pelatih Awal",
    no_pelatih: "081200000000",
    status: "submitted",
    submitted_at: NOW,
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(invoices).values({
    id: "i1",
    submission_id: "s1",
    number: "INV/event-ubah/1",
    amount: 100000,
    status: "unpaid",
    version: 1,
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(registrations).values({
    id: "r1",
    submission_id: "s1",
    event_id: "e1",
    athlete_profile_id: "a1",
    snapshot_nama: "Atlet Satu",
    snapshot_nik: "1111111111111111",
    snapshot_jenkel: "Putra",
    snapshot_ttl: "Bandung, 01-01-2010",
    snapshot_kontingen: "PAC Awal",
    snapshot_pelatih: "Pelatih Awal",
    snapshot_no_pelatih: "081200000000",
    status: "submitted",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(registration_entries).values({
    id: "en1",
    registration_id: "r1",
    discipline: "tanding",
    tanding_class_id: "c1",
    snapshot_category_name: "Kelas C1",
    snapshot_age_category: "Dewasa",
    snapshot_jenkel: "Putra",
    fee_amount: 100000,
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(event_athlete_claims).values({
    id: "cl1",
    event_id: "e1",
    nik: "1111111111111111",
    scope_key: "tanding:c1",
    registration_entry_id: "en1",
    created_at: NOW,
  });
});

function selection(classId: string) {
  return [
    {
      athleteId: "a1",
      entries: [{ discipline: "tanding" as const, classId }],
    },
  ];
}

describe("updateSubmission", () => {
  test("single_entry tidak menghitung entri pengajuan sendiri saat edit", async () => {
    await db
      .update(events)
      .set({ registration_scope: "single_entry" })
      .where(eq(events.id, "e1"));

    const result = await updateSubmission("s1", {
      userId: "u1",
      athletes: selection("c1"),
      now: new Date(NOW),
      db,
    });

    expect(result.amount).toBe(100000);
  });

  test("memperbarui kontingen dan pelatih sekali untuk semua snapshot", async () => {
    await updateSubmission("s1", {
      userId: "u1",
      kontingen: "  PAC Baru  ",
      pelatih: "  Pelatih Baru  ",
      noPelatih: "  081298765432  ",
      athletes: selection("c1"),
      now: new Date(NOW),
      db,
    });

    const [submission] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, "s1"));
    expect(submission.kontingen).toBe("PAC Baru");
    expect(submission.pelatih).toBe("Pelatih Baru");
    expect(submission.no_pelatih).toBe("081298765432");

    const [registration] = await db
      .select()
      .from(registrations)
      .where(eq(registrations.submission_id, "s1"));
    expect(registration.snapshot_kontingen).toBe("PAC Baru");
    expect(registration.snapshot_pelatih).toBe("Pelatih Baru");
    expect(registration.snapshot_no_pelatih).toBe("081298765432");
  });

  test("tidak menghapus kontingen dan pelatih lama saat input tidak dikirim", async () => {
    await db
      .update(submissions)
      .set({
        kontingen: "PAC Lama",
        pelatih: "Pelatih Lama",
        no_pelatih: "081211112222",
      })
      .where(eq(submissions.id, "s1"));
    await db
      .update(registrations)
      .set({
        snapshot_kontingen: "PAC Lama",
        snapshot_pelatih: "Pelatih Lama",
        snapshot_no_pelatih: "081211112222",
      })
      .where(eq(registrations.id, "r1"));

    await updateSubmission("s1", {
      userId: "u1",
      athletes: selection("c1"),
      now: new Date(NOW),
      db,
    });

    const [submission] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, "s1"));
    expect(submission.kontingen).toBe("PAC Lama");
    expect(submission.pelatih).toBe("Pelatih Lama");
    expect(submission.no_pelatih).toBe("081211112222");

    const [registration] = await db
      .select()
      .from(registrations)
      .where(eq(registrations.submission_id, "s1"));
    expect(registration.snapshot_kontingen).toBe("PAC Lama");
    expect(registration.snapshot_pelatih).toBe("Pelatih Lama");
    expect(registration.snapshot_no_pelatih).toBe("081211112222");
  });

  test("memindahkan kuota & klaim, menghitung ulang amount, dan menaikkan version", async () => {
    const result = await updateSubmission("s1", {
      userId: "u1",
      athletes: selection("c3"),
      now: new Date(NOW),
      db,
    });

    expect(result.amount).toBe(100000);

    const [c1] = await db
      .select()
      .from(event_tanding_classes)
      .where(eq(event_tanding_classes.id, "c1"));
    const [c3] = await db
      .select()
      .from(event_tanding_classes)
      .where(eq(event_tanding_classes.id, "c3"));
    expect(c1.used_count).toBe(0);
    expect(c3.used_count).toBe(1);

    const entries = await db.select().from(registration_entries);
    expect(entries).toHaveLength(1);
    const entry = entries[0];
    expect(entry.tanding_class_id).toBe("c3");
    expect(entry.snapshot_category_name).toBe("Kelas C3");

    const claims = await db
      .select()
      .from(event_athlete_claims)
      .where(eq(event_athlete_claims.registration_entry_id, entry.id));
    expect(claims).toHaveLength(1);
    expect(claims[0].scope_key).toBe("tanding");

    const [invoice] = await db.select().from(invoices).where(eq(invoices.id, "i1"));
    expect(invoice.amount).toBe(100000);
    expect(invoice.version).toBe(2);

    const [registration] = await db
      .select()
      .from(registrations)
      .where(eq(registrations.submission_id, "s1"));
    expect(registration.snapshot_nama).toBe("Atlet Satu");
    expect(registration.snapshot_nik).toBe("1111111111111111");
  });

  test("ditolak saat invoice awaiting_verification atau paid", async () => {
    await db
      .update(invoices)
      .set({ status: "awaiting_verification", proof_file_id: "f1" })
      .where(eq(invoices.id, "i1"));

    await expect(
      updateSubmission("s1", {
        userId: "u1",
        athletes: selection("c3"),
        db,
      }),
    ).rejects.toThrow(SubmissionStateError);
  });

  test("ditolak bila ada registrasi verified/rejected", async () => {
    await db
      .update(registrations)
      .set({ status: "verified" })
      .where(eq(registrations.id, "r1"));

    await expect(
      updateSubmission("s1", {
        userId: "u1",
        athletes: selection("c3"),
        db,
      }),
    ).rejects.toThrow(SubmissionStateError);
  });

  test("invoice rejected masih boleh mengedit entri", async () => {
    await db
      .update(invoices)
      .set({
        status: "rejected",
        proof_file_id: "f1",
        rejection_reason: "Buram",
      })
      .where(eq(invoices.id, "i1"));

    const result = await updateSubmission("s1", {
      userId: "u1",
      athletes: selection("c3"),
      now: new Date(NOW),
      db,
    });

    expect(result.amount).toBe(100000);
    const [invoice] = await db.select().from(invoices).where(eq(invoices.id, "i1"));
    expect(invoice.status).toBe("rejected");
  });

  test("ditolak bila tidak ada entry pada seleksi", async () => {
    await expect(
      updateSubmission("s1", {
        userId: "u1",
        athletes: [{ athleteId: "a1", entries: [] }],
        db,
      }),
    ).rejects.toThrow();
  });

  test("ditolak bila bukan milik pengguna", async () => {
    await db.update(submissions).set({ user_id: "u2" }).where(eq(submissions.id, "s1"));

    await expect(
      updateSubmission("s1", {
        userId: "u1",
        athletes: selection("c3"),
        db,
      }),
    ).rejects.toThrow(SubmissionNotFoundError);
  });

  test("memperbarui nama tim dan surat selama masih editable", async () => {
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

    await updateSubmission("s1", {
      userId: "u1",
      athletes: selection("c3"),
      teamName: "Tim Kejajar",
      recommendationFileId: "f-letter",
      now: new Date(NOW),
      db,
    });

    const [submission] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, "s1"));
    expect(submission.team_name).toBe("Tim Kejajar");
    expect(submission.recommendation_file_id).toBe("f-letter");
  });

  test("event wajib surat menolak update tanpa surat", async () => {
    await db
      .update(events)
      .set({ recommendation_letter_required: 1 })
      .where(eq(events.id, "e1"));

    await expect(
      updateSubmission("s1", {
        userId: "u1",
        athletes: selection("c3"),
        db,
      }),
    ).rejects.toThrow(/surat rekomendasi/i);
  });

  test("menolak update bila pelatih atau no. pelatih kosong", async () => {
    await db
      .update(submissions)
      .set({ pelatih: null, no_pelatih: null })
      .where(eq(submissions.id, "s1"));

    await expect(
      updateSubmission("s1", {
        userId: "u1",
        athletes: selection("c3"),
        db,
      }),
    ).rejects.toThrow(/Pelatih wajib diisi/);

    await expect(
      updateSubmission("s1", {
        userId: "u1",
        athletes: selection("c3"),
        db,
      }),
    ).rejects.toThrow(/No\. pelatih wajib diisi/);
  });

  test("event wajib surat mempertahankan surat lama saat update", async () => {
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
    await db
      .update(submissions)
      .set({ recommendation_file_id: "f-letter" })
      .where(eq(submissions.id, "s1"));
    await db
      .update(events)
      .set({ recommendation_letter_required: 1 })
      .where(eq(events.id, "e1"));

    await updateSubmission("s1", {
      userId: "u1",
      athletes: selection("c3"),
      now: new Date(NOW),
      db,
    });

    const [submission] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, "s1"));
    expect(submission.recommendation_file_id).toBe("f-letter");
  });
});