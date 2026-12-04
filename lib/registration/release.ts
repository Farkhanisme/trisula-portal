import type { BatchItem } from "drizzle-orm/batch";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { ulid } from "ulid";
import { getDb, type Db } from "../db/client";
import {
  audit_logs,
  event_age_categories,
  event_athlete_claims,
  event_seni_categories,
  event_tanding_classes,
  events,
  organizer_members,
  registration_entries,
  registration_entry_members,
  registrations,
  submissions,
} from "../db/schema";
import { recomputeSubmissionStatus } from "./submit";

export class RegistrationStateError extends Error {
  constructor(message = "Status registrasi tidak mengizinkan aksi ini") {
    super(message);
    this.name = "RegistrationStateError";
  }
}

export class RegistrationNotFoundError extends Error {
  constructor(message = "Registrasi tidak ditemukan") {
    super(message);
    this.name = "RegistrationNotFoundError";
  }
}

export class RegistrationForbiddenError extends Error {
  constructor(message = "Anda tidak berhak memverifikasi registrasi ini") {
    super(message);
    this.name = "RegistrationForbiddenError";
  }
}

type Options = {
  actorUserId: string;
  isPlatformAdmin?: boolean;
  ip?: string | null;
  db?: Db;
};

async function loadRegistration(registrationId: string, db: Db) {
  const [registration] = await db
    .select()
    .from(registrations)
    .where(eq(registrations.id, registrationId))
    .limit(1);

  if (!registration) {
    throw new RegistrationNotFoundError();
  }

  return registration;
}

async function requireOrganizerActor(
  eventId: string,
  options: Options,
  db: Db,
) {
  const [event] = await db
    .select({ organizer_id: events.organizer_id })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);

  if (!event) {
    throw new RegistrationNotFoundError("Event tidak ditemukan");
  }

  if (options.isPlatformAdmin) {
    return event.organizer_id;
  }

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
    throw new RegistrationForbiddenError();
  }

  return event.organizer_id;
}

type ReleasePlan = {
  released: boolean;
  statements: BatchItem<"sqlite">[];
  entryIds: string[];
};

async function prepareRelease(
  registrationId: string,
  db: Db,
  nowIso: string,
): Promise<ReleasePlan> {
  const entries = await db
    .select({
      id: registration_entries.id,
      classId: registration_entries.tanding_class_id,
      seniId: registration_entries.seni_category_id,
    })
    .from(registration_entries)
    .where(eq(registration_entries.registration_id, registrationId));

  const entryIds = entries.map((entry) => entry.id);
  if (entryIds.length === 0) {
    return { released: false, statements: [], entryIds };
  }

  const claims = await db
    .select({ id: event_athlete_claims.id })
    .from(event_athlete_claims)
    .where(
      inArray(event_athlete_claims.registration_entry_id, entryIds),
    );

  if (claims.length === 0) {
    return { released: false, statements: [], entryIds };
  }

  const classCounts = new Map<string, number>();
  const seniCounts = new Map<string, number>();
  for (const entry of entries) {
    if (entry.classId) {
      classCounts.set(entry.classId, (classCounts.get(entry.classId) ?? 0) + 1);
    }
    if (entry.seniId) {
      seniCounts.set(entry.seniId, (seniCounts.get(entry.seniId) ?? 0) + 1);
    }
  }

  const statements: BatchItem<"sqlite">[] = [
    db
      .delete(event_athlete_claims)
      .where(
        inArray(event_athlete_claims.registration_entry_id, entryIds),
      ),
  ];

  for (const [classId, count] of classCounts) {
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
  for (const [seniId, count] of seniCounts) {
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

  return { released: true, statements, entryIds };
}

/**
 * Release claims and quota for a registration. Idempotent: once the claims for
 * its entries are gone, later calls do not decrement the quota again.
 */
export async function releaseRegistration(
  registrationId: string,
  options: { db?: Db } = {},
): Promise<{ released: boolean; entryIds: string[] }> {
  const db = options.db ?? getDb();
  const nowIso = new Date().toISOString();
  await loadRegistration(registrationId, db);
  const plan = await prepareRelease(registrationId, db, nowIso);

  if (plan.released && plan.statements.length > 0) {
    await db.batch(
      plan.statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]],
    );
  }

  return { released: plan.released, entryIds: plan.entryIds };
}

export async function verifyRegistration(
  registrationId: string,
  options: Options,
): Promise<void> {
  const db = options.db ?? getDb();
  const registration = await loadRegistration(registrationId, db);
  const organizerId = await requireOrganizerActor(
    registration.event_id,
    options,
    db,
  );

  if (registration.status === "verified") {
    return;
  }
  if (registration.status !== "submitted") {
    throw new RegistrationStateError(
      "Hanya registrasi berstatus submitted yang bisa diverifikasi",
    );
  }

  const nowIso = new Date().toISOString();
  await db.batch([
    db
      .update(registrations)
      .set({
        status: "verified",
        verified_by: options.actorUserId,
        verified_at: nowIso,
        version: sql`${registrations.version} + 1`,
        updated_at: nowIso,
      })
      .where(eq(registrations.id, registrationId)),
    db.insert(audit_logs).values({
      id: ulid(),
      actor_user_id: options.actorUserId,
      actor_role: options.isPlatformAdmin ? "platform_admin" : "organizer",
      organizer_id: organizerId,
      event_id: registration.event_id,
      action: "registration.verify",
      target_type: "registration",
      target_id: registrationId,
      ip: options.ip ?? null,
      created_at: nowIso,
    }),
  ]);

  await recomputeSubmissionStatus(registration.submission_id, db);
}

