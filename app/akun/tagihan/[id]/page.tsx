import Link from "next/link";
import { notFound } from "next/navigation";
import { selectPaymentMethodAction } from "@/actions/invoices";
import {
  Alert,
  Badge,
  Button,
  Card,
  type BadgeTone,
  PageContainer,
} from "@/components/ui";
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

const STATUS_TONE: Record<string, BadgeTone> = {
  unpaid: "warning",
  awaiting_verification: "info",
  paid: "success",
  rejected: "danger",
  cancelled: "neutral",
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
    <PageContainer>
      <div className="space-y-2">
        <Link
          className="text-sm text-primary-text underline-offset-4 hover:underline"
          href="/akun"
        >
          ← Kembali ke akun
        </Link>
        <h1 className="break-all font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Tagihan {invoice.number}
        </h1>
        <p className="text-muted">{event.name}</p>
      </div>

      {message ? (
        <Alert tone={message.tone === "ok" ? "success" : "danger"}>
          {message.text}
        </Alert>
      ) : null}

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted">Total tagihan</p>
          <Badge tone={STATUS_TONE[invoice.status] ?? "warning"}>
            {STATUS_LABEL[invoice.status] ?? invoice.status}
          </Badge>
        </div>
        <p className="text-3xl font-semibold">
          Rp {invoice.amount.toLocaleString("id-ID")}
        </p>
        <p className="text-sm text-muted">
          Metode: {invoice.method ?? "belum dipilih"}
        </p>
        {invoice.rejection_reason ? (
          <Alert tone="danger">
            Alasan ditolak: {invoice.rejection_reason}
          </Alert>
        ) : null}
        {invoice.proof_file_id ? (
          <a
            className="inline-block text-sm text-primary-text underline-offset-4 hover:underline"
            href={`/api/files/${invoice.proof_file_id}`}
          >
            Lihat bukti bayar
          </a>
        ) : null}
      </Card>

      {canChooseMethod ? (
        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Metode pembayaran</h2>
          <div className="flex flex-wrap gap-2">
            <form action={selectPaymentMethodAction}>
              <input name="invoice_id" type="hidden" value={invoice.id} />
              <input name="method" type="hidden" value="cash" />
              <button
                className={`min-h-11 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                  invoice.method === "cash"
                    ? "border-primary bg-primary-soft text-primary-text"
                    : "border-border text-foreground hover:border-muted"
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
                className={`min-h-11 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                  invoice.method === "transfer"
                    ? "border-primary bg-primary-soft text-primary-text"
                    : "border-border text-foreground hover:border-muted"
                }`}
                type="submit"
              >
                Transfer bank
              </button>
            </form>
          </div>

          {invoice.method === "cash" ? (
            <p className="text-sm text-muted">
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
                className="w-full text-sm text-muted file:mr-3 file:rounded-full file:border-0 file:bg-surface-2 file:px-3 file:py-2 file:text-sm file:text-foreground sm:w-auto"
                name="proof"
                required
                type="file"
              />
              <Button type="submit">Unggah bukti</Button>
            </form>
          ) : null}
          <p className="text-xs text-muted">
            Bukti maksimal 4 MB, format JPEG, PNG, atau PDF. Maksimal 10
            unggahan per jam.
          </p>
        </Card>
      ) : null}

      {invoice.status === "awaiting_verification" ? (
        <Alert tone="info">
          Bukti sedang diverifikasi organizer. Entri tidak dapat diubah sampai
          verifikasi selesai.
        </Alert>
      ) : null}

      {invoice.status === "paid" ? (
        <Alert tone="success">Pembayaran sudah lunas.</Alert>
      ) : null}
    </PageContainer>
  );
}