import { and, eq, ne } from "drizzle-orm";
import { ulid } from "ulid";
import { getDb, type Db } from "../db/client";
import {
  audit_logs,
  event_age_categories,
  event_seni_categories,
  event_tanding_classes,
  events,
  files,
  organizer_members,
} from "../db/schema";
import {
  parseRegistrationScope,
  type RegistrationScope,
} from "../registration/scope";

export const EVENT_LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const EVENT_LOGO_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const EVENT_POSTER_MAX_BYTES = 4 * 1024 * 1024;
export const EVENT_POSTER_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const PUBLIC_EVENT_STATUSES = new Set([
  "published",
  "registration_closed",
  "finished",
]);

export class EventNotFoundError extends Error {
  constructor(message = "Event tidak ditemukan") {
    super(message);
    this.name = "EventNotFoundError";
  }
}

export class EventForbiddenError extends Error {
  constructor(message = "Anda bukan anggota penyelenggara event ini") {
    super(message);
    this.name = "EventForbiddenError";
  }
}

export class EventTransitionError extends Error {
  constructor(message = "Transisi status event tidak diizinkan") {
    super(message);
    this.name = "EventTransitionError";
  }
}

export class EventPublishError extends Error {
  constructor(message = "Event belum memenuhi syarat publikasi") {
    super(message);
    this.name = "EventPublishError";
  }
}

export class EventSlugTakenError extends Error {
  constructor(message = "Slug event sudah dipakai") {
    super(message);
    this.name = "EventSlugTakenError";
  }
}

export class EventLogoError extends Error {
  constructor(message = "Logo event tidak valid (maks 2 MB, JPEG/PNG/WebP)") {
    super(message);
    this.name = "EventLogoError";
  }
}

export function slugifyEventName(name: string): string {
  const base = name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);

  return base || "event";
}

async function slugTaken(
  slug: string,
  db: Db,
  exceptEventId?: string,
): Promise<boolean> {
  const where = exceptEventId
    ? and(eq(events.slug, slug), ne(events.id, exceptEventId))
    : eq(events.slug, slug);

  const [row] = await db
    .select({ id: events.id })
    .from(events)
    .where(where)
    .limit(1);

  return Boolean(row);
}

async function uniqueSlug(base: string, db: Db): Promise<string> {
  for (let suffix = 1; suffix <= 50; suffix += 1) {
    const candidate = suffix === 1 ? base : `${base}-${suffix}`;
    if (!(await slugTaken(candidate, db))) {
      return candidate;
    }
  }

  return `${base}-${ulid().slice(-6).toLowerCase()}`;
}

async function memberRole(
  organizerId: string,
  actorUserId: string,
  db: Db,
): Promise<string> {
  const [membership] = await db
    .select({ role: organizer_members.role })
    .from(organizer_members)
    .where(
      and(
        eq(organizer_members.organizer_id, organizerId),
        eq(organizer_members.user_id, actorUserId),
      ),
    )
    .limit(1);

  if (!membership) {
    throw new EventForbiddenError();
  }

  return membership.role;
}

async function loadEventForActor(
  eventId: string,
  actorUserId: string,
  db: Db,
): Promise<{ event: typeof events.$inferSelect; role: string }> {
  const [event] = await db
    .select()
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);

  if (!event) {
    throw new EventNotFoundError();
  }

  const role = await memberRole(event.organizer_id, actorUserId, db);
  return { event, role };
}

export type CreateEventInput = {
  organizerId: string;
  actorUserId: string;
  name: string;
  slug?: string;
  description?: string | null;
  venue?: string | null;
  city?: string | null;
  eventDate?: string | null;
  eventEndDate?: string | null;
  registrationOpenAt?: string | null;
  registrationCloseAt?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  rulesText?: string | null;
  feePerEntry?: number;
  timezone?: string;
  recommendationLetterRequired?: boolean;
  registrationScope?: RegistrationScope;
  db?: Db;
};

/**
 * Create a draft event for an organizer. The slug is derived from the provided
 * slug or the name, and made unique with numeric suffixes.
 */
