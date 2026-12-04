import type { BatchItem } from "drizzle-orm/batch";
import { and, eq, sql } from "drizzle-orm";
import { ulid } from "ulid";
import { getDb, type Db } from "../db/client";
import {
  audit_logs,
  events,
  files,
  invoices,
  organizer_members,
  rate_limits,
  submissions,
} from "../db/schema";
import { sha256Hex } from "../files";
import { uploadToTelegram } from "../telegram";

export const MAX_PROOF_BYTES = 4 * 1024 * 1024;
export const PROOF_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "application/pdf",
]);
export const PROOF_RATE_LIMIT = 10;
export const PROOF_RATE_WINDOW_SECONDS = 60 * 60;

export class InvoiceNotFoundError extends Error {
  constructor(message = "Invoice tidak ditemukan") {
    super(message);
    this.name = "InvoiceNotFoundError";
  }
}

export class InvoiceForbiddenError extends Error {
  constructor(message = "Anda tidak berhak mengakses invoice ini") {
    super(message);
    this.name = "InvoiceForbiddenError";
  }
}

export class InvoiceStateError extends Error {
  constructor(message = "Status invoice tidak mengizinkan aksi ini") {
    super(message);
    this.name = "InvoiceStateError";
  }
}

export class InvoiceValidationError extends Error {
  constructor(message = "Data pembayaran tidak valid") {
    super(message);
    this.name = "InvoiceValidationError";
  }
}

export class ProofRateLimitError extends Error {
  constructor(message = "Terlalu banyak unggahan bukti. Coba lagi nanti.") {
    super(message);
    this.name = "ProofRateLimitError";
  }
}

export type InvoiceDetail = {
  invoice: typeof invoices.$inferSelect;
  submission: typeof submissions.$inferSelect;
  event: typeof events.$inferSelect;
};

async function loadInvoice(invoiceId: string, db: Db): Promise<InvoiceDetail> {
  const [row] = await db
    .select({
      invoice: invoices,
      submission: submissions,
      event: events,
    })
    .from(invoices)
    .innerJoin(submissions, eq(invoices.submission_id, submissions.id))
    .innerJoin(events, eq(submissions.event_id, events.id))
    .where(eq(invoices.id, invoiceId))
    .limit(1);

  if (!row) {
    throw new InvoiceNotFoundError();
  }

  return row;
}

async function requireOwner(
  detail: InvoiceDetail,
  userId: string,
): Promise<void> {
  if (detail.submission.user_id !== userId) {
    throw new InvoiceForbiddenError();
  }
}

async function requireOrganizerActor(
  organizerId: string,
  actorUserId: string,
  db: Db,
): Promise<void> {
  const [membership] = await db
    .select({ id: organizer_members.id })
    .from(organizer_members)
    .where(
      and(
        eq(organizer_members.organizer_id, organizerId),
        eq(organizer_members.user_id, actorUserId),
      ),
    )
    .limit(1);

  if (!membership) {
    throw new InvoiceForbiddenError();
  }
}

export function assertInvoiceEditable(
  invoice: typeof invoices.$inferSelect,
): void {
  if (invoice.status !== "unpaid" && invoice.status !== "rejected") {
    throw new InvoiceStateError(
      "Entri tidak bisa diubah setelah bukti diunggah atau dibayar",
    );
  }
}

async function assertProofAllowed(
  invoice: typeof invoices.$inferSelect,
): Promise<void> {
  assertInvoiceEditable(invoice);
  if (invoice.method === "cash") {
    throw new InvoiceStateError("Invoice tunai tidak menerima bukti transfer");
  }
}

/**
 * Consume one proof-upload slot for the user. Returns false when the 11th
 * upload within the one-hour window should be refused (Spec §5.8).
 */
export async function checkProofRateLimit(
  userId: string,
  db: Db = getDb(),
): Promise<boolean> {
  const key = `proof:${userId}`;
  const now = Math.floor(Date.now() / 1000);
  const updatedAt = new Date().toISOString();

  const [existing] = await db
    .select()
    .from(rate_limits)
    .where(eq(rate_limits.key, key))
    .limit(1);

  if (!existing || now - existing.window_start >= PROOF_RATE_WINDOW_SECONDS) {
    await db
      .insert(rate_limits)
      .values({ key, window_start: now, count: 1, updated_at: updatedAt })
      .onConflictDoUpdate({
        target: rate_limits.key,
        set: { window_start: now, count: 1, updated_at: updatedAt },
      });
    return true;
  }

  if (existing.count >= PROOF_RATE_LIMIT) {
    return false;
  }

  await db
    .update(rate_limits)
    .set({ count: existing.count + 1, updated_at: updatedAt })
    .where(eq(rate_limits.key, key));

  return true;
}

export type PaymentMethod = "cash" | "transfer";

