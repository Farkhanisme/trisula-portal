import type { BatchItem } from "drizzle-orm/batch";
import { and, eq, inArray, sql } from "drizzle-orm";
import { ulid } from "ulid";
import { getDb, type Db } from "../db/client";
import {
  audit_logs,
  event_athlete_claims,
  event_exports,
  event_seni_categories,
  event_tanding_classes,
  events,
  invoices,
  organizer_members,
  registration_entries,
  registration_entry_members,
  registrations,
  submissions,
} from "../db/schema";

export { recomputeSubmissionStatus } from "./submit";

export class SubmissionCancelError extends Error {
  constructor(message = "Pengajuan tidak bisa dibatalkan") {
    super(message);
    this.name = "SubmissionCancelError";
  }
}

export class SubmissionCancelForbiddenError extends Error {
  constructor(message = "Anda tidak berhak membatalkan pengajuan ini") {
    super(message);
    this.name = "SubmissionCancelForbiddenError";
  }
}

export type CancelResult = {
  invoiceStatusBefore: string;
  entriesReleased: number;
  quotaReleased: { tanding: number; seni: number };
};

type SubmissionContext = {
  submission: typeof submissions.$inferSelect;
  invoice: typeof invoices.$inferSelect | null;
  organizerId: string | null;
};

async function loadContext(
  submissionId: string,
  db: Db,
): Promise<SubmissionContext> {
  const [submission] = await db
    .select()
    .from(submissions)
    .where(eq(submissions.id, submissionId))
    .limit(1);

  if (!submission) {
    throw new SubmissionCancelError("Pengajuan tidak ditemukan");
  }

  const [invoice] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.submission_id, submissionId))
    .limit(1);

  const [event] = await db
    .select({ organizer_id: events.organizer_id })
    .from(events)
    .where(eq(events.id, submission.event_id))
    .limit(1);

  return {
    submission,
    invoice: invoice ?? null,
    organizerId: event?.organizer_id ?? null,
  };
}

async function loadRelease(submissionId: string, db: Db) {
  const entryRows = await db
    .select({
      id: registration_entries.id,
      classId: registration_entries.tanding_class_id,
      seniId: registration_entries.seni_category_id,
    })
    .from(registration_entries)
    .innerJoin(
      registrations,
      eq(registration_entries.registration_id, registrations.id),
    )
    .where(eq(registrations.submission_id, submissionId));

  const classes = new Map<string, number>();
  const seni = new Map<string, number>();
  for (const entry of entryRows) {
    if (entry.classId) {
      classes.set(entry.classId, (classes.get(entry.classId) ?? 0) + 1);
    }
    if (entry.seniId) {
      seni.set(entry.seniId, (seni.get(entry.seniId) ?? 0) + 1);
    }
  }

  return { entryIds: entryRows.map((row) => row.id), classes, seni };
}

function buildCancelStatements(
  db: Db,
  context: SubmissionContext,
  release: Awaited<ReturnType<typeof loadRelease>>,
  input: {
    actorUserId: string;
    actorRole: string;
    reason: string;
    nowIso: string;
    exported: boolean;
  },
): BatchItem<"sqlite">[] {
  const statements: BatchItem<"sqlite">[] = [];

  if (release.entryIds.length > 0) {
    statements.push(
      db
        .delete(event_athlete_claims)
        .where(
          inArray(event_athlete_claims.registration_entry_id, release.entryIds),
        ),
      db
        .delete(registration_entry_members)
        .where(inArray(registration_entry_members.entry_id, release.entryIds)),
      db
        .delete(registration_entries)
        .where(inArray(registration_entries.id, release.entryIds)),
    );
  }

  for (const [classId, count] of release.classes) {
    statements.push(
      db
        .update(event_tanding_classes)
        .set({
          used_count: sql`CASE WHEN ${event_tanding_classes.used_count} >= ${count} THEN ${event_tanding_classes.used_count} - ${count} ELSE 0 END`,
          updated_at: input.nowIso,
        })
        .where(eq(event_tanding_classes.id, classId)),
    );
  }
  for (const [seniId, count] of release.seni) {
    statements.push(
      db
        .update(event_seni_categories)
        .set({
          used_count: sql`CASE WHEN ${event_seni_categories.used_count} >= ${count} THEN ${event_seni_categories.used_count} - ${count} ELSE 0 END`,
          updated_at: input.nowIso,
        })
        .where(eq(event_seni_categories.id, seniId)),
    );
  }

  statements.push(
    db
      .update(registrations)
      .set({ status: "cancelled", updated_at: input.nowIso })
      .where(eq(registrations.submission_id, context.submission.id)),
  );

  if (context.invoice && context.invoice.status !== "cancelled") {
    statements.push(
      db
        .update(invoices)
        .set({
          status: "cancelled",
          version: sql`${invoices.version} + 1`,
          updated_at: input.nowIso,
        })
        .where(eq(invoices.id, context.invoice.id)),
    );
  }

  statements.push(
    db
      .update(submissions)
      .set({ status: "cancelled", updated_at: input.nowIso })
      .where(eq(submissions.id, context.submission.id)),
    db.insert(audit_logs).values({
      id: ulid(),
      actor_user_id: input.actorUserId,
      actor_role: input.actorRole,
      organizer_id: context.organizerId,
      event_id: context.submission.event_id,
      action: "submission.cancel",
      target_type: "submission",
      target_id: context.submission.id,
      meta_json: JSON.stringify({
        reason: input.reason,
        invoice_before: context.invoice?.status ?? null,
        invoice_after: "cancelled",
        entries_released: release.entryIds.length,
        quota_released: {
          tanding: [...release.classes.values()].reduce(
            (sum, value) => sum + value,
            0,
          ),
          seni: [...release.seni.values()].reduce(
            (sum, value) => sum + value,
            0,
          ),
        },
        exported: input.exported,
      }),
      created_at: input.nowIso,
    }),
  );

  return statements;
}

