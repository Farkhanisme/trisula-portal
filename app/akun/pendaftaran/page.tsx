import Link from "next/link";
import { EmptyState, PageContainer, PageHeader, ResponsiveTable } from "@/components/ui";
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
    <PageContainer size="wide">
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
        <ResponsiveTable
          ariaLabel="Pendaftaran saya"
          columns={[
            { key: "event", header: "Event", hideOnMobile: true },
            { key: "status", header: "Pengajuan", mobileLabel: "Pengajuan" },
            { key: "invoice", header: "Invoice", mobileLabel: "Invoice" },
            { key: "aksi", header: "Aksi", hideOnMobile: true },
          ]}
          rows={rows.map((row) => {
            const actions = row.invoiceId ? (
              <Link
                className="text-xs text-primary-text underline-offset-4 hover:underline"
                href={`/akun/tagihan/${row.invoiceId}`}
              >
                Lihat tagihan
              </Link>
            ) : (
              <span className="text-xs text-muted">—</span>
            );

            return {
              key: row.id,
              mobileTitle: (
                <>
                  {row.eventName}
                  {row.teamName ? (
                    <span className="block text-xs font-normal text-muted">
                      {row.teamName}
                    </span>
                  ) : null}
                </>
              ),
              cells: {
                event: (
                  <>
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
                  </>
                ),
                status: (
                  <span className="text-muted">
                    {SUBMISSION_STATUS[row.status] ?? row.status}
                  </span>
                ),
                invoice: (
                  <span className="break-all text-muted">
                    {row.invoiceStatus
                      ? `${INVOICE_STATUS[row.invoiceStatus] ?? row.invoiceStatus}${
                          row.invoiceAmount != null
                            ? ` · Rp ${row.invoiceAmount.toLocaleString("id-ID")}`
                            : ""
                        }`
                      : "—"}
                  </span>
                ),
                aksi: actions,
              },
              actions,
            };
          })}
        />
      )}
    </PageContainer>
  );
}