import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { getDb } from "../db/client";
import { files, submissions } from "../db/schema";
import { saveFile } from "../files";
import { deleteTelegramMessage } from "../telegram";

export const MAX_RECOMMENDATION_LETTER_BYTES = 4 * 1024 * 1024;
export const RECOMMENDATION_LETTER_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

export class RecommendationLetterError extends Error {
  constructor(message = "Surat rekomendasi tidak valid (maks 4 MB, PDF/JPG/PNG)") {
    super(message);
    this.name = "RecommendationLetterError";
  }
}

export type RecommendationLetterUpload = (input: {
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

export type SaveRecommendationLetterInput = {
  bytes: Uint8Array;
  filename: string;
  mime: string;
  userId: string;
  organizerId: string;
  eventId: string;
  db?: Db;
  upload?: RecommendationLetterUpload;
};

/**
 * Validate and upload a contingent recommendation letter, then persist its
 * metadata as a `recommendation_letter` file. The file is linked to a
 * submission by the caller.
 */
export async function saveRecommendationLetter(
  input: SaveRecommendationLetterInput,
): Promise<{ fileId: string }> {
  if (input.bytes.byteLength === 0) {
    throw new RecommendationLetterError("Pilih file surat rekomendasi");
  }
  if (input.bytes.byteLength > MAX_RECOMMENDATION_LETTER_BYTES) {
    throw new RecommendationLetterError("Surat rekomendasi maksimal 4 MB");
  }
  if (!RECOMMENDATION_LETTER_MIME_TYPES.has(input.mime)) {
    throw new RecommendationLetterError(
      "Surat rekomendasi harus berupa PDF, JPG, atau PNG",
    );
  }

  const row = await saveFile({
    bytes: input.bytes,
    filename: input.filename,
    mime: input.mime,
    kind: "recommendation_letter",
    uploaderUserId: input.userId,
    organizerId: input.organizerId,
    eventId: input.eventId,
    upload: input.upload,
    db: input.db,
  });

  return { fileId: row.id };
}

/**
 * True when `fileId` is a recommendation letter owned by `userId` for
 * `eventId`. Used whenever a letter is linked to a submission so a caller
 * cannot attach another user's file or a file from another event.
 */
export async function isRecommendationLetterUsable(
  fileId: string,
  input: { userId: string; eventId: string },
  db: Db = getDb(),
): Promise<boolean> {
  const [letter] = await db
    .select()
    .from(files)
    .where(eq(files.id, fileId))
    .limit(1);

  return Boolean(
    letter &&
      letter.kind === "recommendation_letter" &&
      letter.event_id === input.eventId &&
      letter.uploader_user_id === input.userId,
  );
}

/**
 * Best-effort removal of a letter row and its Telegram message. Used to
 * compensate when a submission write fails after the upload succeeded.
 */
export async function deleteRecommendationLetter(
  fileId: string,
  options: {
    db?: Db;
    deleteMessage?: (chatId: string, messageId: string) => Promise<void>;
  } = {},
): Promise<void> {
  const db = options.db ?? getDb();
  const remove = options.deleteMessage ?? deleteTelegramMessage;

  const [letter] = await db
    .select()
    .from(files)
    .where(eq(files.id, fileId))
    .limit(1);

  if (!letter || letter.kind !== "recommendation_letter") {
    return;
  }

  const [linked] = await db
    .select({ id: submissions.id })
    .from(submissions)
    .where(eq(submissions.recommendation_file_id, fileId))
    .limit(1);

  if (linked) {
    return;
  }

  try {
    await remove(letter.telegram_chat_id, letter.telegram_message_id);
  } catch {
    // The database row must still be removed even if Telegram cleanup fails.
  }

  await db.delete(files).where(eq(files.id, fileId));
}