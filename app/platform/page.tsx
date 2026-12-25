import Link from "next/link";
import {
  EmptyState,
  PageContainer,
  PageHeader,
  ResponsiveTable,
  StatTile,
} from "@/components/ui";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { formatTanggalID } from "@/lib/format/date";
import { getPlatformSummary } from "@/lib/organizer-admin";

export default async function PlatformDashboardPage() {
  await requirePlatformAdmin("/platform");
  const summary = await getPlatformSummary();

  return (
    <PageContainer className="space-y-8" size="xwide">
      <PageHeader
        description="Pantau penyelenggara dan aktivitas pendaftaran lintas event."
        eyebrow="Platform admin"
        title="Ringkasan platform"
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile
          label="Menunggu"
          tone="warning"
          value={summary.organizerCounts.pending}
        />
        <StatTile
          label="Disetujui"
          tone="success"
          value={summary.organizerCounts.approved}
        />
        <StatTile
          label="Ditangguhkan"
          tone="danger"
          value={summary.organizerCounts.suspended}
        />
        <StatTile
          label="Event aktif"
          tone="primary"
          value={summary.activeEvents}
        />
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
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
          <ResponsiveTable
            ariaLabel="Pendaftaran terbaru"
            columns={[
              { key: "atlet", header: "Atlet", hideOnMobile: true },
              { key: "event", header: "Event", mobileLabel: "Event" },
              { key: "status", header: "Status", mobileLabel: "Status" },
              { key: "dibuat", header: "Dibuat", mobileLabel: "Dibuat" },
            ]}
            rows={summary.recentRegistrations.map((registration) => ({
              key: registration.id,
              mobileTitle: registration.snapshotNama,
              cells: {
                atlet: registration.snapshotNama,
                event: (
                  <span className="text-muted">{registration.eventName}</span>
                ),
                status: (
                  <span className="text-muted">{registration.status}</span>
                ),
                dibuat: (
                  <span className="text-muted">
                    {formatTanggalID(registration.createdAt)}
                  </span>
                ),
              },
            }))}
          />
        )}
      </section>
    </PageContainer>
  );
}
