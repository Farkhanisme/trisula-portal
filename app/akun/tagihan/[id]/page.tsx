import Link from "next/link";
import { notFound } from "next/navigation";
import { selectPaymentMethodAction } from "@/actions/invoices";
import { requireUser } from "@/lib/auth/guards";
import {
  InvoiceForbiddenError,
  InvoiceNotFoundError,
  getInvoiceDetail,
} from "@/lib/invoice/state";

const STATUS_LABEL: Record<string, string> = {
  unpaid: "Belum dibayar",
  awaiting_verification: "Menunggu verifikasi",
  paid: "Lunas",
  rejected: "Ditolak",
  cancelled: "Dibatalkan",
};

const STATUS_STYLE: Record<string, string> = {
  unpaid: "border-amber-500/30 bg-amber-500/10 text-amber-200",
  awaiting_verification: "border-sky-500/30 bg-sky-500/10 text-sky-200",
  paid: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
  rejected: "border-red-500/30 bg-red-500/10 text-red-200",
  cancelled: "border-slate-700 bg-slate-900 text-slate-400",
};

const MESSAGES: Record<string, { tone: "ok" | "error"; text: string }> = {
  method: { tone: "ok", text: "Metode pembayaran disimpan." },
  proof: { tone: "ok", text: "Bukti bayar diunggah. Menunggu verifikasi." },
  status: {
    tone: "error",
    text: "Status invoice tidak mengizinkan aksi ini.",
  },
  validasi: { tone: "error", text: "Data pembayaran tidak valid." },
  akses: { tone: "error", text: "Anda tidak berhak mengakses invoice ini." },
  gagal: { tone: "error", text: "Aksi gagal. Coba lagi." },
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function InvoicePage({ params, searchParams }: PageProps) {
  const auth = await requireUser();
  const { id } = await params;
  const query = await searchParams;

  let detail;
  try {
    detail = await getInvoiceDetail(id, auth.user.id);
  } catch (error) {
    if (
      error instanceof InvoiceNotFoundError ||
      error instanceof InvoiceForbiddenError
    ) {
      notFound();
    }
    throw error;
  }

  const { invoice, event } = detail;
  const messageKey = first(query.method)
    ? "method"
    : first(query.proof)
      ? "proof"
      : first(query.error);
  const message = messageKey ? MESSAGES[messageKey] : undefined;

  const canChooseMethod =
    invoice.status === "unpaid" || invoice.status === "rejected";

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-6 py-12">
      <div className="space-y-2">
        <Link
          className="text-sm text-amber-300 underline-offset-4 hover:underline"
          href="/akun"
        >
          ← Kembali ke akun
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">
          Tagihan {invoice.number}
        </h1>
        <p className="text-slate-400">{event.name}</p>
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

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-400">Total tagihan</p>
          <span
            className={`rounded-full border px-3 py-1 text-xs font-medium ${
              STATUS_STYLE[invoice.status] ?? STATUS_STYLE.unpaid
            }`}
          >
            {STATUS_LABEL[invoice.status] ?? invoice.status}
          </span>
        </div>
        <p className="text-3xl font-semibold">
          Rp {invoice.amount.toLocaleString("id-ID")}
        </p>
        <p className="text-sm text-slate-400">
          Metode: {invoice.method ?? "belum dipilih"}
        </p>
        {invoice.rejection_reason ? (
          <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            Alasan ditolak: {invoice.rejection_reason}
          </p>
        ) : null}
        {invoice.proof_file_id ? (
          <a
            className="inline-block text-sm text-amber-300 underline-offset-4 hover:underline"
            href={`/api/files/${invoice.proof_file_id}`}
          >
            Lihat bukti bayar
          </a>
        ) : null}
      </section>

      {canChooseMethod ? (
        <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
          <h2 className="text-lg font-semibold">Metode pembayaran</h2>
          <div className="flex flex-wrap gap-2">
            <form action={selectPaymentMethodAction}>
              <input name="invoice_id" type="hidden" value={invoice.id} />
              <input name="method" type="hidden" value="cash" />
              <button
                className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
                  invoice.method === "cash"
                    ? "border-amber-400 bg-amber-400/10 text-amber-200"
                    : "border-slate-700 text-slate-200 hover:border-slate-500"
                }`}
                type="submit"
              >
                Tunai ke panitia
              </button>
            </form>
            <form action={selectPaymentMethodAction}>
              <input name="invoice_id" type="hidden" value={invoice.id} />
              <input name="method" type="hidden" value="transfer" />
              <button
                className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
                  invoice.method === "transfer"
                    ? "border-amber-400 bg-amber-400/10 text-amber-200"
                    : "border-slate-700 text-slate-200 hover:border-slate-500"
                }`}
                type="submit"
              >
                Transfer bank
              </button>
            </form>
          </div>

          {invoice.method === "cash" ? (
            <p className="text-sm text-slate-400">
              Bayar langsung ke panitia. Organizer akan menandai lunas setelah
              pembayaran diterima.
            </p>
          ) : null}

          {invoice.method === "transfer" ? (
            <form
              action={`/api/invoices/${invoice.id}/proof`}
              className="flex flex-wrap items-center gap-2"
              encType="multipart/form-data"
              method="post"
            >
              <input
                accept="image/jpeg,image/png,application/pdf"
                className="text-sm text-slate-300 file:mr-3 file:rounded-full file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-sm file:text-slate-200"
                name="proof"
                required
                type="file"
              />
              <button
                className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
                type="submit"
              >
                Unggah bukti
              </button>
            </form>
          ) : null}
          <p className="text-xs text-slate-500">
            Bukti maksimal 4 MB, format JPEG, PNG, atau PDF. Maksimal 10
            unggahan per jam.
          </p>
        </section>
      ) : null}

      {invoice.status === "awaiting_verification" ? (
        <p className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-sm text-sky-200">
          Bukti sedang diverifikasi organizer. Entri tidak dapat diubah sampai
          verifikasi selesai.
        </p>
      ) : null}

      {invoice.status === "paid" ? (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
          Pembayaran sudah lunas.
        </p>
      ) : null}
    </main>
  );
}