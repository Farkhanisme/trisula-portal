import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import {
  events,
  files,
  organizer_members,
  organizers,
  submissions,
  users,
} from "../../lib/db/schema";
import { FileAccessDeniedError, getAuthorizedFile } from "../../lib/files";
import {
  MAX_RECOMMENDATION_LETTER_BYTES,
  RecommendationLetterError,
  deleteRecommendationLetter,
  saveRecommendationLetter,
} from "../../lib/registration/letter";

const NOW = "2026-06-01T00:00:00.000Z";

let db: Db;

const fakeUpload = async () => ({
  messageId: "m1",
  fileId: "tg-file",
  fileUniqueId: "tg-unique",
  chatId: "chat-1",
});

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);

  await db.insert(users).values([
    {
      id: "u1",
      username: "surat.satu",
      password_hash: "scrypt$contoh",
      display_name: "Pengunggah",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "u2",
      username: "surat.dua",
      password_hash: "scrypt$contoh",
      display_name: "Lain",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "u3",
      username: "surat.tiga",
      password_hash: "scrypt$contoh",
      display_name: "Anggota Organizer",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "u4",
      username: "surat.empat",
      password_hash: "scrypt$contoh",
      display_name: "Organizer Lain",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);
  await db.insert(organizers).values([
    {
      id: "o1",
      name: "Organizer Surat",
      slug: "organizer-surat",
      status: "approved",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "o2",
      name: "Organizer Lain",
      slug: "organizer-lain",
      status: "approved",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);
  await db.insert(organizer_members).values([
    {
      id: "m1",
      organizer_id: "o1",
      user_id: "u1",
      role: "owner",
      created_at: NOW,
    },
    {
      id: "m3",
      organizer_id: "o1",
      user_id: "u3",
      role: "admin",
      created_at: NOW,
    },
    {
      id: "m4",
      organizer_id: "o2",
      user_id: "u4",
      role: "owner",
      created_at: NOW,
    },
  ]);
  await db.insert(events).values({
    id: "e1",
    organizer_id: "o1",
    slug: "event-surat",
    name: "Event Surat",
    status: "published",
    created_at: NOW,
    updated_at: NOW,
  });
});

describe("surat rekomendasi", () => {
  test("menolak file kosong, tipe salah, dan lebih dari 4 MB", async () => {
    const base = {
      filename: "surat.pdf",
      mime: "application/pdf",
      userId: "u1",
      organizerId: "o1",
      eventId: "e1",
      db,
      upload: fakeUpload,
    };

    await expect(
      saveRecommendationLetter({ ...base, bytes: new Uint8Array() }),
    ).rejects.toThrow(RecommendationLetterError);

    await expect(
      saveRecommendationLetter({
        ...base,
        bytes: new Uint8Array([1]),
        mime: "text/plain",
      }),
    ).rejects.toThrow(RecommendationLetterError);

    await expect(
      saveRecommendationLetter({
        ...base,
        bytes: new Uint8Array(MAX_RECOMMENDATION_LETTER_BYTES + 1),
      }),
    ).rejects.toThrow(RecommendationLetterError);
  });

  test("mengunggah dan menyimpan metadata file surat", async () => {
    const result = await saveRecommendationLetter({
      bytes: new Uint8Array([1, 2, 3]),
      filename: "surat.pdf",
      mime: "application/pdf",
      userId: "u1",
      organizerId: "o1",
      eventId: "e1",
      db,
      upload: fakeUpload,
    });

    const [file] = await db
      .select()
      .from(files)
      .where(eq(files.id, result.fileId));
    expect(file.kind).toBe("recommendation_letter");
    expect(file.uploader_user_id).toBe("u1");
    expect(file.organizer_id).toBe("o1");
    expect(file.event_id).toBe("e1");
    expect(file.telegram_file_id).toBe("tg-file");
    expect(file.mime).toBe("application/pdf");
    expect(file.size_bytes).toBe(3);
    expect(file.sha256).toHaveLength(64);
  });

  test("hanya pengunggah, anggota organizer, dan support admin yang bisa membuka", async () => {
    const { fileId } = await saveRecommendationLetter({
      bytes: new Uint8Array([1]),
      filename: "surat.pdf",
      mime: "application/pdf",
      userId: "u1",
      organizerId: "o1",
      eventId: "e1",
      db,
      upload: fakeUpload,
    });

    await expect(getAuthorizedFile(fileId, { id: "u1" }, db)).resolves.toBeTruthy();
    await expect(
      getAuthorizedFile(
        fileId,
        {
          id: "admin",
          isPlatformAdmin: true,
          supportAccess: { organizerId: "o1" },
        },
        db,
      ),
    ).resolves.toBeTruthy();
    await expect(getAuthorizedFile(fileId, { id: "u3" }, db)).resolves.toBeTruthy();
    await expect(getAuthorizedFile(fileId, { id: "u4" }, db)).rejects.toThrow(
      FileAccessDeniedError,
    );
    await expect(getAuthorizedFile(fileId, { id: "u2" }, db)).rejects.toThrow(
      FileAccessDeniedError,
    );
    await expect(
      getAuthorizedFile(fileId, { id: "admin", isPlatformAdmin: true }, db),
    ).rejects.toThrow(FileAccessDeniedError);
  });

  test("file yang gagal dipakai bisa dibersihkan kembali", async () => {
    const { fileId } = await saveRecommendationLetter({
      bytes: new Uint8Array([1]),
      filename: "surat.pdf",
      mime: "application/pdf",
      userId: "u1",
      organizerId: "o1",
      eventId: "e1",
      db,
      upload: fakeUpload,
    });

    await deleteRecommendationLetter(fileId, {
      db,
      deleteMessage: async () => {},
    });

    expect(
      await db.select().from(files).where(eq(files.id, fileId)),
    ).toHaveLength(0);
  });

  test("tidak menghapus surat yang sudah tertaut ke submission", async () => {
    const { fileId } = await saveRecommendationLetter({
      bytes: new Uint8Array([1]),
      filename: "surat.pdf",
      mime: "application/pdf",
      userId: "u1",
      organizerId: "o1",
      eventId: "e1",
      db,
      upload: fakeUpload,
    });
    await db.insert(submissions).values({
      id: "s-linked",
      event_id: "e1",
      user_id: "u1",
      status: "submitted",
      recommendation_file_id: fileId,
      created_at: NOW,
      updated_at: NOW,
    });

    await deleteRecommendationLetter(fileId, {
      db,
      deleteMessage: async () => {},
    });

    expect(
      await db.select().from(files).where(eq(files.id, fileId)),
    ).toHaveLength(1);
  });
});