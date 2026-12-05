import Link from "next/link";
import {
  approveOrganizerAction,
  reactivateOrganizerAction,
} from "@/actions/platform";
import {
  Badge,
  type BadgeTone,
  buttonClasses,
  EmptyState,
  PageHeader,
} from "@/components/ui";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { listOrganizers } from "@/lib/organizer-admin";

const STATUS_LABEL: Record<string, string> = {
  pending: "Menunggu",
  approved: "Disetujui",
  suspended: "Ditangguhkan",
};

const STATUS_TONE: Record<string, BadgeTone> = {
  pending: "warning",
  approved: "success",
  suspended: "danger",
};

export default async function OrganizerListPage() {
  await requirePlatformAdmin("/platform/penyelenggara");
  const rows = await listOrganizers();

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-6 py-12">
      <PageHeader
        description="Setujui, tangguhkan, atau aktifkan kembali organizer."
        eyebrow="Platform admin"
        title="Penyelenggara"
      />

      {rows.length === 0 ? (
        <EmptyState>Belum ada organizer.</EmptyState>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-2 text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Nama</th>
                <th className="px-4 py-3 font-medium">Slug</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3">
                    <Link
                      className="font-medium text-foreground underline-offset-4 hover:text-primary-text hover:underline"
                      href={`/platform/penyelenggara/${row.id}`}
                    >
                      {row.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">
                    {row.slug}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={STATUS_TONE[row.status] ?? "neutral"}>
                      {STATUS_LABEL[row.status] ?? row.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    {row.status === "pending" ? (
                      <form action={approveOrganizerAction}>
                        <input
                          name="organizer_id"
                          type="hidden"
                          value={row.id}
                        />
                        <button
                          className={buttonClasses({ size: "sm" })}
                          type="submit"
                        >
                          Setujui
                        </button>
                      </form>
                    ) : null}
                    {row.status === "suspended" ? (
                      <form action={reactivateOrganizerAction}>
                        <input
                          name="organizer_id"
                          type="hidden"
                          value={row.id}
                        />
                        <button
                          className={buttonClasses({ size: "sm" })}
                          type="submit"
                        >
                          Aktifkan
                        </button>
                      </form>
                    ) : null}
                    {row.status === "approved" ? (
                      <Link
                        className="text-xs text-muted underline-offset-4 hover:text-foreground hover:underline"
                        href={`/platform/penyelenggara/${row.id}`}
                      >
                        Kelola
                      </Link>
                    ) : null}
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
