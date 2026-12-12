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
import { Alert, Badge, type BadgeTone, Button, PageContainer } from "@/components/ui";
import { ForbiddenError, requireOrganizerMember } from "@/lib/auth/guards";
import { formatWaktuID } from "@/lib/format/date";
import { ageOnEventDate } from "@/lib/registration/document-requirements";
import { isUnder18At } from "@/lib/registration/guardian-consent";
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

const SUBMISSION_TONE: Record<string, BadgeTone> = {
  draft: "neutral",
  submitted: "warning",
  verified: "success",
  rejected: "danger",
  completed: "info",
  cancelled: "neutral",
};

const INVOICE_STATUS: Record<string, string> = {
  unpaid: "Belum dibayar",
  awaiting_verification: "Menunggu verifikasi",
  paid: "Lunas",
  rejected: "Ditolak",
  cancelled: "Dibatalkan",
};

const INVOICE_TONE: Record<string, BadgeTone> = {
  unpaid: "warning",
  awaiting_verification: "warning",
  paid: "success",
  rejected: "danger",
  cancelled: "neutral",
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

const reasonInputClass =
  "min-h-11 w-full rounded-[10px] border border-danger/30 bg-surface px-2 py-1.5 text-base text-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-10 sm:w-56 sm:text-sm";
const cancelInputClass =
  "min-h-11 w-full rounded-[10px] border border-danger/30 bg-surface px-3 py-2 text-base text-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-10 sm:w-72 sm:text-sm";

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
  const eventDate = detail.event.event_date;
  const athleteById = new Map(
    detail.athletes.map((athlete) => [athlete.id, athlete]),
  );
  const registrationByAthlete = new Map(
    detail.registrations.map(({ registration }) => [
      registration.athlete_profile_id,
      registration,
    ]),
  );
  const kontingen =
    detail.submission.kontingen ??
    detail.registrations.find(
      ({ registration }) => registration.snapshot_kontingen,
    )?.registration.snapshot_kontingen ??
    null;
  const pelatih =
    detail.submission.pelatih ??
    detail.registrations.find(
      ({ registration }) => registration.snapshot_pelatih,
    )?.registration.snapshot_pelatih ??
    null;
  const noPelatih =
    detail.submission.no_pelatih ??
    detail.registrations.find(
      ({ registration }) => registration.snapshot_no_pelatih,
    )?.registration.snapshot_no_pelatih ??
    null;

  function birthDateFor(athleteId: string): string | null {
    const registration = registrationByAthlete.get(athleteId);
    if (registration?.snapshot_tanggal_lahir) {
      return registration.snapshot_tanggal_lahir;
    }
    return athleteById.get(athleteId)?.tanggal_lahir ?? null;
  }

  function registrationNeedsConsent(
    registration: { athlete_profile_id: string },
    entries: Array<{ members: Array<{ athlete_profile_id: string }> }>,
  ): boolean {
    const ids = new Set([registration.athlete_profile_id]);
    for (const entry of entries) {
      for (const member of entry.members) {
        ids.add(member.athlete_profile_id);
      }
    }

    return [...ids].some((id) => {
      const athlete = athleteById.get(id);
      if (!athlete) return false;
      return (
        isUnder18At(birthDateFor(id), eventDate) === true &&
        !athlete.consentFileId
      );
    });
  }

  return (
    <PageContainer size="wide">
      <div className="space-y-2">
        <Link
          className="text-sm text-primary-text underline-offset-4 hover:underline"
          href={`/org/event/${id}/verifikasi`}
        >
          ← Kembali ke antrean
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Detail pengajuan
        </h1>
        <p className="text-muted">{detail.event.name}</p>
        {detail.submission.team_name ? (
          <p className="text-sm text-muted">
            Nama tim:{" "}
            <span className="font-medium text-foreground">
              {detail.submission.team_name}
            </span>
          </p>
        ) : null}
      </div>

      {message ? (
        <Alert tone={message.tone === "ok" ? "success" : "danger"}>
          {message.text}
        </Alert>
      ) : null}

      {detail.event.last_export_version > 0 ? (
        <Alert tone="warning">
          Event ini sudah pernah diekspor. Pembatalan tidak menghapus atlet dari
          aplikasi skor; organizer harus menyesuaikan di aplikasi skor secara
          manual.
        </Alert>
      ) : null}

      <section className="grid gap-3 rounded-2xl border border-border bg-surface p-5 sm:grid-cols-2">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted">
            Pendaftar
          </p>
          <p className="mt-1 font-semibold text-foreground">
            {detail.registrant?.name ?? "Tidak tercatat"}
          </p>
          <p className="text-sm text-muted">
            {detail.registrant?.username
              ? `@${detail.registrant.username}`
              : "Username tidak tersedia"}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted">
            Kontak pendaftar
          </p>
          <p className="mt-1 font-semibold text-foreground">
            {detail.registrant?.phone ?? "Belum diisi"}
          </p>
          <p className="text-sm text-muted">
            Diajukan{" "}
            {formatWaktuID(
              detail.submission.submitted_at ??
                detail.submission.created_at,
            )}
          </p>
        </div>
      </section>

      <section className="grid gap-3 rounded-2xl border border-border bg-surface p-5 sm:grid-cols-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted">
            Kontingen
          </p>
          <p className="mt-1 font-semibold text-foreground">
            {kontingen ?? "Belum diisi"}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted">Pelatih</p>
          <p className="mt-1 font-semibold text-foreground">
            {pelatih ?? "Belum diisi"}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted">
            No. pelatih
          </p>
          <p className="mt-1 font-semibold text-foreground">
            {noPelatih ?? "Belum diisi"}
          </p>
        </div>
      </section>

      <section className="grid gap-3 rounded-2xl border border-border bg-surface p-5 sm:grid-cols-2">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted">
            Status pengajuan
          </p>
          <p className="mt-1">
            <Badge
              tone={
                SUBMISSION_TONE[detail.submission.status] ?? "neutral"
              }
            >
              {SUBMISSION_STATUS[detail.submission.status] ??
                detail.submission.status}
            </Badge>
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted">Invoice</p>
          {detail.invoice ? (
            <>
              <p className="mt-1 break-all text-lg font-semibold text-foreground">
                {detail.invoice.number} ·{" "}
                <Badge
                  tone={INVOICE_TONE[detail.invoice.status] ?? "neutral"}
                >
                  {INVOICE_STATUS[detail.invoice.status] ?? detail.invoice.status}
                </Badge>
              </p>
              <p className="text-sm text-muted">
                Rp {detail.invoice.amount.toLocaleString("id-ID")}
              </p>
            </>
          ) : (
            <p className="mt-1 text-lg font-semibold text-foreground">—</p>
          )}
        </div>
        {detail.invoice?.proof_file_id ? (
          <p className="text-sm text-muted">
            Bukti bayar:{" "}
            <a
              className="font-medium text-primary-text underline-offset-4 hover:underline"
              href={`/api/files/${detail.invoice.proof_file_id}`}
            >
              Lihat bukti bayar
            </a>
          </p>
        ) : (
          <p className="text-sm text-muted">Bukti bayar: Belum ada</p>
        )}
        {detail.submission.recommendation_file_id ? (
          <p className="text-sm text-muted">
            Surat rekomendasi PAC:{" "}
            <a
              className="font-medium text-primary-text underline-offset-4 hover:underline"
              href={`/api/files/${detail.submission.recommendation_file_id}`}
            >
              Lihat surat rekomendasi
            </a>
          </p>
        ) : (
          <p className="text-sm text-muted">
            Surat rekomendasi PAC: Belum ada
          </p>
        )}
      </section>

      {detail.invoice &&
      detail.invoice.method === "cash" &&
      (detail.invoice.status === "unpaid" ||
        detail.invoice.status === "rejected") &&
      !context.isSupport ? (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-5">
          <h2 className="text-lg font-semibold text-foreground">
            Pembayaran tunai
          </h2>
          <p className="text-sm text-muted">
            Tandai lunas bila uang sudah diterima panitia, atau tolak dengan
            alasan bila belum.
          </p>
          {detail.invoice.rejection_reason ? (
            <Alert tone="danger">
              Alasan ditolak: {detail.invoice.rejection_reason}
            </Alert>
          ) : null}
          <div className="flex flex-wrap items-end gap-2">
            <form action={markCashPaidAction}>
              <input name="invoice_id" type="hidden" value={detail.invoice.id} />
              <input
                name="redirect_to"
                type="hidden"
                value={`/org/event/${id}/verifikasi/${detail.submission.id}`}
              />
              <Button type="submit">Tandai lunas</Button>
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
                className={reasonInputClass}
                name="reason"
                placeholder="Alasan tolak tunai"
                required
              />
              <Button type="submit" variant="danger">
                Tolak tunai
              </Button>
            </form>
          </div>
        </section>
      ) : null}

      {detail.invoice?.proof_file_id ? (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-5">
          <ProofViewer
            fileId={detail.invoice.proof_file_id}
            mime={null}
          />
          {detail.invoice.rejection_reason ? (
            <Alert tone="danger">
              Alasan ditolak: {detail.invoice.rejection_reason}
            </Alert>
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
                <Button type="submit">Verifikasi pembayaran</Button>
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
                  className={reasonInputClass}
                  name="reason"
                  placeholder="Alasan tolak bukti"
                  required
                />
                <Button type="submit" variant="danger">
                  Tolak bukti
                </Button>
              </form>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">
          Data atlet &amp; surat persetujuan
        </h2>
        <p className="text-sm text-muted">
          Identitas yang diajukan dan kelengkapan surat persetujuan wali per
          atlet, termasuk atlet yang hanya menjadi anggota tim.
        </p>
        {detail.athletes.map((athlete) => {
          const registration = registrationByAthlete.get(athlete.id);
          const nama = registration?.snapshot_nama ?? athlete.nama;
          const nik = registration?.snapshot_nik ?? athlete.nik;
          const jenkel = registration?.snapshot_jenkel ?? athlete.jenkel;
          const noKk =
            registration?.snapshot_no_kk ?? athlete.no_kk ?? "belum ada";
          const alamat = registration?.snapshot_alamat ?? athlete.alamat;
          const tanggalLahir =
            registration?.snapshot_tanggal_lahir ??
            athlete.tanggal_lahir;
          const ttl = registration?.snapshot_ttl ?? athlete.ttl;
          const age = ageOnEventDate(tanggalLahir, eventDate);
          const minor = isUnder18At(tanggalLahir, eventDate);

          return (
            <div
              className="rounded-2xl border border-border bg-surface p-4"
              key={athlete.id}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-foreground">{nama}</p>
                  <p className="text-xs text-muted">
                    NIK {nik} · KK {noKk} · {jenkel}
                  </p>
                </div>
                <Badge tone={minor ? "warning" : "neutral"}>
                  {minor
                    ? "Di bawah 18 tahun"
                    : age != null
                      ? `${age} tahun`
                      : "Umur belum lengkap"}
                </Badge>
              </div>
              <p className="mt-2 text-sm text-muted">
                Alamat: {alamat ?? "Belum diisi"}
              </p>
              <p className="text-sm text-muted">
                Tempat/tanggal lahir: {ttl}
                {tanggalLahir ? ` · ${tanggalLahir}` : ""}
              </p>
              <p className="mt-2 text-sm">
                Surat persetujuan wali:{" "}
                {athlete.consentFileId ? (
                  <a
                    className="font-medium text-primary-text underline-offset-4 hover:underline"
                    href={`/api/files/${athlete.consentFileId}`}
                  >
                    Lihat surat
                  </a>
                ) : (
                  <span className="font-medium text-danger-foreground">
                    Belum ada
                  </span>
                )}
              </p>
              {minor === true && !athlete.consentFileId ? (
                <Alert tone="warning">
                  Atlet ini masih di bawah 18 tahun pada tanggal event dan belum
                  memiliki surat persetujuan wali.
                </Alert>
              ) : null}
            </div>
          );
        })}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">
          Atlet &amp; kategori
        </h2>
        {detail.registrations.map(({ registration, entries }) => (
          <div
            className="rounded-2xl border border-border bg-surface p-4"
            data-testid={`registration-${registration.id}`}
            key={registration.id}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-foreground">
                {registration.snapshot_nama}
              </p>
              <span className="text-xs text-muted">{registration.status}</span>
            </div>
            <p className="text-xs text-muted">
              NIK {registration.snapshot_nik} · {registration.snapshot_jenkel}
            </p>
            {registrationNeedsConsent(registration, entries) ? (
              <p className="mt-2 text-xs font-medium text-warning-foreground">
                Surat persetujuan wali untuk atlet minor belum lengkap.
                Verifikasi dinonaktifkan sampai dokumen diunggah.
              </p>
            ) : null}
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
                  <Button
                    disabled={registrationNeedsConsent(registration, entries)}
                    size="sm"
                    type="submit"
                  >
                    Verifikasi
                  </Button>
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
                    className={reasonInputClass}
                    name="reason"
                    placeholder="Alasan penolakan"
                    required
                  />
                  <Button size="sm" type="submit" variant="danger">
                    Tolak
                  </Button>
                </form>
              </div>
            ) : null}
            <ul className="mt-2 space-y-1 text-sm text-muted">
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
                <li className="text-danger-foreground">Belum ada kategori.</li>
              ) : null}
            </ul>
          </div>
        ))}
      </section>

      {canCancel ? (
        <section className="space-y-3 rounded-2xl border border-danger/20 bg-danger-soft p-5">
          <h2 className="text-lg font-semibold text-danger-foreground">
            Batalkan pengajuan
          </h2>
          <p className="text-sm text-danger-foreground">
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
              <label className="w-full space-y-1 text-xs text-danger-foreground sm:w-auto">
                <span className="block font-medium">Alasan pembatalan</span>
                <input
                  className={cancelInputClass}
                  name="reason"
                  required
                />
              </label>
              <Button type="submit" variant="danger">
                Batalkan pengajuan
              </Button>
            </form>
          )}
        </section>
      ) : null}
    </PageContainer>
  );
}
