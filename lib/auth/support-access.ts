import { createHmac, timingSafeEqual } from "node:crypto";
import { ulid } from "ulid";
import { getDb, type Db } from "../db/client";
import { audit_logs } from "../db/schema";
import { getEnv } from "../env";

export const SUPPORT_ACCESS_COOKIE = "support_access";
export const SUPPORT_ACCESS_TTL_MS = 30 * 60 * 1000;

export type SupportAccess = {
  organizerId: string;
  actorUserId: string;
  expiresAt: number;
};

type SupportPayload = {
  o: string;
  u: string;
  exp: number;
};

function sign(payloadBase64: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(payloadBase64)
    .digest("base64url");
}

/**
 * Sign a support-access payload with HMAC-SHA256 over `APP_SECRET`.
 */
export function signSupportAccess(
  payload: SupportPayload,
  secret: string = getEnv().APP_SECRET,
): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${sign(encoded, secret)}`;
}

/**
 * Read and verify a `support_access` cookie. Expired or tampered values return
 * null so callers can fall back to a normal authorization check.
 */
export function readSupportAccess(
  cookieValue: string | undefined,
  secret: string = getEnv().APP_SECRET,
  now: number = Date.now(),
): SupportAccess | null {
  if (!cookieValue) {
    return null;
  }

  const [encoded, signature] = cookieValue.split(".");
  if (!encoded || !signature) {
    return null;
  }

  const expected = Buffer.from(sign(encoded, secret));
  const received = Buffer.from(signature);
  if (
    expected.length !== received.length ||
    !timingSafeEqual(expected, received)
  ) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as SupportPayload;

    if (
      typeof payload.o !== "string" ||
      typeof payload.u !== "string" ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }

    if (payload.exp <= now) {
      return null;
    }

    return {
      organizerId: payload.o,
      actorUserId: payload.u,
      expiresAt: payload.exp,
    };
  } catch {
    return null;
  }
}

/**
 * Grant read-only support access for one organizer, audit the access, and
 * return the signed cookie. The caller sets it on the response.
 */
export async function grantSupportAccess(
  organizerId: string,
  actorUserId: string,
  reason: string,
  options: {
    db?: Db;
    ip?: string | null;
    now?: Date;
    secret?: string;
  } = {},
): Promise<{ cookieName: string; cookieValue: string; expiresAt: Date }> {
  if (!reason.trim()) {
    throw new Error("Alasan akses dukungan wajib diisi");
  }

  const db = options.db ?? getDb();
  const now = options.now ?? new Date();
  const expiresAtMs = now.getTime() + SUPPORT_ACCESS_TTL_MS;
  const cookieValue = signSupportAccess(
    { o: organizerId, u: actorUserId, exp: expiresAtMs },
    options.secret,
  );

  await db.insert(audit_logs).values({
    id: ulid(now.getTime()),
    actor_user_id: actorUserId,
    actor_role: "platform_admin",
    organizer_id: organizerId,
    action: "support.access",
    target_type: "organizer",
    target_id: organizerId,
    meta_json: JSON.stringify({ reason, expires_at: new Date(expiresAtMs).toISOString() }),
    ip: options.ip ?? null,
    created_at: now.toISOString(),
  });

  return {
    cookieName: SUPPORT_ACCESS_COOKIE,
    cookieValue,
    expiresAt: new Date(expiresAtMs),
  };
}
