import Link from "next/link";
import { eq } from "drizzle-orm";
import { deleteAthleteAction } from "@/actions/athletes";
import {
  Alert,
  buttonClasses,
  EmptyState,
  PageHeader,
} from "@/components/ui";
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
      <PageHeader
        actions={
          <Link className={buttonClasses()} href="/akun/atlet/baru">
            Tambah atlet
          </Link>
        }
        description="Profil dapat dipakai pada banyak event. NIK wajib 16 digit."
        eyebrow="Akun"
        title="Profil atlet"
      />

      {message ? (
        <Alert tone={message.tone === "ok" ? "success" : "danger"}>
          {message.text}
        </Alert>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState>Belum ada profil atlet.</EmptyState>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-2 text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Nama</th>
                <th className="px-4 py-3 font-medium">NIK</th>
                <th className="px-4 py-3 font-medium">Jenkel</th>
                <th className="px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3">
                    <Link
                      className="font-medium text-foreground underline-offset-4 hover:text-primary-text hover:underline"
                      href={`/akun/atlet/${row.id}`}
                    >
                      {row.nama}
                    </Link>
                    {row.sekolah ? (
                      <p className="text-xs text-muted">{row.sekolah}</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">
                    {row.nik.slice(0, 6)}••••{row.nik.slice(-4)}
                  </td>
                  <td className="px-4 py-3 text-muted">{row.jenkel}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        className="text-xs text-muted underline-offset-4 hover:text-foreground hover:underline"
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
                          className={buttonClasses({
                            variant: "danger",
                            size: "sm",
                            className: "rounded-full!",
                          })}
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