import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import {
  audit_logs,
  events,
  files,
  invoices,
  organizer_members,
  organizers,
  rate_limits,
  submissions,
  users,
} from "../../lib/db/schema";
import {
  InvoiceForbiddenError,
  InvoiceStateError,
  InvoiceValidationError,
  checkProofRateLimit,
  markCashPaid,
  markCashRejected,
  selectPaymentMethod,
  uploadProof,
} from "../../lib/invoice/state";

const NOW = "2026-06-01T00:00:00.000Z";
const MAX_PROOF_BYTES = 4 * 1024 * 1024;

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);

  await db.insert(users).values([
    {
      id: "u1",
      username: "tagihan.satu",
      password_hash: "scrypt$contoh",
      display_name: "Pendaftar",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "u2",
      username: "tagihan.owner",
      password_hash: "scrypt$contoh",
      display_name: "Owner",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "u3",
      username: "tagihan.outsider",
      password_hash: "scrypt$contoh",
      display_name: "Outsider",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(organizers).values({
    id: "o1",
    name: "Organizer Tagihan",
    slug: "organizer-tagihan",
    status: "approved",
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(organizer_members).values({
    id: "m1",
    organizer_id: "o1",
    user_id: "u2",
    role: "owner",
    created_at: NOW,
  });

  await db.insert(events).values({
    id: "e1",
    organizer_id: "o1",
    slug: "event-tagihan",
    name: "Event Tagihan",
    status: "published",
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(submissions).values({
    id: "s1",
    event_id: "e1",
    user_id: "u1",
    status: "submitted",
    submitted_at: NOW,
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(invoices).values({
    id: "i1",
    submission_id: "s1",
    number: "INV/event-tagihan/1",
    amount: 100000,
    status: "unpaid",
    created_at: NOW,
    updated_at: NOW,
  });
});

async function invoice() {
  const [row] = await db.select().from(invoices).where(eq(invoices.id, "i1"));
  return row;
}

function fakeUpload(fileId = "file"): () => Promise<{
  messageId: string;
  fileId: string;
  fileUniqueId: string;
  chatId: string;
}> {
  return async () => ({
    messageId: "2",
    fileId,
    fileUniqueId: "unique",
    chatId: "1",
  });
}

async function audits(action: string) {
  return db.select().from(audit_logs).where(eq(audit_logs.action, action));
}

describe("invoice dan bukti bayar", () => {
  test("rate limit proof mengizinkan 10 dan menolak ke-11", async () => {
    for (let index = 0; index < 10; index += 1) {
      expect(await checkProofRateLimit("u1", db)).toBe(true);
    }
    expect(await checkProofRateLimit("u1", db)).toBe(false);

    const [row] = await db
      .select()
      .from(rate_limits)
      .where(eq(rate_limits.key, "proof:u1"));
    expect(row.count).toBe(10);
  });

  test("unggah saat paid ditolak dan tidak mengubah invoice", async () => {
    await db
      .update(invoices)
      .set({ status: "paid", method: "transfer" })
      .where(eq(invoices.id, "i1"));

    await expect(
      uploadProof(
        "i1",
        { bytes: new Uint8Array(10), filename: "bukti.pdf", mime: "application/pdf" },
        { userId: "u1", db, upload: fakeUpload() },
      ),
    ).rejects.toThrow(InvoiceStateError);

    const row = await invoice();
    expect(row.status).toBe("paid");
    expect(row.proof_file_id).toBeNull();
  });

  test("unggah ulang saat rejected diizinkan dan menjadi awaiting_verification", async () => {
    await db
      .update(invoices)
      .set({
        status: "rejected",
        method: "transfer",
        rejection_reason: "Buram",
      })
      .where(eq(invoices.id, "i1"));

    await uploadProof(
      "i1",
      { bytes: new Uint8Array(10), filename: "bukti.pdf", mime: "application/pdf" },
      { userId: "u1", db, upload: fakeUpload("file-f2") },
    );

    const row = await invoice();
    expect(row.status).toBe("awaiting_verification");
    expect(row.proof_file_id).toBeTruthy();
    expect(row.version).toBe(2);
    const stored = await db.select().from(files);
    expect(stored).toHaveLength(1);
    expect(stored[0].telegram_file_id).toBe("file-f2");
    expect(row.proof_file_id).toBe(stored[0].id);
  });

  test("transfer mengubah status ke awaiting_verification", async () => {
    await selectPaymentMethod("i1", "transfer", { userId: "u1", db });

    await uploadProof(
      "i1",
      { bytes: new Uint8Array(10), filename: "bukti.pdf", mime: "application/pdf" },
      { userId: "u1", db, upload: fakeUpload("file-f3") },
    );

    const row = await invoice();
    expect(row.method).toBe("transfer");
    expect(row.status).toBe("awaiting_verification");
  });

  test("Telegram gagal tidak mengubah invoice", async () => {
    await selectPaymentMethod("i1", "transfer", { userId: "u1", db });

    await expect(
      uploadProof(
        "i1",
        { bytes: new Uint8Array(10), filename: "bukti.pdf", mime: "application/pdf" },
        {
          userId: "u1",
          db,
          upload: async () => {
            throw new Error("Telegram down");
          },
        },
      ),
    ).rejects.toThrow("Telegram down");

    const row = await invoice();
    expect(row.status).toBe("unpaid");
    expect(row.proof_file_id).toBeNull();
  });

  test("bukti lebih dari 4 MB atau MIME salah ditolak sebelum upload", async () => {
    let called = false;
    const upload = async () => {
      called = true;
      return {
        messageId: "2",
        fileId: "file",
        fileUniqueId: "unique",
        chatId: "1",
      };
    };

    await expect(
      uploadProof(
        "i1",
        {
          bytes: new Uint8Array(MAX_PROOF_BYTES + 1),
          filename: "besar.pdf",
          mime: "application/pdf",
        },
        { userId: "u1", db, upload },
      ),
    ).rejects.toThrow(InvoiceValidationError);

    await expect(
      uploadProof(
        "i1",
        { bytes: new Uint8Array(10), filename: "x.txt", mime: "text/plain" },
        { userId: "u1", db, upload },
      ),
    ).rejects.toThrow(InvoiceValidationError);

    expect(called).toBe(false);
  });

  test("tunai bisa ditandai paid dan menulis audit invoice.verify", async () => {
    await selectPaymentMethod("i1", "cash", { userId: "u1", db });

    await markCashPaid("i1", { actorUserId: "u2", db });

    const row = await invoice();
    expect(row.status).toBe("paid");
    expect(row.paid_at).not.toBeNull();
    expect(row.verified_by).toBe("u2");

    const logs = await audits("invoice.verify");
    expect(logs).toHaveLength(1);
    expect(logs[0].actor_user_id).toBe("u2");
  });

  test("tunai ditolak wajib alasan dan menulis audit invoice.reject", async () => {
    await selectPaymentMethod("i1", "cash", { userId: "u1", db });

    await expect(
      markCashRejected("i1", "  ", { actorUserId: "u2", db }),
    ).rejects.toThrow(InvoiceValidationError);

    await markCashRejected("i1", "Belum bayar", { actorUserId: "u2", db });

    const row = await invoice();
    expect(row.status).toBe("rejected");
    expect(row.rejection_reason).toBe("Belum bayar");

    const logs = await audits("invoice.reject");
    expect(logs).toHaveLength(1);
    expect(logs[0].meta_json).toContain("Belum bayar");
  });

  test("bukan anggota organizer tidak bisa menandai tunai", async () => {
    await selectPaymentMethod("i1", "cash", { userId: "u1", db });

    await expect(
      markCashPaid("i1", { actorUserId: "u3", db }),
    ).rejects.toThrow(InvoiceForbiddenError);
  });

  test("pemilik lain tidak bisa memilih metode", async () => {
    await expect(
      selectPaymentMethod("i1", "cash", { userId: "u3", db }),
    ).rejects.toThrow(InvoiceForbiddenError);
  });

  test("unggah menulis baris files dan invoice dalam satu batch", async () => {
    await uploadProof(
      "i1",
      { bytes: new Uint8Array(10), filename: "bukti.pdf", mime: "application/pdf" },
      { userId: "u1", db, upload: fakeUpload("tg-1") },
    );

    const stored = await db.select().from(files);
    expect(stored).toHaveLength(1);
    expect(stored[0].kind).toBe("payment_proof");
    expect(stored[0].telegram_file_id).toBe("tg-1");
    expect(stored[0].telegram_chat_id).toBe("1");

    const row = await invoice();
    expect(row.proof_file_id).toBe(stored[0].id);
    expect(row.status).toBe("awaiting_verification");
  });

  test("kegagalan batch tidak meninggalkan baris files", async () => {
    await selectPaymentMethod("i1", "transfer", { userId: "u1", db });

    await expect(
      uploadProof(
        "i1",
        { bytes: new Uint8Array(10), filename: "bukti.pdf", mime: "application/pdf" },
        {
          userId: "u1",
          db,
          upload: fakeUpload(),
          runBatch: async () => {
            throw new Error("batch down");
          },
        },
      ),
    ).rejects.toThrow("batch down");

    expect(await db.select().from(files)).toHaveLength(0);
    const row = await invoice();
    expect(row.status).toBe("unpaid");
    expect(row.proof_file_id).toBeNull();
  });
});