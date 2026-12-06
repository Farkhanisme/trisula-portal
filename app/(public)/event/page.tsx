import Link from "next/link";
import type { Metadata } from "next";
import { Badge } from "@/components/ui";
import { formatTanggalID } from "@/lib/format/date";
import { listPublicEvents } from "@/lib/public-events";

export const revalidate = 120;

export const metadata: Metadata = {
  title: "Event | Trisula Navatara",
  description:
    "Daftar event tanding dan seni yang menerima pendaftaran melalui Trisula Navatara.",
};

export default async function PublicEventListPage() {
  const events = await listPublicEvents();

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-6 py-12">
      <div className="space-y-3">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-primary-text">
          Event publik
        </p>
        <h1 className="text-4xl font-semibold tracking-tight">
          Event Trisula Navatara
        </h1>
        <p className="max-w-2xl text-muted">
          Temukan kejuaraan yang sedang membuka pendaftaran. Pilih event untuk
          melihat kategori, kuota, dan informasi pelaksanaan.
        </p>
      </div>

      {events.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-8 text-sm text-muted">
          Belum ada event publik. Silakan kembali lagi nanti.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {events.map((event) => (
            <Link
              className="group flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5 transition hover:border-primary/60"
              href={`/event/${event.slug}`}
              key={event.id}
            >
              {event.posterFileId ? (
                <img
                  alt="Poster event"
                  className="aspect-[3/4] w-full rounded-xl border border-border object-cover"
                  src={`/api/files/${event.posterFileId}`}
                />
              ) : null}
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs uppercase tracking-wide text-primary-text">
                  {event.organizerName}
                </p>
                {event.status !== "published" ? (
                  <Badge className="px-2 py-0.5 text-[11px] text-muted">
                    {event.status === "registration_closed"
                      ? "Pendaftaran ditutup"
                      : "Selesai"}
                  </Badge>
                ) : null}
              </div>
              <h2 className="text-xl font-semibold text-foreground group-hover:text-primary-text">
                {event.name}
              </h2>
              <p className="text-sm text-muted">
                {formatTanggalID(event.eventDate)}
                {event.venue || event.city
                  ? ` · ${[event.venue, event.city].filter(Boolean).join(", ")}`
                  : ""}
              </p>
              {event.description ? (
                <p className="line-clamp-2 text-sm text-muted">
                  {event.description}
                </p>
              ) : null}
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
