import { requirePlatformAdmin } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { organizers } from "@/lib/db/schema";

export default async function PlatformDashboardPage() {
  await requirePlatformAdmin("/platform");
  const db = getDb();
  const rows = await db
    .select({ status: organizers.status })
    .from(organizers);

  const counts = rows.reduce<Record<string, number>>((result, row) => {
    result[row.status] = (result[row.status] ?? 0) + 1;
    return result;
  }, {});

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-6 py-12">
      <div className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-amber-400">
          Platform admin
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Ringkasan platform
        </h1>
        <p className="text-slate-400">
          Pantau penyelenggara dan aktivitas pendaftaran lintas event.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-sm text-slate-400">Menunggu</p>
          <p className="mt-2 text-3xl font-semibold">{counts.pending ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-sm text-slate-400">Disetujui</p>
          <p className="mt-2 text-3xl font-semibold">{counts.approved ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-sm text-slate-400">Ditangguhkan</p>
          <p className="mt-2 text-3xl font-semibold">
            {counts.suspended ?? 0}
          </p>
        </div>
      </div>
    </main>
  );
}
