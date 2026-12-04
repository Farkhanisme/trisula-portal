import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { ulid } from "ulid";
import { getDb, type Db } from "../db/client";
import { sessions, users } from "../db/schema";

export const SESSION_COOKIE = "portal_session";
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Cookie flags from Spec §4. `Secure` is relaxed only for local development so
 * Playwright and `bun run dev` can exercise auth over http://localhost.
 */
export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  };
}

export type SessionMeta = {
  ip?: string | null;
  userAgent?: string | null;
  /** Overridable clock, useful for tests. */
  now?: Date;
};

export type SessionUser = {
  user: typeof users.$inferSelect;
  session: typeof sessions.$inferSelect;
};

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Create an opaque session token. Only the SHA-256 hash is persisted, per
 * Spec §4; the raw token is returned once for the cookie.
 */
export async function createSession(
  userId: string,
  meta: SessionMeta = {},
  db: Db = getDb(),
): Promise<{ token: string; expiresAt: string }> {
  const now = meta.now ?? new Date();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();

  await db.insert(sessions).values({
    id: ulid(now.getTime()),
    user_id: userId,
    token_hash: hashToken(token),
    expires_at: expiresAt,
    created_at: now.toISOString(),
    last_seen_at: now.toISOString(),
    ip: meta.ip ?? null,
    user_agent: meta.userAgent ?? null,
  });

  return { token, expiresAt };
}

/**
 * Resolve a raw cookie token to its user. Expired sessions are deleted, and
 * `last_seen_at` is refreshed on every successful read.
 */
export async function getSessionUser(
  token: string | undefined,
  db: Db = getDb(),
): Promise<SessionUser | null> {
  if (!token) {
    return null;
  }

  const [session] = await db
    .select()
    .from(sessions)
    .where(eq(sessions.token_hash, hashToken(token)))
    .limit(1);

  if (!session) {
    return null;
  }

  if (Date.parse(session.expires_at) <= Date.now()) {
    await db.delete(sessions).where(eq(sessions.id, session.id));
    return null;
  }

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, session.user_id))
    .limit(1);

  if (!user || user.status !== "active") {
    return null;
  }

  await db
    .update(sessions)
    .set({ last_seen_at: new Date().toISOString() })
    .where(eq(sessions.id, session.id));

  return { user, session };
}

export async function deleteSession(
  token: string,
  db: Db = getDb(),
): Promise<void> {
  await db.delete(sessions).where(eq(sessions.token_hash, hashToken(token)));
}

/**
 * Delete every session for a user, optionally keeping the current one. Used by
 * password changes and password resets (Spec §4).
 */
export async function deleteUserSessions(
  userId: string,
  db: Db = getDb(),
  exceptTokenHash?: string,
): Promise<void> {
  const rows = await db
    .select({ id: sessions.id, token_hash: sessions.token_hash })
    .from(sessions)
    .where(eq(sessions.user_id, userId));

  for (const row of rows) {
    if (exceptTokenHash && row.token_hash === exceptTokenHash) {
      continue;
    }
    await db.delete(sessions).where(eq(sessions.id, row.id));
  }
}

/**
 * Rotate the current session: the old token is deleted and a new one issued.
 * Returns the new raw token for the caller to set as a cookie.
 */
export async function rotateSession(
  currentToken: string,
  userId: string,
  meta: SessionMeta = {},
  db: Db = getDb(),
): Promise<{ token: string; expiresAt: string }> {
  await deleteSession(currentToken, db);
  return createSession(userId, meta, db);
}
