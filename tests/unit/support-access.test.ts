import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import {
  SUPPORT_ACCESS_TTL_MS,
  grantSupportAccess,
  readSupportAccess,
  signSupportAccess,
} from "../../lib/auth/support-access";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import { audit_logs, organizers, users } from "../../lib/db/schema";

const NOW = "2026-12-04T00:00:00.000Z";
const SECRET = "support-test-secret";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);

  await db.insert(users).values({
    id: "admin",
    username: "admin.platform",
    password_hash: "scrypt$contoh",
    display_name: "Admin",
    is_platform_admin: 1,
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(organizers).values({
    id: "o1",
    name: "Organizer Contoh",
    slug: "organizer-contoh",
    status: "approved",
    created_at: NOW,
    updated_at: NOW,
  });
});

describe("akses dukungan", () => {
  test("alasan wajib dan tidak menulis audit bila kosong", async () => {
    await expect(
      grantSupportAccess("o1", "admin", "   ", { db, secret: SECRET }),
    ).rejects.toThrow(/alasan/i);

    const rows = await db.select().from(audit_logs);
    expect(rows).toHaveLength(0);
  });

  test("grant menulis audit dan menghasilkan cookie bertanda tangan", async () => {
    const now = new Date("2026-12-04T00:00:00.000Z");
    const grant = await grantSupportAccess("o1", "admin", "Investigasi bukti", {
      db,
      ip: "203.0.113.9",
      now,
      secret: SECRET,
    });

    expect(grant.cookieName).toBe("support_access");
    expect(grant.expiresAt.getTime()).toBe(now.getTime() + SUPPORT_ACCESS_TTL_MS);

    const access = readSupportAccess(grant.cookieValue, SECRET, now.getTime());
    expect(access).toEqual({
      organizerId: "o1",
      actorUserId: "admin",
      expiresAt: now.getTime() + SUPPORT_ACCESS_TTL_MS,
    });

    const [audit] = await db
      .select()
      .from(audit_logs)
      .where(eq(audit_logs.action, "support.access"));
    expect(audit.actor_user_id).toBe("admin");
    expect(audit.organizer_id).toBe("o1");
    expect(audit.ip).toBe("203.0.113.9");
    expect(audit.meta_json).toContain("Investigasi bukti");
  });

  test("cookie kedaluwarsa ditolak", async () => {
    const now = new Date("2026-12-04T00:00:00.000Z");
    const grant = await grantSupportAccess("o1", "admin", "Cek", {
      db,
      now,
      secret: SECRET,
    });

    expect(
      readSupportAccess(
        grant.cookieValue,
        SECRET,
        now.getTime() + SUPPORT_ACCESS_TTL_MS + 1,
      ),
    ).toBeNull();
  });

  test("tanda tangan salah ditolak", async () => {
    const cookie = signSupportAccess(
      { o: "o1", u: "admin", exp: Date.now() + 60_000 },
      SECRET,
    );
    const tampered = `${cookie.slice(0, -1)}x`;

    expect(readSupportAccess(tampered, SECRET)).toBeNull();
    expect(readSupportAccess(cookie, "secret-lain")).toBeNull();
  });

  test("cookie tidak berlaku untuk organizer lain", async () => {
    const cookie = signSupportAccess(
      { o: "o1", u: "admin", exp: Date.now() + 60_000 },
      SECRET,
    );
    const access = readSupportAccess(cookie, SECRET);

    expect(access?.organizerId).toBe("o1");
    expect(access?.organizerId).not.toBe("o2");
  });
});
