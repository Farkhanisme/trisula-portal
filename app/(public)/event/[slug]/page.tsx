import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getAuthContext } from "@/lib/auth/guards";
import { formatRupiah } from "@/lib/format/currency";
import { formatTanggalID } from "@/lib/format/date";
import {
  eventStatusLabel,
  eventStatusTone,
} from "@/lib/format/event-status";
import { getPublicEventBySlug, getPublicQuota } from "@/lib/public-events";
import type { QuotaRow } from "@/lib/public-events";
import { formatClassWeight } from "@/lib/format/weight";
import { registrationScopeLabel } from "@/lib/registration/scope";
import { EventPoster } from "@/components/event/EventPoster";
import {
  Badge,
  buttonClasses,
  GlassPanel,
  PageContainer,
  ResponsiveTable,
} from "@/components/ui";

export const revalidate = 120;

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const event = await getPublicEventBySlug(slug);

  if (!event) {
    return { title: "Event tidak ditemukan | Trisula Navatara" };
  }

  return {
    title: `${event.name} | Trisula Navatara`,
    description:
      event.description ??
      `Informasi pendaftaran ${event.name} oleh ${event.organizerName}.`,
    openGraph: {
      title: event.name,
      description:
        event.description ??
        `Informasi pendaftaran ${event.name} oleh ${event.organizerName}.`,
      type: "website",
      url: `/event/${event.slug}`,
      images: event.posterFileId
        ? [{ url: `/api/files/${event.posterFileId}` }]
        : undefined,
    },
  };
}

function QuotaTable({ rows }: { rows: QuotaRow[] }) {
  if (rows.length === 0) {
    return <p className="text-sm text-muted">Belum ada kategori.</p>;
  }

  return (
    <ResponsiveTable
      ariaLabel="Kategori dan sisa kuota"
      columns={[
        {
          key: "ageCategory",
          header: "Kategori usia",
          mobileLabel: "Kategori usia",
        },
        { key: "name", header: "Nama", hideOnMobile: true },
        { key: "jenkel", header: "Jenkel", mobileLabel: "Jenkel" },
        { key: "remaining", header: "Sisa kuota", mobileLabel: "Sisa kuota" },
      ]}
      rows={rows.map((row) => {
        const weight = formatClassWeight(row.weightMin, row.weightMax);
        return {
          key: `${row.discipline}-${row.name}-${row.jenkel}`,
          mobileTitle: (
            <>
              {row.name}
              {weight ? (
                <span className="ml-2 text-xs font-normal text-muted">
                  {weight}
                </span>
              ) : null}
              {row.kategoriSeni ? (
                <span className="ml-2 text-xs font-normal text-muted">
                  {row.kategoriSeni}
                </span>
              ) : null}
            </>
          ),
          cells: {
            ageCategory: row.ageCategory,
            name: (
              <>
                {row.name}
                {weight ? (
                  <span className="ml-2 text-xs text-muted">{weight}</span>
                ) : null}
                {row.kategoriSeni ? (
                  <span className="ml-2 text-xs text-muted">
                    {row.kategoriSeni}
                  </span>
                ) : null}
              </>
            ),
            jenkel: row.jenkel,
            remaining: row.quota == null ? "Tanpa batas" : row.remaining,
          },
        };
      })}
    />
  );
}

