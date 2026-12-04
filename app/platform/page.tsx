import Link from "next/link";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { getPlatformSummary } from "@/lib/organizer-admin";

export default async function PlatformDashboardPage() {
  await requirePlatformAdmin("/platform");
  const summary = await getPlatformSummary();

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-6 py-12">
      <div className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-amber-400">
          Platform admin
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Ringkasan platform
        </h1>
        <p className="text-slate-400">
          Pantau penyelenggara dan aktivitas pendaftaran lintas event.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-sm text-slate-400">Menunggu</p>
          <p className="mt-2 text-3xl font-semibold">
            {summary.organizerCounts.pending}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-sm text-slate-400">Disetujui</p>
          <p className="mt-2 text-3xl font-semibold">
            {summary.organizerCounts.approved}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-sm text-slate-400">Ditangguhkan</p>
          <p className="mt-2 text-3xl font-semibold">
            {summary.organizerCounts.suspended}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-sm text-slate-400">Event aktif</p>
          <p className="mt-2 text-3xl font-semibold">{summary.activeEvents}</p>
        </div>
      </div>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">Pendaftaran terbaru</h2>
          <Link
            className="text-sm text-amber-300 underline-offset-4 hover:underline"
            href="/platform/penyelenggara"
          >
            Kelola penyelenggara
          </Link>
        </div>

        {summary.recentRegistrations.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-800 px-4 py-6 text-sm text-slate-400">
            Belum ada pendaftaran.
          </p>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-800">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-900/80 text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Atlet</th>
                  <th className="px-4 py-3 font-medium">Event</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Dibuat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {summary.recentRegistrations.map((registration) => (
                  <tr key={registration.id}>
                    <td className="px-4 py-3">{registration.snapshotNama}</td>
                    <td className="px-4 py-3 text-slate-300">
                      {registration.eventName}
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {registration.status}
                    </td>
                    <td className="px-4 py-3 text-slate-400">
                      {registration.createdAt.slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
