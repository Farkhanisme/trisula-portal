import Link from "next/link";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { createEventAction } from "@/actions/events";
import { requireOrganizerMember } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { organizers } from "@/lib/db/schema";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function NewEventPage({ searchParams }: PageProps) {
  const context = await requireOrganizerMember(undefined, "/org/event/baru");
  if (context.isSupport) {
    redirect("/org/event");
  }

  const query = await searchParams;
  const error = first(query.error);

  const db = getDb();
  const [organizer] = await db
    .select({ status: organizers.status })
    .from(organizers)
    .where(eq(organizers.id, context.organizerId))
    .limit(1);

  if (organizer?.status !== "approved") {
    redirect("/org/event?error=pending");
  }

  const inputClass =
    "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-400";
  const labelClass = "space-y-1 text-xs text-slate-300";

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-6 py-12">
      <div className="space-y-2">
        <Link
          className="text-sm text-amber-300 underline-offset-4 hover:underline"
          href="/org/event"
        >
          ← Kembali ke daftar event
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">Buat event</h1>
        <p className="text-slate-400">
          Event dibuat sebagai draft. Publikasikan setelah kategori dan biaya
          lengkap.
        </p>
      </div>

      {error === "pending" ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          Organizer belum disetujui.
        </p>
      ) : null}
      {error === "slug" ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          Slug event sudah dipakai.
        </p>
      ) : null}
      {error === "validasi" ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          Nama event wajib diisi.
        </p>
      ) : null}

      <form
        action={createEventAction}
        className="grid gap-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:grid-cols-2"
      >
        <label className={labelClass}>
          <span className="block font-medium">Nama event</span>
          <input className={inputClass} name="name" required />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Slug (opsional)</span>
          <input
            className={inputClass}
            name="slug"
            placeholder="otomatis dari nama"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Tanggal mulai</span>
          <input className={inputClass} name="event_date" type="date" />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Tanggal selesai</span>
          <input className={inputClass} name="event_end_date" type="date" />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Lokasi</span>
          <input className={inputClass} name="venue" />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Kota</span>
          <input className={inputClass} name="city" />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Nama kontak</span>
          <input className={inputClass} name="contact_name" />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Telepon kontak</span>
          <input className={inputClass} name="contact_phone" />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Pendaftaran dibuka</span>
          <input
            className={inputClass}
            name="registration_open_at"
            type="datetime-local"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Pendaftaran ditutup</span>
          <input
            className={inputClass}
            name="registration_close_at"
            type="datetime-local"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Biaya per entry (Rp)</span>
          <input
            className={inputClass}
            min={0}
            name="fee_per_entry"
            type="number"
          />
        </label>
        <label className={labelClass + " sm:col-span-2"}>
          <span className="block font-medium">Deskripsi</span>
          <textarea className={inputClass} name="description" rows={3} />
        </label>
        <label className={labelClass + " sm:col-span-2"}>
          <span className="block font-medium">Aturan</span>
          <textarea className={inputClass} name="rules_text" rows={3} />
        </label>
        <div className="sm:col-span-2">
          <button
            className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
            type="submit"
          >
            Simpan event
          </button>
        </div>
      </form>
    </main>
  );
}