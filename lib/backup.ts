import { gzipSync } from "node:zlib";
import { eq, isNull, and } from "drizzle-orm";
import { ulid } from "ulid";
import { getDb, type Db } from "./db/client";
import * as schema from "./db/schema";
import { backup_runs } from "./db/schema";
import { sha256Hex } from "./files";
import { uploadToTelegram } from "./telegram";

export const BACKUP_MAX_BYTES = 20 * 1024 * 1024;
export const BACKUP_DELETE_WINDOW_MS = 48 * 60 * 60 * 1000;

const PAGE_SIZE = 500;

const DUMP_TABLES: Array<{ name: string; table: unknown }> = [
  { name: "users", table: schema.users },
  { name: "organizers", table: schema.organizers },
  { name: "organizer_members", table: schema.organizer_members },
  { name: "sessions", table: schema.sessions },
  { name: "athlete_profiles", table: schema.athlete_profiles },
  { name: "events", table: schema.events },
  { name: "event_age_categories", table: schema.event_age_categories },
  { name: "event_tanding_classes", table: schema.event_tanding_classes },
  { name: "event_seni_categories", table: schema.event_seni_categories },
  { name: "submissions", table: schema.submissions },
  { name: "registrations", table: schema.registrations },
  { name: "registration_entries", table: schema.registration_entries },
  { name: "registration_entry_members", table: schema.registration_entry_members },
  { name: "event_athlete_claims", table: schema.event_athlete_claims },
  { name: "invoices", table: schema.invoices },
  { name: "files", table: schema.files },
  { name: "audit_logs", table: schema.audit_logs },
  { name: "rate_limits", table: schema.rate_limits },
  { name: "event_exports", table: schema.event_exports },
];

/**
 * Paginated dump of every application table. A single client connection is
 * used so the reads share one SQLite snapshot where supported.
 */
export async function dumpDatabase(
  db: Db = getDb(),
): Promise<Record<string, unknown[]>> {
  const dump: Record<string, unknown[]> = {};

  for (const { name, table } of DUMP_TABLES) {
    const rows: unknown[] = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const page = await db
        .select()
        .from(table as never)
        .limit(PAGE_SIZE)
        .offset(offset);
      rows.push(...page);
      if (page.length < PAGE_SIZE) break;
    }
    dump[name] = rows;
  }

  return dump;
}

export type BackupResult =
  | { status: "success"; sha256: string; sizeBytes: number }
  | { status: "failed"; message: string };

export type RunBackupOptions = {
  db?: Db;
  now?: Date;
  archiveChatId?: string;
  maxBytes?: number;
  dump?: () => Promise<Record<string, unknown[]>>;
  send?: (input: {
    bytes: Uint8Array;
    filename: string;
    mime: string;
    chatId: string;
  }) => Promise<{ messageId: string; fileId: string }>;
};

export async function runBackup(
  options: RunBackupOptions = {},
): Promise<BackupResult> {
  const db = options.db ?? getDb();
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();
  const maxBytes = options.maxBytes ?? BACKUP_MAX_BYTES;
  const chatId =
    options.archiveChatId ??
    process.env.TELEGRAM_ARCHIVE_CHAT_ID ??
    "archive";

  let gzip: Buffer;
  try {
    const dump = options.dump
      ? await options.dump()
      : await dumpDatabase(db);
    gzip = gzipSync(Buffer.from(JSON.stringify(dump), "utf8"));
  } catch (error) {
    const message = error instanceof Error ? error.message : "dump gagal";
    await db.insert(backup_runs).values({
      id: ulid(now.getTime()),
      created_at: nowIso,
      status: "failed",
      size_bytes: 0,
      error_message: message,
    });
    return { status: "failed", message };
  }

  if (gzip.byteLength > maxBytes) {
    const message = "Dump melebihi 20 MB";
    await db.insert(backup_runs).values({
      id: ulid(now.getTime()),
      created_at: nowIso,
      status: "failed",
      size_bytes: gzip.byteLength,
      error_message: message,
    });
    return { status: "failed", message };
  }

  const sha256 = sha256Hex(new Uint8Array(gzip));
  const filename = `backup-${nowIso.slice(0, 10)}.json.gz`;

  const send =
    options.send ??
    (async (input: {
      bytes: Uint8Array;
      filename: string;
      mime: string;
      chatId: string;
    }) => {
      const ref = await uploadToTelegram({
        bytes: input.bytes,
        filename: input.filename,
        mime: input.mime,
        chatId: input.chatId,
      });
      return { messageId: ref.messageId, fileId: ref.fileId };
    });

  try {
    const ref = await send({
      bytes: new Uint8Array(gzip),
      filename,
      mime: "application/gzip",
      chatId,
    });

    await db.insert(backup_runs).values({
      id: ulid(now.getTime()),
      created_at: nowIso,
      telegram_chat_id: chatId,
      telegram_message_id: ref.messageId,
      telegram_file_id: ref.fileId,
      file_name: filename,
      size_bytes: gzip.byteLength,
      sha256,
      status: "success",
    });

    return { status: "success", sha256, sizeBytes: gzip.byteLength };
  } catch (error) {
    const message = error instanceof Error ? error.message : "upload gagal";
    await db.insert(backup_runs).values({
      id: ulid(now.getTime()),
      created_at: nowIso,
      telegram_chat_id: chatId,
      file_name: filename,
      size_bytes: gzip.byteLength,
      sha256,
      status: "failed",
      error_message: message,
    });
    return { status: "failed", message };
  }
}

/**
 * Delete backup messages only while Telegram's 48-hour deletion window allows
 * it, and mark `deleted_at`. Older messages are left for manual handling.
 */
export async function cleanupBackupMessages(
  options: {
    db?: Db;
    now?: Date;
    deleteMessage?: (chatId: string, messageId: string) => Promise<void>;
  } = {},
): Promise<number> {
  const db = options.db ?? getDb();
  const now = options.now ?? new Date();
  const cutoff = now.getTime() - BACKUP_DELETE_WINDOW_MS;

  const runs = await db
    .select()
    .from(backup_runs)
    .where(
      and(
        isNull(backup_runs.deleted_at),
        eq(backup_runs.status, "success"),
      ),
    );

  let deleted = 0;
  for (const run of runs) {
    if (!run.telegram_message_id || !run.telegram_chat_id) continue;
    if (Date.parse(run.created_at) < cutoff) continue;

    if (options.deleteMessage) {
      await options.deleteMessage(
        run.telegram_chat_id,
        run.telegram_message_id,
      );
    }

    await db
      .update(backup_runs)
      .set({ deleted_at: now.toISOString() })
      .where(eq(backup_runs.id, run.id));
    deleted += 1;
  }

  return deleted;
}