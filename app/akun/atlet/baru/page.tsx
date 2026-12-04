import Link from "next/link";
import { createAthleteAction } from "@/actions/athletes";
import { requireUser } from "@/lib/auth/guards";

const MESSAGES: Record<string, string> = {
  validasi: "Periksa kembali data: nama, NIK 16 digit, jenkel, dan TTL wajib.",
  duplikat: "NIK sudah terdaftar pada akun ini.",
  gagal: "Gagal menyimpan profil. Coba lagi.",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function NewAthletePage({ searchParams }: PageProps) {
  await requireUser("/akun/atlet/baru");
  const query = await searchParams;
  const message = MESSAGES[first(query.error) ?? ""];

  const inputClass =
    "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-400";
  const labelClass = "space-y-1 text-xs text-slate-300";

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-6 py-12">
      <div className="space-y-2">
        <Link
          className="text-sm text-amber-300 underline-offset-4 hover:underline"
          href="/akun/atlet"
        >
          ← Kembali ke daftar atlet
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">Tambah atlet</h1>
      </div>

      {message ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {message}
        </p>
      ) : null}

      <form
        action={createAthleteAction}
        className="grid gap-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:grid-cols-2"
      >
        <label className={labelClass + " sm:col-span-2"}>
          <span className="block font-medium">Nama lengkap</span>
          <input className={inputClass} name="nama" required />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">NIK (16 digit)</span>
          <input
            className={inputClass}
            inputMode="numeric"
            maxLength={16}
            minLength={16}
            name="nik"
            pattern="\d{16}"
            required
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Jenis kelamin</span>
          <select className={inputClass} name="jenkel" required>
            <option value="Putra">Putra</option>
            <option value="Putri">Putri</option>
          </select>
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Tempat/tanggal lahir</span>
          <input
            className={inputClass}
            name="ttl"
            placeholder="Bandung, 01-01-2010"
            required
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Sekolah (opsional)</span>
          <input className={inputClass} name="sekolah" />
        </label>
        <div className="sm:col-span-2">
          <button
            className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
            type="submit"
          >
            Simpan atlet
          </button>
        </div>
      </form>
    </main>
  );
}