import Link from "next/link";
import { changePasswordAction, logoutAction } from "@/actions/auth";
import { PASSWORD_CHANGE_PATH, requireUser } from "@/lib/auth/guards";

const ERRORS: Record<string, string> = {
  password: "Password baru minimal 8 karakter.",
  konfirmasi: "Konfirmasi password tidak cocok.",
  lama: "Password lama salah.",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function GantiPasswordPage({ searchParams }: PageProps) {
  const auth = await requireUser(PASSWORD_CHANGE_PATH);
  const params = await searchParams;
  const error = first(params.error);
  const mustChange = auth.user.must_change_password === 1;

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 px-6 py-16">
      <div className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-amber-400">
          Akun
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">Ganti password</h1>
        {mustChange ? (
          <p
            className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-100"
            role="status"
          >
            Anda wajib mengganti password sebelum membuka halaman lain.
          </p>
        ) : null}
      </div>

      {error && ERRORS[error] ? (
        <p
          className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200"
          role="alert"
        >
          {ERRORS[error]}
        </p>
      ) : null}

      <form
        action={changePasswordAction}
        className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-6"
      >
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-200">Password lama</span>
          <input
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 outline-none focus:border-amber-400"
            name="old_password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-200">Password baru</span>
          <input
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 outline-none focus:border-amber-400"
            name="new_password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-200">Ulangi password baru</span>
          <input
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 outline-none focus:border-amber-400"
            name="confirm_password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
        <button
          className="w-full rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
          type="submit"
        >
          Simpan password baru
        </button>
      </form>

      <div className="flex items-center justify-between text-sm">
        <Link className="text-amber-300 underline-offset-4 hover:underline" href="/akun">
          Kembali ke akun
        </Link>
        <form action={logoutAction}>
          <button className="text-slate-400 hover:text-slate-200" type="submit">
            Keluar
          </button>
        </form>
      </div>
    </main>
  );
}
