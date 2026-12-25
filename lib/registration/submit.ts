import type { BatchItem } from "drizzle-orm/batch";
import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import { ulid } from "ulid";
import { getDb, type Db } from "../db/client";
import {
  athlete_profiles,
  audit_logs,
  event_age_categories,
  event_athlete_claims,
  event_seni_categories,
  event_tanding_classes,
  events,
  invoices,
  organizers,
  registration_entries,
  registration_entry_members,
  registrations,
  submission_athlete_consents,
  submissions,
} from "../db/schema";
import {
  evaluateSelection,
  type EligibilityError,
  type ProposalEntry,
} from "./eligibility";
import { isRecommendationLetterUsable } from "./letter";
import {
  parseRegistrationScope,
  type RegistrationScope,
} from "./scope";
import type { StoredSharedFields } from "./shared-fields";

export class RegistrationValidationError extends Error {
  errors: EligibilityError[];

  constructor(errors: EligibilityError[]) {
    super(errors.map((error) => error.message).join("; "));
    this.name = "RegistrationValidationError";
    this.errors = errors;
  }
}

export class RegistrationQuotaError extends Error {
  constructor(message = "Kuota kategori sudah penuh") {
    super(message);
    this.name = "RegistrationQuotaError";
  }
}

export class RegistrationClaimError extends Error {
  constructor(message = "NIK sudah terdaftar pada kategori ini") {
    super(message);
    this.name = "RegistrationClaimError";
  }
}

export class RegistrationWindowError extends Error {
  constructor(message = "Pendaftaran tidak dibuka atau sudah ditutup") {
    super(message);
    this.name = "RegistrationWindowError";
  }
}

export class RegistrationNotFoundError extends Error {
  constructor(message = "Pengajuan tidak ditemukan") {
    super(message);
    this.name = "RegistrationNotFoundError";
  }
}

export class RegistrationRetryError extends Error {
  constructor(message = "Nomor invoice gagal dibuat, coba lagi") {
    super(message);
    this.name = "RegistrationRetryError";
  }
}

export type SelectionEntry =
  | { discipline: "tanding"; classId: string }
  | { discipline: "seni"; seniCategoryId: string; participantIds: string[] };

export type AthleteSelection = {
  athleteId: string;
  kontingen?: string | null;
  pelatih?: string | null;
  noPelatih?: string | null;
  entries: SelectionEntry[];
};

export type RegistrantSnapshot = {
  name: string;
  username: string;
  phone?: string | null;
};

/** athleteProfileId -> guardian consent fileId */
export type GuardianConsentMap = Record<string, string>;

export type DraftInput = {
  userId: string;
  eventId: string;
  submissionId?: string;
  teamName?: string | null;
  kontingen?: string | null;
  pelatih?: string | null;
  noPelatih?: string | null;
  recommendationFileId?: string | null;
  registrant?: RegistrantSnapshot;
  guardianConsents?: GuardianConsentMap;
  athletes: AthleteSelection[];
  now?: Date;
  db?: Db;
};

export type SubmitInput = DraftInput;

export type SubmitResult = {
  submissionId: string;
  invoiceId: string;
  invoiceNumber: string;
  amount: number;
};

export const MAX_TEAM_NAME_CHARS = 100;

export const KELAS_SEKOLAH_RANGES: Record<string, [number, number]> = {
  "usia dini": [1, 6],
  "pra remaja": [1, 3],
  remaja: [1, 3],
};

