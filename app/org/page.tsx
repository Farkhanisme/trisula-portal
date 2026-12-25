import Link from "next/link";
import { eq } from "drizzle-orm";
import { GlassPanel, PageContainer, PageHeader } from "@/components/ui";
import { requireOrganizerMember } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { organizers } from "@/lib/db/schema";

export default async function OrgDashboardPage() {
  const context = await requireOrganizerMember(undefined, "/org");
  const db = getDb();
  const [organizer] = await db
    .select()
    .from(organizers)
    .where(eq(organizers.id, context.organizerId))
    .limit(1);

  if (!organizer) {
    return (
      <PageContainer className="py-12" size="wide">
        <p className="text-muted">Organizer tidak ditemukan.</p>
      </PageContainer>
    );
  }

  if (organizer.status === "pending") {
    return (
      <PageContainer className="py-12">
        <div className="rounded-2xl border border-warning/30 bg-warning-soft p-6">
          <p className="text-sm font-medium uppercase tracking-[0.25em] text-warning-foreground">
            Menunggu persetujuan
          </p>
          <h1 className="mt-2 text-2xl font-semibold text-foreground">
            {organizer.name}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Akun organizer Anda sudah dibuat. Platform admin akan meninjau
            pendaftaran sebelum Anda bisa membuat event.
          </p>
        </div>
      </PageContainer>
    );
  }

  if (organizer.status !== "approved") {
    return (
      <PageContainer className="py-12">
        <div className="rounded-2xl border border-danger/30 bg-danger-soft p-6">
          <h1 className="text-2xl font-semibold text-foreground">
            {organizer.name}
          </h1>
          <p className="mt-3 text-sm text-danger-foreground">
            Organizer sedang ditangguhkan. Hubungi platform admin untuk
            informasi lebih lanjut.
          </p>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer size="xwide">
      <PageHeader
        description="Kelola event, kategori, dan verifikasi pendaftaran dari sini."
        eyebrow="Dashboard organizer"
        title={organizer.name}
      />

      <GlassPanel padding="md">
        <div className="grid gap-4 sm:grid-cols-2">
          <Link
            className="group rounded-2xl border border-border bg-surface p-5 transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md motion-reduce:transform-none"
            href="/org/event"
          >
            <p className="text-sm font-semibold text-foreground">Event</p>
            <p className="mt-1 text-sm text-muted">
              Buat event, atur kategori, dan publikasikan.
            </p>
          </Link>
          <Link
            className="group rounded-2xl border border-border bg-surface p-5 transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md motion-reduce:transform-none"
            href="/akun"
          >
            <p className="text-sm font-semibold text-foreground">Akun</p>
            <p className="mt-1 text-sm text-muted">
              Kelola password dan identitas akun Anda.
            </p>
          </Link>
        </div>
      </GlassPanel>
    </PageContainer>
  );
}
