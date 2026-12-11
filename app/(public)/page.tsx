import Link from "next/link";
import type { Metadata } from "next";
import {
  Badge,
  buttonClasses,
  EmptyState,
  GlassPanel,
  PageContainer,
  ShowcaseCard,
} from "@/components/ui";
import { formatTanggalID } from "@/lib/format/date";
import { eventStatusLabel, eventStatusTone } from "@/lib/format/event-status";
import { listPublicEvents } from "@/lib/public-events";
import { summarizeEvents } from "@/lib/public-events-summary";

export const revalidate = 120;

export const metadata: Metadata = {
  title: "Trisula Navatara — Portal Pendaftaran",
  description:
    "Pendaftaran atlet tanding dan seni untuk banyak penyelenggara, dengan ekspor paket berversi ke aplikasi skor.",
};

const STEPS = [
  {
    title: "Buat akun",
    body: "Daftar sekali, lalu gunakan akun yang sama untuk semua event.",
    icon: (
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M19 8v6M22 11h-6" />
    ),
  },
  {
    title: "Lengkapi profil atlet",
    body: "Isi identitas atlet sekali; profil dapat dipakai di banyak event.",
    icon: (
      <path d="M4 5h16v14H4zM8 9h8M8 13h5" />
    ),
  },
  {
    title: "Pilih event & kategori",
    body: "Cek kuota, ajukan pendaftaran, lalu unggah bukti pembayaran.",
    icon: (
      <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" />
    ),
  },
];

const TRUST = [
  {
    title: "Multi-penyelenggara",
    body: "Setiap penyelenggara mengelola event dan verifikasinya sendiri.",
  },
  {
    title: "Verifikasi panitia",
    body: "Pendaftaran dan bukti bayar diperiksa sebelum dinyatakan sah.",
  },
  {
    title: "Ekspor paket berversi",
    body: "Data tanding dan seni disiapkan untuk aplikasi skor.",
  },
];

