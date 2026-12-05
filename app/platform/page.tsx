import Link from "next/link";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { formatTanggalID } from "@/lib/format/date";
import { getPlatformSummary } from "@/lib/organizer-admin";

export default async function PlatformDashboardPage() {
  await requirePlatformAdmin("/platform");
  const summary = await getPlatformSummary();

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-6 py-12">
      <PageHeader
        description="Pantau penyelenggara dan aktivitas pendaftaran lintas event."
        eyebrow="Platform admin"
        title="Ringkasan platform"
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-sm text-muted">Menunggu</p>
          <p className="mt-2 text-3xl font-semibold">
            {summary.organizerCounts.pending}
          </p>
        </Card>
        <Card>
          <p className="text-sm text-muted">Disetujui</p>
          <p className="mt-2 text-3xl font-semibold">
            {summary.organizerCounts.approved}
          </p>
        </Card>
        <Card>
          <p className="text-sm text-muted">Ditangguhkan</p>
          <p className="mt-2 text-3xl font-semibold">
            {summary.organizerCounts.suspended}
          </p>
        </Card>
        <Card>
          <p className="text-sm text-muted">Event aktif</p>
          <p className="mt-2 text-3xl font-semibold">{summary.activeEvents}</p>
        </Card>
      </div>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">Pendaftaran terbaru</h2>
          <Link
            className="text-sm text-primary-text underline-offset-4 hover:underline"
            href="/platform/penyelenggara"
          >
            Kelola penyelenggara
          </Link>
        </div>

        {summary.recentRegistrations.length === 0 ? (
          <EmptyState>Belum ada pendaftaran.</EmptyState>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-2 text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Atlet</th>
                  <th className="px-4 py-3 font-medium">Event</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Dibuat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {summary.recentRegistrations.map((registration) => (
                  <tr key={registration.id}>
                    <td className="px-4 py-3">{registration.snapshotNama}</td>
                    <td className="px-4 py-3 text-muted">
                      {registration.eventName}
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {registration.status}
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {formatTanggalID(registration.createdAt)}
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
