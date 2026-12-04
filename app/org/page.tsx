import Link from "next/link";
import { eq } from "drizzle-orm";
import { requireOrganizerMember } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { organizers } from "@/lib/db/schema";

export default async function OrgDashboardPage() {
  const context = await requireOrganizerMember(undefined, "/org");
  const db = getDb();
  const [organizer] = await db
    .select()
    .from(organizers)
    .where(eq(organizers.id, context.organizerId))
    .limit(1);

  if (!organizer) {
    return (
      <main className="mx-auto max-w-4xl px-6 py-12">
        <p className="text-slate-300">Organizer tidak ditemukan.</p>
      </main>
    );
  }

  if (organizer.status === "pending") {
    return (
      <main className="mx-auto max-w-3xl px-6 py-12">
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6">
          <p className="text-sm font-medium uppercase tracking-[0.25em] text-amber-300">
            Menunggu persetujuan
          </p>
          <h1 className="mt-2 text-2xl font-semibold">{organizer.name}</h1>
          <p className="mt-3 text-sm leading-relaxed text-amber-100">
            Akun organizer Anda sudah dibuat. Platform admin akan meninjau
            pendaftaran sebelum Anda bisa membuat event.
          </p>
        </div>
      </main>
    );
  }

  if (organizer.status !== "approved") {
    return (
      <main className="mx-auto max-w-3xl px-6 py-12">
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
          <h1 className="text-2xl font-semibold">{organizer.name}</h1>
          <p className="mt-3 text-sm text-red-100">
            Organizer sedang ditangguhkan. Hubungi platform admin untuk
            informasi lebih lanjut.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-6 py-12">
      <div className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-amber-400">
          Dashboard organizer
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          {organizer.name}
        </h1>
        <p className="text-slate-400">
          Kelola event, kategori, dan verifikasi pendaftaran dari sini.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-amber-400/60"
          href="/org/event"
        >
          <p className="text-sm font-semibold text-slate-100">Event</p>
          <p className="mt-1 text-sm text-slate-400">
            Buat event, atur kategori, dan publikasikan.
          </p>
        </Link>
        <Link
          className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-amber-400/60"
          href="/akun"
        >
          <p className="text-sm font-semibold text-slate-100">Akun</p>
          <p className="mt-1 text-sm text-slate-400">
            Kelola password dan identitas akun Anda.
          </p>
        </Link>
      </div>
    </main>
  );
}
