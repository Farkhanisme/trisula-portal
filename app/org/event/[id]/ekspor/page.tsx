import Link from "next/link";
import { and, count, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { Alert, buttonClasses } from "@/components/ui";
import { requireOrganizerMember } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import {
  events,
  invoices,
  registrations,
  submissions,
} from "@/lib/db/schema";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ExportPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const context = await requireOrganizerMember(id, `/org/event/${id}/ekspor`);
  const query = await searchParams;

  const db = getDb();
  const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);
  if (!event) {
    notFound();
  }

  const [eligible] = await db
    .select({ total: count() })
    .from(registrations)
    .innerJoin(
      invoices,
      eq(invoices.submission_id, registrations.submission_id),
    )
    .where(
      and(
        eq(registrations.event_id, id),
        eq(registrations.status, "verified"),
        eq(invoices.status, "paid"),
      ),
    );

  const [pending] = await db
    .select({ total: count() })
    .from(registrations)
    .where(
      and(
        eq(registrations.event_id, id),
        inArray(registrations.status, ["draft", "submitted"]),
      ),
    );

  const [unpaid] = await db
    .select({ total: count() })
    .from(invoices)
    .innerJoin(submissions, eq(invoices.submission_id, submissions.id))
    .where(
      and(
        eq(submissions.event_id, id),
        inArray(invoices.status, [
          "unpaid",
          "awaiting_verification",
          "rejected",
        ]),
      ),
    );

  const eligibleCount = Number(eligible?.total ?? 0);
  const pendingCount = Number(pending?.total ?? 0);
  const unpaidCount = Number(unpaid?.total ?? 0);

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-6 py-12">
      <div className="space-y-2">
        <Link
          className="text-sm text-primary-text underline-offset-4 hover:underline"
          href={`/org/event/${id}`}
        >
          ← Kembali ke event
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Ekspor paket
        </h1>
        <p className="text-muted">{event.name}</p>
      </div>

      {first(query.error) ? (
        <Alert tone="danger">
          Ekspor gagal. Pastikan ada registrasi terverifikasi dengan invoice
          lunas.
        </Alert>
      ) : null}

      <section className="space-y-3 rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-lg font-semibold text-foreground">Ringkasan</h2>
        <ul className="space-y-1 text-sm text-muted">
          <li>
            Registrasi terverifikasi + lunas:{" "}
            <span className="font-semibold text-success-foreground">{eligibleCount}</span>
          </li>
          <li>
            Registrasi belum final:{" "}
            <span className="font-semibold text-warning-foreground">{pendingCount}</span>
          </li>
          <li>
            Invoice belum lunas:{" "}
            <span className="font-semibold text-warning-foreground">{unpaidCount}</span>
          </li>
          <li>Versi ekspor terakhir: {event.last_export_version}</li>
        </ul>

        {pendingCount > 0 || unpaidCount > 0 ? (
          <Alert tone="warning">
            Masih ada pendaftaran yang belum final atau invoice belum lunas.
            Paket hanya memuat registrasi terverifikasi dengan invoice lunas.
          </Alert>
        ) : null}

        {eligibleCount === 0 || context.isSupport ? (
          <span
            className={buttonClasses({
              variant: "secondary",
              className: "pointer-events-none opacity-60",
            })}
          >
            Unduh paket ZIP
          </span>
        ) : (
          <a
            className={buttonClasses()}
            href={`/api/events/${id}/export`}
          >
            Unduh paket ZIP
          </a>
        )}
        {context.isSupport ? (
          <p className="text-xs text-muted">
            Sesi dukungan baca-saja tidak dapat membuat ekspor.
          </p>
        ) : null}
        {eligibleCount === 0 || context.isSupport ? (
          <p className="text-sm text-danger-foreground">
            Belum ada registrasi terverifikasi dengan invoice lunas. Ekspor
            ditolak sampai minimal satu atlet memenuhi syarat.
          </p>
        ) : null}
      </section>
    </main>
  );
}
