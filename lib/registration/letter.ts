import type { Db } from "../db/client";
import { saveFile } from "../files";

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