export async function rejectRegistration(
  registrationId: string,
  reason: string,
  options: Options,
): Promise<void> {
  const trimmed = reason.trim();
  if (!trimmed) {
    throw new RegistrationStateError("Alasan penolakan wajib diisi");
  }

  const db = options.db ?? getDb();
  const registration = await loadRegistration(registrationId, db);
  const organizerId = await requireOrganizerActor(
    registration.event_id,
    options,
    db,
  );

  if (registration.status === "rejected") {
    return;
  }
  if (registration.status !== "submitted") {
    throw new RegistrationStateError(
      "Hanya registrasi berstatus submitted yang bisa ditolak",
    );
  }

  const nowIso = new Date().toISOString();
  const plan = await prepareRelease(registrationId, db, nowIso);

  const statements: BatchItem<"sqlite">[] = [...plan.statements];
  statements.push(
    db
      .update(registrations)
      .set({
        status: "rejected",
        rejection_reason: trimmed,
        verified_by: options.actorUserId,
        verified_at: nowIso,
        version: sql`${registrations.version} + 1`,
        updated_at: nowIso,
      })
      .where(eq(registrations.id, registrationId)),
    db.insert(audit_logs).values({
      id: ulid(),
      actor_user_id: options.actorUserId,
      actor_role: options.isPlatformAdmin ? "platform_admin" : "organizer",
      organizer_id: organizerId,
      event_id: registration.event_id,
      action: "registration.reject",
      target_type: "registration",
      target_id: registrationId,
      meta_json: JSON.stringify({ reason: trimmed }),
      ip: options.ip ?? null,
      created_at: nowIso,
    }),
  );

  await db.batch(statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);
  await recomputeSubmissionStatus(registration.submission_id, db);
}
/**
 * Move an entry to another class/category. Releases the old claim/quota and
 * claims/reserves the new one, updates snapshots, and audits the correction in
 * one batch. The athlete profile is never modified.
 */
