import Link from "next/link";
import {
  approveOrganizerAction,
  reactivateOrganizerAction,
} from "@/actions/platform";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { listOrganizers } from "@/lib/organizer-admin";

const STATUS_LABEL: Record<string, string> = {
  pending: "Menunggu",
  approved: "Disetujui",
  suspended: "Ditangguhkan",
};

const STATUS_STYLE: Record<string, string> = {
  pending: "border-amber-500/30 bg-amber-500/10 text-amber-200",
  approved: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
  suspended: "border-red-500/30 bg-red-500/10 text-red-200",
};

export default async function OrganizerListPage() {
  await requirePlatformAdmin("/platform/penyelenggara");
  const rows = await listOrganizers();

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-6 py-12">
      <div className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-amber-400">
          Platform admin
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">Penyelenggara</h1>
        <p className="text-slate-400">
          Setujui, tangguhkan, atau aktifkan kembali organizer.
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-800 px-4 py-6 text-sm text-slate-400">
          Belum ada organizer.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-900/80 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Nama</th>
                <th className="px-4 py-3 font-medium">Slug</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3">
                    <Link
                      className="font-medium text-slate-100 underline-offset-4 hover:text-amber-300 hover:underline"
                      href={`/platform/penyelenggara/${row.id}`}
                    >
                      {row.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">
                    {row.slug}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                        STATUS_STYLE[row.status] ?? STATUS_STYLE.pending
                      }`}
                    >
                      {STATUS_LABEL[row.status] ?? row.status}
                    </span>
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
                          className="rounded-full bg-emerald-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-300"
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
                          className="rounded-full bg-emerald-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-300"
                          type="submit"
                        >
                          Aktifkan
                        </button>
                      </form>
                    ) : null}
                    {row.status === "approved" ? (
                      <Link
                        className="text-xs text-slate-400 underline-offset-4 hover:text-slate-200 hover:underline"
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