export async function createEvent(
  input: CreateEventInput,
): Promise<{ eventId: string; slug: string }> {
  const db = input.db ?? getDb();
  const role = await memberRole(input.organizerId, input.actorUserId, db);
  void role;

  const name = input.name.trim();
  if (!name) {
    throw new Error("Nama event wajib diisi");
  }

  const base = slugifyEventName(input.slug?.trim() || name);
  const slug = await uniqueSlug(base, db);
  const now = new Date().toISOString();
  const eventId = ulid();

  await db.insert(events).values({
    id: eventId,
    organizer_id: input.organizerId,
    slug,
    name,
    description: input.description?.trim() || null,
    venue: input.venue?.trim() || null,
    city: input.city?.trim() || null,
    event_date: input.eventDate || null,
    event_end_date: input.eventEndDate || null,
    registration_open_at: input.registrationOpenAt || null,
    registration_close_at: input.registrationCloseAt || null,
    timezone: input.timezone || "Asia/Jakarta",
    status: "draft",
    contact_name: input.contactName?.trim() || null,
    contact_phone: input.contactPhone?.trim() || null,
    rules_text: input.rulesText?.trim() || null,
    fee_per_entry: input.feePerEntry ?? 0,
    registration_scope:
      parseRegistrationScope(input.registrationScope) ?? "open",
    recommendation_letter_required: input.recommendationLetterRequired ? 1 : 0,
    created_at: now,
    updated_at: now,
  });

  return { eventId, slug };
}

export type UpdateEventInput = {
  actorUserId: string;
  name?: string;
  slug?: string;
  description?: string | null;
  venue?: string | null;
  city?: string | null;
  eventDate?: string | null;
  eventEndDate?: string | null;
  registrationOpenAt?: string | null;
  registrationCloseAt?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  rulesText?: string | null;
  feePerEntry?: number;
  timezone?: string;
  recommendationLetterRequired?: boolean;
};

/**
 * Update editable event fields. Updates are allowed for `draft` and
 * `published` events; once registration is closed the record is frozen.
 */
export async function updateEvent(
  eventId: string,
  input: UpdateEventInput,
  db: Db = getDb(),
): Promise<void> {
  const { event } = await loadEventForActor(eventId, input.actorUserId, db);
  if (event.status !== "draft" && event.status !== "published") {
    throw new EventTransitionError(
      "Event hanya bisa diubah saat draft atau published",
    );
  }

  if (input.recommendationLetterRequired !== undefined) {
    const next = input.recommendationLetterRequired ? 1 : 0;
    if (
      event.config_frozen_at &&
      event.recommendation_letter_required !== next
    ) {
      throw new EventTransitionError(
        "Pengaturan surat rekomendasi tidak bisa diubah setelah ada pendaftaran",
      );
    }
  }

  const patch: Record<string, unknown> = {};
  if (input.name !== undefined) {
    const name = input.name.trim();
    if (!name) {
      throw new Error("Nama event wajib diisi");
    }
    patch.name = name;
  }
  if (input.slug !== undefined) {
    const slug = slugifyEventName(input.slug);
    if (await slugTaken(slug, db, eventId)) {
      throw new EventSlugTakenError();
    }
    patch.slug = slug;
  }
  if (input.description !== undefined) {
    patch.description = input.description?.trim() || null;
  }
  if (input.venue !== undefined) patch.venue = input.venue?.trim() || null;
  if (input.city !== undefined) patch.city = input.city?.trim() || null;
  if (input.eventDate !== undefined) patch.event_date = input.eventDate || null;
  if (input.eventEndDate !== undefined) {
    patch.event_end_date = input.eventEndDate || null;
  }
  if (input.registrationOpenAt !== undefined) {
    patch.registration_open_at = input.registrationOpenAt || null;
  }
  if (input.registrationCloseAt !== undefined) {
    patch.registration_close_at = input.registrationCloseAt || null;
  }
  if (input.contactName !== undefined) {
    patch.contact_name = input.contactName?.trim() || null;
  }
  if (input.contactPhone !== undefined) {
    patch.contact_phone = input.contactPhone?.trim() || null;
  }
  if (input.rulesText !== undefined) {
    patch.rules_text = input.rulesText?.trim() || null;
  }
  if (input.feePerEntry !== undefined) {
    patch.fee_per_entry = input.feePerEntry;
  }
  if (input.timezone !== undefined) patch.timezone = input.timezone;
  if (input.recommendationLetterRequired !== undefined) {
    patch.recommendation_letter_required =
      input.recommendationLetterRequired ? 1 : 0;
  }

  if (Object.keys(patch).length === 0) {
    return;
  }

  patch.updated_at = new Date().toISOString();
  await db.update(events).set(patch).where(eq(events.id, eventId));
}

