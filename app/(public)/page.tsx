import Link from "next/link";
import type { Metadata } from "next";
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
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center gap-10 px-6 py-16">
      <div className="space-y-6">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-amber-400">
          Trisula Navatara
        </p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">
          Portal Pendaftaran
        </h1>
        <p className="max-w-xl text-lg leading-relaxed text-slate-300">
          Pendaftaran atlet tanding dan seni untuk banyak penyelenggara, dengan
          ekspor paket berversi ke aplikasi skor.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            className="rounded-full bg-amber-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
            href="/event"
          >
            Lihat event
          </Link>
          <Link
            className="rounded-full border border-slate-700 px-5 py-3 text-sm font-semibold text-slate-100 transition hover:border-slate-500"
            href="/masuk"
          >
            Masuk
          </Link>
          <Link
            className="rounded-full px-5 py-3 text-sm font-semibold text-amber-300 underline-offset-4 transition hover:underline"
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
              className="text-sm text-amber-300 underline-offset-4 hover:underline"
              href="/event"
            >
              Semua event
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {events.map((event) => (
              <Link
                className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 transition hover:border-amber-400/60"
                href={`/event/${event.slug}`}
                key={event.id}
              >
                <p className="text-xs uppercase tracking-wide text-amber-300">
                  {event.organizerName}
                </p>
                <p className="mt-1 font-semibold text-slate-100">
                  {event.name}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {event.eventDate ?? "Tanggal menyusul"}
                </p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}