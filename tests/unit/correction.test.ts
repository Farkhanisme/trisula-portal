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
  organizer_members,
  organizers,
  registration_entries,
  registrations,
  submissions,
  users,
} from "../../lib/db/schema";
import {
  RegistrationStateError,
  correctEntry,
} from "../../lib/registration/release";

const NOW = "2026-06-01T00:00:00.000Z";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);

  await db.insert(users).values([
    {
      id: "u1",
      username: "koreksi.satu",
      password_hash: "scrypt$contoh",
      display_name: "Pendaftar",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "owner",
      username: "koreksi.owner",
      password_hash: "scrypt$contoh",
      display_name: "Owner",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(organizers).values({
    id: "o1",
    name: "Organizer Koreksi",
    slug: "organizer-koreksi",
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
    slug: "event-koreksi",
    name: "Event Koreksi",
    status: "registration_closed",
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

  await db.insert(event_tanding_classes).values([
    {
      id: "c1",
      event_id: "e1",
      age_category_id: "ac1",
      jenkel: "Putra",
      name: "Kelas Lama",
      quota: 5,
      used_count: 1,
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "c2",
      event_id: "e1",
      age_category_id: "ac1",
      jenkel: "Putra",
      name: "Kelas Penuh",
      quota: 1,
      used_count: 1,
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "c3",
      event_id: "e1",
      age_category_id: "ac1",
      jenkel: "Putra",
      name: "Kelas Baru",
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
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(submissions).values({
    id: "s1",
    event_id: "e1",
    user_id: "u1",
    status: "submitted",
    submitted_at: NOW,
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
    status: "submitted",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(registration_entries).values({
    id: "en1",
    registration_id: "r1",
    discipline: "tanding",
    tanding_class_id: "c1",
    snapshot_category_name: "Kelas Lama",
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

async function classUsed(id: string) {
  const [row] = await db
    .select()
    .from(event_tanding_classes)
    .where(eq(event_tanding_classes.id, id));
  return row.used_count;
}

async function entry() {
  const [row] = await db
    .select()
    .from(registration_entries)
    .where(eq(registration_entries.id, "en1"));
  return row;
}

describe("koreksi entry", () => {
  test("koreksi memindahkan kuota, klaim, dan snapshot", async () => {
    await correctEntry("en1", "c3", { actorUserId: "owner", db });

    expect(await classUsed("c1")).toBe(0);
    expect(await classUsed("c3")).toBe(1);

    const row = await entry();
    expect(row.tanding_class_id).toBe("c3");
    expect(row.snapshot_category_name).toBe("Kelas Baru");

    const claims = await db
      .select()
      .from(event_athlete_claims)
      .where(eq(event_athlete_claims.registration_entry_id, "en1"));
    expect(claims).toHaveLength(1);
    expect(claims[0].scope_key).toBe("tanding:c3");

    const audits = await db
      .select()
      .from(audit_logs)
      .where(eq(audit_logs.action, "registration.correct"));
    expect(audits).toHaveLength(1);

    const [athlete] = await db
      .select()
      .from(athlete_profiles)
      .where(eq(athlete_profiles.id, "a1"));
    expect(athlete.nama).toBe("Atlet Satu");
    expect(athlete.nik).toBe("1111111111111111");
  });

  test("koreksi ke kategori penuh gagal utuh", async () => {
    await expect(
      correctEntry("en1", "c2", { actorUserId: "owner", db }),
    ).rejects.toThrow(RegistrationStateError);

    expect(await classUsed("c1")).toBe(1);
    expect(await classUsed("c2")).toBe(1);
    expect(await classUsed("c3")).toBe(0);

    const row = await entry();
    expect(row.tanding_class_id).toBe("c1");

    const claims = await db
      .select()
      .from(event_athlete_claims)
      .where(eq(event_athlete_claims.registration_entry_id, "en1"));
    expect(claims).toHaveLength(1);
    expect(claims[0].scope_key).toBe("tanding:c1");
  });

  test("bukan anggota organizer tidak bisa mengoreksi", async () => {
    await expect(
      correctEntry("en1", "c3", { actorUserId: "u1", db }),
    ).rejects.toThrow();
  });
});