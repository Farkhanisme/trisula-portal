import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { deleteAthleteAction, updateAthleteAction } from "@/actions/athletes";
import { requireUser } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { athlete_profiles } from "@/lib/db/schema";

const MESSAGES: Record<string, { tone: "ok" | "error"; text: string }> = {
  updated: { tone: "ok", text: "Profil atlet berhasil diperbarui." },
  validasi: { tone: "error", text: "Data atlet tidak valid." },
  duplikat: { tone: "error", text: "NIK sudah terdaftar pada akun ini." },
  dipakai: {
    tone: "error",
    text: "Profil sudah dipakai pada pendaftaran dan tidak bisa dihapus.",
  },
  gagal: { tone: "error", text: "Aksi gagal. Coba lagi." },
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AthleteDetailPage({
  params,
  searchParams,
}: PageProps) {
  const auth = await requireUser("/akun/atlet");
  const { id } = await params;
  const query = await searchParams;

  const db = getDb();
  const [athlete] = await db
    .select()
    .from(athlete_profiles)
    .where(
      and(
        eq(athlete_profiles.id, id),
        eq(athlete_profiles.user_id, auth.user.id),
      ),
    )
    .limit(1);

  if (!athlete) {
    notFound();
  }

  const messageKey = first(query.updated)
    ? "updated"
    : first(query.error);
  const message = messageKey ? MESSAGES[messageKey] : undefined;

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
        <h1 className="text-3xl font-semibold tracking-tight">
          {athlete.nama}
        </h1>
      </div>

      {message ? (
        <p
          className={`rounded-lg border px-3 py-2 text-sm ${
            message.tone === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
              : "border-red-500/30 bg-red-500/10 text-red-200"
          }`}
        >
          {message.text}
        </p>
      ) : null}

      <form
        action={updateAthleteAction}
        className="grid gap-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:grid-cols-2"
      >
        <input name="athlete_id" type="hidden" value={athlete.id} />
        <label className={labelClass + " sm:col-span-2"}>
          <span className="block font-medium">Nama lengkap</span>
          <input
            className={inputClass}
            defaultValue={athlete.nama}
            name="nama"
            required
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">NIK (16 digit)</span>
          <input
            className={inputClass}
            defaultValue={athlete.nik}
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
          <select
            className={inputClass}
            defaultValue={athlete.jenkel}
            name="jenkel"
            required
          >
            <option value="Putra">Putra</option>
            <option value="Putri">Putri</option>
          </select>
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Tempat/tanggal lahir</span>
          <input
            className={inputClass}
            defaultValue={athlete.ttl}
            name="ttl"
            required
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Sekolah (opsional)</span>
          <input
            className={inputClass}
            defaultValue={athlete.sekolah ?? ""}
            name="sekolah"
          />
        </label>
        <div className="sm:col-span-2">
          <button
            className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
            type="submit"
          >
            Simpan perubahan
          </button>
        </div>
      </form>

      <form
        action={deleteAthleteAction}
        className="flex items-center justify-between gap-3 rounded-2xl border border-red-500/20 bg-red-500/5 p-4"
      >
        <input name="athlete_id" type="hidden" value={athlete.id} />
        <p className="text-sm text-red-200">
          Hapus profil ini jika belum dipakai pada pendaftaran.
        </p>
        <button
          className="rounded-full border border-red-500/40 px-4 py-2 text-sm font-semibold text-red-200 transition hover:bg-red-500/10"
          type="submit"
        >
          Hapus atlet
        </button>
      </form>
    </main>
  );
}