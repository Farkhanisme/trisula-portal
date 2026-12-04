import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import {
  createStaffAction,
  removeStaffAction,
} from "@/actions/staff";
import { ResetStaffPasswordForm } from "@/components/org/ResetStaffPasswordForm";
import { requireOrganizerMember } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { organizer_members, users } from "@/lib/db/schema";

const MESSAGES: Record<string, { tone: "ok" | "error"; text: string }> = {
  created: { tone: "ok", text: "Staf berhasil dibuat." },
  removed: { tone: "ok", text: "Staf berhasil dihapus." },
  owner: {
    tone: "error",
    text: "Hanya owner yang boleh mengelola staf.",
  },
  validasi: {
    tone: "error",
    text: "Username, nama, dan password minimal 8 karakter wajib diisi.",
  },
  username: { tone: "error", text: "Username sudah dipakai." },
  gagal: { tone: "error", text: "Aksi staf gagal. Coba lagi." },
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function StaffPage({ searchParams }: PageProps) {
  const context = await requireOrganizerMember(undefined, "/org/staf");
  if (context.isSupport || context.membership?.role !== "owner") {
    redirect("/org");
  }

  const query = await searchParams;
  const messageKey = first(query.created)
    ? "created"
    : first(query.removed)
      ? "removed"
      : first(query.error);
  const message = messageKey ? MESSAGES[messageKey] : undefined;

  const db = getDb();
  const staff = await db
    .select({
      userId: users.id,
      username: users.username,
      displayName: users.display_name,
      role: organizer_members.role,
      createdAt: organizer_members.created_at,
    })
    .from(organizer_members)
    .innerJoin(users, eq(organizer_members.user_id, users.id))
    .where(
      and(
        eq(organizer_members.organizer_id, context.organizerId),
        eq(organizer_members.role, "admin"),
      ),
    );

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-6 py-12">
      <div className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-amber-400">
          Organizer
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">Manajemen staf</h1>
        <p className="text-slate-400">
          Buat akun staf, reset password, atau hapus akses mereka.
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
        <h2 className="text-lg font-semibold">Tambah staf</h2>
        <form action={createStaffAction} className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs text-slate-300">
            <span className="block font-medium">Username</span>
            <input
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-400"
              name="username"
              pattern="[a-z0-9][a-z0-9._-]{2,29}"
              required
            />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span className="block font-medium">Nama</span>
            <input
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-400"
              name="display_name"
              required
            />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span className="block font-medium">Password awal</span>
            <input
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-400"
              minLength={8}
              name="password"
              required
              type="password"
            />
          </label>
          <div className="sm:col-span-3">
            <button
              className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
              type="submit"
            >
              Buat staf
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Daftar staf</h2>
        {staff.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-800 px-4 py-6 text-sm text-slate-400">
            Belum ada staf.
          </p>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-800">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-900/80 text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Nama</th>
                  <th className="px-4 py-3 font-medium">Username</th>
                  <th className="px-4 py-3 font-medium">Peran</th>
                  <th className="px-4 py-3 font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {staff.map((member) => (
                  <tr key={member.userId}>
                    <td className="px-4 py-3">{member.displayName}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">
                      {member.username}
                    </td>
                    <td className="px-4 py-3 text-slate-300">{member.role}</td>
                    <td className="space-y-2 px-4 py-3">
                      <ResetStaffPasswordForm userId={member.userId} />
                      <form action={removeStaffAction}>
                        <input
                          name="user_id"
                          type="hidden"
                          value={member.userId}
                        />
                        <button
                          className="rounded-full border border-red-500/40 px-3 py-1.5 text-xs font-semibold text-red-200 transition hover:bg-red-500/10"
                          type="submit"
                        >
                          Hapus
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