export function kelasSekolahRangeForAgeCategory(
  ageCategoryName: string,
): [number, number] | null {
  const key = String(ageCategoryName ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  return KELAS_SEKOLAH_RANGES[key] ?? null;
}

export function assertSchoolGrades(
  config: LoadedConfig,
  athletes: AthleteSelection[],
): void {
  const errors: EligibilityError[] = [];
  for (const selection of athletes) {
    const athlete = config.athleteById.get(selection.athleteId);
    if (!athlete) continue;
    const grade = athlete.kelas_sekolah;
    for (const entry of selection.entries) {
      if (entry.discipline !== "tanding") continue;
      const sportClass = config.classById.get(entry.classId);
      if (!sportClass) continue;
      const ageName = config.ageCategoryName.get(sportClass.age_category_id) ?? "";
      const range = kelasSekolahRangeForAgeCategory(ageName);
      if (!range) continue;
      const [min, max] = range;
      if (
        grade === null ||
        grade === undefined ||
        !Number.isInteger(grade) ||
        grade < min ||
        grade > max
      ) {
        errors.push({
          code: "KELAS_SEKOLAH_WAJIB",
          message: `Kelas sekolah ${ageName} wajib diisi antara ${min}–${max}.`,
        });
      }
    }
  }
  if (errors.length > 0) {
    throw new RegistrationValidationError(errors);
  }
}

export function assertFinalRequirements(
  config: LoadedConfig,
  plan: PlannedRegistration[],
  shared: StoredSharedFields,
  teamName: string | null,
): void {
  const errors: EligibilityError[] = [];
  if (!shared.kontingen || !shared.kontingen.trim()) {
    errors.push({ code: "KONTINGEN_WAJIB", message: "Kontingen wajib diisi." });
  }
  if (!shared.pelatih || !shared.pelatih.trim()) {
    errors.push({ code: "PELATIH_WAJIB", message: "Pelatih wajib diisi." });
  }
  if (!shared.noPelatih || !shared.noPelatih.trim()) {
    errors.push({
      code: "NO_PELATIH_WAJIB",
      message: "No. pelatih wajib diisi.",
    });
  }
  const hasTeamEntry = plan.some((registration) =>
    registration.entries.some((entry) => {
      if (entry.discipline !== "seni" || !entry.seniCategoryId) return false;
      return (config.seniById.get(entry.seniCategoryId)?.team_size ?? 1) > 1;
    }),
  );
  if (hasTeamEntry && !teamName) {
    errors.push({ code: "NAMA_TIM_WAJIB", message: "Nama tim wajib diisi." });
  }
  if (errors.length > 0) {
    throw new RegistrationValidationError(errors);
  }
}

export function normalizeTeamName(
  value: string | null | undefined,
): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, MAX_TEAM_NAME_CHARS) : null;
}

export const MAX_SHARED_FIELD_CHARS = 100;

export function normalizeSharedField(
  value: string | null | undefined,
): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, MAX_SHARED_FIELD_CHARS) : null;
}

/**
 * Kontingen/pelatih sekarang milik pengajuan. Saat input tidak dikirim,
 * nilai lama dipertahankan agar draft/edit tidak menghapus data diam-diam.
 */
export function resolveSharedFields(
  input: {
    kontingen?: string | null;
    pelatih?: string | null;
    noPelatih?: string | null;
  },
  fallback: StoredSharedFields = {
    kontingen: null,
    pelatih: null,
    noPelatih: null,
  },
): StoredSharedFields {
  return {
    kontingen: normalizeSharedField(
      input.kontingen !== undefined ? input.kontingen : fallback.kontingen,
    ),
    pelatih: normalizeSharedField(
      input.pelatih !== undefined ? input.pelatih : fallback.pelatih,
    ),
    noPelatih: normalizeSharedField(
      input.noPelatih !== undefined ? input.noPelatih : fallback.noPelatih,
    ),
  };
}

export type AthleteRow = typeof athlete_profiles.$inferSelect;
type EventRow = typeof events.$inferSelect;

export type PlannedEntry = {
  entryId: string;
  discipline: "tanding" | "seni";
  classId: string | null;
  seniCategoryId: string | null;
  feeAmount: number;
  snapshotCategoryName: string;
  snapshotAgeCategory: string;
  snapshotJenkel: string;
  participants: Array<{ profile: AthleteRow; position: number }>;
  claimScope: string;
};

export type PlannedRegistration = {
  registrationId: string;
  athlete: AthleteRow;
  selection: AthleteSelection;
  entries: PlannedEntry[];
};

export type LoadedConfig = {
  event: EventRow;
  organizerStatus: string;
  athleteById: Map<string, AthleteRow>;
  classById: Map<string, typeof event_tanding_classes.$inferSelect>;
  seniById: Map<string, typeof event_seni_categories.$inferSelect>;
  ageCategoryName: Map<string, string>;
};

export function messageChain(error: unknown): string {
  const parts: string[] = [];
  let current: unknown = error;

  while (current instanceof Error) {
    parts.push(current.message);
    current = (current as { cause?: unknown }).cause;
  }

  return parts.join(" | ");
}

export async function loadConfig(
  userId: string,
  eventId: string,
  db: Db,
): Promise<LoadedConfig> {
  const [row] = await db
    .select({ event: events, organizerStatus: organizers.status })
    .from(events)
    .innerJoin(organizers, eq(events.organizer_id, organizers.id))
    .where(eq(events.id, eventId))
    .limit(1);

  if (!row) {
    throw new RegistrationNotFoundError("Event tidak ditemukan");
  }

  const [classes, seni, ageCategories, athletes] = await Promise.all([
    db
      .select()
      .from(event_tanding_classes)
      .where(eq(event_tanding_classes.event_id, eventId)),
    db
      .select()
      .from(event_seni_categories)
      .where(eq(event_seni_categories.event_id, eventId)),
    db
      .select()
      .from(event_age_categories)
      .where(eq(event_age_categories.event_id, eventId)),
    db
      .select()
      .from(athlete_profiles)
      .where(eq(athlete_profiles.user_id, userId)),
  ]);

  return {
    event: row.event,
    organizerStatus: row.organizerStatus,
    athleteById: new Map(athletes.map((athlete) => [athlete.id, athlete])),
    classById: new Map(classes.map((sportClass) => [sportClass.id, sportClass])),
    seniById: new Map(seni.map((category) => [category.id, category])),
    ageCategoryName: new Map(
      ageCategories.map((category) => [category.id, category.name]),
    ),
  };
}

