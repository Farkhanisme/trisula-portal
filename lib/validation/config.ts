import { and, eq } from "drizzle-orm";
import { ulid } from "ulid";
import { getDb, type Db } from "../db/client";
import {
  audit_logs,
  event_age_categories,
  event_seni_categories,
  event_tanding_classes,
  events,
  organizer_members,
  submissions,
} from "../db/schema";
import {
  parseRegistrationScope,
  type RegistrationScope,
} from "../registration/scope";

export class EventConfigForbiddenError extends Error {
  constructor(message = "Anda bukan anggota penyelenggara event ini") {
    super(message);
    this.name = "EventConfigForbiddenError";
  }
}

export class EventConfigNotFoundError extends Error {
  constructor(message = "Event atau konfigurasi tidak ditemukan") {
    super(message);
    this.name = "EventConfigNotFoundError";
  }
}

export class ConfigFrozenError extends Error {
  constructor(message = "Konfigurasi sudah dibekukan setelah pengajuan pertama") {
    super(message);
    this.name = "ConfigFrozenError";
  }
}

export class ConfigDuplicateError extends Error {
  constructor(message = "Kombinasi kategori sudah ada") {
    super(message);
    this.name = "ConfigDuplicateError";
  }
}

export class ConfigValidationError extends Error {
  constructor(message = "Konfigurasi tidak valid") {
    super(message);
    this.name = "ConfigValidationError";
  }
}

const SENI_TEAM_SIZE: Record<string, number> = {
  TUNGGAL: 1,
  GANDA: 2,
  BEREGU: 3,
};

type ActorOptions = {
  actorUserId: string;
  db?: Db;
};

type LoadedEvent = {
  event: typeof events.$inferSelect;
  role: string;
};

async function loadEventForActor(
  eventId: string,
  actorUserId: string,
  db: Db,
): Promise<LoadedEvent> {
  const [event] = await db
    .select()
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);

  if (!event) {
    throw new EventConfigNotFoundError();
  }

  const [membership] = await db
    .select({ role: organizer_members.role })
    .from(organizer_members)
    .where(
      and(
        eq(organizer_members.organizer_id, event.organizer_id),
        eq(organizer_members.user_id, actorUserId),
      ),
    )
    .limit(1);

  if (!membership) {
    throw new EventConfigForbiddenError();
  }

  return { event, role: membership.role };
}

export async function isFrozen(
  event: typeof events.$inferSelect,
  db: Db,
): Promise<boolean> {
  if (event.config_frozen_at) {
    return true;
  }

  const [submitted] = await db
    .select({ id: submissions.id })
    .from(submissions)
    .where(
      and(
        eq(submissions.event_id, event.id),
        eq(submissions.status, "submitted"),
      ),
    )
    .limit(1);

  return Boolean(submitted);
}

export type ConfigPatch = {
  actorUserId: string;
  db?: Db;
  type: "create" | "update" | "deactivate" | "seni_mode" | "registration_scope";
  entity: "age_category" | "tanding_class" | "seni_category" | "event";
  /** True when an existing category/class display name is being changed. */
  nameChanged?: boolean;
};

export type ConfigMutableResult = {
  frozen: boolean;
  event: typeof events.$inferSelect;
  role: string;
};

/**
 * Validate whether a configuration change is allowed. After freeze:
 * creation, deactivation, and non-name updates are allowed; renaming an
 * existing item and changing `seni_mode` are rejected.
 */
export async function assertConfigMutable(
  eventId: string,
  patch: ConfigPatch,
): Promise<ConfigMutableResult> {
  const db = patch.db ?? getDb();
  const { event, role } = await loadEventForActor(
    eventId,
    patch.actorUserId,
    db,
  );
  const frozen = await isFrozen(event, db);

  if (frozen) {
    if (patch.type === "seni_mode") {
      throw new ConfigFrozenError("seni_mode tidak bisa diubah setelah pengajuan pertama");
    }
    if (patch.type === "registration_scope") {
      throw new ConfigFrozenError(
        "Cakupan pendaftaran tidak bisa diubah setelah pengajuan pertama",
      );
    }
    if (patch.type === "update" && patch.nameChanged) {
      throw new ConfigFrozenError(
        "Nama kategori/kelas tidak bisa diubah setelah freeze",
      );
    }
  }

  return { frozen, event, role };
}

