import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { ulid } from "ulid";
import { hashPassword } from "./auth/password";
import { getDb, type Db } from "./db/client";
import { audit_logs, organizer_members, sessions, users } from "./db/schema";

export class StaffOwnerRequiredError extends Error {
  constructor(message = "Hanya owner yang boleh mengelola staf") {
    super(message);
    this.name = "StaffOwnerRequiredError";
  }
}

export class StaffNotFoundError extends Error {
  constructor(message = "Staf tidak ditemukan") {
    super(message);
    this.name = "StaffNotFoundError";
  }
}

export class UsernameTakenError extends Error {
  constructor(message = "Username sudah dipakai") {
    super(message);
    this.name = "UsernameTakenError";
  }
}

type ActorOptions = {
  actorUserId: string;
  ip?: string | null;
  db?: Db;
};

async function requireOwner(
  organizerId: string,
  actorUserId: string,
  db: Db,
): Promise<void> {
  const [membership] = await db
    .select({ role: organizer_members.role })
    .from(organizer_members)
    .where(
      and(
        eq(organizer_members.organizer_id, organizerId),
        eq(organizer_members.user_id, actorUserId),
      ),
    )
    .limit(1);

  if (!membership || membership.role !== "owner") {
    throw new StaffOwnerRequiredError();
  }
}

async function membershipForUser(userId: string, db: Db) {
  const [membership] = await db
    .select()
    .from(organizer_members)
    .where(eq(organizer_members.user_id, userId))
    .limit(1);

  if (!membership) {
    throw new StaffNotFoundError();
  }

  return membership;
}

async function deleteSessionsForUser(userId: string, db: Db): Promise<void> {
  await db.delete(sessions).where(eq(sessions.user_id, userId));
}

function isUsernameConflict(error: unknown): boolean {
  return error instanceof Error
    ? error.message.includes("UNIQUE constraint failed: users.username")
    : false;
}

async function writeAudit(
  db: Db,
  input: {
    actorUserId: string;
    action: string;
    organizerId: string;
    targetId: string;
    meta?: Record<string, unknown>;
    ip?: string | null;
  },
): Promise<void> {
  await db.insert(audit_logs).values({
    id: ulid(),
    actor_user_id: input.actorUserId,
    actor_role: "owner",
    organizer_id: input.organizerId,
    action: input.action,
    target_type: "user",
    target_id: input.targetId,
    meta_json: input.meta ? JSON.stringify(input.meta) : null,
    ip: input.ip ?? null,
    created_at: new Date().toISOString(),
  });
}

export type CreateStaffInput = {
  organizerId: string;
  actorUserId: string;
  username: string;
  displayName: string;
  password: string;
  ip?: string | null;
  db?: Db;
};

/**
 * Create a staff account (`role: admin`) inside the organizer. Only an owner
 * may do this (Spec §5.3). The initial password is temporary and the account
 * must change it at first login.
 */
export async function createStaff(
  input: CreateStaffInput,
): Promise<{ userId: string }> {
  const db = input.db ?? getDb();
  const username = input.username.trim();
  const displayName = input.displayName.trim();

  if (!username || !displayName || !input.password) {
    throw new Error("Username, nama, dan password wajib diisi");
  }

  await requireOwner(input.organizerId, input.actorUserId, db);

  const now = new Date().toISOString();
  const userId = ulid();

  try {
    await db.batch([
      db.insert(users).values({
        id: userId,
        username,
        password_hash: await hashPassword(input.password),
        display_name: displayName,
        is_platform_admin: 0,
        must_change_password: 1,
        status: "active",
        created_at: now,
        updated_at: now,
      }),
      db.insert(organizer_members).values({
        id: ulid(),
        organizer_id: input.organizerId,
        user_id: userId,
        role: "admin",
        created_at: now,
      }),
    ]);
  } catch (error) {
    if (isUsernameConflict(error)) {
      throw new UsernameTakenError();
    }
    throw error;
  }

  await writeAudit(db, {
    actorUserId: input.actorUserId,
    action: "staff.create",
    organizerId: input.organizerId,
    targetId: userId,
    meta: { username, role: "admin" },
    ip: input.ip,
  });

  return { userId };
}

/**
 * Reset a staff password to a random temporary value. Only the owner of the
 * staff member's organizer may do this; all sessions are revoked.
 */
export async function resetStaffPassword(
  userId: string,
  options: ActorOptions,
): Promise<{ temporaryPassword: string }> {
  const db = options.db ?? getDb();
  const membership = await membershipForUser(userId, db);
  await requireOwner(membership.organizer_id, options.actorUserId, db);

  const temporaryPassword = randomBytes(9).toString("base64url");
  const now = new Date().toISOString();

  await db
    .update(users)
    .set({
      password_hash: await hashPassword(temporaryPassword),
      must_change_password: 1,
      updated_at: now,
    })
    .where(eq(users.id, userId));

  await deleteSessionsForUser(userId, db);

  await writeAudit(db, {
    actorUserId: options.actorUserId,
    action: "user.reset_password",
    organizerId: membership.organizer_id,
    targetId: userId,
    ip: options.ip,
  });

  return { temporaryPassword };
}

/**
 * Revoke a staff member: drop the membership, revoke sessions, and disable the
 * account. The user row is kept so audit history keeps its actor reference.
 */
export async function removeStaff(
  userId: string,
  options: ActorOptions,
): Promise<void> {
  const db = options.db ?? getDb();
  const membership = await membershipForUser(userId, db);
  await requireOwner(membership.organizer_id, options.actorUserId, db);

  const now = new Date().toISOString();
  await deleteSessionsForUser(userId, db);
  await db
    .update(users)
    .set({ status: "disabled", updated_at: now })
    .where(eq(users.id, userId));
  await db
    .delete(organizer_members)
    .where(eq(organizer_members.id, membership.id));

  await writeAudit(db, {
    actorUserId: options.actorUserId,
    action: "staff.remove",
    organizerId: membership.organizer_id,
    targetId: userId,
    ip: options.ip,
  });
}
