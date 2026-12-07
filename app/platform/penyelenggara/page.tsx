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
  PageContainer,
  PageHeader,
  ResponsiveTable,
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
    <PageContainer size="xwide">
      <PageHeader
        description="Setujui, tangguhkan, atau aktifkan kembali organizer."
        eyebrow="Platform admin"
        title="Penyelenggara"
      />

      {rows.length === 0 ? (
        <EmptyState>Belum ada organizer.</EmptyState>
      ) : (
        <ResponsiveTable
          ariaLabel="Daftar penyelenggara"
          columns={[
            { key: "nama", header: "Nama", hideOnMobile: true },
            { key: "slug", header: "Slug", hideOnMobile: true },
            { key: "status", header: "Status", mobileLabel: "Status" },
            { key: "aksi", header: "Aksi", hideOnMobile: true },
          ]}
          rows={rows.map((row) => {
            const actions = (
              <>
                {row.status === "pending" ? (
                  <form action={approveOrganizerAction}>
                    <input name="organizer_id" type="hidden" value={row.id} />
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
                    <input name="organizer_id" type="hidden" value={row.id} />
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
              </>
            );

            return {
              key: row.id,
              mobileTitle: (
                <>
                  <Link
                    className="font-medium text-foreground underline-offset-4 hover:text-primary-text hover:underline"
                    href={`/platform/penyelenggara/${row.id}`}
                  >
                    {row.name}
                  </Link>
                  <span className="mt-1 block break-all font-mono text-xs font-normal text-muted">
                    {row.slug}
                  </span>
                </>
              ),
              cells: {
                nama: (
                  <Link
                    className="font-medium text-foreground underline-offset-4 hover:text-primary-text hover:underline"
                    href={`/platform/penyelenggara/${row.id}`}
                  >
                    {row.name}
                  </Link>
                ),
                slug: (
                  <span className="font-mono text-xs text-muted">
                    {row.slug}
                  </span>
                ),
                status: (
                  <Badge tone={STATUS_TONE[row.status] ?? "neutral"}>
                    {STATUS_LABEL[row.status] ?? row.status}
                  </Badge>
                ),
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
