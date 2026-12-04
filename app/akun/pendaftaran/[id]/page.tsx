import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelSubmissionAction } from "@/actions/registrations";
import { requireUser } from "@/lib/auth/guards";
import { getUserSubmissionDetail } from "@/lib/registration/queries";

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
  batalsebelum: {
    tone: "error",
    text: "Pengajuan tidak bisa dibatalkan pada status ini.",
  },
  batal: {
    tone: "error",
    text: "Pengajuan tidak bisa dibatalkan. Hubungi panitia bila invoice sudah diproses.",
  },
  akses: { tone: "error", text: "Anda tidak berhak membatalkan pengajuan ini." },
  terkunci: {
    tone: "error",
    text: "Entri terkunci karena bukti sudah diunggah atau pembayaran sudah diproses.",
  },
  gagal: { tone: "error", text: "Pembatalan gagal. Coba lagi." },
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function RegistrationDetailPage({
  params,
  searchParams,
}: PageProps) {
  const auth = await requireUser();
  const { id } = await params;
  const query = await searchParams;

  const detail = await getUserSubmissionDetail(id, auth.user.id);
  if (!detail) {
    notFound();
  }

  const messageKey = first(query.cancelled) ? "cancelled" : first(query.error);
  const message = messageKey ? MESSAGES[messageKey] : undefined;

  const invoiceStatus = detail.invoice?.status ?? null;
  const hasVerifiedOrRejected = detail.registrations.some(
    (row) =>
      row.registration.status === "verified" ||
      row.registration.status === "rejected",
  );
  const locked =
    invoiceStatus !== "unpaid" && invoiceStatus !== "rejected";
  const canCancel =
    detail.submission.status !== "cancelled" &&
    (invoiceStatus === "unpaid" || invoiceStatus === "rejected") &&
    !hasVerifiedOrRejected;
  const editable =
    detail.submission.status !== "cancelled" &&
    !hasVerifiedOrRejected &&
    (!detail.invoice ||
      (detail.invoice.status === "unpaid" &&
        detail.invoice.proof_file_id === null));

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-6 py-12">
      <div className="space-y-2">
        <Link
          className="text-sm text-amber-300 underline-offset-4 hover:underline"
          href="/akun/pendaftaran"
        >
          ← Kembali ke pendaftaran saya
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">
          {detail.event.name}
        </h1>
        <p className="text-slate-400">
          Status pengajuan:{" "}
          {SUBMISSION_STATUS[detail.submission.status] ??
            detail.submission.status}
          {invoiceStatus
            ? ` · Invoice: ${INVOICE_STATUS[invoiceStatus] ?? invoiceStatus}`
            : ""}
        </p>
        {editable ? (
          <Link
            className="inline-block rounded-full border border-amber-400/50 px-4 py-2 text-sm font-semibold text-amber-200 transition hover:bg-amber-400/10"
            href={`/akun/pendaftaran/${id}/edit`}
          >
            Edit entri
          </Link>
        ) : null}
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

      {detail.invoice ? (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
          <div>
            <p className="text-sm text-slate-400">
              Invoice {detail.invoice.number}
            </p>
            <p className="text-2xl font-semibold">
              Rp {detail.invoice.amount.toLocaleString("id-ID")}
            </p>
          </div>
          <Link
            className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
            href={`/akun/tagihan/${detail.invoice.id}`}
          >
            Lihat tagihan
          </Link>
        </section>
      ) : null}

      {locked ? (
        <p className="rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-sm text-slate-300">
          Entri terkunci karena bukti sudah diunggah atau pembayaran sudah
          diproses. Hubungi panitia untuk perubahan.
        </p>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Atlet &amp; kategori</h2>
        {detail.registrations.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-800 px-4 py-6 text-sm text-slate-400">
            Belum ada atlet pada pengajuan ini.
          </p>
        ) : (
          <div className="space-y-3">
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
                  NIK {registration.snapshot_nik.slice(0, 6)}••••
                  {registration.snapshot_nik.slice(-4)}
                  {registration.snapshot_kontingen
                    ? ` · ${registration.snapshot_kontingen}`
                    : ""}
                </p>
                <ul className="mt-2 space-y-1 text-sm text-slate-300">
                  {entries.map(({ entry, members }) => (
                    <li key={entry.id}>
                      {entry.discipline === "tanding" ? "Tanding" : "Seni"}:{" "}
                      {entry.snapshot_age_category} ·{" "}
                      {entry.snapshot_category_name} · Rp{" "}
                      {entry.fee_amount.toLocaleString("id-ID")}
                      {members.length > 1
                        ? ` · ${members.length} atlet`
                        : ""}
                    </li>
                  ))}
                  {entries.length === 0 ? (
                    <li className="text-red-300">
                      Belum ada kategori dipilih.
                    </li>
                  ) : null}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {canCancel ? (
        <section className="space-y-3 rounded-2xl border border-red-500/20 bg-red-500/5 p-5">
          <h2 className="text-lg font-semibold text-red-200">
            Batalkan pengajuan
          </h2>
          <p className="text-sm text-red-200/80">
            Klaim NIK dan kuota akan dilepas. Tindakan ini tidak dapat
            dibatalkan.
          </p>
          <form
            action={cancelSubmissionAction}
            className="flex flex-wrap items-end gap-2"
          >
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
        </section>
      ) : invoiceStatus === "paid" || invoiceStatus === "awaiting_verification" ? (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          Invoice sudah diproses. Hubungi panitia untuk membatalkan pengajuan.
        </p>
      ) : null}
    </main>
  );
}