export function assertEventOpen(
  config: LoadedConfig,
  now: Date,
  requireWindow: boolean,
): void {
  if (config.event.status !== "published") {
    throw new RegistrationWindowError("Event belum dibuka untuk pendaftaran");
  }
  if (config.organizerStatus !== "approved") {
    throw new RegistrationWindowError("Organizer belum disetujui");
  }
  if (!requireWindow) {
    return;
  }

  const open = config.event.registration_open_at;
  const close = config.event.registration_close_at;
  if (!open || !close) {
    throw new RegistrationWindowError("Jendela pendaftaran belum diatur");
  }

  const time = now.getTime();
  if (time < Date.parse(open)) {
    throw new RegistrationWindowError("Pendaftaran belum dibuka");
  }
  if (time > Date.parse(close)) {
    throw new RegistrationWindowError("Pendaftaran sudah ditutup");
  }
}

function proposals(athletes: AthleteSelection[]): ProposalEntry[] {
  const result: ProposalEntry[] = [];

  for (const selection of athletes) {
    for (const entry of selection.entries) {
      if (entry.discipline === "tanding") {
        result.push({
          discipline: "tanding",
          athleteId: selection.athleteId,
          classId: entry.classId,
        });
      } else {
        result.push({
          discipline: "seni",
          athleteId: selection.athleteId,
          seniCategoryId: entry.seniCategoryId,
          participantIds: entry.participantIds,
        });
      }
    }
  }

  return result;
}

export function validateAthletes(
  config: LoadedConfig,
  athletes: AthleteSelection[],
): void {
  const seen = new Set<string>();

  for (const selection of athletes) {
    if (seen.has(selection.athleteId)) {
      throw new RegistrationValidationError([
        {
          code: "ATLET_DUPLIKAT",
          message: "Atlet yang sama tidak boleh muncul dua kali",
        },
      ]);
    }
    seen.add(selection.athleteId);

    if (!config.athleteById.has(selection.athleteId)) {
      throw new RegistrationValidationError([
        {
          code: "ATLET_TIDAK_DITEMUKAN",
          message: "Atlet bukan milik akun ini",
        },
      ]);
    }

    for (const entry of selection.entries) {
      if (entry.discipline !== "seni") continue;
      if (!entry.participantIds.includes(selection.athleteId)) {
        throw new RegistrationValidationError([
          {
            code: "ANGGOTA_TIM",
            message: "Atlet utama harus menjadi anggota tim",
          },
        ]);
      }
      for (const participantId of entry.participantIds) {
        if (!config.athleteById.has(participantId)) {
          throw new RegistrationValidationError([
            {
              code: "ANGGOTA_TIM",
              message: "Anggota tim bukan milik akun ini",
            },
          ]);
        }
      }
    }
  }
}

/**
 * A submitted or edited selection must carry at least one category per athlete.
 * Partial selections are allowed only for drafts.
 */
export function assertSelectionsHaveEntries(
  athletes: AthleteSelection[],
  scope: RegistrationScope,
): void {
  const teamMemberIds = new Set<string>();
  for (const selection of athletes) {
    for (const entry of selection.entries) {
      if (entry.discipline === "seni") {
        for (const id of entry.participantIds) teamMemberIds.add(id);
      }
    }
  }

  const invalid = athletes.filter(
    (selection) =>
      selection.entries.length === 0 &&
      (scope === "open" || !teamMemberIds.has(selection.athleteId)),
  );

  if (athletes.length === 0 || invalid.length > 0) {
    throw new RegistrationValidationError([
      {
        code: "ENTRY_KOSONG",
        message: "Setiap atlet harus memilih minimal satu kategori",
      },
    ]);
  }
}

