import { and, desc, eq, gte, lte } from "drizzle-orm";
import { getDb, type Db } from "./db/client";
import { audit_logs, users } from "./db/schema";

export type AuditFilters = {
  eventId?: string;
  actor?: string;
  action?: string;
  from?: string;
  to?: string;
  limit?: number;
};

export type AuditRow = {
  id: string;
  action: string;
  actorUserId: string | null;
  actorUsername: string | null;
  organizerId: string | null;
  eventId: string | null;
  targetType: string | null;
  targetId: string | null;
  metaJson: string | null;
  ip: string | null;
  createdAt: string;
};

const NIK_PATTERN = /\b\d{16}\b/g;

export function maskNikInText(value: string | null): string | null {
  if (!value) return value;
  return value.replace(NIK_PATTERN, (nik) => `${"*".repeat(10)}${nik.slice(-6)}`);
}

export async function listAuditLogs(
  filters: AuditFilters = {},
  db: Db = getDb(),
): Promise<AuditRow[]> {
  const conditions = [];

  if (filters.eventId) {
    conditions.push(eq(audit_logs.event_id, filters.eventId));
  }
  if (filters.action) {
    conditions.push(eq(audit_logs.action, filters.action));
  }
  if (filters.from) {
    conditions.push(gte(audit_logs.created_at, `${filters.from}T00:00:00.000Z`));
  }
  if (filters.to) {
    conditions.push(lte(audit_logs.created_at, `${filters.to}T23:59:59.999Z`));
  }

  let actorUserId: string | null = null;
  if (filters.actor) {
    const [actor] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, filters.actor))
      .limit(1);
    actorUserId = actor?.id ?? "__none__";
    conditions.push(eq(audit_logs.actor_user_id, actorUserId));
  }

  const rows = await db
    .select({
      id: audit_logs.id,
      action: audit_logs.action,
      actorUserId: audit_logs.actor_user_id,
      actorUsername: users.username,
      organizerId: audit_logs.organizer_id,
      eventId: audit_logs.event_id,
      targetType: audit_logs.target_type,
      targetId: audit_logs.target_id,
      metaJson: audit_logs.meta_json,
      ip: audit_logs.ip,
      createdAt: audit_logs.created_at,
    })
    .from(audit_logs)
    .leftJoin(users, eq(audit_logs.actor_user_id, users.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(audit_logs.created_at))
    .limit(filters.limit ?? 200);

  return rows.map((row) => ({
    ...row,
    metaJson: maskNikInText(row.metaJson),
  }));
}