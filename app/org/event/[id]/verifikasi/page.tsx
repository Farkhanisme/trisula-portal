import Link from "next/link";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import {
  Alert,
  Badge,
  type BadgeTone,
  Button,
  EmptyState,
} from "@/components/ui";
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

const SUBMISSION_TONE: Record<string, BadgeTone> = {
  draft: "neutral",
  submitted: "warning",
  verified: "success",
  rejected: "danger",
  completed: "info",
  cancelled: "neutral",
};

const INVOICE_STATUS: Record<string, string> = {
  unpaid: "Belum dibayar",
  awaiting_verification: "Menunggu verifikasi",
  paid: "Lunas",
  rejected: "Ditolak",
  cancelled: "Dibatalkan",
};

const INVOICE_TONE: Record<string, BadgeTone> = {
  unpaid: "warning",
  awaiting_verification: "warning",
  paid: "success",
  rejected: "danger",
  cancelled: "neutral",
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const fieldClass =
  "rounded-[10px] border border-border bg-surface px-3 py-2 text-sm text-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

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

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-6 py-12">
      <div className="space-y-2">
        <Link
          className="text-sm text-primary-text underline-offset-4 hover:underline"
          href={`/org/event/${id}`}
        >
          ← Kembali ke event
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Verifikasi pendaftaran
        </h1>
        <p className="text-muted">{event.name}</p>
      </div>

      {first(query.cancelled) ? (
        <Alert tone="success">Pengajuan berhasil dibatalkan.</Alert>
      ) : null}

      <form
        className="flex flex-wrap items-end gap-2 rounded-2xl border border-border bg-surface p-4"
        method="get"
      >
        <label className="space-y-1 text-xs text-muted">
          <span className="block font-medium text-foreground">
            Status pengajuan
          </span>
          <select className={fieldClass} defaultValue={status} name="status">
            <option value="">Semua</option>
            {Object.entries(SUBMISSION_STATUS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs text-muted">
          <span className="block font-medium text-foreground">
            Status invoice
          </span>
          <select className={fieldClass} defaultValue={invoiceStatus} name="invoice">
            <option value="">Semua</option>
            {Object.entries(INVOICE_STATUS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs text-muted">
          <span className="block font-medium text-foreground">
            Cari nama/NIK
          </span>
          <input className={fieldClass} defaultValue={search} name="q" />
        </label>
        <Button type="submit">Terapkan</Button>
      </form>

      {rows.length === 0 ? (
        <EmptyState>Tidak ada pengajuan yang cocok.</EmptyState>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-2 text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Atlet</th>
                <th className="px-4 py-3 font-medium">Pengajuan</th>
                <th className="px-4 py-3 font-medium">Invoice</th>
                <th className="px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3 text-foreground">
                    {row.names}
                    {row.teamName ? (
                      <span className="block text-xs text-muted">
                        {row.teamName}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={SUBMISSION_TONE[row.status] ?? "neutral"}>
                      {SUBMISSION_STATUS[row.status] ?? row.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    {row.invoiceStatus ? (
                      <span className="flex flex-wrap items-center gap-1">
                        <Badge
                          tone={INVOICE_TONE[row.invoiceStatus] ?? "neutral"}
                        >
                          {INVOICE_STATUS[row.invoiceStatus] ?? row.invoiceStatus}
                        </Badge>
                        {row.amount != null ? (
                          <span className="text-muted">
                            · Rp {row.amount.toLocaleString("id-ID")}
                          </span>
                        ) : null}
                      </span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      className="text-xs text-primary-text underline-offset-4 hover:underline"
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
