import Link from "next/link";
import { count, eq } from "drizzle-orm";
import {
  Alert,
  Badge,
  type BadgeTone,
  buttonClasses,
  EmptyState,
  PageHeader,
} from "@/components/ui";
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

const STATUS_TONE: Record<string, BadgeTone> = {
  draft: "neutral",
  published: "success",
  registration_closed: "warning",
  finished: "info",
  archived: "neutral",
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
      <PageHeader
        actions={
          approved && !context.isSupport ? (
            <Link className={buttonClasses()} href="/org/event/baru">
              Buat event
            </Link>
          ) : null
        }
        description="Kelola event, kategori, dan publikasi."
        eyebrow="Organizer"
        title="Event"
      />

      {message ? <Alert tone="danger">{message}</Alert> : null}

      {!approved ? (
        <Alert tone="warning">
          Organizer belum disetujui; pembuatan event dinonaktifkan sampai
          platform admin menyetujui.
        </Alert>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState>Belum ada event.</EmptyState>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-2 text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Nama</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Pendaftar</th>
                <th className="px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((event) => (
                <tr key={event.id}>
                  <td className="px-4 py-3">
                    <Link
                      className="font-medium text-foreground underline-offset-4 hover:text-primary-text hover:underline"
                      href={`/org/event/${event.id}`}
                    >
                      {event.name}
                    </Link>
                    <p className="font-mono text-xs text-muted">
                      {event.slug}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={STATUS_TONE[event.status] ?? "neutral"}>
                      {STATUS_LABEL[event.status] ?? event.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-muted">
                    {countMap.get(event.id) ?? 0}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      className="text-xs text-muted underline-offset-4 hover:text-foreground hover:underline"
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
