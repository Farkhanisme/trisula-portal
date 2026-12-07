import Link from "next/link";
import { notFound } from "next/navigation";
import {
  approveOrganizerAction,
  reactivateOrganizerAction,
  suspendOrganizerAction,
} from "@/actions/platform";
import { ResetPasswordForm } from "@/components/platform/ResetPasswordForm";
import {
  Alert,
  Badge,
  type BadgeTone,
  Button,
  EmptyState,
  Input,
  PageContainer,
  ResponsiveTable,
} from "@/components/ui";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { getOrganizerDetail } from "@/lib/organizer-admin";

const STATUS_LABEL: Record<string, string> = {
  pending: "Menunggu persetujuan",
  approved: "Disetujui",
  suspended: "Ditangguhkan",
};

const STATUS_TONE: Record<string, BadgeTone> = {
  pending: "warning",
  approved: "success",
  suspended: "danger",
};

const dangerInputClass =
  "min-h-11 w-full rounded-[10px] border border-danger/30 bg-surface px-3 py-2 text-base text-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-10 sm:text-sm";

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
    <PageContainer size="xwide">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Link
            className="text-sm text-primary-text underline-offset-4 hover:underline"
            href="/platform/penyelenggara"
          >
            ← Kembali ke daftar
          </Link>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {organizer.name}
          </h1>
          <p className="break-all font-mono text-xs text-muted">
            {organizer.slug}
          </p>
        </div>
        <Badge tone={STATUS_TONE[organizer.status] ?? "neutral"}>
          {STATUS_LABEL[organizer.status] ?? organizer.status}
        </Badge>
      </div>

      {error === "alasan" ? (
        <Alert tone="danger">Alasan penangguhan wajib diisi.</Alert>
      ) : null}

      {error === "dukungan" ? (
        <Alert tone="danger">Alasan akses dukungan wajib diisi.</Alert>
      ) : null}

      {supportGranted ? (
        <Alert tone="success">
          Akses dukungan baca-saja aktif selama 30 menit. Semua mutasi diblokir
          selama sesi ini.
        </Alert>
      ) : null}

      {organizer.suspended_reason ? (
        <Alert tone="danger">
          Alasan penangguhan: {organizer.suspended_reason}
        </Alert>
      ) : null}

      <div className="flex flex-wrap gap-3">
        {organizer.status === "pending" ? (
          <form action={approveOrganizerAction}>
            <input name="organizer_id" type="hidden" value={organizer.id} />
            <Button type="submit">Setujui organizer</Button>
          </form>
        ) : null}

        {organizer.status === "suspended" ? (
          <form action={reactivateOrganizerAction}>
            <input name="organizer_id" type="hidden" value={organizer.id} />
            <Button type="submit">Aktifkan kembali</Button>
          </form>
        ) : null}

        {organizer.status === "approved" ? (
          <form
            action={suspendOrganizerAction}
            className="flex w-full flex-wrap items-end gap-2 rounded-2xl border border-danger/20 bg-danger-soft p-3"
          >
            <input name="organizer_id" type="hidden" value={organizer.id} />
            <label className="w-72 max-w-full space-y-1 text-xs text-danger-foreground">
              <span className="block font-medium">Alasan penangguhan</span>
              <input
                className={dangerInputClass}
                name="reason"
                required
              />
            </label>
            <Button type="submit" variant="danger">
              Tangguhkan
            </Button>
          </form>
        ) : null}
      </div>

      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Akses dukungan</h2>
          <p className="text-sm text-muted">
            Masuk sebagai platform admin dengan akses baca-saja ke organizer ini
            selama 30 menit. Alasan wajib diisi dan dicatat pada audit log.
          </p>
        </div>
        <form
          action={`/platform/penyelenggara/${organizer.id}/dukungan`}
          className="flex w-full flex-wrap items-end gap-2"
          method="post"
        >
          <label className="w-80 max-w-full space-y-1 text-xs text-muted">
            <span className="block font-medium">Alasan akses</span>
            <Input name="reason" required />
          </label>
          <Button type="submit">Buka akses dukungan</Button>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Akun organizer</h2>
        <ResponsiveTable
          ariaLabel="Akun organizer"
          columns={[
            { key: "nama", header: "Nama", hideOnMobile: true },
            { key: "username", header: "Username", hideOnMobile: true },
            { key: "peran", header: "Peran", mobileLabel: "Peran" },
            { key: "aksi", header: "Aksi", hideOnMobile: true },
          ]}
          rows={members.map((member) => {
            const actions =
              member.role === "owner" ? (
                <ResetPasswordForm userId={member.userId} />
              ) : (
                <span className="text-xs text-muted">—</span>
              );

            return {
              key: member.userId,
              mobileTitle: (
                <>
                  {member.displayName}
                  <span className="mt-1 block break-all font-mono text-xs font-normal text-muted">
                    {member.username}
                  </span>
                </>
              ),
              cells: {
                nama: member.displayName,
                username: (
                  <span className="font-mono text-xs text-muted">
                    {member.username}
                  </span>
                ),
                peran: <span className="text-muted">{member.role}</span>,
                aksi: actions,
              },
              actions,
            };
          })}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Event</h2>
        {events.length === 0 ? (
          <EmptyState>Belum ada event.</EmptyState>
        ) : (
          <ul className="space-y-2">
            {events.map((event) => (
              <li
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm"
                key={event.id}
              >
                <span className="font-medium text-foreground">{event.name}</span>
                <span className="text-muted">{event.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </PageContainer>
  );
}