export function planEntries(
  config: LoadedConfig,
  athletes: AthleteSelection[],
): PlannedRegistration[] {
  const scope =
    parseRegistrationScope(config.event.registration_scope) ?? "open";
  const teamParticipantIds = new Set<string>();
  for (const selection of athletes) {
    for (const entry of selection.entries) {
      if (entry.discipline === "seni") {
        for (const id of entry.participantIds) teamParticipantIds.add(id);
      }
    }
  }

  return athletes
    .filter(
      (selection) =>
        selection.entries.length > 0 ||
        scope !== "single_entry" ||
        !teamParticipantIds.has(selection.athleteId),
    )
    .map((selection) => {
    const athlete = config.athleteById.get(selection.athleteId);
    if (!athlete) {
      throw new RegistrationValidationError([
        { code: "ATLET_TIDAK_DITEMUKAN", message: "Atlet tidak ditemukan" },
      ]);
    }

    const entries: PlannedEntry[] = selection.entries.map((entry) => {
      if (entry.discipline === "tanding") {
        const sportClass = config.classById.get(entry.classId);
        if (!sportClass) {
          throw new RegistrationValidationError([
            { code: "KELAS_TIDAK_DITEMUKAN", message: "Kelas tidak ditemukan" },
          ]);
        }
        return {
          entryId: ulid(),
          discipline: "tanding",
          classId: sportClass.id,
          seniCategoryId: null,
          feeAmount: sportClass.fee_override ?? config.event.fee_per_entry,
          snapshotCategoryName: sportClass.name,
          snapshotAgeCategory:
            config.ageCategoryName.get(sportClass.age_category_id) ?? "",
          snapshotJenkel: sportClass.jenkel,
          participants: [{ profile: athlete, position: 1 }],
          claimScope: "tanding",
        };
      }

      const category = config.seniById.get(entry.seniCategoryId);
      if (!category) {
        throw new RegistrationValidationError([
          {
            code: "KATEGORI_TIDAK_DITEMUKAN",
            message: "Kategori seni tidak ditemukan",
          },
        ]);
      }

      return {
        entryId: ulid(),
        discipline: "seni",
        classId: null,
        seniCategoryId: category.id,
        feeAmount: category.fee_override ?? config.event.fee_per_entry,
        snapshotCategoryName: category.name,
        snapshotAgeCategory:
          config.ageCategoryName.get(category.age_category_id) ?? "",
        snapshotJenkel: category.jenkel,
        participants: entry.participantIds.map((participantId, index) => {
          const profile = config.athleteById.get(participantId);
          if (!profile) {
            throw new RegistrationValidationError([
              {
                code: "ANGGOTA_TIM",
                message: "Anggota tim tidak ditemukan",
              },
            ]);
          }
          return { profile, position: index + 1 };
        }),
        claimScope:
          config.event.seni_mode === "multiple"
            ? `seni:${category.kategori_seni.toUpperCase()}`
            : "seni:single",
      };
    });

    return {
      registrationId: ulid(),
      athlete,
      selection,
      entries,
    };
  });
}

export function staleClaimCleanupStatement(
  db: Db,
  eventId: string,
  plan: PlannedRegistration[],
): BatchItem<"sqlite"> | null {
  const niks = [
    ...new Set(
      plan.flatMap((registration) =>
        registration.entries.flatMap((entry) =>
          entry.participants.map((participant) => participant.profile.nik),
        ),
      ),
    ),
  ];
  if (niks.length === 0) return null;
  return db
    .delete(event_athlete_claims)
    .where(
      and(
        eq(event_athlete_claims.event_id, eventId),
        inArray(event_athlete_claims.nik, niks),
        sql`${event_athlete_claims.registration_entry_id} IN (
          SELECT re.id
          FROM registration_entries re
          JOIN registrations r ON r.id = re.registration_id
          JOIN submissions s ON s.id = r.submission_id
          WHERE s.event_id = ${eventId}
            AND s.status IN ('rejected', 'cancelled')
        )`,
      ),
    );
}

export function assertQuota(
  config: LoadedConfig,
  plan: PlannedRegistration[],
  released?: { classes: Map<string, number>; seni: Map<string, number> },
): void {
  const classIds = new Set<string>();
  const seniIds = new Set<string>();

  for (const registration of plan) {
    for (const entry of registration.entries) {
      if (entry.classId) classIds.add(entry.classId);
      if (entry.seniCategoryId) seniIds.add(entry.seniCategoryId);
    }
  }

  for (const id of classIds) {
    const sportClass = config.classById.get(id);
    if (
      sportClass &&
      sportClass.quota !== null &&
      sportClass.used_count - (released?.classes.get(id) ?? 0) >=
        sportClass.quota
    ) {
      throw new RegistrationQuotaError();
    }
  }

  for (const id of seniIds) {
    const category = config.seniById.get(id);
    if (
      category &&
      category.quota !== null &&
      category.used_count - (released?.seni.get(id) ?? 0) >=
        category.quota
    ) {
      throw new RegistrationQuotaError();
    }
  }
}

