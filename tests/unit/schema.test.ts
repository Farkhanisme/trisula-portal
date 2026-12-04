import { beforeEach, describe, expect, test } from "bun:test";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import {
  athlete_profiles,
  event_age_categories,
  event_athlete_claims,
  event_seni_categories,
  events,
  organizers,
  registration_entries,
  registrations,
  submissions,
  users,
} from "../../lib/db/schema";

const NOW = "2026-12-04T00:00:00.000Z";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);
});

async function insertUser(id: string, username: string) {
  await db.insert(users).values({
    id,
    username,
    password_hash: "scrypt$contoh",
    display_name: `User ${id}`,
    created_at: NOW,
    updated_at: NOW,
  });
}

async function seedClaimParents() {
  await insertUser("u1", "atlet.satu");
  await db.insert(organizers).values({
    id: "o1",
    name: "Organizer Contoh",
    slug: "organizer-contoh",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(events).values({
    id: "e1",
    organizer_id: "o1",
    slug: "event-contoh",
    name: "Event Contoh",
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
  await db.insert(event_seni_categories).values({
    id: "sc1",
    event_id: "e1",
    age_category_id: "ac1",
    jenkel: "Putra",
    name: "Tunggal Putra",
    kategori_seni: "TUNGGAL",
    team_size: 1,
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(athlete_profiles).values({
    id: "a1",
    user_id: "u1",
    nik: "1234567890123456",
    nama: "Atlet Satu",
    jenkel: "Putra",
    ttl: "Jakarta, 01-01-2010",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(submissions).values({
    id: "s1",
    event_id: "e1",
    user_id: "u1",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(registrations).values({
    id: "r1",
    submission_id: "s1",
    event_id: "e1",
    athlete_profile_id: "a1",
    snapshot_nama: "Atlet Satu",
    snapshot_nik: "1234567890123456",
    snapshot_jenkel: "Putra",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(registration_entries).values([
    {
      id: "re1",
      registration_id: "r1",
      discipline: "seni",
      seni_category_id: "sc1",
      snapshot_category_name: "Tunggal Putra",
      snapshot_age_category: "Dewasa",
      snapshot_jenkel: "Putra",
      fee_amount: 0,
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "re2",
      registration_id: "r1",
      discipline: "seni",
      seni_category_id: "sc1",
      snapshot_category_name: "Tunggal Putra",
      snapshot_age_category: "Dewasa",
      snapshot_jenkel: "Putra",
      fee_amount: 0,
      created_at: NOW,
      updated_at: NOW,
    },
  ]);
}

describe("skema database", () => {
  test("users.username unik", async () => {
    await insertUser("u1", "username.sama");

    await expect(insertUser("u2", "username.sama")).rejects.toThrow();
  });

  test("event_athlete_claims unik per (event, nik, scope)", async () => {
    await seedClaimParents();

    await db.insert(event_athlete_claims).values({
      id: "c1",
      event_id: "e1",
      nik: "1234567890123456",
      scope_key: "seni:ALL",
      registration_entry_id: "re1",
      created_at: NOW,
    });

    await expect(
      (async () => {
        await db.insert(event_athlete_claims).values({
          id: "c2",
          event_id: "e1",
          nik: "1234567890123456",
          scope_key: "seni:ALL",
          registration_entry_id: "re2",
          created_at: NOW,
        });
      })(),
    ).rejects.toThrow();
  });

  test("event_seni_categories unik per (event, usia, jenkel, kategori_seni)", async () => {
    await seedClaimParents();

    await expect(
      (async () => {
        await db.insert(event_seni_categories).values({
          id: "sc2",
          event_id: "e1",
          age_category_id: "ac1",
          jenkel: "Putra",
          name: "Nama Tampilan Beda",
          kategori_seni: "TUNGGAL",
          team_size: 1,
          created_at: NOW,
          updated_at: NOW,
        });
      })(),
    ).rejects.toThrow();

    await db.insert(event_seni_categories).values({
      id: "sc3",
      event_id: "e1",
      age_category_id: "ac1",
      jenkel: "Putra",
      name: "Ganda Putra",
      kategori_seni: "GANDA",
      team_size: 2,
      created_at: NOW,
      updated_at: NOW,
    });
  });
});
