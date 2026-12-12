import Link from "next/link";
import { Suspense } from "react";
import { updateContactAction } from "@/actions/account";
import {
  Alert,
  Badge,
  Button,
  buttonClasses,
  EmptyState,
  Field,
  Input,
  PageContainer,
  PageHeader,
  StatTile,
} from "@/components/ui";
import type { BadgeTone } from "@/components/ui";
import { DashboardSkeleton } from "@/components/account/DashboardSkeleton";
import { requireUser } from "@/lib/auth/guards";
import { formatTanggalID } from "@/lib/format/date";
import { listUserSubmissions } from "@/lib/registration/queries";
import { summarizeSubmissions } from "@/lib/registration/summary";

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
  completed: "success",
  cancelled: "neutral",
};

const INVOICE_STATUS: Record<string, string> = {
  unpaid: "Belum dibayar",
  awaiting_verification: "Menunggu verifikasi",
  paid: "Lunas",
  rejected: "Ditolak",
  cancelled: "Dibatalkan",
};

const ACTIONS = [
  {
    href: "/akun/atlet",
    title: "Profil atlet",
    body: "Kelola identitas atlet yang dipakai saat mendaftar.",
    icon: <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M19 8v6M22 11h-6" />,
  },
  {
    href: "/akun/pendaftaran",
    title: "Pendaftaran saya",
    body: "Pantau status pengajuan, invoice, dan verifikasi panitia.",
    icon: <path d="M9 3h6l1 3h3v15H5V6h3zM9 12h6M9 16h4" />,
  },
  {
    href: "/akun/password",
    title: "Ganti password",
    body: "Perbarui kata sandi akun secara berkala.",
    icon: <path d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5zM12 15v2" />,
  },
];

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function DashboardContent({ userId }: { userId: string }) {
  const submissions = await listUserSubmissions(userId);
  const summary = summarizeSubmissions(submissions);
  const recent = submissions.slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatTile
          data-testid="stat-total"
          hint="Semua status"
          label="Total pendaftaran"
          tone="primary"
          value={summary.total}
        />
        <StatTile
          data-testid="stat-awaiting"
          hint="Sudah diajukan"
          label="Menunggu verifikasi"
          tone="warning"
          value={summary.awaiting}
        />
        <StatTile
          data-testid="stat-unpaid"
          hint="Perlu pembayaran"
          label="Tagihan belum lunas"
          tone="danger"
          value={summary.unpaid}
        />
      </div>

      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-lg font-semibold">Pendaftaran terbaru</h2>
          <Link
            className="text-sm text-primary-text underline-offset-4 hover:underline"
            href="/akun/pendaftaran"
          >
            Lihat semua
          </Link>
        </div>

        {recent.length === 0 ? (
          <EmptyState
            action={
              <Link className={buttonClasses()} href="/event">
                Lihat event
              </Link>
            }
          >
            Belum ada pendaftaran. Pilih event publik untuk mulai mendaftar.
          </EmptyState>
        ) : (
          <div className="space-y-2">
            {recent.map((row) => (
              <Link
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-sm transition hover:border-primary/50 hover:bg-surface-2/50"
                href={`/akun/pendaftaran/${row.id}`}
                key={row.id}
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">
                    {row.eventName}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {formatTanggalID(row.submittedAt ?? row.createdAt)}
                    {row.invoiceStatus
                      ? ` · ${INVOICE_STATUS[row.invoiceStatus] ?? row.invoiceStatus}`
                      : ""}
                  </p>
                </div>
                <Badge tone={SUBMISSION_TONE[row.status] ?? "neutral"}>
                  {SUBMISSION_STATUS[row.status] ?? row.status}
                </Badge>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default async function AkunPage({ searchParams }: PageProps) {
  const auth = await requireUser("/akun");
  const params = await searchParams;
  const changed = first(params.password) === "berhasil";
  const registered = first(params.daftar) === "1";
  const contactSaved = first(params.kontak) === "1";
  const contactError = first(params.error) === "kontak";

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        description={
          <>
            Anda masuk sebagai{" "}
            <span className="font-mono">{auth.user.username}</span>.
          </>
        }
        eyebrow="Akun"
        title={<>Halo, {auth.user.display_name}</>}
      />

      {changed ? (
        <Alert role="status" tone="success">
          Password berhasil diganti.
        </Alert>
      ) : null}

      {registered ? (
        <Alert tone="success">
          Pendaftaran berhasil diajukan. Silakan lanjutkan pembayaran.
        </Alert>
      ) : null}

      {contactSaved ? (
        <Alert role="status" tone="success">
          Kontak pendaftar berhasil disimpan.
        </Alert>
      ) : null}

      {contactError ? (
        <Alert role="alert" tone="danger">
          Nomor HP/WhatsApp tidak valid. Gunakan format 08xxxxxxxxxx atau
          +62xxxxxxxxxx.
        </Alert>
      ) : null}

      <section className="rounded-2xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Kontak pendaftar
            </h2>
            <p className="mt-1 max-w-xl text-sm text-muted">
              Nomor HP/WhatsApp official atau manajer tim yang bisa dihubungi
              organizer. Nomor ini juga disalin ke pengajuan saat mendaftar.
            </p>
          </div>
          <p className="text-sm font-medium text-foreground">
            {auth.user.contact_phone || "Belum diisi"}
          </p>
        </div>

        <form
          action={updateContactAction}
          className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
        >
          <Field htmlFor="contact_phone" label="Nomor HP/WhatsApp">
            <Input
              autoComplete="tel"
              defaultValue={auth.user.contact_phone ?? ""}
              id="contact_phone"
              inputMode="tel"
              name="contact_phone"
              placeholder="08xxxxxxxxxx"
              type="tel"
            />
          </Field>
          <Button type="submit" variant="secondary">
            Simpan kontak
          </Button>
        </form>
      </section>

      <div className="grid gap-3 sm:grid-cols-3" data-testid="quick-actions">
        {ACTIONS.map((action) => (
          <Link
            className="group rounded-2xl border border-border bg-surface p-4 transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md motion-reduce:transform-none"
            href={action.href}
            key={action.href}
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-soft text-primary-text">
              <svg
                aria-hidden="true"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.8"
                viewBox="0 0 24 24"
              >
                {action.icon}
              </svg>
            </span>
            <p className="mt-3 font-semibold text-foreground group-hover:text-primary-text">
              {action.title}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {action.body}
            </p>
          </Link>
        ))}
      </div>

      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent userId={auth.user.id} />
      </Suspense>
    </PageContainer>
  );
}
