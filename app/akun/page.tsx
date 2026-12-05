import Link from "next/link";
import { logoutAction } from "@/actions/auth";
import {
  Alert,
  buttonClasses,
  EmptyState,
  PageHeader,
} from "@/components/ui";
import { requireUser } from "@/lib/auth/guards";
import { listUserSubmissions } from "@/lib/registration/queries";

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

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AkunPage({ searchParams }: PageProps) {
  const auth = await requireUser("/akun");
  const params = await searchParams;
  const changed = first(params.password) === "berhasil";
  const registered = first(params.daftar) === "1";

  const submissions = await listUserSubmissions(auth.user.id, undefined, 5);

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-6 py-12">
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

      <div className="flex flex-wrap gap-2">
        <Link
          className={buttonClasses({ variant: "secondary" })}
          href="/akun/atlet"
        >
          Profil atlet
        </Link>
        <Link
          className={buttonClasses({ variant: "secondary" })}
          href="/akun/pendaftaran"
        >
          Pendaftaran saya
        </Link>
        <Link
          className={buttonClasses({ variant: "secondary" })}
          href="/akun/password"
        >
          Ganti password
        </Link>
        <form action={logoutAction}>
          <button
            className={buttonClasses({ variant: "secondary" })}
            type="submit"
          >
            Keluar
          </button>
        </form>
      </div>

      <section className="space-y-3">
        <div className="flex items-end justify-between">
          <h2 className="text-lg font-semibold">Pendaftaran terbaru</h2>
          <Link
            className="text-sm text-primary-text underline-offset-4 hover:underline"
            href="/akun/pendaftaran"
          >
            Lihat semua
          </Link>
        </div>

        {submissions.length === 0 ? (
          <EmptyState>
            Belum ada pendaftaran. Pilih event publik untuk mulai mendaftar.
          </EmptyState>
        ) : (
          <div className="space-y-2">
            {submissions.map((row) => (
              <Link
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm transition hover:border-primary/50"
                href={`/akun/pendaftaran/${row.id}`}
                key={row.id}
              >
                <span className="font-medium text-foreground">
                  {row.eventName}
                </span>
                <span className="text-xs text-muted">
                  {SUBMISSION_STATUS[row.status] ?? row.status}
                  {row.invoiceStatus
                    ? ` · ${INVOICE_STATUS[row.invoiceStatus] ?? row.invoiceStatus}`
                    : ""}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}