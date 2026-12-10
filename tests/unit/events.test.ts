import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import {
  audit_logs,
  event_age_categories,
  event_tanding_classes,
  events,
  files,
  organizer_members,
  organizers,
  users,
} from "../../lib/db/schema";
import {
  EventForbiddenError,
  EventLogoError,
  EventPublishError,
  EventTransitionError,
  archiveEvent,
  assertEventPublic,
  closeRegistration,
  createEvent,
  finishEvent,
  publishEvent,
  updateEvent,
} from "../../lib/validation/event";

const NOW = "2026-12-04T00:00:00.000Z";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);

  await db.insert(users).values([
    {
      id: "owner",
      username: "event.owner",
      password_hash: "scrypt$contoh",
      display_name: "Owner",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "admin",
      username: "event.admin",
      password_hash: "scrypt$contoh",
      display_name: "Admin",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "outsider",
      username: "event.outsider",
      password_hash: "scrypt$contoh",
      display_name: "Outsider",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(organizers).values([
    {
      id: "o-approved",
      name: "Organizer Approved",
      slug: "organizer-approved",
      status: "approved",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "o-pending",
      name: "Organizer Pending",
      slug: "organizer-pending",
      status: "pending",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(organizer_members).values([
    {
      id: "m-owner",
      organizer_id: "o-approved",
      user_id: "owner",
      role: "owner",
      created_at: NOW,
    },
    {
      id: "m-admin",
      organizer_id: "o-approved",
      user_id: "admin",
      role: "admin",
      created_at: NOW,
    },
  ]);
});

async function event(id: string) {
  const [row] = await db.select().from(events).where(eq(events.id, id));
  return row;
}

async function setupPublishable(eventId: string) {
  await db.insert(event_age_categories).values({
    id: `${eventId}-ac`,
    event_id: eventId,
    name: "Dewasa",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(event_tanding_classes).values({
    id: `${eventId}-tc`,
    event_id: eventId,
    age_category_id: `${eventId}-ac`,
    jenkel: "Putra",
    name: "Kelas A",
    created_at: NOW,
    updated_at: NOW,
  });
}

async function create(overrides: Record<string, unknown> = {}) {
  return createEvent({
    organizerId: "o-approved",
    actorUserId: "owner",
    name: "Kejuaraan Trisula",
    feePerEntry: 150000,
    registrationOpenAt: "2026-01-01T00:00:00.000Z",
    registrationCloseAt: "2099-01-01T00:00:00.000Z",
    ...overrides,
    db,
  });
}

describe("event", () => {
  test("createEvent memulai draft dan slug unik dari nama", async () => {
    const first = await create();
    const second = await create();

    expect(first.slug).toBe("kejuaraan-trisula");
    expect(second.slug).toBe("kejuaraan-trisula-2");

    const row = await event(first.eventId);
    expect(row.status).toBe("draft");
    expect(row.name).toBe("Kejuaraan Trisula");
  });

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

  test("updateEvent mengganti slug ke yang sudah dipakai ditolak", async () => {
    const first = await create();
    const second = await create();

    await expect(
      updateEvent(
        second.eventId,
        { actorUserId: "owner", slug: first.slug },
        db,
      ),
    ).rejects.toThrow(/slug/i);
  });

  test("publish ditolak tanpa kategori", async () => {
    const created = await create();

    await expect(
      publishEvent(created.eventId, { actorUserId: "owner", db }),
    ).rejects.toThrow(EventPublishError);
    expect((await event(created.eventId)).status).toBe("draft");
  });

  test("publish ditolak bila hanya ada kategori usia tanpa kelas", async () => {
    const created = await create();
    await db.insert(event_age_categories).values({
      id: "ac-kosong",
      event_id: created.eventId,
      name: "Dewasa",
      created_at: NOW,
      updated_at: NOW,
    });

    await expect(
      publishEvent(created.eventId, { actorUserId: "owner", db }),
    ).rejects.toThrow(EventPublishError);
  });

  test("publish ditolak bila fee_per_entry kosong", async () => {
    const created = await create({ feePerEntry: 0 });
    await setupPublishable(created.eventId);

    await expect(
      publishEvent(created.eventId, { actorUserId: "owner", db }),
    ).rejects.toThrow(EventPublishError);
  });

  test("publish sukses, menulis audit, dan event menjadi publik", async () => {
    const created = await create();
    await setupPublishable(created.eventId);

    await publishEvent(created.eventId, { actorUserId: "admin", db });

    expect((await event(created.eventId)).status).toBe("published");

    const logs = await db
      .select()
      .from(audit_logs)
      .where(eq(audit_logs.action, "event.publish"));
    expect(logs).toHaveLength(1);
    expect(logs[0].event_id).toBe(created.eventId);
    expect(logs[0].actor_user_id).toBe("admin");

    expect(() => assertEventPublic({ status: "published" }, "approved")).not.toThrow();
  });

  test("event organizer pending tidak publik", async () => {
    expect(() =>
      assertEventPublic({ status: "published" }, "pending"),
    ).toThrow();
  });

  test("transisi maju: published lalu closeRegistration lalu finish lalu archive", async () => {
    const created = await create();
    await setupPublishable(created.eventId);
    await publishEvent(created.eventId, { actorUserId: "owner", db });

    await closeRegistration(created.eventId, { actorUserId: "owner", db });
    expect((await event(created.eventId)).status).toBe("registration_closed");

    await finishEvent(created.eventId, { actorUserId: "owner", db });
    expect((await event(created.eventId)).status).toBe("finished");

    await archiveEvent(created.eventId, { actorUserId: "owner", db });
    expect((await event(created.eventId)).status).toBe("archived");

    expect(() =>
      assertEventPublic({ status: "archived" }, "approved"),
    ).toThrow();
  });

  test("finishEvent dari published ditolak", async () => {
    const created = await create();
    await setupPublishable(created.eventId);
    await publishEvent(created.eventId, { actorUserId: "owner", db });

    await expect(
      finishEvent(created.eventId, { actorUserId: "owner", db }),
    ).rejects.toThrow(EventTransitionError);
    expect((await event(created.eventId)).status).toBe("published");
  });

  test("archiveEvent hanya dari finished", async () => {
    const created = await create();
    await expect(
      archiveEvent(created.eventId, { actorUserId: "owner", db }),
    ).rejects.toThrow(EventTransitionError);
  });

  test("transisi mundur ditolak", async () => {
    const created = await create();
    await setupPublishable(created.eventId);
    await publishEvent(created.eventId, { actorUserId: "owner", db });

    await expect(
      publishEvent(created.eventId, { actorUserId: "owner", db }),
    ).rejects.toThrow(EventTransitionError);
  });

  test("publish ditolak bila logo melebihi 2 MB", async () => {
    const created = await create();
    await setupPublishable(created.eventId);

    await db.insert(files).values({
      id: "f-big",
      event_id: created.eventId,
      kind: "event_logo",
      telegram_chat_id: "1",
      telegram_message_id: "1",
      telegram_file_id: "file",
      mime: "image/png",
      size_bytes: 3 * 1024 * 1024,
      sha256: "sha",
      created_at: NOW,
    });
    await db
      .update(events)
      .set({ logo_file_id: "f-big" })
      .where(eq(events.id, created.eventId));

    await expect(
      publishEvent(created.eventId, { actorUserId: "owner", db }),
    ).rejects.toThrow(EventLogoError);

    await db
      .update(events)
      .set({ logo_file_id: null })
      .where(eq(events.id, created.eventId));

    await publishEvent(created.eventId, { actorUserId: "owner", db });
    expect((await event(created.eventId)).status).toBe("published");
  });

  test("event default opsional dan bisa diwajibkan untuk surat rekomendasi", async () => {
    const optional = await create();
    expect((await event(optional.eventId)).recommendation_letter_required).toBe(
      0,
    );

    const required = await create({ recommendationLetterRequired: true });
    expect((await event(required.eventId)).recommendation_letter_required).toBe(
      1,
    );
  });

  test("pengaturan surat rekomendasi terkunci setelah config dibekukan", async () => {
    const created = await create();
    await updateEvent(
      created.eventId,
      { actorUserId: "owner", recommendationLetterRequired: true },
      db,
    );
    expect((await event(created.eventId)).recommendation_letter_required).toBe(
      1,
    );

    await db
      .update(events)
      .set({ config_frozen_at: NOW })
      .where(eq(events.id, created.eventId));

    await expect(
      updateEvent(
        created.eventId,
        { actorUserId: "owner", recommendationLetterRequired: false },
        db,
      ),
    ).rejects.toThrow(EventTransitionError);
    expect((await event(created.eventId)).recommendation_letter_required).toBe(
      1,
    );
  });

  test("bukan anggota organizer tidak bisa membuat atau mengubah event", async () => {
    await expect(
      createEvent({
        organizerId: "o-approved",
        actorUserId: "outsider",
        name: "Event Liar",
        feePerEntry: 100000,
        registrationOpenAt: "2026-01-01T00:00:00.000Z",
        registrationCloseAt: "2099-01-01T00:00:00.000Z",
        db,
      }),
    ).rejects.toThrow(EventForbiddenError);

    const created = await create();
    await expect(
      updateEvent(
        created.eventId,
        { actorUserId: "outsider", name: "Diubah Liar" },
        db,
      ),
    ).rejects.toThrow(EventForbiddenError);
  });
});