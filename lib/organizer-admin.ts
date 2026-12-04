import { randomBytes } from "node:crypto";
import { desc, eq, inArray } from "drizzle-orm";
import { ulid } from "ulid";
import { hashPassword } from "./auth/password";
import { getDb, type Db } from "./db/client";
import {
  audit_logs,
  events,
  organizer_members,
  organizers,
  registrations,
  users,
} from "./db/schema";

type ActorOptions = {
  actorUserId: string;
  ip?: string | null;
  db?: Db;
};

const ACTIVE_EVENT_STATUSES = ["published", "registration_closed"];

/**
 * Pending organizers may still reach `/org` to see the waiting screen;
 * suspended organizers are blocked for members. Read-only support access is
 * allowed through so platform admins can inspect the account.
 */
export function canAccessOrganizer(
  status: string,
  isSupport: boolean,
): boolean {
  return isSupport || status !== "suspended";
}

async function writeAudit(
  db: Db,
  input: {
    actorUserId: string;
    action: string;
    organizerId?: string | null;
    targetType?: string;
    targetId?: string;
    meta?: Record<string, unknown>;
    ip?: string | null;
  },
): Promise<void> {
  await db.insert(audit_logs).values({
    id: ulid(),
    actor_user_id: input.actorUserId,
    actor_role: "platform_admin",
    organizer_id: input.organizerId ?? null,
    action: input.action,
    target_type: input.targetType ?? null,
    target_id: input.targetId ?? null,
    meta_json: input.meta ? JSON.stringify(input.meta) : null,
    ip: input.ip ?? null,
    created_at: new Date().toISOString(),
  });
}

async function getOrganizer(organizerId: string, db: Db) {
  const [organizer] = await db
    .select()
    .from(organizers)
    .where(eq(organizers.id, organizerId))
    .limit(1);

  if (!organizer) {
    throw new Error("Organizer tidak ditemukan");
  }

  return organizer;
}

export async function approveOrganizer(
  organizerId: string,
  options: ActorOptions,
): Promise<void> {
  const db = options.db ?? getDb();
  await getOrganizer(organizerId, db);
  const now = new Date().toISOString();

  await db
    .update(organizers)
    .set({
      status: "approved",
      suspended_reason: null,
      approved_by: options.actorUserId,
      approved_at: now,
      updated_at: now,
    })
    .where(eq(organizers.id, organizerId));

  await writeAudit(db, {
    actorUserId: options.actorUserId,
    action: "organizer.approve",
    organizerId,
    targetType: "organizer",
    targetId: organizerId,
    ip: options.ip,
  });
}

export async function suspendOrganizer(
  organizerId: string,
  reason: string,
  options: ActorOptions,
): Promise<void> {
  if (!reason.trim()) {
    throw new Error("Alasan penangguhan wajib diisi");
  }

  const db = options.db ?? getDb();
  await getOrganizer(organizerId, db);
  const now = new Date().toISOString();

  await db
    .update(organizers)
    .set({
      status: "suspended",
      suspended_reason: reason.trim(),
      updated_at: now,
    })
    .where(eq(organizers.id, organizerId));

  await writeAudit(db, {
    actorUserId: options.actorUserId,
    action: "organizer.suspend",
    organizerId,
    targetType: "organizer",
    targetId: organizerId,
    meta: { reason: reason.trim() },
    ip: options.ip,
  });
}

export async function reactivateOrganizer(
  organizerId: string,
  options: ActorOptions,
): Promise<void> {
  const db = options.db ?? getDb();
  await getOrganizer(organizerId, db);
  const now = new Date().toISOString();

  await db
    .update(organizers)
    .set({
      status: "approved",
      suspended_reason: null,
      updated_at: now,
    })
    .where(eq(organizers.id, organizerId));

  await writeAudit(db, {
    actorUserId: options.actorUserId,
    action: "organizer.reactivate",
    organizerId,
    targetType: "organizer",
    targetId: organizerId,
    ip: options.ip,
  });
}

/**
 * Reset a user's password to a random temporary value. The plaintext is
 * returned once for display; only the hash is stored.
 */
export async function resetUserPassword(
  userId: string,
  options: ActorOptions,
): Promise<{ temporaryPassword: string }> {
  const db = options.db ?? getDb();
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) {
    throw new Error("Pengguna tidak ditemukan");
  }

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

  await writeAudit(db, {
    actorUserId: options.actorUserId,
    action: "user.reset_password",
    targetType: "user",
    targetId: userId,
    ip: options.ip,
  });

  return { temporaryPassword };
}

export type PlatformSummary = {
  organizerCounts: { pending: number; approved: number; suspended: number };
  activeEvents: number;
  recentRegistrations: Array<{
    id: string;
    eventName: string;
    snapshotNama: string;
    status: string;
    createdAt: string;
  }>;
};

export async function getPlatformSummary(
  db: Db = getDb(),
): Promise<PlatformSummary> {
  const organizerRows = await db
    .select({ status: organizers.status })
    .from(organizers);

  const organizerCounts = { pending: 0, approved: 0, suspended: 0 };
  for (const row of organizerRows) {
    if (row.status in organizerCounts) {
      organizerCounts[row.status as keyof typeof organizerCounts] += 1;
    }
  }

  const activeEvents = await db
    .select({ id: events.id })
    .from(events)
    .where(inArray(events.status, ACTIVE_EVENT_STATUSES));

  const recent = await db
    .select({
      id: registrations.id,
      eventName: events.name,
      snapshotNama: registrations.snapshot_nama,
      status: registrations.status,
      createdAt: registrations.created_at,
    })
    .from(registrations)
    .innerJoin(events, eq(registrations.event_id, events.id))
    .orderBy(desc(registrations.created_at))
    .limit(10);

  return {
    organizerCounts,
    activeEvents: activeEvents.length,
    recentRegistrations: recent,
  };
}

export async function listOrganizers(db: Db = getDb()) {
  return db
    .select({
      id: organizers.id,
      name: organizers.name,
      slug: organizers.slug,
      status: organizers.status,
      suspendedReason: organizers.suspended_reason,
      createdAt: organizers.created_at,
    })
    .from(organizers)
    .orderBy(desc(organizers.created_at));
}

export async function getOrganizerDetail(
  organizerId: string,
  db: Db = getDb(),
) {
  const organizer = await getOrganizer(organizerId, db);

  const members = await db
    .select({
      userId: users.id,
      username: users.username,
      displayName: users.display_name,
      role: organizer_members.role,
    })
    .from(organizer_members)
    .innerJoin(users, eq(organizer_members.user_id, users.id))
    .where(eq(organizer_members.organizer_id, organizerId));

  const organizerEvents = await db
    .select({
      id: events.id,
      name: events.name,
      slug: events.slug,
      status: events.status,
      eventDate: events.event_date,
    })
    .from(events)
    .where(eq(events.organizer_id, organizerId))
    .orderBy(desc(events.created_at));

  return { organizer, members, events: organizerEvents };
}
