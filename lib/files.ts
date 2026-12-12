import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { ulid } from "ulid";
import { getDb, type Db } from "./db/client";
import {
  events,
  files,
  organizer_members,
  organizers,
} from "./db/schema";
import { getEnv } from "./env";
import { uploadToTelegram } from "./telegram";

export type FileKind =
  | "payment_proof"
  | "event_logo"
  | "event_poster"
  | "organizer_logo"
  | "recommendation_letter"
  | "guardian_consent";
export type FileRow = typeof files.$inferSelect;

const PUBLIC_EVENT_STATUSES = new Set([
  "published",
  "registration_closed",
  "finished",
]);

export class FileNotFoundError extends Error {
  constructor() {
    super("File tidak ditemukan");
    this.name = "FileNotFoundError";
  }
}

export class FileAccessDeniedError extends Error {
  constructor() {
    super("Akses file ditolak");
    this.name = "FileAccessDeniedError";
  }
}

export type FileAccessUser = {
  id: string;
  isPlatformAdmin?: boolean;
  supportAccess?: { organizerId: string } | null;
};

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export type SaveFileInput = {
  bytes: Uint8Array;
  filename: string;
  mime: string;
  kind: FileKind;
  uploaderUserId?: string | null;
  organizerId?: string | null;
  eventId?: string | null;
  caption?: string;
  chatId?: string | null;
  upload?: (input: {
    bytes: Uint8Array;
    filename: string;
    mime: string;
    caption?: string;
    chatId?: string | null;
  }) => Promise<{
    messageId: string;
    fileId: string;
    fileUniqueId?: string | null;
    chatId: string;
  }>;
  db?: Db;
};

/**
 * Upload bytes to Telegram, then persist the metadata row. If Telegram fails,
 * no row is written (Spec §5.6).
 */
export async function saveFile(input: SaveFileInput): Promise<FileRow> {
  const db = input.db ?? getDb();
  const upload = input.upload ?? uploadToTelegram;
  const chatId =
    input.chatId ?? (input.upload ? undefined : getEnv().TELEGRAM_CHAT_ID);
  const ref = await upload({
    bytes: input.bytes,
    filename: input.filename,
    mime: input.mime,
    caption: input.caption,
    chatId,
  });

  const [row] = await db
    .insert(files)
    .values({
      id: ulid(),
      uploader_user_id: input.uploaderUserId ?? null,
      organizer_id: input.organizerId ?? null,
      event_id: input.eventId ?? null,
      kind: input.kind,
      telegram_chat_id: ref.chatId,
      telegram_message_id: ref.messageId,
      telegram_file_id: ref.fileId,
      telegram_file_unique_id: ref.fileUniqueId,
      mime: input.mime,
      size_bytes: input.bytes.byteLength,
      sha256: sha256Hex(input.bytes),
      created_at: new Date().toISOString(),
    })
    .returning();

  return row;
}

async function isOrganizerMember(
  userId: string,
  organizerId: string,
  db: Db,
): Promise<boolean> {
  const [membership] = await db
    .select({ id: organizer_members.id })
    .from(organizer_members)
    .where(
      and(
        eq(organizer_members.organizer_id, organizerId),
        eq(organizer_members.user_id, userId),
      ),
    )
    .limit(1);

  return Boolean(membership);
}

function hasSupportAccess(
  user: FileAccessUser | null,
  organizerId: string | null,
): boolean {
  return Boolean(
    user?.isPlatformAdmin &&
      organizerId &&
      user.supportAccess?.organizerId === organizerId,
  );
}

/**
 * Resolve a file only if the viewer may see it. `payment_proof` and
 * `recommendation_letter` are private; logos and event posters become public
 * based on event/organizer state (Spec §9).
 */
export async function getAuthorizedFile(
  fileId: string,
  user: FileAccessUser | null,
  db: Db = getDb(),
): Promise<FileRow> {
  const [file] = await db
    .select()
    .from(files)
    .where(eq(files.id, fileId))
    .limit(1);

  if (!file) {
    throw new FileNotFoundError();
  }

  const isUploader = Boolean(user?.id && file.uploader_user_id === user.id);
  const member =
    user?.id && file.organizer_id
      ? await isOrganizerMember(user.id, file.organizer_id, db)
      : false;
  const support = hasSupportAccess(user, file.organizer_id);

  if (file.kind === "payment_proof") {
    if (isUploader || member || support) {
      return file;
    }
    throw new FileAccessDeniedError();
  }

  if (file.kind === "recommendation_letter") {
    if (isUploader || member || support) {
      return file;
    }
    throw new FileAccessDeniedError();
  }

  if (file.kind === "guardian_consent") {
    if (isUploader || member || support) {
      return file;
    }
    throw new FileAccessDeniedError();
  }

  if (file.kind === "organizer_logo") {
    if (!file.organizer_id) {
      throw new FileAccessDeniedError();
    }

    const [organizer] = await db
      .select({ status: organizers.status })
      .from(organizers)
      .where(eq(organizers.id, file.organizer_id))
      .limit(1);

    if (organizer?.status === "approved" || isUploader || member || support) {
      return file;
    }

    throw new FileAccessDeniedError();
  }

  if (file.kind === "event_logo" || file.kind === "event_poster") {
    if (!file.event_id) {
      throw new FileAccessDeniedError();
    }

    const [event] = await db
      .select({
        status: events.status,
        organizerStatus: organizers.status,
      })
      .from(events)
      .innerJoin(organizers, eq(events.organizer_id, organizers.id))
      .where(eq(events.id, file.event_id))
      .limit(1);

    if (
      (event &&
        PUBLIC_EVENT_STATUSES.has(event.status) &&
        event.organizerStatus === "approved") ||
      isUploader ||
      member ||
      support
    ) {
      return file;
    }

    throw new FileAccessDeniedError();
  }

  throw new FileAccessDeniedError();
}
