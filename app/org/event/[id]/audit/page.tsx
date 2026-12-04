import Link from "next/link";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { ForbiddenError, requireOrganizerMember } from "@/lib/auth/guards";
import { listAuditLogs } from "@/lib/audit-query";
import { getDb } from "@/lib/db/client";
import { events } from "@/lib/db/schema";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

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

  const inputClass =
    "rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-400";

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-6 py-12">
      <div className="space-y-2">
        <Link
          className="text-sm text-amber-300 underline-offset-4 hover:underline"
          href={`/org/event/${id}`}
        >
          ← Kembali ke event
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">Audit event</h1>
        <p className="text-slate-400">{event.name}</p>
      </div>

      <form
        className="flex flex-wrap items-end gap-2 rounded-2xl border border-slate-800 bg-slate-900/40 p-4"
        method="get"
      >
        <label className="space-y-1 text-xs text-slate-300">
          <span className="block font-medium">Aktor (username)</span>
          <input className={inputClass} defaultValue={actor} name="actor" />
        </label>
        <label className="space-y-1 text-xs text-slate-300">
          <span className="block font-medium">Aksi</span>
          <input className={inputClass} defaultValue={action} name="action" />
        </label>
        <label className="space-y-1 text-xs text-slate-300">
          <span className="block font-medium">Dari</span>
          <input className={inputClass} defaultValue={from} name="from" type="date" />
        </label>
        <label className="space-y-1 text-xs text-slate-300">
          <span className="block font-medium">Sampai</span>
          <input className={inputClass} defaultValue={to} name="to" type="date" />
        </label>
        <button
          className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
          type="submit"
        >
          Terapkan
        </button>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-800 px-4 py-6 text-sm text-slate-400">
          Tidak ada audit yang cocok.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-900/80 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Waktu</th>
                <th className="px-4 py-3 font-medium">Aksi</th>
                <th className="px-4 py-3 font-medium">Aktor</th>
                <th className="px-4 py-3 font-medium">Target</th>
                <th className="px-4 py-3 font-medium">Meta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-2 text-xs text-slate-400">
                    {row.createdAt}
                  </td>
                  <td className="px-4 py-2 font-mono text-xs text-slate-200">
                    {row.action}
                  </td>
                  <td className="px-4 py-2 text-xs text-slate-300">
                    {row.actorUsername ?? row.actorUserId ?? "-"}
                  </td>
                  <td className="px-4 py-2 text-xs text-slate-400">
                    {row.targetType ?? "-"}
                    {row.targetId ? `:${row.targetId}` : ""}
                  </td>
                  <td className="max-w-xs truncate px-4 py-2 font-mono text-[11px] text-slate-500">
                    {row.metaJson ?? "-"}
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