async function auditConfigChange(
  event: typeof events.$inferSelect,
  actorUserId: string,
  role: string,
  db: Db,
  meta: Record<string, unknown>,
): Promise<void> {
  await db.insert(audit_logs).values({
    id: ulid(),
    actor_user_id: actorUserId,
    actor_role: role,
    organizer_id: event.organizer_id,
    event_id: event.id,
    action: "event.config_update",
    target_type: "event",
    target_id: event.id,
    meta_json: JSON.stringify(meta),
    created_at: new Date().toISOString(),
  });
}

async function assertAgeCategory(eventId: string, categoryId: string, db: Db) {
  const [row] = await db
    .select()
    .from(event_age_categories)
    .where(
      and(
        eq(event_age_categories.id, categoryId),
        eq(event_age_categories.event_id, eventId),
      ),
    )
    .limit(1);

  if (!row) {
    throw new EventConfigNotFoundError();
  }

  return row;
}

export type CreateAgeCategoryInput = {
  eventId: string;
  actorUserId: string;
  name: string;
  orderIndex?: number;
  db?: Db;
};

export async function createAgeCategory(input: CreateAgeCategoryInput) {
  const db = input.db ?? getDb();
  const name = input.name.trim();
  if (!name) {
    throw new ConfigValidationError("Nama kategori usia wajib diisi");
  }

  const { frozen, event, role } = await assertConfigMutable(input.eventId, {
    actorUserId: input.actorUserId,
    type: "create",
    entity: "age_category",
    db,
  });

  const now = new Date().toISOString();
  const [row] = await db
    .insert(event_age_categories)
    .values({
      id: ulid(),
      event_id: input.eventId,
      name,
      order_index: input.orderIndex ?? 0,
      created_at: now,
      updated_at: now,
    })
    .returning();

  if (frozen) {
    await auditConfigChange(event, input.actorUserId, role, db, {
      entity: "age_category",
      action: "create",
      id: row.id,
    });
  }

  return row;
}

export type UpdateAgeCategoryInput = {
  actorUserId: string;
  name?: string;
  orderIndex?: number;
  isActive?: boolean;
};

export async function updateAgeCategory(
  eventId: string,
  categoryId: string,
  input: UpdateAgeCategoryInput,
  db: Db = getDb(),
) {
  const current = await assertAgeCategory(eventId, categoryId, db);

  const name = input.name?.trim();
  const nameChanged = name !== undefined && name !== current.name;
  if (name !== undefined && !name) {
    throw new ConfigValidationError("Nama kategori usia wajib diisi");
  }

  const { frozen, event, role } = await assertConfigMutable(eventId, {
    actorUserId: input.actorUserId,
    type: "update",
    entity: "age_category",
    nameChanged,
    db,
  });

  const patch: Record<string, unknown> = {};
  if (name !== undefined) patch.name = name;
  if (input.orderIndex !== undefined) patch.order_index = input.orderIndex;
  if (input.isActive !== undefined) patch.is_active = input.isActive ? 1 : 0;

  patch.updated_at = new Date().toISOString();
  const [row] = await db
    .update(event_age_categories)
    .set(patch)
    .where(eq(event_age_categories.id, categoryId))
    .returning();

  if (frozen) {
    await auditConfigChange(event, input.actorUserId, role, db, {
      entity: "age_category",
      action: "update",
      id: categoryId,
      ...(nameChanged ? { old_name: current.name, new_name: name } : {}),
    });
  }

  return row;
}

export async function deactivateAgeCategory(
  eventId: string,
  categoryId: string,
  options: ActorOptions,
) {
  const db = options.db ?? getDb();
  await assertAgeCategory(eventId, categoryId, db);

  const { frozen, event, role } = await assertConfigMutable(eventId, {
    actorUserId: options.actorUserId,
    type: "deactivate",
    entity: "age_category",
    db,
  });

  const [row] = await db
    .update(event_age_categories)
    .set({ is_active: 0, updated_at: new Date().toISOString() })
    .where(eq(event_age_categories.id, categoryId))
    .returning();

  if (frozen) {
    await auditConfigChange(event, options.actorUserId, role, db, {
      entity: "age_category",
      action: "deactivate",
      id: categoryId,
    });
  }

  return row;
}

