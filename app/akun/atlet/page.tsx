import Link from "next/link";
import { eq } from "drizzle-orm";
import { deleteAthleteAction } from "@/actions/athletes";
import {
  Alert,
  buttonClasses,
  EmptyState,
  PageContainer,
  PageHeader,
  ResponsiveTable,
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
    <PageContainer size="wide">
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
        <ResponsiveTable
          ariaLabel="Profil atlet"
          columns={[
            { key: "nama", header: "Nama", hideOnMobile: true },
            { key: "nik", header: "NIK", mobileLabel: "NIK" },
            { key: "jenkel", header: "Jenkel", mobileLabel: "Jenkel" },
            { key: "aksi", header: "Aksi", hideOnMobile: true },
          ]}
          rows={rows.map((row) => {
            const actions = (
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  className="text-xs text-muted underline-offset-4 hover:text-foreground hover:underline"
                  href={`/akun/atlet/${row.id}`}
                >
                  Edit
                </Link>
                <form action={deleteAthleteAction}>
                  <input name="athlete_id" type="hidden" value={row.id} />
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
            );

            return {
              key: row.id,
              mobileTitle: (
                <>
                  {row.nama}
                  {row.sekolah ? (
                    <span className="block text-xs font-normal text-muted">
                      {row.sekolah}
                    </span>
                  ) : null}
                </>
              ),
              cells: {
                nama: (
                  <>
                    <Link
                      className="font-medium text-foreground underline-offset-4 hover:text-primary-text hover:underline"
                      href={`/akun/atlet/${row.id}`}
                    >
                      {row.nama}
                    </Link>
                    {row.sekolah ? (
                      <p className="text-xs text-muted">{row.sekolah}</p>
                    ) : null}
                  </>
                ),
                nik: (
                  <span className="break-all font-mono text-xs text-muted">
                    {row.nik.slice(0, 6)}••••{row.nik.slice(-4)}
                  </span>
                ),
                jenkel: <span className="text-muted">{row.jenkel}</span>,
                aksi: actions,
              },
              actions,
            };
          })}
        />
      )}
    </PageContainer>
  );
}