import Link from "next/link";
import { registerOrganizerAction } from "@/actions/auth";

const ERRORS: Record<string, string> = {
  username: "Username 3–30 karakter: huruf kecil, angka, titik, garis bawah, atau strip.",
  "username-terpakai": "Username sudah dipakai. Pilih username lain.",
  password: "Password minimal 8 karakter.",
  nama: "Nama penanggung jawab wajib diisi.",
  organisasi: "Nama organisasi wajib diisi.",
  gagal: "Pendaftaran gagal. Coba lagi atau hubungi platform admin.",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function DaftarPenyelenggaraPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const error = first(params.error);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold">Daftar penyelenggara</h2>
        <p className="text-sm text-slate-400">
          Organizer baru berstatus menunggu persetujuan platform admin.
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

      <form action={registerOrganizerAction} className="space-y-4">
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-200">Nama organisasi</span>
          <input
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 outline-none focus:border-amber-400"
            name="organizer_name"
            required
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-200">Nama penanggung jawab</span>
          <input
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 outline-none focus:border-amber-400"
            name="display_name"
            autoComplete="name"
            required
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-200">Nomor HP (opsional)</span>
          <input
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 outline-none focus:border-amber-400"
            name="contact_phone"
            autoComplete="tel"
          />
        </label>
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
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
        <button
          className="w-full rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
          type="submit"
        >
          Daftar penyelenggara
        </button>
      </form>

      <p className="text-sm text-slate-400">
        Sudah punya akun?{" "}
        <Link className="text-amber-300 underline-offset-4 hover:underline" href="/masuk">
          Masuk
        </Link>
        .
      </p>
    </div>
  );
}
