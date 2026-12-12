import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, type Db } from "../db/client";
import {
  athlete_profiles,
  events,
  invoices,
  registration_entries,
  registration_entry_members,
  registrations,
  submission_athlete_consents,
  submissions,
  users,
} from "../db/schema";

export type VerificationFilters = {
  status?: string;
  invoiceStatus?: string;
  search?: string;
};

export type VerificationRow = {
  id: string;
  status: string;
  teamName: string | null;
  submittedAt: string | null;
  createdAt: string;
  names: string;
  invoiceId: string | null;
  invoiceStatus: string | null;
  amount: number | null;
};

export async function listVerificationRows(
  eventId: string,
  filters: VerificationFilters = {},
  db: Db = getDb(),
): Promise<VerificationRow[]> {
  const conditions = [eq(submissions.event_id, eventId)];

  if (filters.status) {
    conditions.push(eq(submissions.status, filters.status));
  }
  if (filters.invoiceStatus) {
    conditions.push(eq(invoices.status, filters.invoiceStatus));
  }
  if (filters.search) {
    const pattern = `%${filters.search}%`;
    conditions.push(
      sql`EXISTS (SELECT 1 FROM registrations r WHERE r.submission_id = ${submissions.id} AND (r.snapshot_nama LIKE ${pattern} OR r.snapshot_nik LIKE ${pattern}))`,
    );
  }

  return db
    .select({
      id: submissions.id,
      status: submissions.status,
      teamName: submissions.team_name,
      submittedAt: submissions.submitted_at,
      createdAt: submissions.created_at,
      names: sql<string>`COALESCE((SELECT group_concat(snapshot_nama, ', ') FROM registrations r WHERE r.submission_id = ${submissions.id}), '')`,
      invoiceId: invoices.id,
      invoiceStatus: invoices.status,
      amount: invoices.amount,
    })
    .from(submissions)
    .leftJoin(invoices, eq(invoices.submission_id, submissions.id))
    .where(and(...conditions))
    .orderBy(desc(submissions.created_at));
}

export type VerificationDetail = {
  submission: typeof submissions.$inferSelect;
  event: typeof events.$inferSelect;
  invoice: typeof invoices.$inferSelect | null;
  registrant: {
    name: string | null;
    username: string | null;
    phone: string | null;
  } | null;
  athletes: Array<
    typeof athlete_profiles.$inferSelect & { consentFileId: string | null }
  >;
  consents: Array<typeof submission_athlete_consents.$inferSelect>;
  registrations: Array<{
    registration: typeof registrations.$inferSelect;
    entries: Array<{
      entry: typeof registration_entries.$inferSelect;
      members: Array<typeof registration_entry_members.$inferSelect>;
    }>;
  }>;
};

export async function getVerificationDetail(
  eventId: string,
  submissionId: string,
  db: Db = getDb(),
): Promise<VerificationDetail | null> {
  const [row] = await db
    .select({ submission: submissions, event: events })
    .from(submissions)
    .innerJoin(events, eq(submissions.event_id, events.id))
    .where(and(eq(submissions.id, submissionId), eq(submissions.event_id, eventId)))
    .limit(1);

  if (!row) {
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
          .where(
            inArray(registration_entries.registration_id, registrationIds),
          )
          .orderBy(asc(registration_entries.created_at));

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

  const participantIds = new Set<string>();
  for (const registration of registrationRows) {
    participantIds.add(registration.athlete_profile_id);
  }
  for (const member of memberRows) {
    participantIds.add(member.athlete_profile_id);
  }

  const athletes =
    participantIds.size === 0
      ? []
      : await db
          .select()
          .from(athlete_profiles)
          .where(inArray(athlete_profiles.id, [...participantIds]));

  const consents = await db
    .select()
    .from(submission_athlete_consents)
    .where(eq(submission_athlete_consents.submission_id, submissionId));

  const consentByAthlete = new Map(
    consents.map((row) => [row.athlete_profile_id, row.file_id]),
  );

  const [account] = await db
    .select({
      display_name: users.display_name,
      username: users.username,
      contact_phone: users.contact_phone,
    })
    .from(users)
    .where(eq(users.id, row.submission.user_id))
    .limit(1);

  return {
    submission: row.submission,
    event: row.event,
    invoice: invoice ?? null,
    registrant: {
      name: row.submission.registrant_name ?? account?.display_name ?? null,
      username:
        row.submission.registrant_username ?? account?.username ?? null,
      phone:
        row.submission.registrant_phone ?? account?.contact_phone ?? null,
    },
    athletes: athletes
      .map((athlete) => ({
        ...athlete,
        consentFileId: consentByAthlete.get(athlete.id) ?? null,
      }))
      .sort((a, b) => a.nama.localeCompare(b.nama, "id")),
    consents,
    registrations: registrationRows.map((registration) => ({
      registration,
      entries: entriesByRegistration.get(registration.id) ?? [],
    })),
  };
}