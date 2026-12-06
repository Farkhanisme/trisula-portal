import {
  Button,
  EmptyState,
  Input,
  PageContainer,
  PageHeader,
} from "@/components/ui";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { listAuditLogs } from "@/lib/audit-query";
import { formatWaktuID } from "@/lib/format/date";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function PlatformAuditPage({ searchParams }: PageProps) {
  await requirePlatformAdmin("/platform/audit");
  const query = await searchParams;

  const actor = first(query.actor) ?? "";
  const action = first(query.action) ?? "";
  const from = first(query.from) ?? "";
  const to = first(query.to) ?? "";

  const rows = await listAuditLogs({
    actor: actor || undefined,
    action: action || undefined,
    from: from || undefined,
    to: to || undefined,
    limit: 500,
  });

  return (
    <PageContainer size="xwide">
      <PageHeader
        description="Riwayat aksi lintas organizer dan event. NIK ditampilkan tersamar."
        eyebrow="Platform admin"
        title="Audit platform"
      />

      <form
        className="flex flex-wrap items-end gap-2 rounded-2xl border border-border bg-surface p-4"
        method="get"
      >
        <label className="space-y-1 text-xs text-muted">
          <span className="block font-medium text-foreground">
            Aktor (username)
          </span>
          <Input defaultValue={actor} name="actor" />
        </label>
        <label className="space-y-1 text-xs text-muted">
          <span className="block font-medium text-foreground">Aksi</span>
          <Input defaultValue={action} name="action" />
        </label>
        <label className="space-y-1 text-xs text-muted">
          <span className="block font-medium text-foreground">Dari</span>
          <Input defaultValue={from} name="from" type="date" />
        </label>
        <label className="space-y-1 text-xs text-muted">
          <span className="block font-medium text-foreground">Sampai</span>
          <Input defaultValue={to} name="to" type="date" />
        </label>
        <Button type="submit">Terapkan</Button>
      </form>

      {rows.length === 0 ? (
        <EmptyState>Tidak ada audit yang cocok.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-surface-2 text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Waktu</th>
                <th className="px-4 py-3 font-medium">Aksi</th>
                <th className="px-4 py-3 font-medium">Aktor</th>
                <th className="px-4 py-3 font-medium">Event</th>
                <th className="px-4 py-3 font-medium">Meta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-2 text-xs text-muted">
                    {formatWaktuID(row.createdAt)}
                  </td>
                  <td className="px-4 py-2 font-mono text-xs text-foreground">
                    {row.action}
                  </td>
                  <td className="px-4 py-2 text-xs text-muted">
                    {row.actorUsername ?? row.actorUserId ?? "-"}
                  </td>
                  <td className="px-4 py-2 text-xs text-muted">
                    {row.eventId ?? "-"}
                  </td>
                  <td className="max-w-xs truncate px-4 py-2 font-mono text-[11px] text-muted">
                    {row.metaJson ?? "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PageContainer>
  );
}