export async function selectPaymentMethod(
  invoiceId: string,
  method: PaymentMethod,
  options: { userId: string; db?: Db },
): Promise<typeof invoices.$inferSelect> {
  if (method !== "cash" && method !== "transfer") {
    throw new InvoiceValidationError("Metode pembayaran tidak valid");
  }

  const db = options.db ?? getDb();
  const detail = await loadInvoice(invoiceId, db);
  await requireOwner(detail, options.userId);
  assertInvoiceEditable(detail.invoice);

  const [row] = await db
    .update(invoices)
    .set({ method, updated_at: new Date().toISOString() })
    .where(eq(invoices.id, invoiceId))
    .returning();

  return row;
}

export type UploadProofFile = {
  bytes: Uint8Array;
  filename: string;
  mime: string;
};

export type ProofUploadRef = {
  messageId: string;
  fileId: string;
  fileUniqueId?: string | null;
  chatId?: string;
};

export type UploadProofOptions = {
  userId: string;
  db?: Db;
  upload?: (input: {
    bytes: Uint8Array;
    filename: string;
    mime: string;
  }) => Promise<ProofUploadRef>;
  runBatch?: (
    statements: BatchItem<"sqlite">[],
  ) => Promise<Array<{ rowsAffected?: number }>>;
};

export async function uploadProof(
  invoiceId: string,
  file: UploadProofFile,
  options: UploadProofOptions,
): Promise<typeof invoices.$inferSelect> {
  const db = options.db ?? getDb();
  const detail = await loadInvoice(invoiceId, db);
  await requireOwner(detail, options.userId);
  await assertProofAllowed(detail.invoice);

  if (file.bytes.byteLength > MAX_PROOF_BYTES) {
    throw new InvoiceValidationError("Bukti maksimal 4 MB");
  }
  if (!PROOF_MIME_TYPES.has(file.mime)) {
    throw new InvoiceValidationError(
      "Bukti harus berupa JPEG, PNG, atau PDF",
    );
  }

  if (!(await checkProofRateLimit(options.userId, db))) {
    throw new ProofRateLimitError();
  }

  const upload =
    options.upload ??
    (async (input) => {
      const ref = await uploadToTelegram(input);
      return {
        messageId: ref.messageId,
        fileId: ref.fileId,
        fileUniqueId: ref.fileUniqueId,
        chatId: ref.chatId,
      };
    });

  const ref = await upload({
    bytes: file.bytes,
    filename: file.filename,
    mime: file.mime,
  });

  const now = new Date().toISOString();
  const fileId = ulid();
  const chatId =
    ref.chatId ?? process.env.TELEGRAM_CHAT_ID ?? "unknown";

  const statements: BatchItem<"sqlite">[] = [
    db.insert(files).values({
      id: fileId,
      uploader_user_id: options.userId,
      organizer_id: detail.event.organizer_id,
      event_id: detail.event.id,
      kind: "payment_proof",
      telegram_chat_id: chatId,
      telegram_message_id: ref.messageId,
      telegram_file_id: ref.fileId,
      telegram_file_unique_id: ref.fileUniqueId ?? null,
      mime: file.mime,
      size_bytes: file.bytes.byteLength,
      sha256: sha256Hex(file.bytes),
      created_at: now,
    }),
    db
      .update(invoices)
      .set({
        method: "transfer",
        status: "awaiting_verification",
        proof_file_id: fileId,
        rejection_reason: null,
        version: sql`${invoices.version} + 1`,
        updated_at: now,
      })
      .where(eq(invoices.id, invoiceId)),
  ];

  const runBatch =
    options.runBatch ??
    ((items: BatchItem<"sqlite">[]) =>
      db.batch(items as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]));

  await runBatch(statements);

  const [row] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.id, invoiceId))
    .limit(1);

  return row;
}

export async function markCashPaid(
  invoiceId: string,
  options: { actorUserId: string; db?: Db },
): Promise<typeof invoices.$inferSelect> {
  const db = options.db ?? getDb();
  const detail = await loadInvoice(invoiceId, db);
  await requireOrganizerActor(detail.event.organizer_id, options.actorUserId, db);

  if (detail.invoice.method !== "cash") {
    throw new InvoiceStateError("Invoice ini bukan pembayaran tunai");
  }
  if (
    detail.invoice.status !== "unpaid" &&
    detail.invoice.status !== "rejected"
  ) {
    throw new InvoiceStateError();
  }

  const now = new Date().toISOString();
  const [row] = await db
    .update(invoices)
    .set({
      status: "paid",
      paid_at: now,
      verified_by: options.actorUserId,
      verified_at: now,
      rejection_reason: null,
      version: sql`${invoices.version} + 1`,
      updated_at: now,
    })
    .where(eq(invoices.id, invoiceId))
    .returning();

  await db.insert(audit_logs).values({
    id: ulid(),
    actor_user_id: options.actorUserId,
    actor_role: "organizer",
    organizer_id: detail.event.organizer_id,
    event_id: detail.event.id,
    action: "invoice.verify",
    target_type: "invoice",
    target_id: invoiceId,
    created_at: now,
  });

  return row;
}

