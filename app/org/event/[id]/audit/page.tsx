import Link from "next/link";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { Button, EmptyState, PageContainer } from "@/components/ui";
import { ForbiddenError, requireOrganizerMember } from "@/lib/auth/guards";
import { listAuditLogs } from "@/lib/audit-query";
import { getDb } from "@/lib/db/client";
import { formatWaktuID } from "@/lib/format/date";
import { events } from "@/lib/db/schema";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const fieldClass =
  "min-h-11 rounded-[10px] border border-border bg-surface px-3 py-2 text-base text-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-10 sm:text-sm";

export default async function EventAuditPage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  try {
    await requireOrganizerMember(id, `/org/event/${id}/audit`);
  } catch (error) {
    if (error instanceof ForbiddenError) notFound();
    throw error;
  }
  const query = await searchParams;

  const db = getDb();
  const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);
  if (!event) {
    notFound();
  }

  const actor = first(query.actor) ?? "";
  const action = first(query.action) ?? "";
  const from = first(query.from) ?? "";
  const to = first(query.to) ?? "";

  const rows = await listAuditLogs({
    eventId: id,
    actor: actor || undefined,
    action: action || undefined,
    from: from || undefined,
    to: to || undefined,
  });

  return (
    <PageContainer size="xwide">
      <div className="space-y-2">
        <Link
          className="text-sm text-primary-text underline-offset-4 hover:underline"
          href={`/org/event/${id}`}
        >
          ← Kembali ke event
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Audit event
        </h1>
        <p className="text-muted">{event.name}</p>
      </div>

      <form
        className="flex flex-wrap items-end gap-2 rounded-2xl border border-border bg-surface p-4"
        method="get"
      >
        <label className="space-y-1 text-xs text-muted">
          <span className="block font-medium text-foreground">
            Aktor (username)
          </span>
          <input className={fieldClass} defaultValue={actor} name="actor" />
        </label>
        <label className="space-y-1 text-xs text-muted">
          <span className="block font-medium text-foreground">Aksi</span>
          <input className={fieldClass} defaultValue={action} name="action" />
        </label>
        <label className="space-y-1 text-xs text-muted">
          <span className="block font-medium text-foreground">Dari</span>
          <input
            className={fieldClass}
            defaultValue={from}
            name="from"
            type="date"
          />
        </label>
        <label className="space-y-1 text-xs text-muted">
          <span className="block font-medium text-foreground">Sampai</span>
          <input
            className={fieldClass}
            defaultValue={to}
            name="to"
            type="date"
          />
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
                <th className="px-4 py-3 font-medium">Target</th>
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
                    {row.targetType ?? "-"}
                    {row.targetId ? `:${row.targetId}` : ""}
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
