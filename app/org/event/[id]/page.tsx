import Link from "next/link";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import {
  archiveEventAction,
  closeRegistrationAction,
  finishEventAction,
  publishEventAction,
  updateEventAction,
} from "@/actions/events";
import { requireOrganizerMember } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { events } from "@/lib/db/schema";
import { LogoUpload } from "@/components/event/LogoUpload";

const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  published: "Publikasi",
  registration_closed: "Pendaftaran ditutup",
  finished: "Selesai",
  archived: "Arsip",
};

const MESSAGES: Record<string, { tone: "ok" | "error"; text: string }> = {
  updated: { tone: "ok", text: "Event berhasil diperbarui." },
  published: { tone: "ok", text: "Event berhasil dipublikasikan." },
  closed: { tone: "ok", text: "Pendaftaran event ditutup." },
  finished: { tone: "ok", text: "Event ditandai selesai." },
  archived: { tone: "ok", text: "Event diarsipkan." },
  logo: { tone: "ok", text: "Logo event berhasil diperbarui." },
  slug: { tone: "error", text: "Slug event sudah dipakai." },
  transisi: { tone: "error", text: "Transisi status tidak diizinkan." },
  publish: {
    tone: "error",
    text: "Event belum memenuhi syarat publikasi (kategori, biaya, jendela pendaftaran, atau logo).",
  },
  logo_file: { tone: "error", text: "Pilih file logo terlebih dahulu." },
  logo_ukuran: { tone: "error", text: "Logo maksimal 2 MB." },
  logo_mime: {
    tone: "error",
    text: "Logo harus berupa JPEG, PNG, atau WebP.",
  },
  akses: { tone: "error", text: "Anda tidak berhak mengelola event ini." },
  gagal: { tone: "error", text: "Aksi event gagal. Coba lagi." },
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function localInput(value: string | null): string {
  return value ? value.slice(0, 16) : "";
}

export default async function EventDetailPage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  const context = await requireOrganizerMember(id, `/org/event/${id}`);
  const query = await searchParams;

  const messageKey = ["updated", "published", "closed", "finished", "archived", "logo"]
    .find((key) => first(query[key]))
    ?? first(query.error);
  const message = messageKey ? MESSAGES[messageKey] : undefined;

  const db = getDb();
  const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);

  if (!event) {
    redirect("/org/event");
  }

  const editable = event.status === "draft" || event.status === "published";
  const inputClass =
    "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-400 disabled:opacity-60";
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
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-semibold tracking-tight">{event.name}</h1>
          <span className="rounded-full border border-slate-700 px-3 py-1 text-xs font-medium text-slate-200">
            {STATUS_LABEL[event.status] ?? event.status}
          </span>
        </div>
        <p className="font-mono text-xs text-slate-500">{event.slug}</p>
      </div>

      {message ? (
        <p
          className={`rounded-lg border px-3 py-2 text-sm ${
            message.tone === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
              : "border-red-500/30 bg-red-500/10 text-red-200"
          }`}
        >
          {message.text}
        </p>
      ) : null}

      {!context.isSupport ? (
        <div className="flex flex-wrap gap-2">
          {event.status === "draft" ? (
            <form action={publishEventAction}>
              <input name="event_id" type="hidden" value={event.id} />
              <button
                className="rounded-full bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300"
                type="submit"
              >
                Publikasikan
              </button>
            </form>
          ) : null}
          {event.status === "published" ? (
            <form action={closeRegistrationAction}>
              <input name="event_id" type="hidden" value={event.id} />
              <button
                className="rounded-full border border-amber-400/50 px-4 py-2 text-sm font-semibold text-amber-200 transition hover:bg-amber-400/10"
                type="submit"
              >
                Tutup pendaftaran
              </button>
            </form>
          ) : null}
          {event.status === "registration_closed" ? (
            <form action={finishEventAction}>
              <input name="event_id" type="hidden" value={event.id} />
              <button
                className="rounded-full border border-sky-400/50 px-4 py-2 text-sm font-semibold text-sky-200 transition hover:bg-sky-400/10"
                type="submit"
              >
                Tandai selesai
              </button>
            </form>
          ) : null}
          {event.status === "finished" ? (
            <form action={archiveEventAction}>
              <input name="event_id" type="hidden" value={event.id} />
              <button
                className="rounded-full border border-slate-600 px-4 py-2 text-sm font-semibold text-slate-300 transition hover:bg-slate-800"
                type="submit"
              >
                Arsipkan
              </button>
            </form>
          ) : null}
        </div>
      ) : null}

      <LogoUpload
        disabled={context.isSupport || event.status === "archived"}
        eventId={event.id}
        logoFileId={event.logo_file_id}
      />

      <form
        action={updateEventAction}
        className="grid gap-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:grid-cols-2"
      >
        <input name="event_id" type="hidden" value={event.id} />
        <label className={labelClass}>
          <span className="block font-medium">Nama event</span>
          <input
            className={inputClass}
            defaultValue={event.name}
            disabled={!editable}
            name="name"
            required
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Slug</span>
          <input
            className={inputClass}
            defaultValue={event.slug}
            disabled={!editable}
            name="slug"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Tanggal mulai</span>
          <input
            className={inputClass}
            defaultValue={event.event_date ?? ""}
            disabled={!editable}
            name="event_date"
            type="date"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Tanggal selesai</span>
          <input
            className={inputClass}
            defaultValue={event.event_end_date ?? ""}
            disabled={!editable}
            name="event_end_date"
            type="date"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Lokasi</span>
          <input
            className={inputClass}
            defaultValue={event.venue ?? ""}
            disabled={!editable}
            name="venue"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Kota</span>
          <input
            className={inputClass}
            defaultValue={event.city ?? ""}
            disabled={!editable}
            name="city"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Nama kontak</span>
          <input
            className={inputClass}
            defaultValue={event.contact_name ?? ""}
            disabled={!editable}
            name="contact_name"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Telepon kontak</span>
          <input
            className={inputClass}
            defaultValue={event.contact_phone ?? ""}
            disabled={!editable}
            name="contact_phone"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Pendaftaran dibuka</span>
          <input
            className={inputClass}
            defaultValue={localInput(event.registration_open_at)}
            disabled={!editable}
            name="registration_open_at"
            type="datetime-local"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Pendaftaran ditutup</span>
          <input
            className={inputClass}
            defaultValue={localInput(event.registration_close_at)}
            disabled={!editable}
            name="registration_close_at"
            type="datetime-local"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium">Biaya per entry (Rp)</span>
          <input
            className={inputClass}
            defaultValue={event.fee_per_entry}
            disabled={!editable}
            min={0}
            name="fee_per_entry"
            type="number"
          />
        </label>
        <label className={labelClass + " sm:col-span-2"}>
          <span className="block font-medium">Deskripsi</span>
          <textarea
            className={inputClass}
            defaultValue={event.description ?? ""}
            disabled={!editable}
            name="description"
            rows={3}
          />
        </label>
        <label className={labelClass + " sm:col-span-2"}>
          <span className="block font-medium">Aturan</span>
          <textarea
            className={inputClass}
            defaultValue={event.rules_text ?? ""}
            disabled={!editable}
            name="rules_text"
            rows={3}
          />
        </label>
        {editable && !context.isSupport ? (
          <div className="sm:col-span-2">
            <button
              className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
              type="submit"
            >
              Simpan perubahan
            </button>
          </div>
        ) : null}
      </form>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
        <div>
          <h2 className="text-lg font-semibold">Kategori &amp; biaya</h2>
          <p className="mt-1 text-sm text-slate-400">
            Kelola kategori usia, kelas tanding, kategori seni, dan mode seni.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            className="rounded-full border border-amber-400/50 px-4 py-2 text-sm font-semibold text-amber-200 transition hover:bg-amber-400/10"
            href={`/org/event/${event.id}/kategori`}
          >
            Buka konfigurasi
          </Link>
          <Link
            className="rounded-full border border-sky-400/50 px-4 py-2 text-sm font-semibold text-sky-200 transition hover:bg-sky-400/10"
            href={`/org/event/${event.id}/verifikasi`}
          >
            Verifikasi pendaftaran
          </Link>
          <Link
            className="rounded-full border border-emerald-400/50 px-4 py-2 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-400/10"
            href={`/org/event/${event.id}/ekspor`}
          >
            Ekspor paket
          </Link>
          <Link
            className="rounded-full border border-slate-600 px-4 py-2 text-sm font-semibold text-slate-300 transition hover:bg-slate-800"
            href={`/org/event/${event.id}/audit`}
          >
            Audit
          </Link>
        </div>
      </section>
    </main>
  );
}