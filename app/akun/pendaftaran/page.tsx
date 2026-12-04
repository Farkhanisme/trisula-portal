import Link from "next/link";
import { requireUser } from "@/lib/auth/guards";
import { listUserSubmissions } from "@/lib/registration/queries";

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

export default async function MyRegistrationsPage() {
  const auth = await requireUser("/akun/pendaftaran");
  const rows = await listUserSubmissions(auth.user.id);

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-6 py-12">
      <div className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-amber-400">
          Akun
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Pendaftaran saya
        </h1>
        <p className="text-slate-400">
          Pantau status pengajuan, invoice, dan pembayaran.
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-800 px-4 py-6 text-sm text-slate-400">
          Belum ada pendaftaran.{" "}
          <Link
            className="text-amber-300 underline-offset-4 hover:underline"
            href="/event"
          >
            Lihat event publik
          </Link>
          .
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-900/80 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Event</th>
                <th className="px-4 py-3 font-medium">Pengajuan</th>
                <th className="px-4 py-3 font-medium">Invoice</th>
                <th className="px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3">
                    <Link
                      className="font-medium text-slate-100 underline-offset-4 hover:text-amber-300 hover:underline"
                      href={`/akun/pendaftaran/${row.id}`}
                    >
                      {row.eventName}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    {SUBMISSION_STATUS[row.status] ?? row.status}
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    {row.invoiceStatus
                      ? `${INVOICE_STATUS[row.invoiceStatus] ?? row.invoiceStatus}${
                          row.invoiceAmount != null
                            ? ` · Rp ${row.invoiceAmount.toLocaleString("id-ID")}`
                            : ""
                        }`
                      : "—"}
                  </td>
                  <td className="px-4 py-3">
                    {row.invoiceId ? (
                      <Link
                        className="text-xs text-amber-300 underline-offset-4 hover:underline"
                        href={`/akun/tagihan/${row.invoiceId}`}
                      >
                        Lihat tagihan
                      </Link>
                    ) : (
                      <span className="text-xs text-slate-500">—</span>
                    )}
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