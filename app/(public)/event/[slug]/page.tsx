import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getAuthContext } from "@/lib/auth/guards";
import { getPublicEventBySlug, getPublicQuota } from "@/lib/public-events";
import type { QuotaRow } from "@/lib/public-events";

export const revalidate = 120;

type PageProps = {
  params: Promise<{ slug: string }>;
};

function formatDate(value: string | null): string {
  if (!value) return "Tanggal menyusul";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "long",
    timeZone: "Asia/Jakarta",
  }).format(parsed);
}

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
    return <p className="text-sm text-slate-400">Belum ada kategori.</p>;
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-900/80 text-slate-400">
          <tr>
            <th className="px-4 py-2 font-medium">Kategori usia</th>
            <th className="px-4 py-2 font-medium">Nama</th>
            <th className="px-4 py-2 font-medium">Jenkel</th>
            <th className="px-4 py-2 font-medium">Sisa kuota</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800">
          {rows.map((row) => (
            <tr key={`${row.discipline}-${row.name}-${row.jenkel}`}>
              <td className="px-4 py-2 text-slate-300">{row.ageCategory}</td>
              <td className="px-4 py-2">
                {row.name}
                {row.kategoriSeni ? (
                  <span className="ml-2 text-xs text-slate-500">
                    {row.kategoriSeni}
                  </span>
                ) : null}
              </td>
              <td className="px-4 py-2 text-slate-300">{row.jenkel}</td>
              <td className="px-4 py-2 text-slate-300">
                {row.quota == null ? "Tanpa batas" : row.remaining}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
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
    <main className="mx-auto max-w-4xl space-y-8 px-6 py-12">
      <script
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
        type="application/ld+json"
      />

      <div className="space-y-3">
        <Link
          className="text-sm text-amber-300 underline-offset-4 hover:underline"
          href="/event"
        >
          ← Semua event
        </Link>
        <p className="text-xs uppercase tracking-wide text-amber-300">
          {event.organizerName}
        </p>
        <h1 className="text-4xl font-semibold tracking-tight">{event.name}</h1>
        <p className="text-slate-300">
          {formatDate(event.eventDate)}
          {event.eventEndDate && event.eventEndDate !== event.eventDate
            ? ` – ${formatDate(event.eventEndDate)}`
            : ""}
          {event.venue || event.city
            ? ` · ${[event.venue, event.city].filter(Boolean).join(", ")}`
            : ""}
        </p>
        <span className="inline-block rounded-full border border-slate-700 px-3 py-1 text-xs font-medium text-slate-200">
          {statusLabel(event.status)}
        </span>
      </div>

      {event.description ? (
        <section className="space-y-2">
          <h2 className="text-xl font-semibold">Tentang event</h2>
          <p className="whitespace-pre-line text-slate-300">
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

      <section className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5">
        <h2 className="text-lg font-semibold text-amber-100">
          Siap mendaftar?
        </h2>

        {!auth ? (
          <>
            <p className="mt-1 text-sm text-amber-100/80">
              Masuk atau buat akun untuk mendaftarkan atlet. Pastikan profil
              atlet dan kategori sudah sesuai.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
                href="/masuk"
              >
                Masuk untuk mendaftar
              </Link>
              <Link
                className="rounded-full border border-amber-400/40 px-4 py-2 text-sm font-semibold text-amber-100 transition hover:bg-amber-400/10"
                href="/daftar"
              >
                Buat akun
              </Link>
            </div>
          </>
        ) : event.status === "published" ? (
          <>
            <p className="mt-1 text-sm text-amber-100/80">
              Pilih atlet dan kategori, lalu ajukan pendaftaran. Pastikan profil
              atlet sudah lengkap.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
                href={`/event/${event.slug}/daftar`}
              >
                Daftar sekarang
              </Link>
              <Link
                className="rounded-full border border-amber-400/40 px-4 py-2 text-sm font-semibold text-amber-100 transition hover:bg-amber-400/10"
                href="/akun/atlet"
              >
                Profil atlet
              </Link>
            </div>
          </>
        ) : (
          <p className="mt-1 text-sm text-amber-100/80">
            Pendaftaran ditutup untuk event ini.
          </p>
        )}
      </section>
    </main>
  );
}