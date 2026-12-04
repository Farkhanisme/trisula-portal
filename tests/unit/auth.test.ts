import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { hashPassword, verifyPassword } from "../../lib/auth/password";
import { createSession, getSessionUser, hashToken } from "../../lib/auth/session";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import { audit_logs, rate_limits, sessions, users } from "../../lib/db/schema";
import { checkLoginRateLimit, recordLoginFailure } from "../../lib/rate-limit";

const NOW = "2026-12-04T00:00:00.000Z";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);
});

async function createUser() {
  await db.insert(users).values({
    id: "u1",
    username: "atlet.satu",
    password_hash: await hashPassword("rahasia123"),
    display_name: "Atlet Satu",
    created_at: NOW,
    updated_at: NOW,
  });

  return { id: "u1" };
}

describe("password", () => {
  test("verifyPassword menerima hash yang cocok", async () => {
    const hash = await hashPassword("rahasia123");

    expect(hash).toStartWith("scrypt$16384$8$1$");
    expect(await verifyPassword("rahasia123", hash)).toBe(true);
    expect(await verifyPassword("password-salah", hash)).toBe(false);
  });
});

describe("sesi", () => {
  test("sesi kedaluwarsa ditolak", async () => {
    const user = await createUser();
    const { token } = await createSession(user.id, {}, db);

    const auth = await getSessionUser(token, db);
    expect(auth?.user.id).toBe(user.id);

    await db
      .update(sessions)
      .set({ expires_at: "2020-01-01T00:00:00.000Z" })
      .where(eq(sessions.token_hash, hashToken(token)));

    expect(await getSessionUser(token, db)).toBeNull();
  });
});

describe("rate limit login", () => {
  test("login gagal ke-11 dalam 15 menit diblokir dan menulis audit user.login_failed", async () => {
    for (let i = 0; i < 10; i += 1) {
      await recordLoginFailure("atlet.satu", "203.0.113.1", db);
    }

    expect(await checkLoginRateLimit("atlet.satu", "203.0.113.1", db)).toBe(false);

    const audits = await db
      .select()
      .from(audit_logs)
      .where(eq(audit_logs.action, "user.login_failed"));

    expect(audits).toHaveLength(1);
    expect(audits[0].ip).toBe("203.0.113.1");

    expect(await checkLoginRateLimit("atlet.satu", "203.0.113.2", db)).toBe(true);
  });

  test("jendela 15 menit yang lewat mengizinkan login lagi", async () => {
    for (let i = 0; i < 10; i += 1) {
      await recordLoginFailure("atlet.satu", "203.0.113.1", db);
    }

    await db
      .update(rate_limits)
      .set({ window_start: Math.floor(Date.now() / 1000) - 901 })
      .where(eq(rate_limits.key, "login:atlet.satu:203.0.113.1"));

    expect(await checkLoginRateLimit("atlet.satu", "203.0.113.1", db)).toBe(true);
  });
});
