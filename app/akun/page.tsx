import Link from "next/link";
import { logoutAction } from "@/actions/auth";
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
      <div className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-amber-400">
          Akun
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Halo, {auth.user.display_name}
        </h1>
        <p className="text-slate-400">
          Anda masuk sebagai{" "}
          <span className="font-mono">{auth.user.username}</span>.
        </p>
      </div>

      {changed ? (
        <p
          className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200"
          role="status"
        >
          Password berhasil diganti.
        </p>
      ) : null}

      {registered ? (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
          Pendaftaran berhasil diajukan. Silakan lanjutkan pembayaran.
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Link
          className="rounded-full border border-slate-700 px-4 py-2 text-sm font-semibold transition hover:border-slate-500"
          href="/akun/atlet"
        >
          Profil atlet
        </Link>
        <Link
          className="rounded-full border border-slate-700 px-4 py-2 text-sm font-semibold transition hover:border-slate-500"
          href="/akun/pendaftaran"
        >
          Pendaftaran saya
        </Link>
        <Link
          className="rounded-full border border-slate-700 px-4 py-2 text-sm font-semibold transition hover:border-slate-500"
          href="/akun/password"
        >
          Ganti password
        </Link>
        <form action={logoutAction}>
          <button
            className="rounded-full bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:bg-slate-700"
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
            className="text-sm text-amber-300 underline-offset-4 hover:underline"
            href="/akun/pendaftaran"
          >
            Lihat semua
          </Link>
        </div>

        {submissions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-800 px-4 py-6 text-sm text-slate-400">
            Belum ada pendaftaran. Pilih event publik untuk mulai mendaftar.
          </p>
        ) : (
          <div className="space-y-2">
            {submissions.map((row) => (
              <Link
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/50 px-4 py-3 text-sm transition hover:border-amber-400/50"
                href={`/akun/pendaftaran/${row.id}`}
                key={row.id}
              >
                <span className="font-medium text-slate-100">
                  {row.eventName}
                </span>
                <span className="text-xs text-slate-400">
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