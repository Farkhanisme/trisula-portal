import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import {
  audit_logs,
  event_age_categories,
  event_tanding_classes,
  events,
  organizer_members,
  organizers,
  users,
} from "../../lib/db/schema";
import {
  ConfigValidationError,
  createAgeCategoriesBulk,
  createTandingClass,
  createTandingClassesBulk,
  updateTandingClass,
} from "../../lib/validation/config";

const NOW = "2026-12-10T00:00:00.000Z";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);

  await db.insert(users).values({
    id: "owner",
    username: "bulk.owner",
    password_hash: "scrypt$contoh",
    display_name: "Owner",
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(organizers).values({
    id: "o1",
    name: "Organizer Bulk",
    slug: "organizer-bulk",
    status: "approved",
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(organizer_members).values({
    id: "m-owner",
    organizer_id: "o1",
    user_id: "owner",
    role: "owner",
    created_at: NOW,
  });

  await db.insert(events).values({
    id: "e1",
    organizer_id: "o1",
    slug: "event-bulk",
    name: "Event Bulk",
    status: "published",
    fee_per_entry: 100000,
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(event_age_categories).values({
    id: "ac1",
    event_id: "e1",
    name: "Dewasa",
    order_index: 0,
    created_at: NOW,
    updated_at: NOW,
  });
});

async function freeze() {
  await db
    .update(events)
    .set({ config_frozen_at: NOW })
    .where(eq(events.id, "e1"));
}

describe("createTandingClassesBulk", () => {
  test("menyimpan banyak kelas dan melewati duplikat case-insensitive", async () => {
    await createTandingClass({
      eventId: "e1",
      actorUserId: "owner",
      ageCategoryId: "ac1",
      jenkel: "Putra",
      name: "kelas a",
      db,
    });

    const result = await createTandingClassesBulk({
      eventId: "e1",
      actorUserId: "owner",
      ageCategoryId: "ac1",
      rows: [
        { name: "Kelas A", jenkel: "Putra", weightMin: 24, weightMax: 26 },
        { name: "Kelas B", jenkel: "Putri", weightMin: 26, weightMax: 28 },
        { name: "Kelas B", jenkel: "Putri", weightMin: 30, weightMax: 32 },
      ],
      db,
    });

    expect(result).toEqual({ created: 1, skipped: 2 });

    const rows = await db
      .select()
      .from(event_tanding_classes)
      .where(eq(event_tanding_classes.event_id, "e1"));
    expect(rows).toHaveLength(2);
    const created = rows.find((row) => row.name === "Kelas B");
    expect(created?.weight_min).toBe(26);
    expect(created?.weight_max).toBe(28);
  });

  test("menolak berat satu sisi", async () => {
    await expect(
      createTandingClassesBulk({
        eventId: "e1",
        actorUserId: "owner",
        ageCategoryId: "ac1",
        rows: [{ name: "Kelas X", jenkel: "Putra", weightMin: 30 }],
        db,
      }),
    ).rejects.toThrow("Berat minimum dan maksimum harus diisi berpasangan");
  });

  test("menolak rentang yang tidak menaik", async () => {
    await expect(
      createTandingClassesBulk({
        eventId: "e1",
        actorUserId: "owner",
        ageCategoryId: "ac1",
        rows: [{ name: "Kelas Y", jenkel: "Putra", weightMin: 30, weightMax: 30 }],
        db,
      }),
    ).rejects.toThrow("Berat minimum harus lebih kecil dari maksimum");
  });

  test("menolak batch kosong", async () => {
    await expect(
      createTandingClassesBulk({
        eventId: "e1",
        actorUserId: "owner",
        ageCategoryId: "ac1",
        rows: [],
        db,
      }),
    ).rejects.toThrow(ConfigValidationError);
  });

  test("create kelas satu per satu juga menolak berat tidak berpasangan", async () => {
    await expect(
      createTandingClass({
        eventId: "e1",
        actorUserId: "owner",
        ageCategoryId: "ac1",
        jenkel: "Putra",
        name: "Kelas X",
        weightMin: 24,
        db,
      }),
    ).rejects.toThrow("Berat minimum dan maksimum harus diisi berpasangan");

    await expect(
      createTandingClass({
        eventId: "e1",
        actorUserId: "owner",
        ageCategoryId: "ac1",
        jenkel: "Putra",
        name: "Kelas Y",
        weightMin: 0,
        weightMax: 24,
        db,
      }),
    ).rejects.toThrow("Berat harus lebih dari nol");

    await expect(
      createTandingClass({
        eventId: "e1",
        actorUserId: "owner",
        ageCategoryId: "ac1",
        jenkel: "Putra",
        name: "Kelas Z",
        weightMin: 24,
        weightMax: 24,
        db,
      }),
    ).rejects.toThrow("Berat minimum harus lebih kecil dari maksimum");
  });

  test("event beku menulis satu audit per kelas baru", async () => {
    await freeze();

    const result = await createTandingClassesBulk({
      eventId: "e1",
      actorUserId: "owner",
      ageCategoryId: "ac1",
      rows: [
        { name: "Kelas A", jenkel: "Putra", weightMin: 24, weightMax: 26 },
        { name: "Kelas A", jenkel: "Putri", weightMin: 24, weightMax: 26 },
      ],
      db,
    });

    expect(result.created).toBe(2);
    const logs = await db
      .select()
      .from(audit_logs)
      .where(eq(audit_logs.action, "event.config_update"));
    expect(logs).toHaveLength(2);
    expect(logs[0].meta_json).toContain("tanding_class");
  });
});

describe("createAgeCategoriesBulk", () => {
  test("melewati duplikat dan melanjutkan order_index", async () => {
    const result = await createAgeCategoriesBulk({
      eventId: "e1",
      actorUserId: "owner",
      names: ["Dewasa", "dewasa", "Remaja", "  "],
      db,
    });

    expect(result).toEqual({ created: 1, skipped: 2 });

    const rows = await db
      .select()
      .from(event_age_categories)
      .where(eq(event_age_categories.event_id, "e1"));
    const remaja = rows.find((row) => row.name === "Remaja");
    expect(remaja?.order_index).toBe(1);
  });
});

describe("updateTandingClass berat", () => {
  test("menolak berat satu sisi dan rentang tidak menaik", async () => {
    const created = await createTandingClass({
      eventId: "e1",
      actorUserId: "owner",
      ageCategoryId: "ac1",
      jenkel: "Putra",
      name: "Kelas A",
      weightMin: 24,
      weightMax: 26,
      db,
    });

    await expect(
      updateTandingClass(
        "e1",
        created.id,
        { actorUserId: "owner", weightMin: 30, weightMax: null },
        db,
      ),
    ).rejects.toThrow("Berat minimum dan maksimum harus diisi berpasangan");

    await expect(
      updateTandingClass(
        "e1",
        created.id,
        { actorUserId: "owner", weightMin: 30, weightMax: 30 },
        db,
      ),
    ).rejects.toThrow("Berat minimum harus lebih kecil dari maksimum");
  });

  test("bisa mengosongkan kedua batas berat", async () => {
    const created = await createTandingClass({
      eventId: "e1",
      actorUserId: "owner",
      ageCategoryId: "ac1",
      jenkel: "Putra",
      name: "Kelas A",
      weightMin: 24,
      weightMax: 26,
      db,
    });

    const row = await updateTandingClass(
      "e1",
      created.id,
      { actorUserId: "owner", weightMin: null, weightMax: null },
      db,
    );

    expect(row.weight_min).toBeNull();
    expect(row.weight_max).toBeNull();
  });
});
