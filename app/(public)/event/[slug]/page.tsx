import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getAuthContext } from "@/lib/auth/guards";
import { formatTanggalID } from "@/lib/format/date";
import { getPublicEventBySlug, getPublicQuota } from "@/lib/public-events";
import type { QuotaRow } from "@/lib/public-events";
import { formatClassWeight } from "@/lib/format/weight";
import { registrationScopeLabel } from "@/lib/registration/scope";
import { buttonClasses, PageContainer, ResponsiveTable } from "@/components/ui";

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

function statusLabel(status: string): string {
  switch (status) {
    case "published":
      return "Pendaftaran dibuka";
    case "registration_closed":
      return "Pendaftaran ditutup";
    case "finished":
      return "Event selesai";
    default:
      return status;
  }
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
      rows={rows.map((row) => ({
        key: `${row.discipline}-${row.name}-${row.jenkel}`,
        mobileTitle: (
          <>
            {row.name}
            {formatClassWeight(row.weightMin, row.weightMax) ? (
              <span className="ml-2 text-xs font-normal text-muted">
                {formatClassWeight(row.weightMin, row.weightMax)}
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
              {formatClassWeight(row.weightMin, row.weightMax) ? (
                <span className="ml-2 text-xs text-muted">
                  {formatClassWeight(row.weightMin, row.weightMax)}
                </span>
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
      }))}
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

  return (
    <PageContainer className="space-y-8" size="wide">
      <script
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
        type="application/ld+json"
      />

      <div className="space-y-3">
        <Link
          className="text-sm text-primary-text underline-offset-4 hover:underline"
          href="/event"
        >
          ← Semua event
        </Link>
        <p className="text-xs uppercase tracking-wide text-primary-text">
          {event.organizerName}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          {event.name}
        </h1>
        <p className="text-muted">
          {formatTanggalID(event.eventDate)}
          {event.eventEndDate && event.eventEndDate !== event.eventDate
            ? ` – ${formatTanggalID(event.eventEndDate)}`
            : ""}
          {event.venue || event.city
            ? ` · ${[event.venue, event.city].filter(Boolean).join(", ")}`
            : ""}
        </p>
        <span className="inline-block rounded-full border border-border px-3 py-1 text-xs font-medium text-foreground">
          {statusLabel(event.status)}
        </span>
        <p className="text-sm text-muted">
          Surat rekomendasi kontingen:{" "}
          <span className="font-medium text-foreground">
            {event.recommendationLetterRequired === 1 ? "Wajib" : "Opsional"}
          </span>
        </p>
        <p className="text-sm text-muted">
          Cakupan pendaftaran:{" "}
          <span className="font-medium text-foreground">
            {registrationScopeLabel(event.registrationScope)}
          </span>
        </p>
      </div>

      {event.posterFileId ? (
        <img
          alt="Poster event"
          className="mx-auto block max-h-[50vh] w-auto max-w-full rounded-2xl border border-border object-contain sm:max-h-[70vh]"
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

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Kategori tanding</h2>
        <QuotaTable rows={quota.tanding} />
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Kategori seni</h2>
        <QuotaTable rows={quota.seni} />
      </section>

      <section className="rounded-2xl border border-border bg-primary-soft p-5">
        <h2 className="text-lg font-semibold text-foreground">
          Siap mendaftar?
        </h2>

        {!auth ? (
          <>
            <p className="mt-1 text-sm text-muted">
              Masuk atau buat akun untuk mendaftarkan atlet. Pastikan profil
              atlet dan kategori sudah sesuai.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                className={buttonClasses()}
                href="/masuk"
              >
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
              Pilih atlet dan kategori, lalu ajukan pendaftaran. Pastikan profil
              atlet sudah lengkap.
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
      </section>
    </PageContainer>
  );
}
