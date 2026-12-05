import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui";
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
      <PageHeader
        description="Pantau status pengajuan, invoice, dan pembayaran."
        eyebrow="Akun"
        title="Pendaftaran saya"
      />

      {rows.length === 0 ? (
        <EmptyState>
          Belum ada pendaftaran.{" "}
          <Link
            className="text-primary-text underline-offset-4 hover:underline"
            href="/event"
          >
            Lihat event publik
          </Link>
          .
        </EmptyState>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-2 text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Event</th>
                <th className="px-4 py-3 font-medium">Pengajuan</th>
                <th className="px-4 py-3 font-medium">Invoice</th>
                <th className="px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3">
                    <Link
                      className="font-medium text-foreground underline-offset-4 hover:text-primary-text hover:underline"
                      href={`/akun/pendaftaran/${row.id}`}
                    >
                      {row.eventName}
                    </Link>
                    {row.teamName ? (
                      <span className="block text-xs text-muted">
                        {row.teamName}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-muted">
                    {SUBMISSION_STATUS[row.status] ?? row.status}
                  </td>
                  <td className="px-4 py-3 text-muted">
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
                        className="text-xs text-primary-text underline-offset-4 hover:underline"
                        href={`/akun/tagihan/${row.invoiceId}`}
                      >
                        Lihat tagihan
                      </Link>
                    ) : (
                      <span className="text-xs text-muted">—</span>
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