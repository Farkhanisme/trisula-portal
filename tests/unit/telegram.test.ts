import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import {
  events,
  files,
  organizer_members,
  organizers,
  users,
} from "../../lib/db/schema";
import {
  FileAccessDeniedError,
  getAuthorizedFile,
  saveFile,
  sha256Hex,
} from "../../lib/files";
import { uploadToTelegram } from "../../lib/telegram";

const NOW = "2026-12-04T00:00:00.000Z";
const BOT_TOKEN = "123456:TOKEN-RAHASIA-JANGAN-BOCOR";
const originalFetch = globalThis.fetch;
let fetchCalls: Array<{ url: string; init?: RequestInit }> = [];

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

beforeAll(() => {
  process.env.TURSO_DATABASE_URL = "file:./telegram-test.db";
  process.env.TURSO_AUTH_TOKEN = "token-tes";
  process.env.APP_SECRET = "app-secret-tes";
  process.env.TELEGRAM_BOT_TOKEN = BOT_TOKEN;
  process.env.TELEGRAM_CHAT_ID = "-1001";
  process.env.TELEGRAM_ARCHIVE_CHAT_ID = "-1002";
  process.env.CRON_SECRET = "cron-tes";
});

beforeEach(() => {
  fetchCalls = [];
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    fetchCalls.push({ url: String(url), init });
    return jsonResponse({
      ok: true,
      result: {
        message_id: 42,
        document: { file_id: "file-1", file_unique_id: "uniq-1" },
      },
    });
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

async function seedFiles(db: Db) {
  await db.insert(users).values([
    {
      id: "u1",
      username: "pengunggah",
      password_hash: "scrypt$contoh",
      display_name: "Pengunggah",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "u2",
      username: "anggota",
      password_hash: "scrypt$contoh",
      display_name: "Anggota",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "u3",
      username: "admin.platform",
      password_hash: "scrypt$contoh",
      display_name: "Admin",
      is_platform_admin: 1,
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(organizers).values([
    {
      id: "o1",
      name: "Organizer Disetujui",
      slug: "organizer-disetujui",
      status: "approved",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "o2",
      name: "Organizer Menunggu",
      slug: "organizer-menunggu",
      status: "pending",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(events).values([
    {
      id: "e1",
      organizer_id: "o1",
      slug: "event-publik",
      name: "Event Publik",
      status: "published",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "e2",
      organizer_id: "o1",
      slug: "event-draft",
      name: "Event Draft",
      status: "draft",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(organizer_members).values({
    id: "m1",
    organizer_id: "o1",
    user_id: "u2",
    role: "admin",
    created_at: NOW,
  });

  const base = {
    telegram_chat_id: "-1001",
    telegram_message_id: "42",
    telegram_file_id: "file-1",
    telegram_file_unique_id: "uniq-1",
    mime: "image/png",
    size_bytes: 10,
    sha256: "abc",
    created_at: NOW,
  };

  await db.insert(files).values([
    {
      ...base,
      id: "f1",
      kind: "payment_proof",
      uploader_user_id: "u1",
      organizer_id: "o1",
      event_id: "e1",
    },
    {
      ...base,
      id: "f2",
      kind: "event_logo",
      event_id: "e1",
      organizer_id: "o1",
    },
    {
      ...base,
      id: "f3",
      kind: "event_logo",
      event_id: "e2",
      organizer_id: "o1",
    },
    {
      ...base,
      id: "f4",
      kind: "organizer_logo",
      organizer_id: "o1",
    },
    {
      ...base,
      id: "f5",
      kind: "organizer_logo",
      organizer_id: "o2",
    },
    {
      ...base,
      id: "f6",
      kind: "payment_proof",
      organizer_id: "o2",
      event_id: "e1",
    },
    { ...base, id: "f7", kind: "event_poster", event_id: "e1", organizer_id: "o1" },
    { ...base, id: "f8", kind: "event_poster", event_id: "e2", organizer_id: "o1" },
  ]);
}

describe("telegram", () => {
  test("upload mengembalikan file_id dan message_id", async () => {
    const ref = await uploadToTelegram({
      bytes: new TextEncoder().encode("halo"),
      filename: "bukti.pdf",
      mime: "application/pdf",
    });

    expect(ref).toEqual({
      chatId: "-1001",
      messageId: "42",
      fileId: "file-1",
      fileUniqueId: "uniq-1",
    });
    expect(fetchCalls).toHaveLength(1);
    expect(fetchCalls[0].url).toContain("/sendDocument");
  });

  test("token bot tidak pernah muncul di pesan error", async () => {
    globalThis.fetch = (async () =>
      new Response("Bad Gateway", { status: 502 })) as typeof fetch;

    const error = await uploadToTelegram({
      bytes: new Uint8Array([1, 2, 3]),
      filename: "bukti.pdf",
      mime: "application/pdf",
    }).catch((caught: Error) => caught);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toContain(BOT_TOKEN);
  });

  test("saveFile menghitung SHA-256 dan menyimpan metadata", async () => {
    const db = createDb(":memory:");
    await migrate(db);
    const bytes = new TextEncoder().encode("isi-bukti");

    const row = await saveFile({
      bytes,
      filename: "bukti.pdf",
      mime: "application/pdf",
      kind: "payment_proof",
      uploaderUserId: null,
      organizerId: null,
      eventId: null,
      db,
    });

    expect(row.telegram_file_id).toBe("file-1");
    expect(row.telegram_message_id).toBe("42");
    expect(row.size_bytes).toBe(bytes.byteLength);
    expect(row.sha256).toBe(sha256Hex(bytes));
  });
});

describe("otorisasi file", () => {
  let db: Db;

  beforeEach(async () => {
    db = createDb(":memory:");
    await migrate(db);
    await seedFiles(db);
  });

  test("logo event publik bisa diakses tanpa login", async () => {
    const file = await getAuthorizedFile("f2", null, db);
    expect(file.id).toBe("f2");
  });

  test("logo event draft ditolak untuk publik", async () => {
    await expect(getAuthorizedFile("f3", null, db)).rejects.toThrow(
      FileAccessDeniedError,
    );
  });

  test("poster event publik bisa diakses tanpa login", async () => {
    const file = await getAuthorizedFile("f7", null, db);
    expect(file.id).toBe("f7");
  });

  test("poster event draft ditolak untuk publik", async () => {
    await expect(getAuthorizedFile("f8", null, db)).rejects.toThrow(
      FileAccessDeniedError,
    );
  });

  test("logo organizer approved publik, organizer pending ditolak", async () => {
    expect((await getAuthorizedFile("f4", null, db)).id).toBe("f4");
    await expect(getAuthorizedFile("f5", null, db)).rejects.toThrow(
      FileAccessDeniedError,
    );
  });

  test("bukti bayar tetap butuh otorisasi", async () => {
    await expect(getAuthorizedFile("f1", null, db)).rejects.toThrow(
      FileAccessDeniedError,
    );

    expect((await getAuthorizedFile("f1", { id: "u1" }, db)).id).toBe("f1");
    expect((await getAuthorizedFile("f1", { id: "u2" }, db)).id).toBe("f1");
    await expect(getAuthorizedFile("f1", { id: "u3" }, db)).rejects.toThrow(
      FileAccessDeniedError,
    );
  });

  test("platform admin tanpa support_access ditolak membuka payment_proof", async () => {
    await expect(
      getAuthorizedFile("f1", { id: "u3", isPlatformAdmin: true }, db),
    ).rejects.toThrow(FileAccessDeniedError);
  });

  test("platform admin dengan support_access organizer yang benar diizinkan", async () => {
    const file = await getAuthorizedFile(
      "f1",
      {
        id: "u3",
        isPlatformAdmin: true,
        supportAccess: { organizerId: "o1" },
      },
      db,
    );

    expect(file.id).toBe("f1");

    await expect(
      getAuthorizedFile(
        "f1",
        {
          id: "u3",
          isPlatformAdmin: true,
          supportAccess: { organizerId: "o2" },
        },
        db,
      ),
    ).rejects.toThrow(FileAccessDeniedError);
  });
});
