import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { requireOrganizerMember } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { events, organizers, registrations } from "@/lib/db/schema";

const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  published: "Publikasi",
  registration_closed: "Pendaftaran ditutup",
  finished: "Selesai",
  archived: "Arsip",
};

const STATUS_STYLE: Record<string, string> = {
  draft: "border-slate-600 bg-slate-800 text-slate-200",
  published: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
  registration_closed: "border-amber-500/30 bg-amber-500/10 text-amber-200",
  finished: "border-sky-500/30 bg-sky-500/10 text-sky-200",
  archived: "border-slate-700 bg-slate-900 text-slate-400",
};

const MESSAGES: Record<string, string> = {
  pending: "Organizer Anda belum disetujui sehingga belum bisa membuat event.",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function EventListPage({ searchParams }: PageProps) {
  const context = await requireOrganizerMember(undefined, "/org/event");
  const query = await searchParams;
  const message = MESSAGES[first(query.error) ?? ""];

  const db = getDb();
  const [organizer] = await db
    .select({ status: organizers.status })
    .from(organizers)
    .where(eq(organizers.id, context.organizerId))
    .limit(1);

  const rows = await db
    .select()
    .from(events)
    .where(eq(events.organizer_id, context.organizerId));

  const counts = await db
    .select({
      eventId: registrations.event_id,
      total: count(),
    })
    .from(registrations)
    .innerJoin(events, eq(registrations.event_id, events.id))
    .where(eq(events.organizer_id, context.organizerId))
    .groupBy(registrations.event_id);

  const countMap = new Map(counts.map((row) => [row.eventId, row.total]));
  const approved = organizer?.status === "approved";

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-6 py-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <p className="text-sm font-medium uppercase tracking-[0.3em] text-amber-400">
            Organizer
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Event</h1>
          <p className="text-slate-400">
            Kelola event, kategori, dan publikasi.
          </p>
        </div>
        {approved && !context.isSupport ? (
          <Link
            className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
            href="/org/event/baru"
          >
            Buat event
          </Link>
        ) : null}
      </div>

      {message ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {message}
        </p>
      ) : null}

      {!approved ? (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          Organizer belum disetujui; pembuatan event dinonaktifkan sampai
          platform admin menyetujui.
        </p>
      ) : null}

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-800 px-4 py-6 text-sm text-slate-400">
          Belum ada event.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-900/80 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Nama</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Pendaftar</th>
                <th className="px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {rows.map((event) => (
                <tr key={event.id}>
                  <td className="px-4 py-3">
                    <Link
                      className="font-medium text-slate-100 underline-offset-4 hover:text-amber-300 hover:underline"
                      href={`/org/event/${event.id}`}
                    >
                      {event.name}
                    </Link>
                    <p className="font-mono text-xs text-slate-500">
                      {event.slug}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                        STATUS_STYLE[event.status] ?? STATUS_STYLE.draft
                      }`}
                    >
                      {STATUS_LABEL[event.status] ?? event.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    {countMap.get(event.id) ?? 0}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      className="text-xs text-slate-400 underline-offset-4 hover:text-slate-200 hover:underline"
                      href={`/org/event/${event.id}`}
                    >
                      Kelola
                    </Link>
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