export default async function PublicEventDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const event = await getPublicEventBySlug(slug);

  if (!event) {
    notFound();
  }

  const quota = await getPublicQuota(event.id);
  const auth = await getAuthContext();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: event.name,
    description:
      event.description ??
      `Pendaftaran ${event.name} oleh ${event.organizerName}.`,
    startDate: event.eventDate ?? undefined,
    endDate: event.eventEndDate ?? event.eventDate ?? undefined,
    eventStatus:
      event.status === "finished"
        ? "https://schema.org/EventScheduled"
        : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: event.venue ?? event.city ?? "Lokasi menyusul",
      address: event.city ?? undefined,
    },
    organizer: {
      "@type": "Organization",
      name: event.organizerName,
    },
    url: `/event/${event.slug}`,
  };

  const location = [event.venue, event.city].filter(Boolean).join(", ");
  const dateRange = `${formatTanggalID(event.eventDate)}${
    event.eventEndDate && event.eventEndDate !== event.eventDate
      ? ` – ${formatTanggalID(event.eventEndDate)}`
      : ""
  }`;
  const registrationWindow =
    event.registrationOpenAt || event.registrationCloseAt
      ? `${formatTanggalID(event.registrationOpenAt, "-")} – ${formatTanggalID(
          event.registrationCloseAt,
          "-",
        )}`
      : null;

  return (
    <PageContainer className="space-y-8" size="wide">
      <script
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
        type="application/ld+json"
      />

      <Link
        className="inline-flex text-sm font-medium text-primary-text underline-offset-4 hover:underline"
        href="/event"
      >
        ← Semua event
      </Link>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
        <div className="min-w-0 space-y-4">
          <p className="text-xs font-medium uppercase tracking-wide text-primary-text">
            {event.organizerName}
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight break-words sm:text-4xl">
            {event.name}
          </h1>
          <p className="text-muted">
            {dateRange}
            {location ? ` · ${location}` : ""}
          </p>

          {event.posterFileId ? (
            <EventPoster
              alt="Poster event"
              className="block max-h-[50vh] w-full rounded-2xl border border-border bg-surface-2 object-contain sm:max-h-[70vh]"
              fallbackClassName="hero-mesh flex min-h-48 w-full items-center justify-center rounded-2xl border border-border bg-surface-2"
              initialsClassName="font-display text-4xl font-semibold tracking-tight text-primary-text"
              name={event.name}
              src={`/api/files/${event.posterFileId}`}
            />
          ) : null}

          {event.description ? (
            <section className="space-y-2">
              <h2 className="text-xl font-semibold">Tentang event</h2>
              <p className="whitespace-pre-line text-muted">
                {event.description}
              </p>
            </section>
          ) : null}
        </div>

        <GlassPanel
          className="space-y-5 lg:sticky lg:top-24"
          data-testid="event-summary"
          padding="lg"
          variant="spotlight"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <Badge tone={eventStatusTone(event.status)}>
              {eventStatusLabel(event.status)}
            </Badge>
            <div className="text-right">
              <p className="text-xs text-muted">Biaya per entry</p>
              <p className="font-display text-xl font-semibold tabular-nums text-foreground">
                {formatRupiah(event.feePerEntry)}
              </p>
            </div>
          </div>

          <dl className="grid gap-3 text-sm">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">
                Tanggal
              </dt>
              <dd className="mt-0.5 font-medium text-foreground">{dateRange}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">
                Lokasi
              </dt>
              <dd className="mt-0.5 text-foreground">
                {location || "Lokasi menyusul"}
              </dd>
            </div>
            {registrationWindow ? (
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted">
                  Jendela pendaftaran
                </dt>
                <dd className="mt-0.5 text-foreground">{registrationWindow}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">
                Cakupan pendaftaran
              </dt>
              <dd className="mt-0.5 text-foreground">
                {registrationScopeLabel(event.registrationScope)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">
                Surat rekomendasi kontingen
              </dt>
              <dd className="mt-0.5 text-foreground">
                {event.recommendationLetterRequired === 1
                  ? "Wajib"
                  : "Opsional"}
              </dd>
            </div>
          </dl>

          <div className="border-t border-border/60 pt-5">
            <h2 className="text-base font-semibold text-foreground">
              Siap mendaftar?
            </h2>

            {!auth ? (
              <>
                <p className="mt-1 text-sm text-muted">
                  Masuk atau buat akun untuk mendaftarkan atlet. Pastikan profil
                  atlet dan kategori sudah sesuai.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link className={buttonClasses()} href="/masuk">
                    Masuk untuk mendaftar
                  </Link>
                  <Link
                    className={buttonClasses({ variant: "secondary" })}
                    href="/daftar"
                  >
                    Buat akun
                  </Link>
                </div>
              </>
            ) : event.status === "published" ? (
              <>
                <p className="mt-1 text-sm text-muted">
                  Pilih atlet dan kategori, lalu ajukan pendaftaran. Pastikan
                  profil atlet sudah lengkap.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link
                    className={buttonClasses()}
                    href={`/event/${event.slug}/daftar`}
                  >
                    Daftar sekarang
                  </Link>
                  <Link
                    className={buttonClasses({ variant: "secondary" })}
                    href="/akun/atlet"
                  >
                    Profil atlet
                  </Link>
                </div>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted">
                Pendaftaran ditutup untuk event ini.
              </p>
            )}
          </div>
        </GlassPanel>
      </div>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold">Kategori tanding</h2>
          <Badge tone="neutral">{quota.tanding.length}</Badge>
        </div>
        <QuotaTable rows={quota.tanding} />
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold">Kategori seni</h2>
          <Badge tone="neutral">{quota.seni.length}</Badge>
        </div>
        <QuotaTable rows={quota.seni} />
      </section>
    </PageContainer>
  );
}