export type CreateTandingClassInput = {
  eventId: string;
  actorUserId: string;
  ageCategoryId: string;
  jenkel: string;
  name: string;
  weightMin?: number | null;
  weightMax?: number | null;
  feeOverride?: number | null;
  quota?: number | null;
  db?: Db;
};

export async function createTandingClass(input: CreateTandingClassInput) {
  const db = input.db ?? getDb();
  await assertAgeCategory(input.eventId, input.ageCategoryId, db);

  const name = input.name.trim();
  if (!name || !input.jenkel.trim()) {
    throw new ConfigValidationError("Nama kelas dan jenkel wajib diisi");
  }
  if (
    input.weightMin != null &&
    input.weightMax != null &&
    input.weightMin > input.weightMax
  ) {
    throw new ConfigValidationError("Berat minimum melebihi maksimum");
  }

  const { frozen, event, role } = await assertConfigMutable(input.eventId, {
    actorUserId: input.actorUserId,
    type: "create",
    entity: "tanding_class",
    db,
  });

  const now = new Date().toISOString();
  const [row] = await db
    .insert(event_tanding_classes)
    .values({
      id: ulid(),
      event_id: input.eventId,
      age_category_id: input.ageCategoryId,
      jenkel: input.jenkel.trim(),
      name,
      weight_min: input.weightMin ?? null,
      weight_max: input.weightMax ?? null,
      fee_override: input.feeOverride ?? null,
      quota: input.quota ?? null,
      created_at: now,
      updated_at: now,
    })
    .returning();

  if (frozen) {
    await auditConfigChange(event, input.actorUserId, role, db, {
      entity: "tanding_class",
      action: "create",
      id: row.id,
    });
  }

  return row;
}

async function loadTandingClass(eventId: string, classId: string, db: Db) {
  const [row] = await db
    .select()
    .from(event_tanding_classes)
    .where(
      and(
        eq(event_tanding_classes.id, classId),
        eq(event_tanding_classes.event_id, eventId),
      ),
    )
    .limit(1);

  if (!row) {
    throw new EventConfigNotFoundError();
  }

  return row;
}

export type UpdateTandingClassInput = {
  actorUserId: string;
  name?: string;
  jenkel?: string;
  weightMin?: number | null;
  weightMax?: number | null;
  feeOverride?: number | null;
  quota?: number | null;
  isActive?: boolean;
};

export async function updateTandingClass(
  eventId: string,
  classId: string,
  input: UpdateTandingClassInput,
  db: Db = getDb(),
) {
  const current = await loadTandingClass(eventId, classId, db);

  const name = input.name?.trim();
  if (name !== undefined && !name) {
    throw new ConfigValidationError("Nama kelas wajib diisi");
  }
  const nameChanged = name !== undefined && name !== current.name;

  const feeChanged =
    input.feeOverride !== undefined &&
    input.feeOverride !== current.fee_override;

  const { frozen, event, role } = await assertConfigMutable(eventId, {
    actorUserId: input.actorUserId,
    type: "update",
    entity: "tanding_class",
    nameChanged,
    db,
  });

  const patch: Record<string, unknown> = {};
  if (name !== undefined) patch.name = name;
  if (input.jenkel !== undefined) patch.jenkel = input.jenkel.trim();
  if (input.weightMin !== undefined) patch.weight_min = input.weightMin;
  if (input.weightMax !== undefined) patch.weight_max = input.weightMax;
  if (input.feeOverride !== undefined) patch.fee_override = input.feeOverride;
  if (input.quota !== undefined) patch.quota = input.quota;
  if (input.isActive !== undefined) patch.is_active = input.isActive ? 1 : 0;
  patch.updated_at = new Date().toISOString();

  const [row] = await db
    .update(event_tanding_classes)
    .set(patch)
    .where(eq(event_tanding_classes.id, classId))
    .returning();

  if (frozen) {
    await auditConfigChange(event, input.actorUserId, role, db, {
      entity: "tanding_class",
      action: "update",
      id: classId,
      ...(feeChanged
        ? { old_fee: current.fee_override, new_fee: input.feeOverride }
        : {}),
    });
  }

  return row;
}

