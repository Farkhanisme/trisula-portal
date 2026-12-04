import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import {
  audit_logs,
  events,
  invoices,
  organizer_members,
  organizers,
  submissions,
  users,
} from "../../lib/db/schema";
import type { FileRow } from "../../lib/files";
import {
  InvoiceStateError,
  rejectInvoice,
  uploadProof,
  verifyInvoice,
} from "../../lib/invoice/state";

const NOW = "2026-06-01T00:00:00.000Z";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);

  await db.insert(users).values([
    {
      id: "u1",
      username: "bayar.satu",
      password_hash: "scrypt$contoh",
      display_name: "Pendaftar",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "owner",
      username: "bayar.owner",
      password_hash: "scrypt$contoh",
      display_name: "Owner",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(organizers).values({
    id: "o1",
    name: "Organizer Bayar",
    slug: "organizer-bayar",
    status: "approved",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(organizer_members).values({
    id: "m1",
    organizer_id: "o1",
    user_id: "owner",
    role: "owner",
    created_at: NOW,
  });

  await db.insert(events).values({
    id: "e1",
    organizer_id: "o1",
    slug: "event-bayar",
    name: "Event Bayar",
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
    number: "INV/event-bayar/1",
    amount: 100000,
    method: "transfer",
    status: "awaiting_verification",
    proof_file_id: "f1",
    created_at: NOW,
    updated_at: NOW,
  });
});

async function invoice() {
  const [row] = await db.select().from(invoices).where(eq(invoices.id, "i1"));
  return row;
}

function fakeFile(id = "f2"): FileRow {
  return {
    id,
    uploader_user_id: "u1",
    organizer_id: "o1",
    event_id: "e1",
    kind: "payment_proof",
    telegram_chat_id: "1",
    telegram_message_id: "2",
    telegram_file_id: "file",
    telegram_file_unique_id: "unique",
    mime: "application/pdf",
    size_bytes: 10,
    sha256: "sha",
    created_at: NOW,
  };
}

async function audits(action: string) {
  return db.select().from(audit_logs).where(eq(audit_logs.action, action));
}

describe("verifikasi pembayaran", () => {
  test("verifyInvoice mengubah ke paid dan menulis audit", async () => {
    await verifyInvoice("i1", { actorUserId: "owner", db });

    const row = await invoice();
    expect(row.status).toBe("paid");
    expect(row.paid_at).not.toBeNull();
    expect(row.verified_by).toBe("owner");

    const logs = await audits("invoice.verify");
    expect(logs).toHaveLength(1);
  });

  test("verifikasi ganda ditolak", async () => {
    await verifyInvoice("i1", { actorUserId: "owner", db });

    await expect(
      verifyInvoice("i1", { actorUserId: "owner", db }),
    ).rejects.toThrow(InvoiceStateError);
  });

  test("rejectInvoice menyimpan alasan dan menulis audit", async () => {
    await rejectInvoice("i1", "Bukti tidak terbaca", {
      actorUserId: "owner",
      db,
    });

    const row = await invoice();
    expect(row.status).toBe("rejected");
    expect(row.rejection_reason).toBe("Bukti tidak terbaca");

    const logs = await audits("invoice.reject");
    expect(logs).toHaveLength(1);
    expect(logs[0].meta_json).toContain("Bukti tidak terbaca");
  });

  test("reject wajib alasan", async () => {
    await expect(
      rejectInvoice("i1", "   ", { actorUserId: "owner", db }),
    ).rejects.toThrow();
  });

  test("unggah ulang dari rejected diizinkan", async () => {
    await rejectInvoice("i1", "Buram", { actorUserId: "owner", db });

    await uploadProof(
      "i1",
      { bytes: new Uint8Array(10), filename: "bukti.pdf", mime: "application/pdf" },
      { userId: "u1", db, saveFile: async () => fakeFile() },
    );

    const row = await invoice();
    expect(row.status).toBe("awaiting_verification");
    expect(row.proof_file_id).toBe("f2");
  });

  test("bukan anggota organizer tidak bisa verify", async () => {
    await expect(
      verifyInvoice("i1", { actorUserId: "u1", db }),
    ).rejects.toThrow();
  });
});