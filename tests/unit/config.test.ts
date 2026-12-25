import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import {
  audit_logs,
  event_age_categories,
  event_seni_categories,
  event_tanding_classes,
  events,
  organizer_members,
  organizers,
  submissions,
  users,
} from "../../lib/db/schema";
import {
  ConfigDuplicateError,
  ConfigFrozenError,
  ConfigValidationError,
  EventConfigForbiddenError,
  createAgeCategory,
  createSeniCategory,
  createTandingClass,
  deactivateAgeCategory,
  setRegistrationScope,
  setSeniMode,
  updateAgeCategory,
  updateSeniCategory,
  updateTandingClass,
} from "../../lib/validation/config";

const NOW = "2026-12-04T00:00:00.000Z";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);

  await db.insert(users).values([
    {
      id: "owner",
      username: "config.owner",
      password_hash: "scrypt$contoh",
      display_name: "Owner",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "admin",
      username: "config.admin",
      password_hash: "scrypt$contoh",
      display_name: "Admin",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "outsider",
      username: "config.outsider",
      password_hash: "scrypt$contoh",
      display_name: "Outsider",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(organizers).values({
    id: "o1",
    name: "Organizer Config",
    slug: "organizer-config",
    status: "approved",
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(organizer_members).values([
    {
      id: "m-owner",
      organizer_id: "o1",
      user_id: "owner",
      role: "owner",
      created_at: NOW,
    },
    {
      id: "m-admin",
      organizer_id: "o1",
      user_id: "admin",
      role: "admin",
      created_at: NOW,
    },
  ]);

  await db.insert(events).values({
    id: "e1",
    organizer_id: "o1",
    slug: "event-config",
    name: "Event Config",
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
});

async function freeze() {
  await db
    .update(events)
    .set({ config_frozen_at: NOW })
    .where(eq(events.id, "e1"));
}

async function createClass(name = "Kelas A", feeOverride: number | null = null) {
  return createTandingClass({
    eventId: "e1",
    actorUserId: "owner",
    ageCategoryId: "ac1",
    jenkel: "Putra",
    name,
    feeOverride,
    db,
  });
}

async function audits(action: string) {
  return db.select().from(audit_logs).where(eq(audit_logs.action, action));
}

describe("konfigurasi event", () => {
  test("rename kelas setelah freeze ditolak", async () => {
    const created = await createClass();
    await freeze();

    await expect(
      updateTandingClass(
        "e1",
        created.id,
        { actorUserId: "owner", name: "Kelas B" },
        db,
      ),
    ).rejects.toThrow(ConfigFrozenError);

    expect(created.name).toBe("Kelas A");
  });

  test("tambah kelas setelah freeze diizinkan dan menulis audit", async () => {
    await freeze();

    const created = await createClass("Kelas Baru");

    const [row] = await db
      .select()
      .from(event_tanding_classes)
      .where(eq(event_tanding_classes.id, created.id));
    expect(row.name).toBe("Kelas Baru");

    const logs = await audits("event.config_update");
    expect(logs).toHaveLength(1);
    expect(logs[0].meta_json).toContain("tanding_class");
  });

  test("deactivate kategori setelah freeze diizinkan", async () => {
    await freeze();

    await deactivateAgeCategory("e1", "ac1", { actorUserId: "owner", db });

    const [row] = await db
      .select()
      .from(event_age_categories)
      .where(eq(event_age_categories.id, "ac1"));
    expect(row.is_active).toBe(0);
  });

  test("setRegistrationScope mengubah nilai sebelum beku", async () => {
    await setRegistrationScope("e1", "single_entry", {
      actorUserId: "owner",
      db,
    });
    const [row] = await db.select().from(events).where(eq(events.id, "e1"));
    expect(row.registration_scope).toBe("single_entry");
  });

  test("setRegistrationScope menolak nilai tak dikenal", async () => {
    await expect(
      setRegistrationScope("e1", "bebas" as never, {
        actorUserId: "owner",
        db,
      }),
    ).rejects.toThrow(ConfigValidationError);
  });

  test("setRegistrationScope terkunci setelah pengajuan pertama", async () => {
    await setRegistrationScope("e1", "single_entry", {
      actorUserId: "owner",
      db,
    });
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

  test("seni_mode tidak bisa diubah setelah pengajuan pertama", async () => {
    await setSeniMode("e1", "multiple", { actorUserId: "owner", db });
    const [afterAllowed] = await db
      .select()
      .from(events)
      .where(eq(events.id, "e1"));
    expect(afterAllowed.seni_mode).toBe("multiple");

    await db.insert(submissions).values({
      id: "s1",
      event_id: "e1",
      user_id: "outsider",
      status: "submitted",
      submitted_at: NOW,
      created_at: NOW,
      updated_at: NOW,
    });

    await expect(
      setSeniMode("e1", "single", { actorUserId: "owner", db }),
    ).rejects.toThrow(ConfigFrozenError);

    const [afterRejected] = await db
      .select()
      .from(events)
      .where(eq(events.id, "e1"));
    expect(afterRejected.seni_mode).toBe("multiple");
  });

  test("kategori seni duplikat usia+jenkel+kategori_seni ditolak", async () => {
    await createSeniCategory({
      eventId: "e1",
      actorUserId: "owner",
      ageCategoryId: "ac1",
      jenkel: "Putra",
      name: "Tunggal Putra",
      kategoriSeni: "TUNGGAL",
      teamSize: 1,
      db,
    });

    await expect(
      createSeniCategory({
        eventId: "e1",
        actorUserId: "owner",
        ageCategoryId: "ac1",
        jenkel: "Putra",
        name: "Nama Lain",
        kategoriSeni: "tunggal",
        teamSize: 1,
        db,
      }),
    ).rejects.toThrow(ConfigDuplicateError);

    const rows = await db.select().from(event_seni_categories);
    expect(rows).toHaveLength(1);
  });

  test("perubahan biaya setelah freeze menulis audit dengan nilai lama/baru", async () => {
    const created = await createClass("Kelas A", 100000);
    await freeze();

    await updateTandingClass(
      "e1",
      created.id,
      { actorUserId: "owner", feeOverride: 120000 },
      db,
    );

    const [row] = await db
      .select()
      .from(event_tanding_classes)
      .where(eq(event_tanding_classes.id, created.id));
    expect(row.fee_override).toBe(120000);

    const logs = await audits("event.config_update");
    expect(logs).toHaveLength(1);
    const meta = JSON.parse(String(logs[0].meta_json));
    expect(meta.old_fee).toBe(100000);
    expect(meta.new_fee).toBe(120000);
  });

  test("TUNGGAL wajib team_size 1, BEREGU wajib 3, GANDA ditolak", async () => {
    await expect(
      createSeniCategory({
        eventId: "e1",
        actorUserId: "owner",
        ageCategoryId: "ac1",
        jenkel: "Putra",
        name: "Salah",
        kategoriSeni: "TUNGGAL",
        teamSize: 2,
        db,
      }),
    ).rejects.toThrow(ConfigValidationError);

    await expect(
      createSeniCategory({
        eventId: "e1",
        actorUserId: "owner",
        ageCategoryId: "ac1",
        jenkel: "Putra",
        name: "Ganda",
        kategoriSeni: "GANDA",
        teamSize: 2,
        db,
      }),
    ).rejects.toThrow("Kategori seni hanya TUNGGAL atau BEREGU");

    await expect(
      createSeniCategory({
        eventId: "e1",
        actorUserId: "owner",
        ageCategoryId: "ac1",
        jenkel: "Putra",
        name: "Beregu Salah",
        kategoriSeni: "BEREGU",
        teamSize: 2,
        db,
      }),
    ).rejects.toThrow(ConfigValidationError);

    await expect(
      createSeniCategory({
        eventId: "e1",
        actorUserId: "owner",
        ageCategoryId: "ac1",
        jenkel: "Putra",
        name: "Beregu Putra",
        kategoriSeni: "BEREGU",
        teamSize: 3,
        db,
      }),
    ).resolves.toBeDefined();
  });

  test("pool_enabled default false dan hanya boleh untuk Usia Dini/Pra Remaja", async () => {
    await db.insert(event_age_categories).values({
      id: "ac-usia-dini",
      event_id: "e1",
      name: "Usia Dini",
      order_index: 1,
      created_at: NOW,
      updated_at: NOW,
    });
    const created = await createAgeCategory({
      eventId: "e1",
      actorUserId: "owner",
      name: "Pra Remaja",
      poolEnabled: true,
      db,
    });
    expect(created.pool_enabled).toBe(1);

    const defaulted = await createAgeCategory({
      eventId: "e1",
      actorUserId: "owner",
      name: "Remaja",
      db,
    });
    expect(defaulted.pool_enabled).toBe(0);

    await expect(
      updateAgeCategory("e1", "ac1", { actorUserId: "owner", poolEnabled: true }, db),
    ).rejects.toThrow("Sistem 2 Pool hanya untuk kategori Usia Dini dan Pra Remaja");

    const updated = await updateAgeCategory(
      "e1",
      "ac-usia-dini",
      { actorUserId: "owner", poolEnabled: true },
      db,
    );
    expect(updated.pool_enabled).toBe(1);
  });

  test("rename kategori usia setelah freeze ditolak, update urutan diizinkan", async () => {
    await freeze();

    await expect(
      updateAgeCategory(
        "e1",
        "ac1",
        { actorUserId: "owner", name: "Remaja" },
        db,
      ),
    ).rejects.toThrow(ConfigFrozenError);

    await updateAgeCategory(
      "e1",
      "ac1",
      { actorUserId: "owner", orderIndex: 2 },
      db,
    );

    const [row] = await db
      .select()
      .from(event_age_categories)
      .where(eq(event_age_categories.id, "ac1"));
    expect(row.order_index).toBe(2);
  });

  test("admin organizer boleh, outsider ditolak", async () => {
    await createTandingClass({
      eventId: "e1",
      actorUserId: "admin",
      ageCategoryId: "ac1",
      jenkel: "Putri",
      name: "Kelas Admin",
      db,
    });

    await expect(
      createTandingClass({
        eventId: "e1",
        actorUserId: "outsider",
        ageCategoryId: "ac1",
        jenkel: "Putri",
        name: "Kelas Liar",
        db,
      }),
    ).rejects.toThrow(EventConfigForbiddenError);
  });

  test("update kategori seni setelah freeze tanpa rename boleh", async () => {
    const created = await createSeniCategory({
      eventId: "e1",
      actorUserId: "owner",
      ageCategoryId: "ac1",
      jenkel: "Putra",
      name: "Tunggal Putra",
      kategoriSeni: "TUNGGAL",
      teamSize: 1,
      db,
    });
    await freeze();

    await updateSeniCategory(
      "e1",
      created.id,
      { actorUserId: "owner", quota: 12 },
      db,
    );

    const [row] = await db
      .select()
      .from(event_seni_categories)
      .where(eq(event_seni_categories.id, created.id));
    expect(row.quota).toBe(12);
  });
});