import Link from "next/link";
import type { Metadata } from "next";
import { buttonClasses, PageContainer } from "@/components/ui";
import { formatTanggalID } from "@/lib/format/date";
import { listPublicEvents } from "@/lib/public-events";

export const revalidate = 120;

export const metadata: Metadata = {
  title: "Trisula Navatara — Portal Pendaftaran",
  description:
    "Pendaftaran atlet tanding dan seni untuk banyak penyelenggara, dengan ekspor paket berversi ke aplikasi skor.",
};

export default async function HomePage() {
  const events = await listPublicEvents(undefined, 3);

  return (
    <PageContainer
      className="flex min-h-screen flex-col justify-center gap-10 space-y-0 py-16 sm:py-16"
      size="wide"
    >
      <div className="space-y-6">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-primary-text">
          Trisula Navatara
        </p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-6xl">
          Portal Pendaftaran
        </h1>
        <p className="max-w-xl text-lg leading-relaxed text-muted">
          Pendaftaran atlet tanding dan seni untuk banyak penyelenggara, dengan
          ekspor paket berversi ke aplikasi skor.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            className={buttonClasses({ className: "px-5! py-3!" })}
            href="/event"
          >
            Lihat event
          </Link>
          <Link
            className={buttonClasses({
              variant: "secondary",
              className: "px-5! py-3!",
            })}
            href="/masuk"
          >
            Masuk
          </Link>
          <Link
            className="rounded-full px-5 py-3 text-sm font-semibold text-primary-text underline-offset-4 transition hover:underline"
            href="/cara-daftar"
          >
            Cara daftar
          </Link>
        </div>
      </div>

      {events.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-end justify-between">
            <h2 className="text-xl font-semibold">Event terdekat</h2>
            <Link
              className="text-sm text-primary-text underline-offset-4 hover:underline"
              href="/event"
            >
              Semua event
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {events.map((event) => (
              <Link
                className="rounded-2xl border border-border bg-surface p-4 transition hover:border-primary/60"
                href={`/event/${event.slug}`}
                key={event.id}
              >
                <p className="text-xs uppercase tracking-wide text-primary-text">
                  {event.organizerName}
                </p>
                <p className="mt-1 font-semibold text-foreground">
                  {event.name}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {formatTanggalID(event.eventDate)}
                </p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </PageContainer>
  );
}
