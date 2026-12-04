import Link from "next/link";
import { loginAction } from "@/actions/auth";

const ERRORS: Record<string, string> = {
  generik: "Username atau password salah.",
  kosong: "Username dan password wajib diisi.",
  batas: "Terlalu banyak percobaan. Coba lagi dalam 15 menit.",
  ditangguhkan: "Akun ditangguhkan. Hubungi panitia penyelenggara.",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function MasukPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const error = first(params.error);
  const registered = first(params.daftar);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold">Masuk</h2>
        <p className="text-sm text-slate-400">
          Gunakan akun pendaftar atau penyelenggara Anda.
        </p>
      </div>

      {error && ERRORS[error] ? (
        <p
          className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200"
          role="alert"
        >
          {ERRORS[error]}
        </p>
      ) : null}

      {registered ? (
        <p
          className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200"
          role="status"
        >
          {registered === "penyelenggara"
            ? "Akun penyelenggara dibuat. Anda bisa masuk setelah organizer disetujui platform admin."
            : "Akun berhasil dibuat. Silakan masuk."}
        </p>
      ) : null}

      <form action={loginAction} className="space-y-4">
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-200">Username</span>
          <input
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 outline-none focus:border-amber-400"
            name="username"
            autoComplete="username"
            required
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-200">Password</span>
          <input
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 outline-none focus:border-amber-400"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        <button
          className="w-full rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
          type="submit"
        >
          Masuk
        </button>
      </form>

      <p className="text-sm text-slate-400">
        Belum punya akun?{" "}
        <Link className="text-amber-300 underline-offset-4 hover:underline" href="/daftar">
          Daftar sebagai pendaftar
        </Link>{" "}
        atau{" "}
        <Link
          className="text-amber-300 underline-offset-4 hover:underline"
          href="/daftar-penyelenggara"
        >
          daftar penyelenggara
        </Link>
        .
      </p>
    </div>
  );
}