export type CreateSeniCategoryInput = {
  eventId: string;
  actorUserId: string;
  ageCategoryId: string;
  jenkel: string;
  name: string;
  kategoriSeni: string;
  teamSize: number;
  feeOverride?: number | null;
  quota?: number | null;
  db?: Db;
};

function normalizeSeni(
  kategoriSeni: string,
  teamSize: number,
): { kategori: string; teamSize: number } {
  const kategori = kategoriSeni.trim().toUpperCase();
  if (!kategori) {
    throw new ConfigValidationError("Kategori seni wajib diisi");
  }

  const required = SENI_TEAM_SIZE[kategori];
  if (required !== undefined) {
    if (teamSize !== required) {
      throw new ConfigValidationError(
        `${kategori} wajib team_size ${required}`,
      );
    }
  } else if (!Number.isInteger(teamSize) || teamSize < 1 || teamSize > 6) {
    throw new ConfigValidationError("team_size kustom harus 1–6");
  }

  return { kategori, teamSize };
}

export async function createSeniCategory(input: CreateSeniCategoryInput) {
  const db = input.db ?? getDb();
  await assertAgeCategory(input.eventId, input.ageCategoryId, db);

  const name = input.name.trim();
  if (!name || !input.jenkel.trim()) {
    throw new ConfigValidationError("Nama tampilan dan jenkel wajib diisi");
  }
  const normalized = normalizeSeni(input.kategoriSeni, input.teamSize);

  const [existing] = await db
    .select({ id: event_seni_categories.id })
    .from(event_seni_categories)
    .where(
      and(
        eq(event_seni_categories.event_id, input.eventId),
        eq(event_seni_categories.age_category_id, input.ageCategoryId),
        eq(event_seni_categories.jenkel, input.jenkel.trim()),
        eq(event_seni_categories.kategori_seni, normalized.kategori),
      ),
    )
    .limit(1);

  if (existing) {
    throw new ConfigDuplicateError();
  }

  const { frozen, event, role } = await assertConfigMutable(input.eventId, {
    actorUserId: input.actorUserId,
    type: "create",
    entity: "seni_category",
    db,
  });

  const now = new Date().toISOString();
  let row;
  try {
    [row] = await db
      .insert(event_seni_categories)
      .values({
        id: ulid(),
        event_id: input.eventId,
        age_category_id: input.ageCategoryId,
        jenkel: input.jenkel.trim(),
        name,
        kategori_seni: normalized.kategori,
        team_size: normalized.teamSize,
        fee_override: input.feeOverride ?? null,
        quota: input.quota ?? null,
        created_at: now,
        updated_at: now,
      })
      .returning();
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("UNIQUE constraint failed")
    ) {
      throw new ConfigDuplicateError();
    }
    throw error;
  }

  if (frozen) {
    await auditConfigChange(event, input.actorUserId, role, db, {
      entity: "seni_category",
      action: "create",
      id: row.id,
    });
  }

  return row;
}

async function loadSeniCategory(eventId: string, categoryId: string, db: Db) {
  const [row] = await db
    .select()
    .from(event_seni_categories)
    .where(
      and(
        eq(event_seni_categories.id, categoryId),
        eq(event_seni_categories.event_id, eventId),
      ),
    )
    .limit(1);

  if (!row) {
    throw new EventConfigNotFoundError();
  }

  return row;
}

export type UpdateSeniCategoryInput = {
  actorUserId: string;
  name?: string;
  jenkel?: string;
  kategoriSeni?: string;
  teamSize?: number;
  feeOverride?: number | null;
  quota?: number | null;
  isActive?: boolean;
};

