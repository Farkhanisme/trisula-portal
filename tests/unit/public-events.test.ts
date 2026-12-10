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
