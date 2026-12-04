import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import {
  event_age_categories,
  event_seni_categories,
  event_tanding_classes,
  events,
  organizers,
} from "../../lib/db/schema";

const NOW = "2026-12-04T00:00:00.000Z";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);
  await seed();
});

async function seed() {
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
  await db.insert(event_tanding_classes).values([
    {
      id: "tc1",
      event_id: "e1",
      age_category_id: "ac1",
      jenkel: "Putra",
      name: "A",
      quota: 1,
      used_count: 1,
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "tc2",
      event_id: "e1",
      age_category_id: "ac1",
      jenkel: "Putra",
      name: "B",
      quota: 1,
      used_count: 0,
      created_at: NOW,
      updated_at: NOW,
    },
  ]);
  await db.insert(event_seni_categories).values({
    id: "sc1",
    event_id: "e1",
    age_category_id: "ac1",
    jenkel: "Putra",
    name: "Tunggal Putra",
    kategori_seni: "TUNGGAL",
    team_size: 1,
    quota: 1,
    used_count: 1,
    created_at: NOW,
    updated_at: NOW,
  });
}

async function increaseTanding(id: string, value: number) {
  await db
    .update(event_tanding_classes)
    .set({ used_count: value })
    .where(eq(event_tanding_classes.id, id));
}

async function increaseSeni(id: string, value: number) {
  await db
    .update(event_seni_categories)
    .set({ used_count: value })
    .where(eq(event_seni_categories.id, id));
}

async function expectQuotaFull(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    const cause = (error as { cause?: Error }).cause;
    const message = cause?.message ?? (error as Error).message;
    expect(message).toContain("QUOTA_FULL");
    return;
  }

  throw new Error("Query seharusnya ditolak dengan QUOTA_FULL");
}

describe("trigger kuota", () => {
  test("update used_count melebihi quota gagal", async () => {
    await expectQuotaFull(increaseTanding("tc1", 2));
  });

  test("update used_count kategori seni melebihi quota gagal", async () => {
    await expectQuotaFull(increaseSeni("sc1", 2));
  });

  test("batch yang gagal tidak menyisakan perubahan", async () => {
    await expectQuotaFull(
      (async () => {
        await db.batch([
          db
            .update(event_tanding_classes)
            .set({ name: "B baru" })
            .where(eq(event_tanding_classes.id, "tc2")),
          db
            .update(event_tanding_classes)
            .set({ used_count: 2 })
            .where(eq(event_tanding_classes.id, "tc1")),
        ]);
      })(),
    );

    const [row] = await db
      .select()
      .from(event_tanding_classes)
      .where(eq(event_tanding_classes.id, "tc2"));

    expect(row.name).toBe("B");
  });
});
