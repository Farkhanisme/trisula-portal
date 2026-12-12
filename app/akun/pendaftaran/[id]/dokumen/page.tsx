import Link from "next/link";
import { notFound } from "next/navigation";
import { completeSubmissionDocumentsAction } from "@/actions/submission-documents";
import {
  Alert,
  Badge,
  Button,
  Field,
  Input,
  PageContainer,
  Textarea,
  buttonClasses,
} from "@/components/ui";
import { requireUser } from "@/lib/auth/guards";
import { formatTanggalID } from "@/lib/format/date";
import { ageOnEventDate } from "@/lib/registration/document-requirements";
import { loadSubmissionDocuments } from "@/lib/registration/submission-docs";

const MESSAGES: Record<string, { tone: "success" | "danger"; text: string }> = {
  updated: {
    tone: "success",
    text: "Data dan dokumen atlet berhasil disimpan.",
  },
  telepon: {
    tone: "danger",
    text: "Nomor HP/WhatsApp pendaftar tidak valid. Gunakan format 08xxxxxxxxxx atau +62xxxxxxxxxx.",
  },
  data: {
    tone: "danger",
    text: "Nomor KK harus 16 digit, alamat minimal 10 karakter, dan tanggal lahir harus valid.",
  },
  persetujuan: {
    tone: "danger",
    text: "Surat persetujuan wali wajib diunggah untuk setiap atlet di bawah 18 tahun pada tanggal event.",
  },
  gagal: {
    tone: "danger",
    text: "Data dan dokumen gagal disimpan. Coba lagi.",
  },
  batal: {
    tone: "danger",
    text: "Pengajuan yang dibatalkan tidak bisa dilengkapi.",
  },
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function SubmissionDocumentsPage({
  params,
  searchParams,
}: PageProps) {
  const auth = await requireUser();
  const { id } = await params;
  const query = await searchParams;

  const loaded = await loadSubmissionDocuments(id, auth.user.id);
  if (!loaded) {
    notFound();
  }

  const messageKey = first(query.updated)
    ? "updated"
    : first(query.error);
  const message = messageKey ? MESSAGES[messageKey] : undefined;
  const snapshotByAthlete = new Map(
    loaded.detail.registrations.map(({ registration }) => [
      registration.athlete_profile_id,
      registration,
    ]),
  );
  const eventDate = loaded.detail.event.event_date;

  return (
    <PageContainer className="space-y-6" size="wide">
      <div className="space-y-2">
        <Link
          className="text-sm text-primary-text underline-offset-4 hover:underline"
          href={`/akun/pendaftaran/${id}`}
        >
          ← Kembali ke pengajuan
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Data & dokumen atlet
        </h1>
        <p className="text-muted">{loaded.detail.event.name}</p>
        <p className="text-sm text-muted">
          Tanggal event: {formatTanggalID(eventDate, "Belum ditentukan")}
        </p>
        <p className="text-sm text-muted">
          Halaman ini hanya melengkapi data identitas dan surat persetujuan.
          Kategori, kuota, invoice, dan status verifikasi tidak berubah.
        </p>
      </div>

      {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}

      {loaded.detail.submission.status === "cancelled" ? (
        <Alert tone="danger">
          Pengajuan ini sudah dibatalkan. Data dan dokumen tidak bisa diubah.
        </Alert>
      ) : (
        <form action={completeSubmissionDocumentsAction} className="space-y-5">
          <input name="submission_id" type="hidden" value={id} />

          <section className="rounded-2xl border border-border bg-surface p-5">
            <h2 className="text-lg font-semibold text-foreground">
              Kontak pendaftar
            </h2>
            <p className="mt-1 text-sm text-muted">
              Nomor official/manajer yang bisa dihubungi organizer dan akan
              disalin ke pengajuan ini.
            </p>
            <Field
              className="mt-3 max-w-md"
              htmlFor="contact_phone"
              label="Nomor HP/WhatsApp pendaftar"
            >
              <Input
                autoComplete="tel"
                defaultValue={
                  auth.user.contact_phone ??
                  loaded.detail.submission.registrant_phone ??
                  ""
                }
                id="contact_phone"
                inputMode="tel"
                name="contact_phone"
                placeholder="08xxxxxxxxxx"
                required
                type="tel"
              />
            </Field>
          </section>

          {loaded.athletes.map((athlete) => {
            const registration = snapshotByAthlete.get(athlete.id);
            const noKk = athlete.no_kk ?? registration?.snapshot_no_kk ?? "";
            const alamat =
              athlete.alamat ?? registration?.snapshot_alamat ?? "";
            const tanggalLahir =
              athlete.tanggal_lahir ??
              registration?.snapshot_tanggal_lahir ??
              "";
            const age = ageOnEventDate(tanggalLahir, eventDate);

            return (
              <section
                className="space-y-4 rounded-2xl border border-border bg-surface p-5"
                key={athlete.id}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-foreground">
                      {athlete.nama}
                    </h2>
                    <p className="text-xs text-muted">
                      NIK {athlete.nik} · {athlete.jenkel}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={athlete.isMinor ? "warning" : "success"}>
                      {athlete.isMinor
                        ? "Di bawah 18 tahun"
                        : age != null
                          ? `${age} tahun`
                          : "Umur belum dicek"}
                    </Badge>
                    {athlete.consentFileId ? (
                      <a
                        className="text-xs font-medium text-primary-text underline-offset-4 hover:underline"
                        href={`/api/files/${athlete.consentFileId}`}
                        rel="noreferrer"
                        target="_blank"
                      >
                        Lihat surat persetujuan
                      </a>
                    ) : null}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field htmlFor={`no_kk_${athlete.id}`} label="Nomor KK (16 digit)">
                    <Input
                      defaultValue={noKk}
                      id={`no_kk_${athlete.id}`}
                      inputMode="numeric"
                      maxLength={16}
                      minLength={16}
                      name={`no_kk_${athlete.id}`}
                      pattern="\d{16}"
                      required
                    />
                  </Field>
                  <Field
                    htmlFor={`tanggal_lahir_${athlete.id}`}
                    label="Tanggal lahir"
                  >
                    <Input
                      defaultValue={tanggalLahir}
                      id={`tanggal_lahir_${athlete.id}`}
                      max={new Date().toISOString().slice(0, 10)}
                      name={`tanggal_lahir_${athlete.id}`}
                      required
                      type="date"
                    />
                  </Field>
                  <Field
                    className="sm:col-span-2"
                    htmlFor={`alamat_${athlete.id}`}
                    label="Alamat lengkap"
                  >
                    <Textarea
                      defaultValue={alamat}
                      id={`alamat_${athlete.id}`}
                      maxLength={500}
                      minLength={10}
                      name={`alamat_${athlete.id}`}
                      required
                      rows={3}
                    />
                  </Field>
                </div>

                <div className="rounded-xl border border-border bg-surface-2 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-foreground">
                      Surat persetujuan wali/orang tua
                    </p>
                    <span className="text-xs text-muted">
                      {athlete.isMinor
                        ? "Wajib untuk atlet di bawah 18 tahun"
                        : "Opsional, hanya jika diperlukan"}
                    </span>
                  </div>
                  <input
                    accept="application/pdf,image/jpeg,image/png"
                    className="mt-2 block w-full text-sm text-muted file:mr-3 file:rounded-[10px] file:border-0 file:bg-surface file:px-3 file:py-2 file:text-sm file:font-medium file:text-foreground"
                    name={`guardian_consent_${athlete.id}`}
                    type="file"
                  />
                  {athlete.consentFileId ? (
                    <p className="mt-2 text-xs text-success-foreground">
                      Surat sudah ada. Pilih file baru untuk mengganti.
                    </p>
                  ) : null}
                </div>
              </section>
            );
          })}

          <div className="flex flex-wrap gap-2">
            <Button type="submit">Simpan data & dokumen</Button>
            <Link
              className={buttonClasses({ variant: "secondary" })}
              href={`/akun/pendaftaran/${id}`}
            >
              Batal
            </Link>
          </div>
        </form>
      )}
    </PageContainer>
  );
}