export default async function HomePage() {
  const events = await listPublicEvents();
  const summary = summarizeEvents(events);

  const spotlight =
    events.find((event) => event.status === "published" && event.posterFileId) ??
    events.find((event) => event.status === "published") ??
    events[0] ??
    null;

  const upcoming = events
    .filter((event) => event.id !== spotlight?.id)
    .slice(0, 3);

  const nearest = events
    .filter((event) => event.status === "published" && event.eventDate)
    .slice(0, 2);

  const stats = [
    { label: "Event publik", value: summary.total },
    { label: "Pendaftaran dibuka", value: summary.open },
    { label: "Penyelenggara", value: summary.organizers },
  ];

  return (
    <>
      <section className="hero-mesh relative overflow-hidden border-b border-border/60">
        <PageContainer
          className="space-y-0 py-12 sm:py-16 lg:py-20"
          size="wide"
        >
          <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
            <div className="space-y-6">
              <p className="text-sm font-medium uppercase tracking-[0.3em] text-primary-text">
                Trisula Navatara
              </p>
              <h1 className="text-[clamp(2.5rem,6vw,4.25rem)] font-semibold leading-[1.05] tracking-tight">
                Portal Pendaftaran
              </h1>
              <p className="max-w-xl text-lg leading-relaxed text-muted">
                Pendaftaran atlet tanding dan seni untuk banyak penyelenggara,
                dengan ekspor paket berversi ke aplikasi skor.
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
                    className: "px-5! py-3!",
                    variant: "secondary",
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

            <GlassPanel data-testid="home-status-panel" padding="lg">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.25em] text-primary-text">
                    Status pendaftaran
                  </p>
                  <p className="mt-1 font-display text-xl font-semibold text-foreground">
                    Agenda terdekat
                  </p>
                </div>
                <Badge tone={summary.open > 0 ? "success" : "neutral"}>
                  {summary.open} dibuka
                </Badge>
              </div>

              <dl className="mt-5 grid grid-cols-3 gap-3">
                {stats.map((stat) => (
                  <div key={stat.label}>
                    <dt className="text-xs leading-snug text-muted">
                      {stat.label}
                    </dt>
                    <dd className="mt-1 font-display text-2xl font-semibold tabular-nums text-foreground">
                      {stat.value}
                    </dd>
                  </div>
                ))}
              </dl>

              <div className="mt-5 space-y-2 border-t border-border/60 pt-4">
                <p className="text-xs font-medium uppercase tracking-wide text-muted">
                  Berikutnya
                </p>
                <p className="text-sm font-semibold text-foreground">
                  {summary.nextOpen
                    ? formatTanggalID(summary.nextOpen.eventDate)
                    : "Belum ada jadwal mendatang"}
                </p>
                {nearest.length > 0 ? (
                  <ul className="space-y-1.5">
                    {nearest.map((event) => (
                      <li
                        className="flex items-center justify-between gap-3 text-xs"
                        key={event.id}
                      >
                        <span className="min-w-0 truncate text-muted">
                          {event.name}
                        </span>
                        <span className="flex-none text-muted">
                          {formatTanggalID(event.eventDate, "-")}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>

              <Link
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary-text underline-offset-4 hover:underline"
                href="/event"
              >
                Semua event
                <svg
                  aria-hidden="true"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.8"
                  viewBox="0 0 24 24"
                >
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </Link>
            </GlassPanel>
          </div>
        </PageContainer>
      </section>

      <PageContainer className="space-y-12 py-12 sm:py-16" size="xwide">
        {spotlight ? (
          <section className="space-y-4" data-testid="event-spotlight">
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-[0.25em] text-primary-text">
                Spotlight
              </p>
              <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                Event unggulan
              </h2>
            </div>

            <GlassPanel
              className="overflow-hidden p-0!"
              variant="spotlight"
            >
              <div className="grid lg:grid-cols-[0.8fr_1.2fr]">
                <div className="relative min-h-56 overflow-hidden bg-surface-2 lg:min-h-full">
                  {spotlight.posterFileId ? (
                    <>
                      <img
                        alt={`Poster ${spotlight.name}`}
                        className="h-full w-full object-cover"
                        loading="lazy"
                        src={`/api/files/${spotlight.posterFileId}`}
                      />
                      <div
                        aria-hidden="true"
                        className="poster-scrim absolute inset-0 opacity-40"
                      />
                    </>
                  ) : (
                    <div className="hero-mesh flex h-full min-h-56 items-center justify-center bg-surface-2">
                      <span className="font-display text-5xl font-semibold tracking-tight text-primary-text">
                        {spotlight.name.slice(0, 2).toUpperCase()}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-4 p-6 sm:p-8">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={eventStatusTone(spotlight.status)}>
                      {eventStatusLabel(spotlight.status)}
                    </Badge>
                    <p className="text-xs font-medium uppercase tracking-wide text-primary-text">
                      {spotlight.organizerName}
                    </p>
                  </div>

                  <h3 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                    {spotlight.name}
                  </h3>

                  <p className="text-sm text-muted">
                    {formatTanggalID(spotlight.eventDate)}
                    {[spotlight.venue, spotlight.city].filter(Boolean).length > 0
                      ? ` · ${[spotlight.venue, spotlight.city].filter(Boolean).join(", ")}`
                      : ""}
                  </p>

                  {spotlight.description ? (
                    <p className="line-clamp-3 text-sm leading-relaxed text-muted">
                      {spotlight.description}
                    </p>
                  ) : null}

                  <div className="mt-auto flex flex-wrap gap-2 pt-2">
                    <Link
                      className={buttonClasses()}
                      href={`/event/${spotlight.slug}`}
                    >
                      Lihat detail event
                    </Link>
                    <Link
                      className={buttonClasses({ variant: "secondary" })}
                      href="/event"
                    >
                      Semua event
                    </Link>
                  </div>
                </div>
              </div>
            </GlassPanel>
          </section>
        ) : null}

        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-[0.25em] text-primary-text">
                Agenda
              </p>
              <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                Event mendatang
              </h2>
            </div>
            <Link
              className="text-sm font-semibold text-primary-text underline-offset-4 hover:underline"
              href="/event"
            >
              Lihat semua event
            </Link>
          </div>

          {upcoming.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {upcoming.map((event) => (
                <ShowcaseCard event={event} key={event.id} />
              ))}
            </div>
          ) : (
            <EmptyState
              action={
                <Link className={buttonClasses()} href="/cara-daftar">
                  Lihat cara daftar
                </Link>
              }
            >
              Belum ada event lain yang bisa ditampilkan.
            </EmptyState>
          )}
        </section>

        <section className="space-y-4">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-[0.25em] text-primary-text">
              Alur
            </p>
            <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
              Tiga langkah untuk mendaftar
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <div
                className="rounded-2xl border border-border bg-surface p-5"
                key={step.title}
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-primary-soft text-primary-text">
                    <svg
                      aria-hidden="true"
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.8"
                      viewBox="0 0 24 24"
                    >
                      {step.icon}
                    </svg>
                  </span>
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Langkah {index + 1}
                  </span>
                </div>
                <h3 className="mt-3 font-semibold text-foreground">
                  {step.title}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  {step.body}
                </p>
              </div>
            ))}
          </div>

          <Link
            className="inline-flex text-sm font-semibold text-primary-text underline-offset-4 hover:underline"
            href="/cara-daftar"
          >
            Baca panduan lengkap
          </Link>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          {TRUST.map((item) => (
            <div
              className="rounded-2xl border border-border bg-surface p-5"
              key={item.title}
            >
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-accent-2" />
                <h3 className="text-sm font-semibold text-foreground">
                  {item.title}
                </h3>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                {item.body}
              </p>
            </div>
          ))}
        </section>

        <section className="rounded-3xl border border-border bg-primary-soft p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-semibold tracking-tight">
                Siap mendaftar?
              </h2>
              <p className="text-sm text-muted">
                Buat akun, lengkapi profil atlet, lalu pilih event yang dibuka.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link className={buttonClasses()} href="/daftar">
                Buat akun
              </Link>
              <Link
                className={buttonClasses({ variant: "secondary" })}
                href="/event"
              >
                Lihat event
              </Link>
            </div>
          </div>
        </section>
      </PageContainer>
    </>
  );
}
