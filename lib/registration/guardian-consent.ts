import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { getDb } from "../db/client";
import { files, submission_athlete_consents } from "../db/schema";
import { saveFile } from "../files";
import { deleteTelegramMessage } from "../telegram";

export const MAX_GUARDIAN_CONSENT_BYTES = 4 * 1024 * 1024;
export const GUARDIAN_CONSENT_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

export class GuardianConsentError extends Error {
  constructor(
    message = "Surat persetujuan wali tidak valid (maks 4 MB, PDF/JPG/PNG)",
  ) {
    super(message);
    this.name = "GuardianConsentError";
  }
}

export type GuardianConsentUpload = (input: {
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

export type SaveGuardianConsentInput = {
  bytes: Uint8Array;
  filename: string;
  mime: string;
  userId: string;
  organizerId: string;
  eventId: string;
  db?: Db;
  upload?: GuardianConsentUpload;
};

export async function saveGuardianConsent(
  input: SaveGuardianConsentInput,
): Promise<{ fileId: string }> {
  if (input.bytes.byteLength === 0) {
    throw new GuardianConsentError("Pilih file surat persetujuan wali");
  }
  if (input.bytes.byteLength > MAX_GUARDIAN_CONSENT_BYTES) {
    throw new GuardianConsentError("Surat persetujuan wali maksimal 4 MB");
  }
  if (!GUARDIAN_CONSENT_MIME_TYPES.has(input.mime)) {
    throw new GuardianConsentError(
      "Surat persetujuan wali harus berupa PDF, JPG, atau PNG",
    );
  }

  const row = await saveFile({
    bytes: input.bytes,
    filename: input.filename,
    mime: input.mime,
    kind: "guardian_consent",
    uploaderUserId: input.userId,
    organizerId: input.organizerId,
    eventId: input.eventId,
    upload: input.upload,
    db: input.db,
  });

  return { fileId: row.id };
}

/**
 * True when `fileId` is a guardian consent owned by `userId` for `eventId`.
 * Callers must still verify that the athlete belongs to the submission.
 */
export async function isGuardianConsentUsable(
  fileId: string,
  input: { userId: string; eventId: string },
  db: Db = getDb(),
): Promise<boolean> {
  const [consent] = await db
    .select()
    .from(files)
    .where(eq(files.id, fileId))
    .limit(1);

  return Boolean(
    consent &&
      consent.kind === "guardian_consent" &&
      consent.event_id === input.eventId &&
      consent.uploader_user_id === input.userId,
  );
}

export async function deleteGuardianConsent(
  fileId: string,
  options: {
    db?: Db;
    deleteMessage?: (chatId: string, messageId: string) => Promise<void>;
  } = {},
): Promise<void> {
  const db = options.db ?? getDb();
  const remove = options.deleteMessage ?? deleteTelegramMessage;

  const [consent] = await db
    .select()
    .from(files)
    .where(eq(files.id, fileId))
    .limit(1);

  if (!consent || consent.kind !== "guardian_consent") {
    return;
  }

  const [linked] = await db
    .select({ id: submission_athlete_consents.id })
    .from(submission_athlete_consents)
    .where(eq(submission_athlete_consents.file_id, fileId))
    .limit(1);

  if (linked) {
    return;
  }

  try {
    await remove(consent.telegram_chat_id, consent.telegram_message_id);
  } catch {
    // The database row must still be removed even if Telegram cleanup fails.
  }

  await db.delete(files).where(eq(files.id, fileId));
}

export type SubmissionConsentRow = {
  id: string;
  submissionId: string;
  athleteProfileId: string;
  fileId: string;
  createdAt: string;
  updatedAt: string;
};

export async function listSubmissionConsents(
  submissionId: string,
  db: Db = getDb(),
): Promise<SubmissionConsentRow[]> {
  const rows = await db
    .select()
    .from(submission_athlete_consents)
    .where(eq(submission_athlete_consents.submission_id, submissionId));

  return rows.map((row) => ({
    id: row.id,
    submissionId: row.submission_id,
    athleteProfileId: row.athlete_profile_id,
    fileId: row.file_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

/**
 * Age on the event date. A null birth date returns null because the profile is
 * incomplete; callers must block submission until it is filled.
 */
export function isUnder18At(
  tanggalLahir: string | null,
  eventDate: string | null | undefined,
  fallback = new Date(),
): boolean | null {
  if (!tanggalLahir) {
    return null;
  }

  const birthMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tanggalLahir);
  if (!birthMatch) {
    return null;
  }

  const reference = eventDate ?? fallback.toISOString().slice(0, 10);
  const referenceMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(reference);
  if (!referenceMatch) {
    return null;
  }

  const year = Number(birthMatch[1]);
  const month = Number(birthMatch[2]);
  const day = Number(birthMatch[3]);
  const refYear = Number(referenceMatch[1]);
  const refMonth = Number(referenceMatch[2]);
  const refDay = Number(referenceMatch[3]);

  if (refYear !== year + 18) {
    return refYear < year + 18;
  }
  if (refMonth !== month) {
    return refMonth < month;
  }
  return refDay < day;
}
