import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import {
  athlete_profiles,
  audit_logs,
  event_age_categories,
  event_athlete_claims,
  event_tanding_classes,
  events,
  invoices,
  organizer_members,
  organizers,
  registration_entries,
  registrations,
  submissions,
  users,
} from "../../lib/db/schema";
import { recomputeSubmissionStatus } from "../../lib/registration/submit";
import {
  RegistrationStateError,
  rejectRegistration,
  releaseRegistration,
  verifyRegistration,
} from "../../lib/registration/release";

const NOW = "2026-06-01T00:00:00.000Z";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);

  await db.insert(users).values([
    {
      id: "u1",
      username: "verif.satu",
      password_hash: "scrypt$contoh",
      display_name: "Pendaftar",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "owner",
      username: "verif.owner",
      password_hash: "scrypt$contoh",
      display_name: "Owner",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(organizers).values({
    id: "o1",
    name: "Organizer Verif",
    slug: "organizer-verif",
    status: "approved",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(organizer_members).values({
    id: "m1",
    organizer_id: "o1",
    user_id: "owner",
    role: "owner",
    created_at: NOW,
  });

  await db.insert(events).values({
    id: "e1",
    organizer_id: "o1",
    slug: "event-verif",
    name: "Event Verif",
    status: "published",
    fee_per_entry: 100000,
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
  await db.insert(event_tanding_classes).values({
    id: "c1",
    event_id: "e1",
    age_category_id: "ac1",
    jenkel: "Putra",
    name: "Kelas Bebas",
    quota: 5,
    used_count: 2,
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(athlete_profiles).values([
    {
      id: "a1",
      user_id: "u1",
      nik: "1111111111111111",
      nama: "Atlet Satu",
      jenkel: "Putra",
      ttl: "Bandung, 01-01-2010",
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
  ]);

  await db.insert(submissions).values({
    id: "s1",
    event_id: "e1",
    user_id: "u1",
    status: "submitted",
    submitted_at: NOW,
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(invoices).values({
    id: "i1",
    submission_id: "s1",
    number: "INV/event-verif/1",
    amount: 200000,
    status: "paid",
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(registrations).values([
    {
      id: "r1",
      submission_id: "s1",
      event_id: "e1",
      athlete_profile_id: "a1",
      snapshot_nama: "Atlet Satu",
      snapshot_nik: "1111111111111111",
      snapshot_jenkel: "Putra",
      status: "submitted",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "r2",
      submission_id: "s1",
      event_id: "e1",
      athlete_profile_id: "a2",
      snapshot_nama: "Atlet Dua",
      snapshot_nik: "2222222222222222",
      snapshot_jenkel: "Putra",
      status: "submitted",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(registration_entries).values([
    {
      id: "en1",
      registration_id: "r1",
      discipline: "tanding",
      tanding_class_id: "c1",
      snapshot_category_name: "Kelas Bebas",
      snapshot_age_category: "Dewasa",
      snapshot_jenkel: "Putra",
      fee_amount: 100000,
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "en2",
      registration_id: "r2",
      discipline: "tanding",
      tanding_class_id: "c1",
      snapshot_category_name: "Kelas Bebas",
      snapshot_age_category: "Dewasa",
      snapshot_jenkel: "Putra",
      fee_amount: 100000,
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(event_athlete_claims).values([
    {
      id: "cl1",
      event_id: "e1",
      nik: "1111111111111111",
      scope_key: "tanding:c1",
      registration_entry_id: "en1",
      created_at: NOW,
    },
    {
      id: "cl2",
      event_id: "e1",
      nik: "2222222222222222",
      scope_key: "tanding:c1",
      registration_entry_id: "en2",
      created_at: NOW,
    },
  ]);
});

async function usedCount() {
  const [row] = await db
    .select()
    .from(event_tanding_classes)
    .where(eq(event_tanding_classes.id, "c1"));
  return row.used_count;
}

async function registrationStatus(id: string) {
  const [row] = await db
    .select()
    .from(registrations)
    .where(eq(registrations.id, id));
  return row.status;
}

async function auditCount(action: string) {
  const rows = await db
    .select()
    .from(audit_logs)
    .where(eq(audit_logs.action, action));
  return rows.length;
}

describe("verifikasi registrasi", () => {
  test("reject melepas kuota & klaim dan menulis audit", async () => {
    await rejectRegistration("r1", "Data tidak sesuai", {
      actorUserId: "owner",
      db,
    });

    expect(await usedCount()).toBe(1);
    expect(await registrationStatus("r1")).toBe("rejected");

    const claims = await db
      .select()
      .from(event_athlete_claims)
      .where(eq(event_athlete_claims.registration_entry_id, "en1"));
    expect(claims).toHaveLength(0);
    expect(await auditCount("registration.reject")).toBe(1);
  });

  test("reject dua kali tidak mengurangi kuota dua kali", async () => {
    await rejectRegistration("r1", "Data tidak sesuai", {
      actorUserId: "owner",
      db,
    });
    await rejectRegistration("r1", "Data tidak sesuai", {
      actorUserId: "owner",
      db,
    });

    expect(await usedCount()).toBe(1);
    expect(await auditCount("registration.reject")).toBe(1);
  });

  test("reject wajib alasan", async () => {
    await expect(
      rejectRegistration("r1", "  ", { actorUserId: "owner", db }),
    ).rejects.toThrow(RegistrationStateError);
  });

  test("verify menulis audit dan status submission tetap submitted bila ada yang submitted", async () => {
    await verifyRegistration("r1", { actorUserId: "owner", db });

    expect(await registrationStatus("r1")).toBe("verified");
    expect(await auditCount("registration.verify")).toBe(1);
    expect(await recomputeSubmissionStatus("s1", db)).toBe("submitted");
  });

  test("1 verified + 1 rejected → completed", async () => {
    await verifyRegistration("r1", { actorUserId: "owner", db });
    await rejectRegistration("r2", "Tidak sesuai", {
      actorUserId: "owner",
      db,
    });

    expect(await recomputeSubmissionStatus("s1", db)).toBe("completed");
  });

  test("semua rejected → rejected", async () => {
    await rejectRegistration("r1", "Satu", { actorUserId: "owner", db });
    await rejectRegistration("r2", "Dua", { actorUserId: "owner", db });

    expect(await recomputeSubmissionStatus("s1", db)).toBe("rejected");
  });

  test("semua cancelled → cancelled", async () => {
    await db
      .update(registrations)
      .set({ status: "cancelled" })
      .where(eq(registrations.submission_id, "s1"));

    expect(await recomputeSubmissionStatus("s1", db)).toBe("cancelled");
  });

  test("submission yang sudah cancelled tidak berubah setelah recompute", async () => {
    await db
      .update(submissions)
      .set({ status: "cancelled" })
      .where(eq(submissions.id, "s1"));

    expect(await recomputeSubmissionStatus("s1", db)).toBe("cancelled");
  });

  test("verify registrasi yang sudah rejected ditolak", async () => {
    await rejectRegistration("r1", "Tidak sesuai", {
      actorUserId: "owner",
      db,
    });

    await expect(
      verifyRegistration("r1", { actorUserId: "owner", db }),
    ).rejects.toThrow(RegistrationStateError);
  });

  test("releaseRegistration hanya melepas sekali", async () => {
    await releaseRegistration("r1", { db });
    await releaseRegistration("r1", { db });

    expect(await usedCount()).toBe(1);
  });

  test("bukan anggota organizer tidak bisa verifikasi", async () => {
    await expect(
      verifyRegistration("r1", { actorUserId: "u1", db }),
    ).rejects.toThrow();
  });
});