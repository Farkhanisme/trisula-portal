import Link from "next/link";
import { notFound } from "next/navigation";
import {
  approveOrganizerAction,
  reactivateOrganizerAction,
  suspendOrganizerAction,
} from "@/actions/platform";
import { ResetPasswordForm } from "@/components/platform/ResetPasswordForm";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { getOrganizerDetail } from "@/lib/organizer-admin";

const STATUS_LABEL: Record<string, string> = {
  pending: "Menunggu persetujuan",
  approved: "Disetujui",
  suspended: "Ditangguhkan",
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function OrganizerDetailPage({
  params,
  searchParams,
}: PageProps) {
  await requirePlatformAdmin("/platform/penyelenggara");
  const { id } = await params;
  const query = await searchParams;

  let detail;
  try {
    detail = await getOrganizerDetail(id);
  } catch {
    notFound();
  }

  const { organizer, members, events } = detail;
  const error = first(query.error);
  const supportGranted = first(query.dukungan) === "aktif";

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-6 py-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Link
            className="text-sm text-amber-300 underline-offset-4 hover:underline"
            href="/platform/penyelenggara"
          >
            ← Kembali ke daftar
          </Link>
          <h1 className="text-3xl font-semibold tracking-tight">
            {organizer.name}
          </h1>
          <p className="font-mono text-xs text-slate-500">{organizer.slug}</p>
        </div>
        <span className="rounded-full border border-slate-700 px-3 py-1.5 text-sm text-slate-200">
          {STATUS_LABEL[organizer.status] ?? organizer.status}
        </span>
      </div>

      {error === "alasan" ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          Alasan penangguhan wajib diisi.
        </p>
      ) : null}

      {error === "dukungan" ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          Alasan akses dukungan wajib diisi.
        </p>
      ) : null}

      {supportGranted ? (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
          Akses dukungan baca-saja aktif selama 30 menit. Semua mutasi diblokir
          selama sesi ini.
        </p>
      ) : null}

      {organizer.suspended_reason ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          Alasan penangguhan: {organizer.suspended_reason}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        {organizer.status === "pending" ? (
          <form action={approveOrganizerAction}>
            <input name="organizer_id" type="hidden" value={organizer.id} />
            <button
              className="rounded-full bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300"
              type="submit"
            >
              Setujui organizer
            </button>
          </form>
        ) : null}

        {organizer.status === "suspended" ? (
          <form action={reactivateOrganizerAction}>
            <input name="organizer_id" type="hidden" value={organizer.id} />
            <button
              className="rounded-full bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300"
              type="submit"
            >
              Aktifkan kembali
            </button>
          </form>
        ) : null}

        {organizer.status === "approved" ? (
          <form
            action={suspendOrganizerAction}
            className="flex flex-wrap items-end gap-2 rounded-2xl border border-red-500/20 bg-red-500/5 p-3"
          >
            <input name="organizer_id" type="hidden" value={organizer.id} />
            <label className="space-y-1 text-xs text-red-200">
              <span className="block font-medium">Alasan penangguhan</span>
              <input
                className="w-72 rounded-lg border border-red-500/30 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-red-400"
                name="reason"
                required
              />
            </label>
            <button
              className="rounded-full border border-red-500/40 px-4 py-2 text-sm font-semibold text-red-200 transition hover:bg-red-500/10"
              type="submit"
            >
              Tangguhkan
            </button>
          </form>
        ) : null}
      </div>

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/40 p-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Akses dukungan</h2>
          <p className="text-sm text-slate-400">
            Masuk sebagai platform admin dengan akses baca-saja ke organizer ini
            selama 30 menit. Alasan wajib diisi dan dicatat pada audit log.
          </p>
        </div>
        <form
          action={`/platform/penyelenggara/${organizer.id}/dukungan`}
          className="flex flex-wrap items-end gap-2"
          method="post"
        >
          <label className="space-y-1 text-xs text-slate-300">
            <span className="block font-medium">Alasan akses</span>
            <input
              className="w-80 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-400"
              name="reason"
              required
            />
          </label>
          <button
            className="rounded-full border border-amber-400/50 px-4 py-2 text-sm font-semibold text-amber-200 transition hover:bg-amber-400/10"
            type="submit"
          >
            Buka akses dukungan
          </button>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Akun organizer</h2>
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
              {members.map((member) => (
                <tr key={member.userId}>
                  <td className="px-4 py-3">{member.displayName}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">
                    {member.username}
                  </td>
                  <td className="px-4 py-3 text-slate-300">{member.role}</td>
                  <td className="px-4 py-3">
                    {member.role === "owner" ? (
                      <ResetPasswordForm userId={member.userId} />
                    ) : (
                      <span className="text-xs text-slate-500">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Event</h2>
        {events.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-800 px-4 py-6 text-sm text-slate-400">
            Belum ada event.
          </p>
        ) : (
          <ul className="space-y-2">
            {events.map((event) => (
              <li
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/40 px-4 py-3 text-sm"
                key={event.id}
              >
                <span className="font-medium text-slate-100">{event.name}</span>
                <span className="text-slate-400">{event.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