export async function assertClaimsAvailable(
  config: LoadedConfig,
  plan: PlannedRegistration[],
  db: Db,
  excludeEntryIds: string[] = [],
): Promise<EligibilityError[]> {
  const proposed: Array<{ nik: string; scopeKey: string; athleteId: string }> =
    [];

  for (const registration of plan) {
    for (const entry of registration.entries) {
      for (const participant of entry.participants) {
        proposed.push({
          nik: participant.profile.nik,
          scopeKey: entry.claimScope,
          athleteId: participant.profile.id,
        });
      }
    }
  }

  if (proposed.length === 0) {
    return [];
  }

  const niks = [...new Set(proposed.map((item) => item.nik))];
  const existing = await db
    .select({
      nik: event_athlete_claims.nik,
      scope_key: event_athlete_claims.scope_key,
      entry_id: event_athlete_claims.registration_entry_id,
    })
    .from(event_athlete_claims)
    .innerJoin(
      registration_entries,
      eq(event_athlete_claims.registration_entry_id, registration_entries.id),
    )
    .innerJoin(
      registrations,
      eq(registration_entries.registration_id, registrations.id),
    )
    .innerJoin(submissions, eq(registrations.submission_id, submissions.id))
    .where(
      and(
        eq(event_athlete_claims.event_id, config.event.id),
        inArray(event_athlete_claims.nik, niks),
        notInArray(submissions.status, ["rejected", "cancelled"]),
      ),
    );

  const exclude = new Set(excludeEntryIds);
  const taken = new Set(
    existing
      .filter((claim) => !exclude.has(claim.entry_id))
      .map((claim) => `${claim.nik}:${claim.scope_key}`),
  );

  const seenProposed = new Set<string>();
  const errors: EligibilityError[] = [];
  const pushed = new Set<string>();
  for (const item of proposed) {
    const key = `${item.nik}:${item.scopeKey}`;
    const duplicateInPlan = seenProposed.has(key);
    seenProposed.add(key);
    if (taken.has(key) || duplicateInPlan) {
      if (pushed.has(key)) continue;
      pushed.add(key);
      errors.push({
        code: "KLAIM_NIK_TERPAKAI",
        message: `NIK ${item.nik} sudah terdaftar pada kategori ini`,
      });
    }
  }

  const scope =
    parseRegistrationScope(config.event.registration_scope) ?? "open";

  if (scope === "single_entry") {
    const activeClaims = await db
      .select({
        nik: event_athlete_claims.nik,
        entryId: event_athlete_claims.registration_entry_id,
      })
      .from(event_athlete_claims)
      .innerJoin(
        registration_entries,
        eq(event_athlete_claims.registration_entry_id, registration_entries.id),
      )
      .innerJoin(
        registrations,
        eq(registration_entries.registration_id, registrations.id),
      )
      .innerJoin(submissions, eq(registrations.submission_id, submissions.id))
      .where(
        and(
          eq(event_athlete_claims.event_id, config.event.id),
          inArray(event_athlete_claims.nik, niks),
          inArray(submissions.status, ["submitted", "verified", "completed"]),
        ),
      );

    const claimed = new Set(
      activeClaims
        .filter((claim) => !exclude.has(claim.entryId))
        .map((claim) => claim.nik),
    );
    const proposedNiks = new Set(proposed.map((item) => item.nik));

    for (const nik of claimed) {
      if (!proposedNiks.has(nik)) continue;
      errors.push({
        code: "SATU_ENTRI_SAJA",
        message: "Atlet hanya boleh terdaftar di satu kategori pada event ini",
      });
    }
  }

  return errors;
}

export function guardianConsentStatements(
  db: Db,
  submissionId: string,
  consents: GuardianConsentMap | undefined,
  nowIso: string,
): BatchItem<"sqlite">[] {
  if (!consents) {
    return [];
  }

  return Object.entries(consents).map(([athleteProfileId, fileId]) =>
    db.insert(submission_athlete_consents).values({
      id: ulid(),
      submission_id: submissionId,
      athlete_profile_id: athleteProfileId,
      file_id: fileId,
      created_at: nowIso,
      updated_at: nowIso,
    }),
  );
}

