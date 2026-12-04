import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import {
  updateOrganizerProfileAction,
  uploadOrganizerLogoAction,
} from "@/actions/organizer";
import { requireOrganizerMember } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { organizers } from "@/lib/db/schema";

const MESSAGES: Record<string, { tone: "ok" | "error"; text: string }> = {
  updated: { tone: "ok", text: "Profil organizer berhasil diperbarui." },
  logo: { tone: "ok", text: "Logo organizer berhasil diperbarui." },
  owner: {
    tone: "error",
    text: "Hanya owner yang boleh mengubah profil organizer.",
  },
  ukuran: { tone: "error", text: "Logo maksimal 2 MB." },
  mime: {
    tone: "error",
    text: "Logo harus berupa JPEG, PNG, atau WebP.",
  },
  file: { tone: "error", text: "Pilih file logo terlebih dahulu." },
  gagal: { tone: "error", text: "Perubahan profil gagal. Coba lagi." },
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function OrganizerProfilePage({ searchParams }: PageProps) {
  const context = await requireOrganizerMember(undefined, "/org/profil");
  if (context.isSupport || context.membership?.role !== "owner") {
    redirect("/org");
  }

  const query = await searchParams;
  const messageKey = first(query.updated)
    ? "updated"
    : first(query.logo)
      ? "logo"
      : first(query.error);
  const message = messageKey ? MESSAGES[messageKey] : undefined;

  const db = getDb();
  const [organizer] = await db
    .select()
    .from(organizers)
    .where(eq(organizers.id, context.organizerId))
    .limit(1);

  if (!organizer) {
    redirect("/org");
  }

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-6 py-12">
      <div className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-amber-400">
          Organizer
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">Profil organizer</h1>
        <p className="text-slate-400">
          Informasi ini tampil pada halaman publik event Anda.
        </p>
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

      <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
        <h2 className="text-lg font-semibold">Logo</h2>
        <div className="flex flex-wrap items-center gap-4">
          {organizer.logo_file_id ? (
            <img
              alt={`Logo ${organizer.name}`}
              className="h-20 w-20 rounded-xl border border-slate-700 object-contain"
              src={`/api/files/${organizer.logo_file_id}`}
            />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-slate-700 text-xs text-slate-500">
              Belum ada
            </div>
          )}
          <form
            action={uploadOrganizerLogoAction}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              accept="image/jpeg,image/png,image/webp"
              className="text-sm text-slate-300 file:mr-3 file:rounded-full file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-sm file:text-slate-200"
              name="logo"
              required
              type="file"
            />
            <button
              className="rounded-full border border-amber-400/50 px-4 py-2 text-sm font-semibold text-amber-200 transition hover:bg-amber-400/10"
              type="submit"
            >
              Unggah logo
            </button>
          </form>
        </div>
        <p className="text-xs text-slate-500">
          Maksimal 2 MB, format JPEG, PNG, atau WebP.
        </p>
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
        <h2 className="text-lg font-semibold">Informasi</h2>
        <form action={updateOrganizerProfileAction} className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-slate-300">
            <span className="block font-medium">Nama organizer</span>
            <input
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-400"
              defaultValue={organizer.name}
              name="name"
              required
            />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span className="block font-medium">Nama kontak</span>
            <input
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-400"
              defaultValue={organizer.contact_name ?? ""}
              name="contact_name"
            />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span className="block font-medium">Telepon kontak</span>
            <input
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-400"
              defaultValue={organizer.contact_phone ?? ""}
              name="contact_phone"
            />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span className="block font-medium">Email kontak</span>
            <input
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-400"
              defaultValue={organizer.contact_email ?? ""}
              name="contact_email"
              type="email"
            />
          </label>
          <label className="space-y-1 text-xs text-slate-300 sm:col-span-2">
            <span className="block font-medium">Deskripsi</span>
            <textarea
              className="min-h-28 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-400"
              defaultValue={organizer.description ?? ""}
              name="description"
            />
          </label>
          <div className="sm:col-span-2">
            <button
              className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
              type="submit"
            >
              Simpan profil
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}