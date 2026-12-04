import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { organizerCancelSubmissionAction } from "@/actions/registrations";
import {
  rejectInvoiceAction,
  rejectRegistrationAction,
  verifyInvoiceAction,
  verifyRegistrationAction,
} from "@/actions/verification";
import { markCashPaidAction, markCashRejectedAction } from "@/actions/invoices";
import { ProofViewer } from "@/components/invoice/ProofViewer";
import { CorrectEntry } from "@/components/verification/CorrectEntry";
import { ForbiddenError, requireOrganizerMember } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import {
  event_age_categories,
  event_seni_categories,
  event_tanding_classes,
} from "@/lib/db/schema";
import { getVerificationDetail } from "@/lib/registration/verification-queries";

const SUBMISSION_STATUS: Record<string, string> = {
  draft: "Draft",
  submitted: "Diajukan",
  verified: "Terverifikasi",
  rejected: "Ditolak",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

const INVOICE_STATUS: Record<string, string> = {
  unpaid: "Belum dibayar",
  awaiting_verification: "Menunggu verifikasi",
  paid: "Lunas",
  rejected: "Ditolak",
  cancelled: "Dibatalkan",
};

const MESSAGES: Record<string, { tone: "ok" | "error"; text: string }> = {
  cancelled: { tone: "ok", text: "Pengajuan berhasil dibatalkan." },
  verified: { tone: "ok", text: "Registrasi berhasil diverifikasi." },
  corrected: { tone: "ok", text: "Kategori entry berhasil dikoreksi." },
  paid: { tone: "ok", text: "Pembayaran diverifikasi dan ditandai lunas." },
  invoice_rejected: { tone: "ok", text: "Bukti pembayaran ditolak." },
  invoice_validasi: { tone: "error", text: "Alasan penolakan wajib diisi." },
  invoice_status: {
    tone: "error",
    text: "Invoice tidak dalam status menunggu verifikasi.",
  },
  invoice_gagal: { tone: "error", text: "Verifikasi pembayaran gagal." },
  cash_paid: { tone: "ok", text: "Pembayaran tunai ditandai lunas." },
  cash_rejected: { tone: "ok", text: "Pembayaran tunai ditolak." },
  correct: { tone: "error", text: "Koreksi gagal: kategori tujuan tidak valid atau penuh." },
  rejected: { tone: "ok", text: "Registrasi berhasil ditolak." },
  status: {
    tone: "error",
    text: "Status registrasi tidak mengizinkan aksi ini.",
  },
  batal: {
    tone: "error",
    text: "Pengajuan tidak bisa dibatalkan pada status ini.",
  },
  akses: {
    tone: "error",
    text: "Anda tidak berhak membatalkan pengajuan ini.",
  },
  gagal: { tone: "error", text: "Pembatalan gagal. Coba lagi." },
};

type PageProps = {
  params: Promise<{ id: string; submissionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function VerificationDetailPage({
  params,
  searchParams,
}: PageProps) {
  const { id, submissionId } = await params;
  let context;
  try {
    context = await requireOrganizerMember(
      id,
      `/org/event/${id}/verifikasi/${submissionId}`,
    );
  } catch (error) {
    if (error instanceof ForbiddenError) notFound();
    throw error;
  }
  const query = await searchParams;

  const detail = await getVerificationDetail(id, submissionId);
  if (!detail) {
    notFound();
  }

  const db = getDb();
  const [ageCategories, classes, seni] = await Promise.all([
    db
      .select()
      .from(event_age_categories)
      .where(eq(event_age_categories.event_id, id)),
    db
      .select()
      .from(event_tanding_classes)
      .where(eq(event_tanding_classes.event_id, id)),
    db
      .select()
      .from(event_seni_categories)
      .where(eq(event_seni_categories.event_id, id)),
  ]);
  const ageName = new Map(ageCategories.map((row) => [row.id, row.name]));
  const tandingOptions = classes
    .filter((row) => row.is_active === 1)
    .map((row) => ({
      id: row.id,
      label: `${ageName.get(row.age_category_id) ?? ""} · ${row.name} (${row.jenkel})`,
    }));
  const seniOptions = seni
    .filter((row) => row.is_active === 1)
    .map((row) => ({
      id: row.id,
      label: `${ageName.get(row.age_category_id) ?? ""} · ${row.name} (${row.jenkel}, ${row.kategori_seni})`,
    }));

  const messageKey = first(query.cash)
    ? `cash_${first(query.cash)}`
    : first(query.paid)
    ? "paid"
    : first(query.invoice_rejected)
    ? "invoice_rejected"
    : first(query.corrected)
    ? "corrected"
    : first(query.cancelled)
    ? "cancelled"
    : first(query.verified)
      ? "verified"
      : first(query.rejected)
        ? "rejected"
        : first(query.error);
  const message = messageKey ? MESSAGES[messageKey] : undefined;
  const canCancel = detail.submission.status !== "cancelled";

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-6 py-12">
      <div className="space-y-2">
        <Link
          className="text-sm text-amber-300 underline-offset-4 hover:underline"
          href={`/org/event/${id}/verifikasi`}
        >
          ← Kembali ke antrean
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">
          Detail pengajuan
        </h1>
        <p className="text-slate-400">{detail.event.name}</p>
      </div>

      {message ? (
        <p
          className={`rounded-lg border px-3 py-2 text-sm ${
            message.tone === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
              : "border-red-500/30 bg-red-500/10 text-red-200"
          }`}
        >
          {message.text}
        </p>
      ) : null}

      {detail.event.last_export_version > 0 ? (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          Event ini sudah pernah diekspor. Pembatalan tidak menghapus atlet dari
          aplikasi skor; organizer harus menyesuaikan di aplikasi skor secara
          manual.
        </p>
      ) : null}

      <section className="grid gap-3 rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:grid-cols-2">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">
            Status pengajuan
          </p>
          <p className="text-lg font-semibold text-slate-100">
            {SUBMISSION_STATUS[detail.submission.status] ??
              detail.submission.status}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">
            Invoice
          </p>
          <p className="text-lg font-semibold text-slate-100">
            {detail.invoice
              ? `${detail.invoice.number} · ${
                  INVOICE_STATUS[detail.invoice.status] ?? detail.invoice.status
                }`
              : "—"}
          </p>
          {detail.invoice ? (
            <p className="text-sm text-slate-400">
              Rp {detail.invoice.amount.toLocaleString("id-ID")}
            </p>
          ) : null}
        </div>
        {detail.invoice?.proof_file_id ? (
          <a
            className="text-sm text-amber-300 underline-offset-4 hover:underline"
            href={`/api/files/${detail.invoice.proof_file_id}`}
          >
            Lihat bukti bayar
          </a>
        ) : null}
      </section>

      {detail.invoice &&
      detail.invoice.method === "cash" &&
      (detail.invoice.status === "unpaid" ||
        detail.invoice.status === "rejected") &&
      !context.isSupport ? (
        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
          <h2 className="text-lg font-semibold">Pembayaran tunai</h2>
          <p className="text-sm text-slate-400">
            Tandai lunas bila uang sudah diterima panitia, atau tolak dengan
            alasan bila belum.
          </p>
          {detail.invoice.rejection_reason ? (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
              Alasan ditolak: {detail.invoice.rejection_reason}
            </p>
          ) : null}
          <div className="flex flex-wrap items-end gap-2">
            <form action={markCashPaidAction}>
              <input name="invoice_id" type="hidden" value={detail.invoice.id} />
              <input
                name="redirect_to"
                type="hidden"
                value={`/org/event/${id}/verifikasi/${detail.submission.id}`}
              />
              <button
                className="rounded-full bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300"
                type="submit"
              >
                Tandai lunas
              </button>
            </form>
            <form
              action={markCashRejectedAction}
              className="flex flex-wrap items-end gap-2"
            >
              <input name="invoice_id" type="hidden" value={detail.invoice.id} />
              <input
                name="redirect_to"
                type="hidden"
                value={`/org/event/${id}/verifikasi/${detail.submission.id}`}
              />
              <input
                className="w-56 rounded-lg border border-red-500/30 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-red-400"
                name="reason"
                placeholder="Alasan tolak tunai"
                required
              />
              <button
                className="rounded-full border border-red-500/40 px-4 py-2 text-sm font-semibold text-red-200 transition hover:bg-red-500/10"
                type="submit"
              >
                Tolak tunai
              </button>
            </form>
          </div>
        </section>
      ) : null}

      {detail.invoice?.proof_file_id ? (
        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
          <ProofViewer
            fileId={detail.invoice.proof_file_id}
            mime={null}
          />
          {detail.invoice.rejection_reason ? (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
              Alasan ditolak: {detail.invoice.rejection_reason}
            </p>
          ) : null}
          {detail.invoice.status === "awaiting_verification" &&
          !context.isSupport ? (
            <div className="flex flex-wrap items-end gap-2">
              <form action={verifyInvoiceAction}>
                <input name="event_id" type="hidden" value={id} />
                <input
                  name="submission_id"
                  type="hidden"
                  value={detail.submission.id}
                />
                <input
                  name="invoice_id"
                  type="hidden"
                  value={detail.invoice.id}
                />
                <button
                  className="rounded-full bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300"
                  type="submit"
                >
                  Verifikasi pembayaran
                </button>
              </form>
              <form
                action={rejectInvoiceAction}
                className="flex flex-wrap items-end gap-2"
              >
                <input name="event_id" type="hidden" value={id} />
                <input
                  name="submission_id"
                  type="hidden"
                  value={detail.submission.id}
                />
                <input
                  name="invoice_id"
                  type="hidden"
                  value={detail.invoice.id}
                />
                <input
                  className="w-56 rounded-lg border border-red-500/30 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-red-400"
                  name="reason"
                  placeholder="Alasan tolak bukti"
                  required
                />
                <button
                  className="rounded-full border border-red-500/40 px-4 py-2 text-sm font-semibold text-red-200 transition hover:bg-red-500/10"
                  type="submit"
                >
                  Tolak bukti
                </button>
              </form>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Atlet &amp; kategori</h2>
        {detail.registrations.map(({ registration, entries }) => (
          <div
            className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4"
            key={registration.id}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-slate-100">
                {registration.snapshot_nama}
              </p>
              <span className="text-xs text-slate-400">
                {registration.status}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              NIK {registration.snapshot_nik} · {registration.snapshot_jenkel}
              {registration.snapshot_kontingen
                ? ` · ${registration.snapshot_kontingen}`
                : ""}
            </p>
            {registration.status === "submitted" && !context.isSupport ? (
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <form action={verifyRegistrationAction}>
                  <input name="event_id" type="hidden" value={id} />
                  <input
                    name="submission_id"
                    type="hidden"
                    value={detail.submission.id}
                  />
                  <input
                    name="registration_id"
                    type="hidden"
                    value={registration.id}
                  />
                  <button
                    className="rounded-full bg-emerald-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-300"
                    type="submit"
                  >
                    Verifikasi
                  </button>
                </form>
                <form
                  action={rejectRegistrationAction}
                  className="flex flex-wrap items-end gap-2"
                >
                  <input name="event_id" type="hidden" value={id} />
                  <input
                    name="submission_id"
                    type="hidden"
                    value={detail.submission.id}
                  />
                  <input
                    name="registration_id"
                    type="hidden"
                    value={registration.id}
                  />
                  <input
                    className="w-56 rounded-lg border border-red-500/30 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-red-400"
                    name="reason"
                    placeholder="Alasan penolakan"
                    required
                  />
                  <button
                    className="rounded-full border border-red-500/40 px-3 py-1.5 text-xs font-semibold text-red-200 transition hover:bg-red-500/10"
                    type="submit"
                  >
                    Tolak
                  </button>
                </form>
              </div>
            ) : null}
            <ul className="mt-2 space-y-1 text-sm text-slate-300">
              {entries.map(({ entry, members }) => (
                <li key={entry.id}>
                  {entry.discipline === "tanding" ? "Tanding" : "Seni"}:{" "}
                  {entry.snapshot_age_category} ·{" "}
                  {entry.snapshot_category_name} · Rp{" "}
                  {entry.fee_amount.toLocaleString("id-ID")}
                  {members.length > 1 ? ` · ${members.length} atlet` : ""}
                  {context.isSupport ? null : (
                    <CorrectEntry
                      currentId={
                        entry.discipline === "tanding"
                          ? entry.tanding_class_id
                          : entry.seni_category_id
                      }
                      entryId={entry.id}
                      eventId={id}
                      options={
                        entry.discipline === "tanding"
                          ? tandingOptions
                          : seniOptions
                      }
                      submissionId={detail.submission.id}
                    />
                  )}
                </li>
              ))}
              {entries.length === 0 ? (
                <li className="text-red-300">Belum ada kategori.</li>
              ) : null}
            </ul>
          </div>
        ))}
      </section>

      {canCancel ? (
        <section className="space-y-3 rounded-2xl border border-red-500/20 bg-red-500/5 p-5">
          <h2 className="text-lg font-semibold text-red-200">
            Batalkan pengajuan
          </h2>
          <p className="text-sm text-red-200/80">
            Semua registrasi menjadi cancelled, klaim/kuota dilepas, dan invoice
            dibatalkan. Refund ditangani manual.
            {context.isSupport ? " Sesi dukungan tidak boleh membatalkan." : ""}
          </p>
          {context.isSupport ? null : (
            <form
              action={organizerCancelSubmissionAction}
              className="flex flex-wrap items-end gap-2"
            >
              <input name="event_id" type="hidden" value={id} />
              <input
                name="submission_id"
                type="hidden"
                value={detail.submission.id}
              />
              <label className="space-y-1 text-xs text-red-200">
                <span className="block font-medium">Alasan pembatalan</span>
                <input
                  className="w-72 rounded-lg border border-red-500/30 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-red-400"
                  name="reason"
                  required
                />
              </label>
              <button
                className="rounded-full border border-red-500/40 px-4 py-2 text-sm font-semibold text-red-200 transition hover:bg-red-500/10"
                type="submit"
              >
                Batalkan pengajuan
              </button>
            </form>
          )}
        </section>
      ) : null}
    </main>
  );
}