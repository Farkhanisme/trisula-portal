import type { BatchItem } from "drizzle-orm/batch";
import { eq, inArray, sql } from "drizzle-orm";
import { ulid } from "ulid";
import { getDb, type Db } from "../db/client";
import {
  event_athlete_claims,
  event_seni_categories,
  event_tanding_classes,
  invoices,
  registration_entries,
  registration_entry_members,
  registrations,
  submission_athlete_consents,
  submissions,
} from "../db/schema";
import {
  assertClaimsAvailable,
  assertEligibility,
  assertEventOpen,
  assertFinalRequirements,
  assertQuota,
  assertSchoolGrades,
  assertSelectionsHaveEntries,
  guardianConsentStatements,
  loadConfig,
  normalizeTeamName,
  planEntries,
  RegistrationValidationError,
  resolveSharedFields,
  staleClaimCleanupStatement,
  validateAthletes,
  type AthleteSelection,
  type GuardianConsentMap,
  type RegistrantSnapshot,
} from "./submit";
import { isRecommendationLetterUsable } from "./letter";
import { parseRegistrationScope } from "./scope";

export class SubmissionStateError extends Error {
  constructor(message = "Pengajuan tidak bisa diubah pada status ini") {
    super(message);
    this.name = "SubmissionStateError";
  }
}

export class SubmissionNotFoundError extends Error {
  constructor(message = "Pengajuan tidak ditemukan") {
    super(message);
    this.name = "SubmissionNotFoundError";
  }
}

export type UpdateSubmissionInput = {
  userId: string;
  athletes: AthleteSelection[];
  teamName?: string | null;
  kontingen?: string | null;
  pelatih?: string | null;
  noPelatih?: string | null;
  recommendationFileId?: string | null;
  registrant?: RegistrantSnapshot;
  guardianConsents?: GuardianConsentMap;
  now?: Date;
  db?: Db;
};

/**
 * Replace the selection of a submitted registration while its invoice is still
 * unpaid and no proof has been uploaded. Claims and quota reservations from the
 * old selection are released before the new ones are written, all in one batch.
 */
