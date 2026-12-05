import Link from "next/link";
import { eq } from "drizzle-orm";
import { PageHeader } from "@/components/ui";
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
      <main className="mx-auto max-w-4xl px-6 py-12">
        <p className="text-muted">Organizer tidak ditemukan.</p>
      </main>
    );
  }

  if (organizer.status === "pending") {
    return (
      <main className="mx-auto max-w-3xl px-6 py-12">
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
      </main>
    );
  }

  if (organizer.status !== "approved") {
    return (
      <main className="mx-auto max-w-3xl px-6 py-12">
        <div className="rounded-2xl border border-danger/30 bg-danger-soft p-6">
          <h1 className="text-2xl font-semibold text-foreground">
            {organizer.name}
          </h1>
          <p className="mt-3 text-sm text-danger-foreground">
            Organizer sedang ditangguhkan. Hubungi platform admin untuk
            informasi lebih lanjut.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-6 py-12">
      <PageHeader
        description="Kelola event, kategori, dan verifikasi pendaftaran dari sini."
        eyebrow="Dashboard organizer"
        title={organizer.name}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          className="rounded-2xl border border-border bg-surface p-5 transition hover:border-primary/50"
          href="/org/event"
        >
          <p className="text-sm font-semibold text-foreground">Event</p>
          <p className="mt-1 text-sm text-muted">
            Buat event, atur kategori, dan publikasikan.
          </p>
        </Link>
        <Link
          className="rounded-2xl border border-border bg-surface p-5 transition hover:border-primary/50"
          href="/akun"
        >
          <p className="text-sm font-semibold text-foreground">Akun</p>
          <p className="mt-1 text-sm text-muted">
            Kelola password dan identitas akun Anda.
          </p>
        </Link>
      </div>
    </main>
  );
}