export async function markCashRejected(
  invoiceId: string,
  reason: string,
  options: { actorUserId: string; db?: Db },
): Promise<typeof invoices.$inferSelect> {
  const trimmed = reason.trim();
  if (!trimmed) {
    throw new InvoiceValidationError("Alasan penolakan wajib diisi");
  }

  const db = options.db ?? getDb();
  const detail = await loadInvoice(invoiceId, db);
  await requireOrganizerActor(detail.event.organizer_id, options.actorUserId, db);

  if (detail.invoice.method !== "cash") {
    throw new InvoiceStateError("Invoice ini bukan pembayaran tunai");
  }
  if (
    detail.invoice.status !== "unpaid" &&
    detail.invoice.status !== "awaiting_verification"
  ) {
    throw new InvoiceStateError();
  }

  const now = new Date().toISOString();
  const [row] = await db
    .update(invoices)
    .set({
      status: "rejected",
      rejection_reason: trimmed,
      verified_by: options.actorUserId,
      verified_at: now,
      version: sql`${invoices.version} + 1`,
      updated_at: now,
    })
    .where(eq(invoices.id, invoiceId))
    .returning();

  await db.insert(audit_logs).values({
    id: ulid(),
    actor_user_id: options.actorUserId,
    actor_role: "organizer",
    organizer_id: detail.event.organizer_id,
    event_id: detail.event.id,
    action: "invoice.reject",
    target_type: "invoice",
    target_id: invoiceId,
    meta_json: JSON.stringify({ reason: trimmed }),
    created_at: now,
  });

  return row;
}

export async function getInvoiceDetail(
  invoiceId: string,
  userId: string,
  db: Db = getDb(),
): Promise<InvoiceDetail> {
  const detail = await loadInvoice(invoiceId, db);
  await requireOwner(detail, userId);
  return detail;
}
export async function verifyInvoice(
  invoiceId: string,
  options: { actorUserId: string; isPlatformAdmin?: boolean; db?: Db },
): Promise<typeof invoices.$inferSelect> {
  const db = options.db ?? getDb();
  const detail = await loadInvoice(invoiceId, db);
  await requireOrganizerActor(detail.event.organizer_id, options.actorUserId, db);

  if (detail.invoice.status !== "awaiting_verification") {
    throw new InvoiceStateError(
      "Hanya bukti yang menunggu verifikasi yang bisa disetujui",
    );
  }

  const now = new Date().toISOString();
  const [row] = await db
    .update(invoices)
    .set({
      status: "paid",
      paid_at: now,
      verified_by: options.actorUserId,
      verified_at: now,
      rejection_reason: null,
      version: sql`${invoices.version} + 1`,
      updated_at: now,
    })
    .where(eq(invoices.id, invoiceId))
    .returning();

  await db.insert(audit_logs).values({
    id: ulid(),
    actor_user_id: options.actorUserId,
    actor_role: "organizer",
    organizer_id: detail.event.organizer_id,
    event_id: detail.event.id,
    action: "invoice.verify",
    target_type: "invoice",
    target_id: invoiceId,
    created_at: now,
  });

  return row;
}

export async function rejectInvoice(
  invoiceId: string,
  reason: string,
  options: { actorUserId: string; isPlatformAdmin?: boolean; db?: Db },
): Promise<typeof invoices.$inferSelect> {
  const trimmed = reason.trim();
  if (!trimmed) {
    throw new InvoiceValidationError("Alasan penolakan wajib diisi");
  }

  const db = options.db ?? getDb();
  const detail = await loadInvoice(invoiceId, db);
  await requireOrganizerActor(detail.event.organizer_id, options.actorUserId, db);

  if (detail.invoice.status !== "awaiting_verification") {
    throw new InvoiceStateError(
      "Hanya bukti yang menunggu verifikasi yang bisa ditolak",
    );
  }

  const now = new Date().toISOString();
  const [row] = await db
    .update(invoices)
    .set({
      status: "rejected",
      rejection_reason: trimmed,
      verified_by: options.actorUserId,
      verified_at: now,
      version: sql`${invoices.version} + 1`,
      updated_at: now,
    })
    .where(eq(invoices.id, invoiceId))
    .returning();

  await db.insert(audit_logs).values({
    id: ulid(),
    actor_user_id: options.actorUserId,
    actor_role: "organizer",
    organizer_id: detail.event.organizer_id,
    event_id: detail.event.id,
    action: "invoice.reject",
    target_type: "invoice",
    target_id: invoiceId,
    meta_json: JSON.stringify({ reason: trimmed }),
    created_at: now,
  });

  return row;
}
