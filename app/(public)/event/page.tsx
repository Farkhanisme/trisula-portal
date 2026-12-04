import Link from "next/link";
import type { Metadata } from "next";
import { listPublicEvents } from "@/lib/public-events";

export const revalidate = 120;

export const metadata: Metadata = {
  title: "Event | Trisula Navatara",
  description:
    "Daftar event tanding dan seni yang menerima pendaftaran melalui Trisula Navatara.",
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

export default async function PublicEventListPage() {
  const events = await listPublicEvents();

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-6 py-12">
      <div className="space-y-3">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-amber-400">
          Event publik
        </p>
        <h1 className="text-4xl font-semibold tracking-tight">
          Event Trisula Navatara
        </h1>
        <p className="max-w-2xl text-slate-400">
          Temukan kejuaraan yang sedang membuka pendaftaran. Pilih event untuk
          melihat kategori, kuota, dan informasi pelaksanaan.
        </p>
      </div>

      {events.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-800 px-4 py-8 text-sm text-slate-400">
          Belum ada event publik. Silakan kembali lagi nanti.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {events.map((event) => (
            <Link
              className="group flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-5 transition hover:border-amber-400/60"
              href={`/event/${event.slug}`}
              key={event.id}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs uppercase tracking-wide text-amber-300">
                  {event.organizerName}
                </p>
                {event.status !== "published" ? (
                  <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[11px] text-slate-400">
                    {event.status === "registration_closed"
                      ? "Pendaftaran ditutup"
                      : "Selesai"}
                  </span>
                ) : null}
              </div>
              <h2 className="text-xl font-semibold text-slate-100 group-hover:text-amber-200">
                {event.name}
              </h2>
              <p className="text-sm text-slate-400">
                {formatDate(event.eventDate)}
                {event.venue || event.city
                  ? ` · ${[event.venue, event.city].filter(Boolean).join(", ")}`
                  : ""}
              </p>
              {event.description ? (
                <p className="line-clamp-2 text-sm text-slate-500">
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