function submissionStatements(
  db: Db,
  input: DraftInput,
  submissionId: string,
  nowIso: string,
  status: "draft" | "submitted",
  recommendationFileId: string | null,
  existingShared?: StoredSharedFields,
): { statements: BatchItem<"sqlite">[]; updateIndex: number } {
  const statements: BatchItem<"sqlite">[] = [];
  let updateIndex = -1;
  const shared = resolveSharedFields(input, existingShared);

  if (input.submissionId) {
    statements.push(
      db
        .delete(registration_entry_members)
        .where(
          sql`entry_id IN (SELECT id FROM registration_entries WHERE registration_id IN (SELECT id FROM registrations WHERE submission_id = ${submissionId}))`,
        ),
      db
        .delete(registration_entries)
        .where(
          sql`registration_id IN (SELECT id FROM registrations WHERE submission_id = ${submissionId})`,
        ),
      db.delete(registrations).where(eq(registrations.submission_id, submissionId)),
      db
        .delete(submission_athlete_consents)
        .where(eq(submission_athlete_consents.submission_id, submissionId)),
    );

    updateIndex = statements.length;
    statements.push(
      db
        .update(submissions)
        .set({
          status,
          submitted_at: status === "submitted" ? nowIso : null,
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
          version: sql`${submissions.version} + 1`,
          updated_at: nowIso,
        })
        .where(eq(submissions.id, submissionId)),
    );
  } else {
    statements.push(
      db.insert(submissions).values({
        id: submissionId,
        event_id: input.eventId,
        user_id: input.userId,
        status,
        team_name: normalizeTeamName(input.teamName),
        kontingen: shared.kontingen,
        pelatih: shared.pelatih,
        no_pelatih: shared.noPelatih,
        registrant_name: input.registrant?.name ?? null,
        registrant_username: input.registrant?.username ?? null,
        registrant_phone: input.registrant?.phone ?? null,
        recommendation_file_id: recommendationFileId,
        submitted_at: status === "submitted" ? nowIso : null,
        version: 1,
        created_at: nowIso,
        updated_at: nowIso,
      }),
    );
  }

  statements.push(
    ...guardianConsentStatements(
      db,
      submissionId,
      input.guardianConsents,
      nowIso,
    ),
  );

  return { statements, updateIndex };
}

export function assertEligibility(
  config: LoadedConfig,
  athletes: AthleteSelection[],
  claimErrors: EligibilityError[],
): void {
  const registrationScope =
    parseRegistrationScope(config.event.registration_scope) ?? "open";

  const result = evaluateSelection({
    event: { id: config.event.id },
    seniMode: config.event.seni_mode === "multiple" ? "multiple" : "single",
    registrationScope,
    entries: proposals(athletes),
    athletes: [...config.athleteById.values()].map((athlete) => ({
      id: athlete.id,
      jenkel: athlete.jenkel,
    })),
    classes: [...config.classById.values()].map((sportClass) => ({
      id: sportClass.id,
      jenkel: sportClass.jenkel,
      isActive: sportClass.is_active === 1,
    })),
    seniCategories: [...config.seniById.values()].map((category) => ({
      id: category.id,
      jenkel: category.jenkel,
      isActive: category.is_active === 1,
      teamSize: category.team_size,
    })),
    claims: claimErrors.map((error) => ({
      athleteId: "",
      scopeKey: "",
      message: error.message,
    })),
  });

  if (!result.ok) {
    const conflictingClaims = claimErrors.filter(
      (error) => error.code === "KLAIM_NIK_TERPAKAI",
    );

    if (conflictingClaims.length > 0) {
      throw new RegistrationClaimError(conflictingClaims[0]?.message);
    }
    if (claimErrors.length > 0) {
      throw new RegistrationValidationError(claimErrors);
    }
    throw new RegistrationValidationError(result.errors);
  }
}

