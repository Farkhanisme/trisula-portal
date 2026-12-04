import Link from "next/link";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { ForbiddenError, requireOrganizerMember } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { events } from "@/lib/db/schema";
import { listVerificationRows } from "@/lib/registration/verification-queries";

const SUBMISSION_STATUS: Record<string, string> = {
  draft: "Draft",
  submitted: "Diajukan",
  verified: "Terverifikasi",
  rejected: "Ditolak",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

const INVOICE_STATUS: Record<string, string> = {
  unpaid: "Belum dibayar",
  awaiting_verification: "Menunggu verifikasi",
  paid: "Lunas",
  rejected: "Ditolak",
  cancelled: "Dibatalkan",
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function VerificationQueuePage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  try {
    await requireOrganizerMember(id, `/org/event/${id}/verifikasi`);
  } catch (error) {
    if (error instanceof ForbiddenError) notFound();
    throw error;
  }
  const query = await searchParams;

  const db = getDb();
  const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);
  if (!event) {
    notFound();
  }

  const status = first(query.status) ?? "";
  const invoiceStatus = first(query.invoice) ?? "";
  const search = first(query.q) ?? "";

  const rows = await listVerificationRows(id, {
    status: status || undefined,
    invoiceStatus: invoiceStatus || undefined,
    search: search.trim() || undefined,
  });

  const inputClass =
    "rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-400";

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-6 py-12">
      <div className="space-y-2">
        <Link
          className="text-sm text-amber-300 underline-offset-4 hover:underline"
          href={`/org/event/${id}`}
        >
          ← Kembali ke event
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">
          Verifikasi pendaftaran
        </h1>
        <p className="text-slate-400">{event.name}</p>
      </div>

      {first(query.cancelled) ? (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
          Pengajuan berhasil dibatalkan.
        </p>
      ) : null}

      <form
        className="flex flex-wrap items-end gap-2 rounded-2xl border border-slate-800 bg-slate-900/40 p-4"
        method="get"
      >
        <label className="space-y-1 text-xs text-slate-300">
          <span className="block font-medium">Status pengajuan</span>
          <select className={inputClass} defaultValue={status} name="status">
            <option value="">Semua</option>
            {Object.entries(SUBMISSION_STATUS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs text-slate-300">
          <span className="block font-medium">Status invoice</span>
          <select className={inputClass} defaultValue={invoiceStatus} name="invoice">
            <option value="">Semua</option>
            {Object.entries(INVOICE_STATUS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs text-slate-300">
          <span className="block font-medium">Cari nama/NIK</span>
          <input className={inputClass} defaultValue={search} name="q" />
        </label>
        <button
          className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
          type="submit"
        >
          Terapkan
        </button>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-800 px-4 py-6 text-sm text-slate-400">
          Tidak ada pengajuan yang cocok.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-900/80 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Atlet</th>
                <th className="px-4 py-3 font-medium">Pengajuan</th>
                <th className="px-4 py-3 font-medium">Invoice</th>
                <th className="px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3 text-slate-100">{row.names}</td>
                  <td className="px-4 py-3 text-slate-300">
                    {SUBMISSION_STATUS[row.status] ?? row.status}
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    {row.invoiceStatus
                      ? `${INVOICE_STATUS[row.invoiceStatus] ?? row.invoiceStatus}${
                          row.amount != null
                            ? ` · Rp ${row.amount.toLocaleString("id-ID")}`
                            : ""
                        }`
                      : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      className="text-xs text-amber-300 underline-offset-4 hover:underline"
                      href={`/org/event/${id}/verifikasi/${row.id}`}
                    >
                      Detail
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}