export async function correctEntry(
  entryId: string,
  newCategoryId: string,
  options: Options,
): Promise<void> {
  const db = options.db ?? getDb();

  const [entry] = await db
    .select()
    .from(registration_entries)
    .where(eq(registration_entries.id, entryId))
    .limit(1);

  if (!entry) {
    throw new RegistrationNotFoundError("Entry tidak ditemukan");
  }

  const registration = await loadRegistration(entry.registration_id, db);
  const organizerId = await requireOrganizerActor(
    registration.event_id,
    options,
    db,
  );

  const ageCategoryName = new Map(
    (
      await db
        .select({
          id: event_age_categories.id,
          name: event_age_categories.name,
        })
        .from(event_age_categories)
        .where(eq(event_age_categories.event_id, registration.event_id))
    ).map((row) => [row.id, row.name]),
  );

  const nowIso = new Date().toISOString();
  const statements: BatchItem<"sqlite">[] = [];

  // Delete existing claims for this entry.
  statements.push(
    db
      .delete(event_athlete_claims)
      .where(eq(event_athlete_claims.registration_entry_id, entryId)),
  );

  if (entry.discipline === "tanding") {
    const oldId = entry.tanding_class_id;
    const [newClass] = await db
      .select()
      .from(event_tanding_classes)
      .where(
        and(
          eq(event_tanding_classes.id, newCategoryId),
          eq(event_tanding_classes.event_id, registration.event_id),
        ),
      )
      .limit(1);

    if (!newClass) {
      throw new RegistrationStateError("Kelas tujuan tidak ditemukan");
    }
    if (newClass.is_active !== 1) {
      throw new RegistrationStateError("Kelas tujuan nonaktif");
    }
    if (newClass.jenkel !== registration.snapshot_jenkel) {
      throw new RegistrationStateError("Jenkel tidak cocok dengan kelas tujuan");
    }
    if (
      newClass.quota !== null &&
      newClass.used_count >= newClass.quota &&
      newClass.id !== oldId
    ) {
      throw new RegistrationStateError("Kuota kelas tujuan penuh");
    }

    if (oldId && oldId !== newClass.id) {
      statements.push(
        db
          .update(event_tanding_classes)
          .set({
            used_count: sql`CASE WHEN ${event_tanding_classes.used_count} >= 1 THEN ${event_tanding_classes.used_count} - 1 ELSE 0 END`,
            updated_at: nowIso,
          })
          .where(eq(event_tanding_classes.id, oldId)),
        db
          .update(event_tanding_classes)
          .set({
            used_count: sql`${event_tanding_classes.used_count} + 1`,
            updated_at: nowIso,
          })
          .where(eq(event_tanding_classes.id, newClass.id)),
      );
    }

    statements.push(
      db.insert(event_athlete_claims).values({
        id: ulid(),
        event_id: registration.event_id,
        nik: registration.snapshot_nik,
        scope_key: `tanding:${newClass.id}`,
        registration_entry_id: entryId,
        created_at: nowIso,
      }),
      db
        .update(registration_entries)
        .set({
          tanding_class_id: newClass.id,
          seni_category_id: null,
          snapshot_category_name: newClass.name,
          snapshot_age_category:
            ageCategoryName.get(newClass.age_category_id) ?? "",
          snapshot_jenkel: newClass.jenkel,
          updated_at: nowIso,
        })
        .where(eq(registration_entries.id, entryId)),
    );

    statements.push(
      db.insert(audit_logs).values({
        id: ulid(),
        actor_user_id: options.actorUserId,
        actor_role: options.isPlatformAdmin ? "platform_admin" : "organizer",
        organizer_id: organizerId,
        event_id: registration.event_id,
        action: "registration.correct",
        target_type: "registration_entry",
        target_id: entryId,
        meta_json: JSON.stringify({
          discipline: "tanding",
          old_category_id: oldId,
          old_category_name: entry.snapshot_category_name,
          new_category_id: newClass.id,
          new_category_name: newClass.name,
        }),
        ip: options.ip ?? null,
        created_at: nowIso,
      }),
    );
  } else {
    const oldId = entry.seni_category_id;
    const [newCategory] = await db
      .select()
      .from(event_seni_categories)
      .where(
        and(
          eq(event_seni_categories.id, newCategoryId),
          eq(event_seni_categories.event_id, registration.event_id),
        ),
      )
      .limit(1);

    if (!newCategory) {
      throw new RegistrationStateError("Kategori seni tujuan tidak ditemukan");
    }
    if (newCategory.is_active !== 1) {
      throw new RegistrationStateError("Kategori seni tujuan nonaktif");
    }
    if (newCategory.jenkel !== registration.snapshot_jenkel) {
      throw new RegistrationStateError(
        "Jenkel tidak cocok dengan kategori seni tujuan",
      );
    }
    if (
      newCategory.quota !== null &&
      newCategory.used_count >= newCategory.quota &&
      newCategory.id !== oldId
    ) {
      throw new RegistrationStateError("Kuota kategori seni tujuan penuh");
    }

    const members = await db
      .select({
        nik: registration_entry_members.snapshot_nik,
        position: registration_entry_members.position,
      })
      .from(registration_entry_members)
      .where(eq(registration_entry_members.entry_id, entryId))
      .orderBy(asc(registration_entry_members.position));

    if (members.length !== newCategory.team_size) {
      throw new RegistrationStateError(
        "Jumlah anggota tim tidak sesuai kategori tujuan",
      );
    }

    if (oldId && oldId !== newCategory.id) {
      statements.push(
        db
          .update(event_seni_categories)
          .set({
            used_count: sql`CASE WHEN ${event_seni_categories.used_count} >= 1 THEN ${event_seni_categories.used_count} - 1 ELSE 0 END`,
            updated_at: nowIso,
          })
          .where(eq(event_seni_categories.id, oldId)),
        db
          .update(event_seni_categories)
          .set({
            used_count: sql`${event_seni_categories.used_count} + 1`,
            updated_at: nowIso,
          })
          .where(eq(event_seni_categories.id, newCategory.id)),
      );
    }

    for (const member of members) {
      statements.push(
        db.insert(event_athlete_claims).values({
          id: ulid(),
          event_id: registration.event_id,
          nik: member.nik,
          scope_key: `seni:${newCategory.id}`,
          registration_entry_id: entryId,
          created_at: nowIso,
        }),
      );
    }

    statements.push(
      db
        .update(registration_entries)
        .set({
          tanding_class_id: null,
          seni_category_id: newCategory.id,
          snapshot_category_name: newCategory.name,
          snapshot_age_category:
            ageCategoryName.get(newCategory.age_category_id) ?? "",
          snapshot_jenkel: newCategory.jenkel,
          updated_at: nowIso,
        })
        .where(eq(registration_entries.id, entryId)),
      db.insert(audit_logs).values({
        id: ulid(),
        actor_user_id: options.actorUserId,
        actor_role: options.isPlatformAdmin ? "platform_admin" : "organizer",
        organizer_id: organizerId,
        event_id: registration.event_id,
        action: "registration.correct",
        target_type: "registration_entry",
        target_id: entryId,
        meta_json: JSON.stringify({
          discipline: "seni",
          old_category_id: oldId,
          old_category_name: entry.snapshot_category_name,
          new_category_id: newCategory.id,
          new_category_name: newCategory.name,
        }),
        ip: options.ip ?? null,
        created_at: nowIso,
      }),
    );
  }

  try {
    await db.batch(
      statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]],
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("QUOTA_FULL")
    ) {
      throw new RegistrationStateError("Kuota kategori tujuan penuh");
    }
    throw error;
  }
}
