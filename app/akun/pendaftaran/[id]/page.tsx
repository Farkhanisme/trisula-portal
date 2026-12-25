import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelSubmissionAction } from "@/actions/registrations";
import {
  Alert,
  Card,
  Field,
  Input,
  PageContainer,
  PageHeader,
  buttonClasses,
} from "@/components/ui";
import { requireUser } from "@/lib/auth/guards";
import { getUserSubmissionDetail } from "@/lib/registration/queries";
import { resolveStoredSharedFields } from "@/lib/registration/shared-fields";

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
      detail.invoice.status === "unpaid" ||
      detail.invoice.status === "rejected");
  const { fields: sharedFields } = resolveStoredSharedFields(
    {
      kontingen: detail.submission.kontingen,
      pelatih: detail.submission.pelatih,
      noPelatih: detail.submission.no_pelatih,
    },
    detail.registrations.map(({ registration }) => ({
      kontingen: registration.snapshot_kontingen,
      pelatih: registration.snapshot_pelatih,
      noPelatih: registration.snapshot_no_pelatih,
    })),
  );
  const { kontingen, pelatih, noPelatih } = sharedFields;

  return (
    <PageContainer size="wide">
      <PageHeader
        actions={
          <>
            {detail.submission.recommendation_file_id ? (
              <a
                className="block w-fit text-sm text-primary-text underline-offset-4 hover:underline"
                href={`/api/files/${detail.submission.recommendation_file_id}`}
              >
                Lihat surat rekomendasi
              </a>
            ) : null}
            {editable ? (
              <Link
                className={buttonClasses({
                  variant: "secondary",
                  className: "rounded-full!",
                })}
                href={`/akun/pendaftaran/${id}/edit`}
              >
                Edit entri
              </Link>
            ) : null}
            {detail.submission.status !== "cancelled" ? (
              <Link
                className={buttonClasses({
                  variant: "secondary",
                  className: "rounded-full!",
                })}
                href={`/akun/pendaftaran/${id}/dokumen`}
              >
                Data &amp; dokumen atlet
              </Link>
            ) : null}
          </>
        }
        back={
          <Link
            className="text-sm text-primary-text underline-offset-4 hover:underline"
            href="/akun/pendaftaran"
          >
            ← Kembali ke pendaftaran saya
          </Link>
        }
        description={
          <>
            <span className="block">
              Status pengajuan:{" "}
              {SUBMISSION_STATUS[detail.submission.status] ??
                detail.submission.status}
              {invoiceStatus
                ? ` · Invoice: ${INVOICE_STATUS[invoiceStatus] ?? invoiceStatus}`
                : ""}
            </span>
            {detail.submission.team_name ? (
              <span className="block text-sm text-muted">
                Nama tim:{" "}
                <span className="font-medium text-foreground">
                  {detail.submission.team_name}
                </span>
              </span>
            ) : null}
            {kontingen || pelatih || noPelatih ? (
              <span className="block text-sm text-muted">
                Kontingen:{" "}
                <span className="font-medium text-foreground">
                  {kontingen ?? "-"}
                </span>{" "}
                · Pelatih:{" "}
                <span className="font-medium text-foreground">
                  {pelatih ?? "-"}
                </span>
                {noPelatih ? (
                  <>
                    {" "}
                    · No. pelatih:{" "}
                    <span className="font-medium text-foreground">
                      {noPelatih}
                    </span>
                  </>
                ) : null}
              </span>
            ) : null}
          </>
        }
        title={detail.event.name}
      />

      {message ? (
        <Alert tone={message.tone === "ok" ? "success" : "danger"}>
          {message.text}
        </Alert>
      ) : null}

      {detail.invoice ? (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="break-all text-sm text-muted">
              Invoice {detail.invoice.number}
            </p>
            <p className="text-2xl font-semibold">
              Rp {detail.invoice.amount.toLocaleString("id-ID")}
            </p>
          </div>
          <Link
            className={buttonClasses()}
            href={`/akun/tagihan/${detail.invoice.id}`}
          >
            Lihat tagihan
          </Link>
        </Card>
      ) : null}

      {locked ? (
        <Alert tone="neutral">
          Entri terkunci karena bukti sudah diunggah atau pembayaran sudah
          diproses. Hubungi panitia untuk perubahan.
        </Alert>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Atlet &amp; kategori</h2>
        {detail.registrations.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border bg-surface px-4 py-6 text-sm text-muted">
            Belum ada atlet pada pengajuan ini.
          </p>
        ) : (
          <div className="space-y-3">
            {detail.registrations.map(({ registration, entries }) => (
              <Card className="p-4!" key={registration.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-foreground">
                    {registration.snapshot_nama}
                  </p>
                  <span className="text-xs text-muted">
                    {registration.status}
                  </span>
                </div>
                <p className="text-xs text-muted">
                  NIK {registration.snapshot_nik.slice(0, 6)}••••
                  {registration.snapshot_nik.slice(-4)}
                </p>
                <ul className="mt-2 space-y-1 text-sm text-muted">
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
                    <li className="text-danger-foreground">
                      Belum ada kategori dipilih.
                    </li>
                  ) : null}
                </ul>
              </Card>
            ))}
          </div>
        )}
      </section>

      {canCancel ? (
        <section className="space-y-3 rounded-2xl border border-danger/20 bg-danger-soft p-5">
          <h2 className="text-lg font-semibold text-danger-foreground">
            Batalkan pengajuan
          </h2>
          <p className="text-sm text-danger-foreground">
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
            <Field htmlFor="reason" label="Alasan pembatalan">
              <Input
                className="w-full sm:w-72"
                id="reason"
                name="reason"
                required
              />
            </Field>
            <button
              className={buttonClasses({
                variant: "danger",
                className: "rounded-full!",
              })}
              type="submit"
            >
              Batalkan pengajuan
            </button>
          </form>
        </section>
      ) : invoiceStatus === "paid" || invoiceStatus === "awaiting_verification" ? (
        <Alert tone="warning">
          Invoice sudah diproses. Hubungi panitia untuk membatalkan pengajuan.
        </Alert>
      ) : null}
    </PageContainer>
  );
}