import { and, eq } from "drizzle-orm";
import { ulid } from "ulid";
import { getDb, type Db } from "./db/client";
import { audit_logs, organizer_members, organizers } from "./db/schema";
import { saveFile, type FileRow, type SaveFileInput } from "./files";

export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
export const LOGO_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export class ProfileOwnerRequiredError extends Error {
  constructor(message = "Hanya owner yang boleh mengubah profil organizer") {
    super(message);
    this.name = "ProfileOwnerRequiredError";
  }
}

export class LogoTooLargeError extends Error {
  constructor(message = "Logo maksimal 2 MB") {
    super(message);
    this.name = "LogoTooLargeError";
  }
}

export class LogoMimeError extends Error {
  constructor(message = "Logo harus berupa JPEG, PNG, atau WebP") {
    super(message);
    this.name = "LogoMimeError";
  }
}

export class OrganizerProfileNotFoundError extends Error {
  constructor(message = "Organizer tidak ditemukan") {
    super(message);
    this.name = "OrganizerProfileNotFoundError";
  }
}

async function requireOwner(
  organizerId: string,
  actorUserId: string,
  db: Db,
): Promise<void> {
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

  if (!membership || membership.role !== "owner") {
    throw new ProfileOwnerRequiredError();
  }
}

async function assertOrganizerExists(organizerId: string, db: Db) {
  const [organizer] = await db
    .select({ id: organizers.id })
    .from(organizers)
    .where(eq(organizers.id, organizerId))
    .limit(1);

  if (!organizer) {
    throw new OrganizerProfileNotFoundError();
  }
}

async function writeAudit(
  db: Db,
  input: {
    actorUserId: string;
    action: string;
    organizerId: string;
    targetType: string;
    targetId: string;
    meta?: Record<string, unknown>;
    ip?: string | null;
  },
): Promise<void> {
  await db.insert(audit_logs).values({
    id: ulid(),
    actor_user_id: input.actorUserId,
    actor_role: "owner",
    organizer_id: input.organizerId,
    action: input.action,
    target_type: input.targetType,
    target_id: input.targetId,
    meta_json: input.meta ? JSON.stringify(input.meta) : null,
    ip: input.ip ?? null,
    created_at: new Date().toISOString(),
  });
}

export type UpdateOrganizerProfileInput = {
  organizerId: string;
  actorUserId: string;
  name?: string;
  description?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  ip?: string | null;
  db?: Db;
};

/**
 * Update organizer profile fields. Only the organizer owner may do this
 * (Spec §5.3). The slug is intentionally left immutable here.
 */
export async function updateOrganizerProfile(
  input: UpdateOrganizerProfileInput,
): Promise<void> {
  const db = input.db ?? getDb();
  await requireOwner(input.organizerId, input.actorUserId, db);
  await assertOrganizerExists(input.organizerId, db);

  const patch: Record<string, unknown> = {};
  if (input.name !== undefined) {
    const name = input.name.trim();
    if (!name) {
      throw new Error("Nama organizer wajib diisi");
    }
    patch.name = name;
  }
  if (input.description !== undefined) {
    patch.description = input.description?.trim() || null;
  }
  if (input.contactName !== undefined) {
    patch.contact_name = input.contactName?.trim() || null;
  }
  if (input.contactPhone !== undefined) {
    patch.contact_phone = input.contactPhone?.trim() || null;
  }
  if (input.contactEmail !== undefined) {
    patch.contact_email = input.contactEmail?.trim() || null;
  }

  if (Object.keys(patch).length === 0) {
    return;
  }

  patch.updated_at = new Date().toISOString();
  await db
    .update(organizers)
    .set(patch)
    .where(eq(organizers.id, input.organizerId));

  await writeAudit(db, {
    actorUserId: input.actorUserId,
    action: "organizer.profile_update",
    organizerId: input.organizerId,
    targetType: "organizer",
    targetId: input.organizerId,
    meta: { fields: Object.keys(patch).filter((key) => key !== "updated_at") },
    ip: input.ip,
  });
}

export type UploadOrganizerLogoInput = {
  organizerId: string;
  actorUserId: string;
  bytes: Uint8Array;
  filename: string;
  mime: string;
  ip?: string | null;
  db?: Db;
};

type LogoDeps = {
  saveFile?: (input: SaveFileInput) => Promise<FileRow>;
};

/**
 * Validate and upload an organizer logo to the file service, then point the
 * organizer at the new file. The old file row is left untouched for audit.
 */
export async function uploadOrganizerLogo(
  input: UploadOrganizerLogoInput,
  deps: LogoDeps = {},
): Promise<FileRow> {
  const db = input.db ?? getDb();
  await requireOwner(input.organizerId, input.actorUserId, db);
  await assertOrganizerExists(input.organizerId, db);

  if (input.bytes.byteLength > MAX_LOGO_BYTES) {
    throw new LogoTooLargeError();
  }
  if (!LOGO_MIME_TYPES.has(input.mime)) {
    throw new LogoMimeError();
  }

  const persist = deps.saveFile ?? saveFile;
  const file = await persist({
    bytes: input.bytes,
    filename: input.filename,
    mime: input.mime,
    kind: "organizer_logo",
    uploaderUserId: input.actorUserId,
    organizerId: input.organizerId,
    db,
  });

  await db
    .update(organizers)
    .set({
      logo_file_id: file.id,
      updated_at: new Date().toISOString(),
    })
    .where(eq(organizers.id, input.organizerId));

  await writeAudit(db, {
    actorUserId: input.actorUserId,
    action: "organizer.logo_update",
    organizerId: input.organizerId,
    targetType: "file",
    targetId: file.id,
    meta: { mime: input.mime, size_bytes: input.bytes.byteLength },
    ip: input.ip,
  });

  return file;
}