async function assertHasCategoryWithClass(
  eventId: string,
  db: Db,
): Promise<void> {
  const categories = await db
    .select({ id: event_age_categories.id })
    .from(event_age_categories)
    .where(eq(event_age_categories.event_id, eventId));

  if (categories.length === 0) {
    throw new EventPublishError("Minimal satu kategori usia diperlukan");
  }

  const tanding = await db
    .select({ id: event_tanding_classes.id })
    .from(event_tanding_classes)
    .where(eq(event_tanding_classes.event_id, eventId))
    .limit(1);
  const seni = await db
    .select({ id: event_seni_categories.id })
    .from(event_seni_categories)
    .where(eq(event_seni_categories.event_id, eventId))
    .limit(1);

  if (tanding.length === 0 && seni.length === 0) {
    throw new EventPublishError(
      "Minimal satu kelas tanding atau kategori seni diperlukan",
    );
  }
}

function assertRegistrationWindow(event: typeof events.$inferSelect): void {
  const open = event.registration_open_at;
  const close = event.registration_close_at;

  if (!open || !close) {
    throw new EventPublishError("Jendela pendaftaran wajib diisi");
  }
  if (Date.parse(open) >= Date.parse(close)) {
    throw new EventPublishError("Jendela pendaftaran tidak valid");
  }
}

type ActorOptions = {
  actorUserId: string;
  db?: Db;
};

/**
 * Publish a draft event once it has at least one age category with a tanding
 * class or seni category, a fee, a valid window, and a unique slug.
 */
export async function publishEvent(
  eventId: string,
  options: ActorOptions,
): Promise<void> {
  const db = options.db ?? getDb();
  const { event, role } = await loadEventForActor(
    eventId,
    options.actorUserId,
    db,
  );

  if (event.status !== "draft") {
    throw new EventTransitionError("Hanya event draft yang bisa dipublikasi");
  }

  await assertHasCategoryWithClass(eventId, db);

  if (event.fee_per_entry <= 0) {
    throw new EventPublishError("Biaya per entry wajib diisi");
  }
  assertRegistrationWindow(event);
  if (await slugTaken(event.slug, db, eventId)) {
    throw new EventSlugTakenError();
  }

  if (event.logo_file_id) {
    const [logo] = await db
      .select({ mime: files.mime, size: files.size_bytes })
      .from(files)
      .where(eq(files.id, event.logo_file_id))
      .limit(1);

    if (
      !logo ||
      logo.size > EVENT_LOGO_MAX_BYTES ||
      !EVENT_LOGO_MIME_TYPES.has(logo.mime)
    ) {
      throw new EventLogoError();
    }
  }

  const now = new Date().toISOString();
  await db
    .update(events)
    .set({ status: "published", updated_at: now })
    .where(eq(events.id, eventId));

  await db.insert(audit_logs).values({
    id: ulid(),
    actor_user_id: options.actorUserId,
    actor_role: role,
    organizer_id: event.organizer_id,
    event_id: eventId,
    action: "event.publish",
    target_type: "event",
    target_id: eventId,
    created_at: now,
  });
}

async function transition(
  eventId: string,
  options: ActorOptions,
  from: string,
  to: string,
): Promise<void> {
  const db = options.db ?? getDb();
  const { event } = await loadEventForActor(eventId, options.actorUserId, db);

  if (event.status !== from) {
    throw new EventTransitionError(
      `Transisi ${event.status} → ${to} tidak diizinkan`,
    );
  }

  await db
    .update(events)
    .set({ status: to, updated_at: new Date().toISOString() })
    .where(eq(events.id, eventId));
}

export async function closeRegistration(
  eventId: string,
  options: ActorOptions,
): Promise<void> {
  await transition(eventId, options, "published", "registration_closed");
}

export async function finishEvent(
  eventId: string,
  options: ActorOptions,
): Promise<void> {
  await transition(eventId, options, "registration_closed", "finished");
}

export async function archiveEvent(
  eventId: string,
  options: ActorOptions,
): Promise<void> {
  await transition(eventId, options, "finished", "archived");
}

/**
 * Public visibility check: the event must be past publish and the organizer
 * must be approved. Passing `organizerStatus` for a status-less shape is
 * optional to keep the helper usable with joined queries.
 */
export function assertEventPublic(
  event: { status: string },
  organizerStatus?: string,
): void {
  if (!PUBLIC_EVENT_STATUSES.has(event.status)) {
    throw new Error("Event tidak tersedia untuk publik");
  }
  if (organizerStatus !== undefined && organizerStatus !== "approved") {
    throw new Error("Organizer belum disetujui");
  }
}