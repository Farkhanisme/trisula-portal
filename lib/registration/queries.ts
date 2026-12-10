import { asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "../db/client";
import {
  events,
  invoices,
  registration_entries,
  registration_entry_members,
  registrations,
  submissions,
} from "../db/schema";

export type UserSubmissionRow = {
  id: string;
  eventId: string;
  eventName: string;
  eventSlug: string;
  status: string;
  teamName: string | null;
  submittedAt: string | null;
  createdAt: string;
  invoiceId: string | null;
  invoiceNumber: string | null;
  invoiceStatus: string | null;
  invoiceAmount: number | null;
};

export async function listUserSubmissions(
  userId: string,
  db: Db = getDb(),
  limit?: number,
): Promise<UserSubmissionRow[]> {
  const rows = await db
    .select({
      id: submissions.id,
      eventId: events.id,
      eventName: events.name,
      eventSlug: events.slug,
      status: submissions.status,
      teamName: submissions.team_name,
      submittedAt: submissions.submitted_at,
      createdAt: submissions.created_at,
      invoiceId: invoices.id,
      invoiceNumber: invoices.number,
      invoiceStatus: invoices.status,
      invoiceAmount: invoices.amount,
    })
    .from(submissions)
    .innerJoin(events, eq(submissions.event_id, events.id))
    .leftJoin(invoices, eq(invoices.submission_id, submissions.id))
    .where(eq(submissions.user_id, userId))
    .orderBy(desc(submissions.created_at));

  return limit ? rows.slice(0, limit) : rows;
}

export type UserSubmissionDetail = {
  submission: typeof submissions.$inferSelect;
  event: typeof events.$inferSelect;
  invoice: typeof invoices.$inferSelect | null;
  registrations: Array<{
    registration: typeof registrations.$inferSelect;
    entries: Array<{
      entry: typeof registration_entries.$inferSelect;
      members: Array<typeof registration_entry_members.$inferSelect>;
    }>;
  }>;
};

export async function getUserSubmissionDetail(
  submissionId: string,
  userId: string,
  db: Db = getDb(),
): Promise<UserSubmissionDetail | null> {
  const [row] = await db
    .select({ submission: submissions, event: events })
    .from(submissions)
    .innerJoin(events, eq(submissions.event_id, events.id))
    .where(eq(submissions.id, submissionId))
    .limit(1);

  if (!row || row.submission.user_id !== userId) {
    return null;
  }

  const [invoice] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.submission_id, submissionId))
    .limit(1);

  const registrationRows = await db
    .select()
    .from(registrations)
    .where(eq(registrations.submission_id, submissionId))
    .orderBy(asc(registrations.created_at));

  const registrationIds = registrationRows.map((registration) => registration.id);
  const entryRows =
    registrationIds.length === 0
      ? []
      : await db
          .select()
          .from(registration_entries)
          .where(inArray(registration_entries.registration_id, registrationIds))
          .orderBy(
            asc(registration_entries.created_at),
            asc(registration_entries.id),
          );

  const entryIds = entryRows.map((entry) => entry.id);
  const memberRows =
    entryIds.length === 0
      ? []
      : await db
          .select()
          .from(registration_entry_members)
          .where(inArray(registration_entry_members.entry_id, entryIds))
          .orderBy(asc(registration_entry_members.position));

  const membersByEntry = new Map<
    string,
    Array<typeof registration_entry_members.$inferSelect>
  >();
  for (const member of memberRows) {
    const list = membersByEntry.get(member.entry_id) ?? [];
    list.push(member);
    membersByEntry.set(member.entry_id, list);
  }

  const entriesByRegistration = new Map<
    string,
    Array<{
      entry: typeof registration_entries.$inferSelect;
      members: Array<typeof registration_entry_members.$inferSelect>;
    }>
  >();
  for (const entry of entryRows) {
    const list = entriesByRegistration.get(entry.registration_id) ?? [];
    list.push({ entry, members: membersByEntry.get(entry.id) ?? [] });
    entriesByRegistration.set(entry.registration_id, list);
  }

  return {
    submission: row.submission,
    event: row.event,
    invoice: invoice ?? null,
    registrations: registrationRows.map((registration) => ({
      registration,
      entries: entriesByRegistration.get(registration.id) ?? [],
    })),
  };
}