async function hasBeenExported(eventId: string, db: Db): Promise<boolean> {
  const [row] = await db
    .select({ id: event_exports.id })
    .from(event_exports)
    .where(eq(event_exports.event_id, eventId))
    .limit(1);
  return Boolean(row);
}

export async function cancelSubmission(
  submissionId: string,
  reason: string,
  options: { userId: string; db?: Db },
): Promise<CancelResult> {
  const trimmed = reason.trim();
  if (!trimmed) {
    throw new SubmissionCancelError("Alasan pembatalan wajib diisi");
  }

  const db = options.db ?? getDb();
  const context = await loadContext(submissionId, db);

  if (context.submission.user_id !== options.userId) {
    throw new SubmissionCancelForbiddenError();
  }

  const rows = await db
    .select({ status: registrations.status })
    .from(registrations)
    .where(eq(registrations.submission_id, submissionId));

  if (rows.some((row) => row.status === "verified" || row.status === "rejected")) {
    throw new SubmissionCancelError(
      "Pengajuan yang sudah diverifikasi/ditolak tidak bisa dibatalkan pendaftar",
    );
  }

  const invoiceStatus = context.invoice?.status ?? "none";
  if (invoiceStatus !== "unpaid" && invoiceStatus !== "rejected") {
    throw new SubmissionCancelError(
      "Invoice sudah diproses; hubungi panitia untuk pembatalan",
    );
  }

  const release = await loadRelease(submissionId, db);
  const nowIso = new Date().toISOString();
  const statements = buildCancelStatements(db, context, release, {
    actorUserId: options.userId,
    actorRole: "registrant",
    reason: trimmed,
    nowIso,
    exported: false,
  });

  await db.batch(statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);

  return {
    invoiceStatusBefore: invoiceStatus,
    entriesReleased: release.entryIds.length,
    quotaReleased: {
      tanding: [...release.classes.values()].reduce(
        (sum, value) => sum + value,
        0,
      ),
      seni: [...release.seni.values()].reduce((sum, value) => sum + value, 0),
    },
  };
}

export async function organizerCancelSubmission(
  submissionId: string,
  reason: string,
  options: { actorUserId: string; isPlatformAdmin?: boolean; db?: Db },
): Promise<CancelResult> {
  const trimmed = reason.trim();
  if (!trimmed) {
    throw new SubmissionCancelError("Alasan pembatalan wajib diisi");
  }

  const db = options.db ?? getDb();
  const context = await loadContext(submissionId, db);

  const [event] = await db
    .select({ organizer_id: events.organizer_id })
    .from(events)
    .where(eq(events.id, context.submission.event_id))
    .limit(1);

  if (!event) {
    throw new SubmissionCancelError("Event tidak ditemukan");
  }

  if (!options.isPlatformAdmin) {
    const [membership] = await db
      .select({ id: organizer_members.id })
      .from(organizer_members)
      .where(
        and(
          eq(organizer_members.organizer_id, event.organizer_id),
          eq(organizer_members.user_id, options.actorUserId),
        ),
      )
      .limit(1);

    if (!membership) {
      throw new SubmissionCancelForbiddenError();
    }
  }

  if (context.invoice?.status === "cancelled") {
    throw new SubmissionCancelError("Pengajuan sudah dibatalkan");
  }

  const release = await loadRelease(submissionId, db);
  const exported = await hasBeenExported(context.submission.event_id, db);
  const nowIso = new Date().toISOString();
  const invoiceStatus = context.invoice?.status ?? "none";

  const statements = buildCancelStatements(db, context, release, {
    actorUserId: options.actorUserId,
    actorRole: options.isPlatformAdmin ? "platform_admin" : "organizer",
    reason: trimmed,
    nowIso,
    exported,
  });

  await db.batch(statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);

  return {
    invoiceStatusBefore: invoiceStatus,
    entriesReleased: release.entryIds.length,
    quotaReleased: {
      tanding: [...release.classes.values()].reduce(
        (sum, value) => sum + value,
        0,
      ),
      seni: [...release.seni.values()].reduce((sum, value) => sum + value, 0),
    },
  };
}