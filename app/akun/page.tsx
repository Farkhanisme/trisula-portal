import Link from "next/link";
import { logoutAction } from "@/actions/auth";
import { requireUser } from "@/lib/auth/guards";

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

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 px-6 py-16">
      <div className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-amber-400">
          Akun
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Halo, {auth.user.display_name}
        </h1>
        <p className="text-slate-400">
          Anda masuk sebagai <span className="font-mono">{auth.user.username}</span>.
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

      <div className="flex flex-wrap gap-3">
        <Link
          className="rounded-full border border-slate-700 px-5 py-2.5 text-sm font-semibold transition hover:border-slate-500"
          href="/akun/password"
        >
          Ganti password
        </Link>
        <form action={logoutAction}>
          <button
            className="rounded-full bg-slate-800 px-5 py-2.5 text-sm font-semibold text-slate-100 transition hover:bg-slate-700"
            type="submit"
          >
            Keluar
          </button>
        </form>
      </div>
    </main>
  );
}