export async function saveDraft(input: DraftInput): Promise<{
  submissionId: string;
  amount: number;
}> {
  const db = input.db ?? getDb();
  const now = input.now ?? new Date();
  const nowIso = now.toISOString();

  const config = await loadConfig(input.userId, input.eventId, db);
  assertEventOpen(config, now, false);
  validateAthletes(config, input.athletes);

  const plan = planEntries(config, input.athletes);
  const submissionId = input.submissionId ?? ulid();
  let existingLetter: string | null = null;
  let existingShared: StoredSharedFields | undefined;

  if (input.submissionId) {
    const [existing] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, submissionId))
      .limit(1);

    if (
      !existing ||
      existing.user_id !== input.userId ||
      existing.event_id !== input.eventId ||
      existing.status !== "draft"
    ) {
      throw new RegistrationNotFoundError("Draft tidak ditemukan");
    }
    existingLetter = existing.recommendation_file_id;
    existingShared = {
      kontingen: existing.kontingen,
      pelatih: existing.pelatih,
      noPelatih: existing.no_pelatih,
    };
  }

  const recommendationFileId = input.recommendationFileId ?? existingLetter;

  if (
    recommendationFileId &&
    !(await isRecommendationLetterUsable(
      recommendationFileId,
      { userId: input.userId, eventId: input.eventId },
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

  const { statements } = submissionStatements(
    db,
    input,
    submissionId,
    nowIso,
    "draft",
    recommendationFileId,
    existingShared,
  );

  const shared = resolveSharedFields(input, existingShared);

  for (const registration of plan) {
    statements.push(
      db.insert(registrations).values({
        id: registration.registrationId,
        submission_id: submissionId,
        event_id: input.eventId,
        athlete_profile_id: registration.athlete.id,
        snapshot_nama: registration.athlete.nama,
        snapshot_nik: registration.athlete.nik,
        snapshot_jenkel: registration.athlete.jenkel,
        snapshot_ttl: registration.athlete.ttl,
        snapshot_tanggal_lahir: registration.athlete.tanggal_lahir,
        snapshot_alamat: registration.athlete.alamat,
        snapshot_sekolah: registration.athlete.sekolah,
        snapshot_kelas_sekolah: registration.athlete.kelas_sekolah ?? null,
        snapshot_kontingen: shared.kontingen,
        snapshot_pelatih: shared.pelatih,
        snapshot_no_pelatih: shared.noPelatih,
        status: "draft",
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
      }
    }
  }

  await db.batch(statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);

  const amount = plan.reduce(
    (total, registration) =>
      total +
      registration.entries.reduce((sum, entry) => sum + entry.feeAmount, 0),
    0,
  );

  return { submissionId, amount };
}

export async function submitRegistration(
  input: SubmitInput,
): Promise<SubmitResult> {
  const db = input.db ?? getDb();
  const now = input.now ?? new Date();
  const nowIso = now.toISOString();

  const config = await loadConfig(input.userId, input.eventId, db);
  assertEventOpen(config, now, true);
  validateAthletes(config, input.athletes);
  assertSchoolGrades(config, input.athletes);
  assertSelectionsHaveEntries(
    input.athletes,
    parseRegistrationScope(config.event.registration_scope) ?? "open",
  );

  const plan = planEntries(config, input.athletes);
  assertQuota(config, plan);

  const claimErrors = await assertClaimsAvailable(config, plan, db);
  assertEligibility(config, input.athletes, claimErrors);

  const submissionId = input.submissionId ?? ulid();
  let existingLetter: string | null = null;
  let existingShared: StoredSharedFields | undefined;

  if (input.submissionId) {
    const [existing] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, submissionId))
      .limit(1);

    if (
      !existing ||
      existing.user_id !== input.userId ||
      existing.event_id !== input.eventId ||
      existing.status !== "draft"
    ) {
      throw new RegistrationNotFoundError("Draft tidak ditemukan");
    }
    existingLetter = existing.recommendation_file_id;
    existingShared = {
      kontingen: existing.kontingen,
      pelatih: existing.pelatih,
      noPelatih: existing.no_pelatih,
    };
  }

  const recommendationFileId = input.recommendationFileId ?? existingLetter;

  if (config.event.recommendation_letter_required === 1 && !recommendationFileId) {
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
      { userId: input.userId, eventId: input.eventId },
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

  const { statements } = submissionStatements(
    db,
    input,
    submissionId,
    nowIso,
    "submitted",
    recommendationFileId,
    existingShared,
  );

  const shared = resolveSharedFields(input, existingShared);
  const effectiveTeamName =
    input.teamName !== undefined
      ? normalizeTeamName(input.teamName)
      : ((
          await db
            .select({ team_name: submissions.team_name })
            .from(submissions)
            .where(eq(submissions.id, submissionId))
            .limit(1)
        )[0]?.team_name ?? null);
  assertFinalRequirements(config, plan, shared, effectiveTeamName);

  const cleanupStaleClaims = staleClaimCleanupStatement(db, input.eventId, plan);
  if (cleanupStaleClaims) {
    statements.push(cleanupStaleClaims);
  }

  for (const registration of plan) {
    statements.push(
      db.insert(registrations).values({
        id: registration.registrationId,
        submission_id: submissionId,
        event_id: input.eventId,
        athlete_profile_id: registration.athlete.id,
        snapshot_nama: registration.athlete.nama,
        snapshot_nik: registration.athlete.nik,
        snapshot_jenkel: registration.athlete.jenkel,
        snapshot_ttl: registration.athlete.ttl,
        snapshot_tanggal_lahir: registration.athlete.tanggal_lahir,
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
            event_id: input.eventId,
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

  const amount = plan.reduce(
    (total, registration) =>
      total +
      registration.entries.reduce((sum, entry) => sum + entry.feeAmount, 0),
    0,
  );

  const firstFreeze = config.event.config_frozen_at === null;
  const eventUpdateIndex = statements.length;
  statements.push(
    db
      .update(events)
      .set({
        invoice_seq: sql`${events.invoice_seq} + 1`,
        ...(firstFreeze ? { config_frozen_at: nowIso } : {}),
        updated_at: nowIso,
      })
      .where(eq(events.id, input.eventId)),
  );

  const invoiceId = ulid();
  const invoiceInsertIndex = statements.length;
  statements.push(
    db.insert(invoices).select(
      db
        .select({
          id: sql<string>`${invoiceId}`.as("inv_id"),
          submission_id: sql<string>`${submissionId}`.as("inv_submission"),
          number: sql<string>`'INV/' || ${events.slug} || '/' || ${events.invoice_seq}`.as(
            "inv_number",
          ),
          amount: sql<number>`${amount}`.as("inv_amount"),
          method: sql<string | null>`NULL`.as("inv_method"),
          status: sql<string>`'unpaid'`.as("inv_status"),
          proof_file_id: sql<string | null>`NULL`.as("inv_proof"),
          rejection_reason: sql<string | null>`NULL`.as("inv_rejection"),
          paid_at: sql<string | null>`NULL`.as("inv_paid"),
          verified_by: sql<string | null>`NULL`.as("inv_verified_by"),
          verified_at: sql<string | null>`NULL`.as("inv_verified_at"),
          version: sql<number>`1`.as("inv_version"),
          created_at: sql<string>`${nowIso}`.as("inv_created"),
          updated_at: sql<string>`${nowIso}`.as("inv_updated"),
        })
        .from(events)
        .where(eq(events.id, input.eventId)),
    ),
  );

  const entryCount = plan.reduce(
    (total, registration) => total + registration.entries.length,
    0,
  );

  if (firstFreeze) {
    statements.push(
      db.insert(audit_logs).values({
        id: ulid(),
        actor_user_id: input.userId,
        actor_role: "registrant",
        organizer_id: config.event.organizer_id,
        event_id: input.eventId,
        action: "event.freeze_config",
        target_type: "event",
        target_id: input.eventId,
        created_at: nowIso,
      }),
    );
  }

  statements.push(
    db.insert(audit_logs).values({
      id: ulid(),
      actor_user_id: input.userId,
      actor_role: "registrant",
      organizer_id: config.event.organizer_id,
      event_id: input.eventId,
      action: "registration.submit",
      target_type: "submission",
      target_id: submissionId,
      meta_json: JSON.stringify({
        athletes: plan.length,
        entries: entryCount,
        amount,
      }),
      created_at: nowIso,
    }),
  );

  let results: Array<{ rowsAffected?: number }>;
  try {
    results = (await db.batch(
      statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]],
    )) as Array<{ rowsAffected?: number }>;
  } catch (error) {
    const message = messageChain(error);
    if (message.includes("QUOTA_FULL")) {
      throw new RegistrationQuotaError();
    }
    if (message.includes("UNIQUE constraint failed: event_athlete_claims")) {
      throw new RegistrationClaimError();
    }
    if (message.includes("UNIQUE constraint failed: invoices.number")) {
      throw new RegistrationRetryError();
    }
    throw error;
  }

  if (
    results[eventUpdateIndex]?.rowsAffected !== 1 ||
    results[invoiceInsertIndex]?.rowsAffected !== 1
  ) {
    throw new RegistrationRetryError();
  }

  const [invoice] = await db
    .select({ number: invoices.number })
    .from(invoices)
    .where(eq(invoices.submission_id, submissionId))
    .limit(1);

  if (!invoice) {
    throw new RegistrationRetryError();
  }

  return {
    submissionId,
    invoiceId,
    invoiceNumber: invoice.number,
    amount,
  };
}

export async function recomputeSubmissionStatus(
  submissionId: string,
  db: Db = getDb(),
): Promise<string> {
  const [submission] = await db
    .select()
    .from(submissions)
    .where(eq(submissions.id, submissionId))
    .limit(1);

  if (!submission) {
    throw new RegistrationNotFoundError("Pengajuan tidak ditemukan");
  }

  // `cancelled` is terminal: recompute never changes it back.
  if (submission.status === "cancelled") {
    return "cancelled";
  }

  const rows = await db
    .select({ status: registrations.status })
    .from(registrations)
    .where(eq(registrations.submission_id, submissionId));

  const statuses = rows.map((row) => row.status);
  const all = (value: string) => statuses.every((status) => status === value);

  let status: string;
  if (statuses.length === 0) {
    status = "draft";
  } else if (all("cancelled")) {
    status = "cancelled";
  } else if (all("rejected")) {
    status = "rejected";
  } else if (
    statuses.includes("verified") &&
    statuses.every(
      (value) => value === "verified" || value === "rejected",
    )
  ) {
    status = "completed";
  } else if (all("draft")) {
    status = "draft";
  } else {
    status = "submitted";
  }

  if (status !== submission.status) {
    await db
      .update(submissions)
      .set({ status, updated_at: new Date().toISOString() })
      .where(eq(submissions.id, submissionId));
  }

  return status;
}