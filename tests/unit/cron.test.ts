import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import {
  athlete_profiles,
  backup_runs,
  events,
  organizers,
  registrations,
  registration_entries,
  registration_entry_members,
  submissions,
  users,
} from "../../lib/db/schema";
import { authorizeCron } from "../../lib/cron-auth";
import { cleanupBackupMessages, runBackup } from "../../lib/backup";
import { cleanupDrafts, closeExpiredRegistrations } from "../../lib/operations";

const NOW = "2026-06-01T00:00:00.000Z";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);

  await db.insert(users).values({
    id: "u1",
    username: "cron.satu",
    password_hash: "scrypt$contoh",
    display_name: "Cron",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(organizers).values({
    id: "o1",
    name: "Organizer Cron",
    slug: "organizer-cron",
    status: "approved",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(athlete_profiles).values({
    id: "dummy",
    user_id: "u1",
    nik: "9999999999999999",
    nama: "Profil Dummy",
    jenkel: "Putra",
    ttl: "Bandung, 01-01-2010",
    created_at: NOW,
    updated_at: NOW,
  });
});

describe("cron operasional", () => {
  test("authorizeCron menolak tanpa Bearer yang benar", () => {
    const make = (token?: string) =>
      new Request("http://localhost/api/cron", {
        headers: token ? { authorization: `Bearer ${token}` } : {},
      });

    expect(authorizeCron(make("secret"), "secret")).toBe(true);
    expect(authorizeCron(make("salah"), "secret")).toBe(false);
    expect(authorizeCron(make(), "secret")).toBe(false);
    expect(authorizeCron(make("secret"), "")).toBe(false);
  });

  test("closeExpiredRegistrations menutup event lewat tanggal", async () => {
    await db.insert(events).values([
      {
        id: "e-past",
        organizer_id: "o1",
        slug: "e-past",
        name: "Lewat",
        status: "published",
        registration_close_at: "2026-01-01T00:00:00.000Z",
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: "e-future",
        organizer_id: "o1",
        slug: "e-future",
        name: "Depan",
        status: "published",
        registration_close_at: "2099-01-01T00:00:00.000Z",
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: "e-draft",
        organizer_id: "o1",
        slug: "e-draft",
        name: "Draft",
        status: "draft",
        registration_close_at: "2026-01-01T00:00:00.000Z",
        created_at: NOW,
        updated_at: NOW,
      },
    ]);

    const closed = await closeExpiredRegistrations({ now: new Date(NOW), db });
    expect(closed).toBe(1);

    const [past] = await db.select().from(events).where(eq(events.id, "e-past"));
    const [future] = await db
      .select()
      .from(events)
      .where(eq(events.id, "e-future"));
    const [draft] = await db.select().from(events).where(eq(events.id, "e-draft"));
    expect(past.status).toBe("registration_closed");
    expect(future.status).toBe("published");
    expect(draft.status).toBe("draft");
  });

  test("cleanupDrafts menghapus draft lama dan menyisakan yang baru", async () => {
    await db.insert(events).values({
      id: "e1",
      organizer_id: "o1",
      slug: "e1",
      name: "Event",
      status: "published",
      created_at: NOW,
      updated_at: NOW,
    });
    await db.insert(submissions).values([
      {
        id: "s-old",
        event_id: "e1",
        user_id: "u1",
        status: "draft",
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "s-new",
        event_id: "e1",
        user_id: "u1",
        status: "draft",
        created_at: NOW,
        updated_at: "2026-05-31T00:00:00.000Z",
      },
    ]);
    await db.insert(registrations).values({
      id: "r-old",
      submission_id: "s-old",
      event_id: "e1",
      athlete_profile_id: "dummy",
      snapshot_nama: "Atlet",
      snapshot_nik: "1111111111111111",
      snapshot_jenkel: "Putra",
      status: "draft",
      created_at: NOW,
      updated_at: NOW,
    });
    await db.insert(registration_entries).values({
      id: "en-old",
      registration_id: "r-old",
      discipline: "tanding",
      snapshot_category_name: "Kelas",
      snapshot_age_category: "Dewasa",
      snapshot_jenkel: "Putra",
      fee_amount: 100000,
      created_at: NOW,
      updated_at: NOW,
    });
    await db.insert(registration_entry_members).values({
      id: "m-old",
      entry_id: "en-old",
      athlete_profile_id: "dummy",
      position: 1,
      snapshot_nama: "Atlet",
      snapshot_nik: "1111111111111111",
    });

    const removed = await cleanupDrafts({ now: new Date(NOW), db });
    expect(removed).toBe(1);

    expect(await db.select().from(submissions)).toHaveLength(1);
    expect(await db.select().from(registrations)).toHaveLength(0);
    expect(await db.select().from(registration_entries)).toHaveLength(0);
    expect(await db.select().from(registration_entry_members)).toHaveLength(0);
  });

  test("runBackup sukses menyimpan file id, sha256, dan channel arsip", async () => {
    let sentChatId = "";
    const result = await runBackup({
      db,
      now: new Date(NOW),
      archiveChatId: "-100archive",
      send: async (input) => {
        sentChatId = input.chatId;
        return { messageId: "77", fileId: "file-1" };
      },
    });

    expect(result.status).toBe("success");
    expect(sentChatId).toBe("-100archive");

    const [run] = await db.select().from(backup_runs);
    expect(run.status).toBe("success");
    expect(run.telegram_file_id).toBe("file-1");
    expect(run.telegram_message_id).toBe("77");
    expect(run.sha256).toBeTruthy();
  });

  test("dump gagal menulis baris failed dengan error_message", async () => {
    const result = await runBackup({
      db,
      now: new Date(NOW),
      dump: async () => {
        throw new Error("dump gagal");
      },
      send: async () => ({ messageId: "1", fileId: "f" }),
    });

    expect(result.status).toBe("failed");
    const [run] = await db.select().from(backup_runs);
    expect(run.status).toBe("failed");
    expect(run.error_message).toBe("dump gagal");
    expect(run.telegram_message_id).toBeNull();
  });

  test("upload gagal menulis baris failed tanpa message id", async () => {
    const result = await runBackup({
      db,
      now: new Date(NOW),
      send: async () => {
        throw new Error("telegram down");
      },
    });

    expect(result.status).toBe("failed");
    const [run] = await db.select().from(backup_runs);
    expect(run.status).toBe("failed");
    expect(run.telegram_message_id).toBeNull();
  });

  test("dump melebihi batas gagal dengan pesan jelas", async () => {
    const result = await runBackup({
      db,
      now: new Date(NOW),
      maxBytes: 10,
      dump: async () => ({ big: "x".repeat(1000) }),
      send: async () => ({ messageId: "1", fileId: "f" }),
    });

    expect(result.status).toBe("failed");
    if (result.status === "failed") {
      expect(result.message).toContain("20 MB");
    }
  });

  test("cleanupBackupMessages hanya menghapus dalam jendela 48 jam", async () => {
    await db.insert(backup_runs).values([
      {
        id: "b-recent",
        created_at: NOW,
        telegram_chat_id: "-100",
        telegram_message_id: "1",
        status: "success",
        size_bytes: 1,
      },
      {
        id: "b-old",
        created_at: "2026-01-01T00:00:00.000Z",
        telegram_chat_id: "-100",
        telegram_message_id: "2",
        status: "success",
        size_bytes: 1,
      },
    ]);

    const calls: string[] = [];
    const deleted = await cleanupBackupMessages({
      db,
      now: new Date(NOW),
      deleteMessage: async (_chatId, messageId) => {
        calls.push(messageId);
      },
    });

    expect(deleted).toBe(1);
    expect(calls).toEqual(["1"]);

    const [recent] = await db
      .select()
      .from(backup_runs)
      .where(eq(backup_runs.id, "b-recent"));
    const [old] = await db
      .select()
      .from(backup_runs)
      .where(eq(backup_runs.id, "b-old"));
    expect(recent.deleted_at).not.toBeNull();
    expect(old.deleted_at).toBeNull();
  });
});