export async function updateSeniCategory(
  eventId: string,
  categoryId: string,
  input: UpdateSeniCategoryInput,
  db: Db = getDb(),
) {
  const current = await loadSeniCategory(eventId, categoryId, db);

  const name = input.name?.trim();
  if (name !== undefined && !name) {
    throw new ConfigValidationError("Nama tampilan wajib diisi");
  }
  const nameChanged = name !== undefined && name !== current.name;

  const kategori = input.kategoriSeni ?? current.kategori_seni;
  const teamSize = input.teamSize ?? current.team_size;
  const normalized = normalizeSeni(kategori, teamSize);

  if (
    normalized.kategori !== current.kategori_seni ||
    normalized.teamSize !== current.team_size
  ) {
    const [existing] = await db
      .select({ id: event_seni_categories.id })
      .from(event_seni_categories)
      .where(
        and(
          eq(event_seni_categories.event_id, eventId),
          eq(event_seni_categories.age_category_id, current.age_category_id),
          eq(
            event_seni_categories.jenkel,
            (input.jenkel ?? current.jenkel).trim(),
          ),
          eq(event_seni_categories.kategori_seni, normalized.kategori),
        ),
      )
      .limit(1);

    if (existing && existing.id !== categoryId) {
      throw new ConfigDuplicateError();
    }
  }

  const feeChanged =
    input.feeOverride !== undefined &&
    input.feeOverride !== current.fee_override;

  const { frozen, event, role } = await assertConfigMutable(eventId, {
    actorUserId: input.actorUserId,
    type: "update",
    entity: "seni_category",
    nameChanged,
    db,
  });

  const patch: Record<string, unknown> = {};
  if (name !== undefined) patch.name = name;
  if (input.jenkel !== undefined) patch.jenkel = input.jenkel.trim();
  if (input.kategoriSeni !== undefined) patch.kategori_seni = normalized.kategori;
  if (input.teamSize !== undefined) patch.team_size = normalized.teamSize;
  if (input.feeOverride !== undefined) patch.fee_override = input.feeOverride;
  if (input.quota !== undefined) patch.quota = input.quota;
  if (input.isActive !== undefined) patch.is_active = input.isActive ? 1 : 0;
  patch.updated_at = new Date().toISOString();

  const [row] = await db
    .update(event_seni_categories)
    .set(patch)
    .where(eq(event_seni_categories.id, categoryId))
    .returning();

  if (frozen) {
    await auditConfigChange(event, input.actorUserId, role, db, {
      entity: "seni_category",
      action: "update",
      id: categoryId,
      ...(feeChanged
        ? { old_fee: current.fee_override, new_fee: input.feeOverride }
        : {}),
    });
  }

  return row;
}

export type SeniMode = "single" | "multiple";

export async function setSeniMode(
  eventId: string,
  mode: SeniMode,
  options: ActorOptions,
) {
  if (mode !== "single" && mode !== "multiple") {
    throw new ConfigValidationError("seni_mode harus single atau multiple");
  }

  const db = options.db ?? getDb();
  const { event } = await assertConfigMutable(eventId, {
    actorUserId: options.actorUserId,
    type: "seni_mode",
    entity: "event",
    db,
  });

  if (event.seni_mode === mode) {
    return event;
  }

  const [row] = await db
    .update(events)
    .set({ seni_mode: mode, updated_at: new Date().toISOString() })
    .where(eq(events.id, eventId))
    .returning();

  return row;
}
export async function setRegistrationScope(
  eventId: string,
  scope: RegistrationScope,
  options: ActorOptions,
) {
  if (parseRegistrationScope(scope) === null) {
    throw new ConfigValidationError("Cakupan pendaftaran tidak dikenal");
  }

  const db = options.db ?? getDb();
  const { event } = await assertConfigMutable(eventId, {
    actorUserId: options.actorUserId,
    type: "registration_scope",
    entity: "event",
    db,
  });

  if (event.registration_scope === scope) {
    return event;
  }

  const [row] = await db
    .update(events)
    .set({ registration_scope: scope, updated_at: new Date().toISOString() })
    .where(eq(events.id, eventId))
    .returning();

  return row;
}