export async function updateSubmission(
  submissionId: string,
  input: UpdateSubmissionInput,
): Promise<{ amount: number }> {
  const db = input.db ?? getDb();
  const now = input.now ?? new Date();
  const nowIso = now.toISOString();

  const [submission] = await db
    .select()
    .from(submissions)
    .where(eq(submissions.id, submissionId))
    .limit(1);

  if (!submission || submission.user_id !== input.userId) {
    throw new SubmissionNotFoundError();
  }

  const [invoice] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.submission_id, submissionId))
    .limit(1);

  const editable =
    invoice !== null &&
    (invoice.status === "rejected" ||
      (invoice.status === "unpaid" && invoice.proof_file_id === null));

  if (!editable) {
    throw new SubmissionStateError(
      "Entri tidak bisa diubah setelah bukti diunggah atau dibayar",
    );
  }

  const registrationsForSubmission = await db
    .select({ id: registrations.id, status: registrations.status })
    .from(registrations)
    .where(eq(registrations.submission_id, submissionId));

  if (
    registrationsForSubmission.some(
      (row) => row.status === "verified" || row.status === "rejected",
    )
  ) {
    throw new SubmissionStateError(
      "Entri tidak bisa diubah setelah diverifikasi atau ditolak",
    );
  }

  const config = await loadConfig(input.userId, submission.event_id, db);
  assertEventOpen(config, now, true);
  validateAthletes(config, input.athletes);
  assertSchoolGrades(config, input.athletes);
  assertSelectionsHaveEntries(
    input.athletes,
    parseRegistrationScope(config.event.registration_scope) ?? "open",
  );

  const recommendationFileId =
    input.recommendationFileId ?? submission.recommendation_file_id;

  if (
    config.event.recommendation_letter_required === 1 &&
    !recommendationFileId
  ) {
    throw new RegistrationValidationError([
      {
        code: "SURAT_REKOMENDASI_WAJIB",
        message: "Surat rekomendasi kontingen wajib diunggah",
      },
    ]);
  }

  if (
    recommendationFileId &&
    !(await isRecommendationLetterUsable(
      recommendationFileId,
      { userId: input.userId, eventId: submission.event_id },
      db,
    ))
  ) {
    throw new RegistrationValidationError([
      {
        code: "SURAT_REKOMENDASI_TIDAK_VALID",
        message: "Surat rekomendasi tidak valid",
      },
    ]);
  }

  const plan = planEntries(config, input.athletes);

  const oldEntries = await db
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

  const oldEntryIds = oldEntries.map((entry) => entry.id);
  const releasedClasses = new Map<string, number>();
  const releasedSeni = new Map<string, number>();
  for (const entry of oldEntries) {
    if (entry.classId) {
      releasedClasses.set(
        entry.classId,
        (releasedClasses.get(entry.classId) ?? 0) + 1,
      );
    }
    if (entry.seniId) {
      releasedSeni.set(entry.seniId, (releasedSeni.get(entry.seniId) ?? 0) + 1);
    }
  }

  assertQuota(config, plan, {
    classes: releasedClasses,
    seni: releasedSeni,
  });

  const claimErrors = await assertClaimsAvailable(
    config,
    plan,
    db,
    oldEntryIds,
  );
  assertEligibility(config, input.athletes, claimErrors);

  const statements: BatchItem<"sqlite">[] = [];

  if (oldEntryIds.length > 0) {
    statements.push(
      db
        .delete(event_athlete_claims)
        .where(
          inArray(event_athlete_claims.registration_entry_id, oldEntryIds),
        ),
      db
        .delete(registration_entry_members)
        .where(inArray(registration_entry_members.entry_id, oldEntryIds)),
      db
        .delete(registration_entries)
        .where(inArray(registration_entries.id, oldEntryIds)),
    );
  }

  statements.push(
    db
      .delete(registrations)
      .where(eq(registrations.submission_id, submissionId)),
    db
      .delete(submission_athlete_consents)
      .where(eq(submission_athlete_consents.submission_id, submissionId)),
  );

  for (const [classId, count] of releasedClasses) {
    statements.push(
      db
        .update(event_tanding_classes)
        .set({
          used_count: sql`CASE WHEN ${event_tanding_classes.used_count} >= ${count} THEN ${event_tanding_classes.used_count} - ${count} ELSE 0 END`,
          updated_at: nowIso,
        })
        .where(eq(event_tanding_classes.id, classId)),
    );
  }
  for (const [seniId, count] of releasedSeni) {
    statements.push(
      db
        .update(event_seni_categories)
        .set({
          used_count: sql`CASE WHEN ${event_seni_categories.used_count} >= ${count} THEN ${event_seni_categories.used_count} - ${count} ELSE 0 END`,
          updated_at: nowIso,
        })
        .where(eq(event_seni_categories.id, seniId)),
    );
  }

  let amount = 0;
  const shared = resolveSharedFields(input, {
    kontingen: submission.kontingen,
    pelatih: submission.pelatih,
    noPelatih: submission.no_pelatih,
  });
  assertFinalRequirements(
    config,
    plan,
    shared,
    input.teamName !== undefined
      ? normalizeTeamName(input.teamName)
      : (submission.team_name ?? null),
  );

  const cleanupStaleClaims = staleClaimCleanupStatement(
    db,
    submission.event_id,
    plan,
  );
  if (cleanupStaleClaims) {
    statements.push(cleanupStaleClaims);
  }

  for (const registration of plan) {
    amount += registration.entries.reduce(
      (sum, entry) => sum + entry.feeAmount,
      0,
    );

    statements.push(
      db.insert(registrations).values({
        id: registration.registrationId,
        submission_id: submissionId,
        event_id: submission.event_id,
        athlete_profile_id: registration.athlete.id,
        snapshot_nama: registration.athlete.nama,
        snapshot_nik: registration.athlete.nik,
        snapshot_jenkel: registration.athlete.jenkel,
        snapshot_ttl: registration.athlete.ttl,
        snapshot_tanggal_lahir: registration.athlete.tanggal_lahir,
        snapshot_no_kk: registration.athlete.no_kk,
        snapshot_alamat: registration.athlete.alamat,
        snapshot_sekolah: registration.athlete.sekolah,
        snapshot_kelas_sekolah: registration.athlete.kelas_sekolah ?? null,
        snapshot_kontingen: shared.kontingen,
        snapshot_pelatih: shared.pelatih,
        snapshot_no_pelatih: shared.noPelatih,
        status: "submitted",
        created_at: nowIso,
        updated_at: nowIso,
      }),
    );

    for (const entry of registration.entries) {
      statements.push(
        db.insert(registration_entries).values({
          id: entry.entryId,
          registration_id: registration.registrationId,
          discipline: entry.discipline,
          tanding_class_id: entry.classId,
          seni_category_id: entry.seniCategoryId,
          snapshot_category_name: entry.snapshotCategoryName,
          snapshot_age_category: entry.snapshotAgeCategory,
          snapshot_jenkel: entry.snapshotJenkel,
          fee_amount: entry.feeAmount,
          created_at: nowIso,
          updated_at: nowIso,
        }),
      );

      for (const participant of entry.participants) {
        statements.push(
          db.insert(registration_entry_members).values({
            id: ulid(),
            entry_id: entry.entryId,
            athlete_profile_id: participant.profile.id,
            position: participant.position,
            snapshot_nama: participant.profile.nama,
            snapshot_nik: participant.profile.nik,
          }),
        );
        statements.push(
          db.insert(event_athlete_claims).values({
            id: ulid(),
            event_id: submission.event_id,
            nik: participant.profile.nik,
            scope_key: entry.claimScope,
            registration_entry_id: entry.entryId,
            created_at: nowIso,
          }),
        );
      }
    }
  }

  const classIds = new Set<string>();
  const seniIds = new Set<string>();
  for (const registration of plan) {
    for (const entry of registration.entries) {
      if (entry.classId) classIds.add(entry.classId);
      if (entry.seniCategoryId) seniIds.add(entry.seniCategoryId);
    }
  }
  for (const id of classIds) {
    statements.push(
      db
        .update(event_tanding_classes)
        .set({
          used_count: sql`${event_tanding_classes.used_count} + 1`,
          updated_at: nowIso,
        })
        .where(eq(event_tanding_classes.id, id)),
    );
  }
  for (const id of seniIds) {
    statements.push(
      db
        .update(event_seni_categories)
        .set({
          used_count: sql`${event_seni_categories.used_count} + 1`,
          updated_at: nowIso,
        })
        .where(eq(event_seni_categories.id, id)),
    );
  }

  statements.push(
    db
      .update(invoices)
      .set({
        amount,
        version: sql`${invoices.version} + 1`,
        updated_at: nowIso,
      })
      .where(eq(invoices.id, invoice.id)),
    db
      .update(submissions)
      .set({
        status: "submitted",
        recommendation_file_id: recommendationFileId,
        ...(input.registrant
          ? {
              registrant_name: input.registrant.name,
              registrant_username: input.registrant.username,
              registrant_phone: input.registrant.phone ?? null,
            }
          : {}),
        ...(input.teamName !== undefined
          ? { team_name: normalizeTeamName(input.teamName) }
          : {}),
        kontingen: shared.kontingen,
        pelatih: shared.pelatih,
        no_pelatih: shared.noPelatih,
        updated_at: nowIso,
      })
      .where(eq(submissions.id, submissionId)),
  );

  statements.push(
    ...guardianConsentStatements(
      db,
      submissionId,
      input.guardianConsents,
      nowIso,
    ),
  );

  await db.batch(statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);

  return { amount };
}