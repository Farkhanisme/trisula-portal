import { eq } from "drizzle-orm";
import { ulid } from "ulid";
import { getDb, type Db } from "./db/client";
import { audit_logs, rate_limits } from "./db/schema";

const LOGIN_LIMIT = 10;
const LOGIN_WINDOW_SECONDS = 15 * 60;

export function loginRateLimitKey(username: string, ip: string): string {
  return `login:${username.trim().toLowerCase()}:${ip}`;
}

/**
 * Returns true when the combination may attempt a login. Once 10 failures have
 * been recorded inside the 15-minute window, the 11th attempt is refused.
 */
export async function checkLoginRateLimit(
  username: string,
  ip: string,
  db: Db = getDb(),
): Promise<boolean> {
  const key = loginRateLimitKey(username, ip);
  const [row] = await db
    .select()
    .from(rate_limits)
    .where(eq(rate_limits.key, key))
    .limit(1);

  if (!row) {
    return true;
  }

  const now = Math.floor(Date.now() / 1000);
  if (now - row.window_start >= LOGIN_WINDOW_SECONDS) {
    return true;
  }

  return row.count < LOGIN_LIMIT;
}

/**
 * Record a failed login. Reaching the threshold writes a single
 * `user.login_failed` audit entry (Spec §4).
 */
export async function recordLoginFailure(
  username: string,
  ip: string,
  db: Db = getDb(),
): Promise<void> {
  const key = loginRateLimitKey(username, ip);
  const now = Math.floor(Date.now() / 1000);
  const updatedAt = new Date().toISOString();

  const [existing] = await db
    .select()
    .from(rate_limits)
    .where(eq(rate_limits.key, key))
    .limit(1);

  let count: number;

  if (!existing || now - existing.window_start >= LOGIN_WINDOW_SECONDS) {
    count = 1;
    await db
      .insert(rate_limits)
      .values({ key, window_start: now, count, updated_at: updatedAt })
      .onConflictDoUpdate({
        target: rate_limits.key,
        set: { window_start: now, count, updated_at: updatedAt },
      });
  } else {
    count = existing.count + 1;
    await db
      .update(rate_limits)
      .set({ count, updated_at: updatedAt })
      .where(eq(rate_limits.key, key));
  }

  if (count === LOGIN_LIMIT) {
    await db.insert(audit_logs).values({
      id: ulid(),
      action: "user.login_failed",
      target_type: "user",
      meta_json: JSON.stringify({ username, ip }),
      ip,
      created_at: updatedAt,
    });
  }
}
