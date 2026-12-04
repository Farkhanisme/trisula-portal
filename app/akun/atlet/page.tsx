import Link from "next/link";
import { eq } from "drizzle-orm";
import { deleteAthleteAction } from "@/actions/athletes";
import { requireUser } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { athlete_profiles } from "@/lib/db/schema";

const MESSAGES: Record<string, { tone: "ok" | "error"; text: string }> = {
  created: { tone: "ok", text: "Profil atlet berhasil dibuat." },
  deleted: { tone: "ok", text: "Profil atlet berhasil dihapus." },
  dipakai: {
    tone: "error",
    text: "Profil atlet sudah dipakai pada pendaftaran sehingga tidak bisa dihapus.",
  },
  tidak_ditemukan: { tone: "error", text: "Profil atlet tidak ditemukan." },
  gagal: { tone: "error", text: "Aksi gagal. Coba lagi." },
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AthleteListPage({ searchParams }: PageProps) {
  const auth = await requireUser("/akun/atlet");
  const query = await searchParams;
  const messageKey = first(query.created)
    ? "created"
    : first(query.deleted)
      ? "deleted"
      : first(query.error);
  const message = messageKey ? MESSAGES[messageKey] : undefined;

  const db = getDb();
  const rows = await db
    .select()
    .from(athlete_profiles)
    .where(eq(athlete_profiles.user_id, auth.user.id));

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-6 py-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <p className="text-sm font-medium uppercase tracking-[0.3em] text-amber-400">
            Akun
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Profil atlet</h1>
          <p className="text-slate-400">
            Profil dapat dipakai pada banyak event. NIK wajib 16 digit.
          </p>
        </div>
        <Link
          className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
          href="/akun/atlet/baru"
        >
          Tambah atlet
        </Link>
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

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-800 px-4 py-6 text-sm text-slate-400">
          Belum ada profil atlet.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-900/80 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Nama</th>
                <th className="px-4 py-3 font-medium">NIK</th>
                <th className="px-4 py-3 font-medium">Jenkel</th>
                <th className="px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3">
                    <Link
                      className="font-medium text-slate-100 underline-offset-4 hover:text-amber-300 hover:underline"
                      href={`/akun/atlet/${row.id}`}
                    >
                      {row.nama}
                    </Link>
                    {row.sekolah ? (
                      <p className="text-xs text-slate-500">{row.sekolah}</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">
                    {row.nik.slice(0, 6)}••••{row.nik.slice(-4)}
                  </td>
                  <td className="px-4 py-3 text-slate-300">{row.jenkel}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        className="text-xs text-slate-400 underline-offset-4 hover:text-slate-200 hover:underline"
                        href={`/akun/atlet/${row.id}`}
                      >
                        Edit
                      </Link>
                      <form action={deleteAthleteAction}>
                        <input
                          name="athlete_id"
                          type="hidden"
                          value={row.id}
                        />
                        <button
                          className="rounded-full border border-red-500/40 px-3 py-1.5 text-xs font-semibold text-red-200 transition hover:bg-red-500/10"
                          type="submit"
                        >
                          Hapus
                        </button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}