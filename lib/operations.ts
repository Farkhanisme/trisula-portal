import { and, eq, inArray, lte } from "drizzle-orm";
import { getDb, type Db } from "./db/client";
import {
  events,
  registration_entries,
  registration_entry_members,
  registrations,
  submissions,
} from "./db/schema";

export const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export async function closeExpiredRegistrations(
  options: { now?: Date; db?: Db } = {},
): Promise<number> {
  const db = options.db ?? getDb();
  const nowIso = (options.now ?? new Date()).toISOString();

  const expired = await db
    .select({ id: events.id })
    .from(events)
    .where(
      and(
        eq(events.status, "published"),
        lte(events.registration_close_at, nowIso),
      ),
    );

  let closed = 0;
  for (const event of expired) {
    await db
      .update(events)
      .set({ status: "registration_closed", updated_at: nowIso })
      .where(eq(events.id, event.id));
    closed += 1;
  }

  return closed;
}

export async function cleanupDrafts(
  options: { now?: Date; db?: Db } = {},
): Promise<number> {
  const db = options.db ?? getDb();
  const now = options.now ?? new Date();
  const cutoff = new Date(now.getTime() - DRAFT_TTL_MS).toISOString();

  const stale = await db
    .select({ id: submissions.id })
    .from(submissions)
    .where(
      and(eq(submissions.status, "draft"), lte(submissions.updated_at, cutoff)),
    );

  let removed = 0;
  for (const submission of stale) {
    const registrationRows = await db
      .select({ id: registrations.id })
      .from(registrations)
      .where(eq(registrations.submission_id, submission.id));
    const registrationIds = registrationRows.map((row) => row.id);

    if (registrationIds.length > 0) {
      const entryRows = await db
        .select({ id: registration_entries.id })
        .from(registration_entries)
        .where(inArray(registration_entries.registration_id, registrationIds));
      const entryIds = entryRows.map((row) => row.id);

      if (entryIds.length > 0) {
        await db
          .delete(registration_entry_members)
          .where(inArray(registration_entry_members.entry_id, entryIds));
        await db
          .delete(registration_entries)
          .where(inArray(registration_entries.id, entryIds));
      }

      await db
        .delete(registrations)
        .where(inArray(registrations.id, registrationIds));
    }

    await db.delete(submissions).where(eq(submissions.id, submission.id));
    removed += 1;
  }

  return removed;
}