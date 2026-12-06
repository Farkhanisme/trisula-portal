import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import {
  updateOrganizerProfileAction,
  uploadOrganizerLogoAction,
} from "@/actions/organizer";
import { Alert, Button, Input, PageContainer, PageHeader, Textarea } from "@/components/ui";
import { requireOrganizerMember } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { organizers } from "@/lib/db/schema";

const MESSAGES: Record<string, { tone: "ok" | "error"; text: string }> = {
  updated: { tone: "ok", text: "Profil organizer berhasil diperbarui." },
  logo: { tone: "ok", text: "Logo organizer berhasil diperbarui." },
  owner: {
    tone: "error",
    text: "Hanya owner yang boleh mengubah profil organizer.",
  },
  ukuran: { tone: "error", text: "Logo maksimal 2 MB." },
  mime: {
    tone: "error",
    text: "Logo harus berupa JPEG, PNG, atau WebP.",
  },
  file: { tone: "error", text: "Pilih file logo terlebih dahulu." },
  gagal: { tone: "error", text: "Perubahan profil gagal. Coba lagi." },
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function OrganizerProfilePage({ searchParams }: PageProps) {
  const context = await requireOrganizerMember(undefined, "/org/profil");
  if (context.isSupport || context.membership?.role !== "owner") {
    redirect("/org");
  }

  const query = await searchParams;
  const messageKey = first(query.updated)
    ? "updated"
    : first(query.logo)
      ? "logo"
      : first(query.error);
  const message = messageKey ? MESSAGES[messageKey] : undefined;

  const db = getDb();
  const [organizer] = await db
    .select()
    .from(organizers)
    .where(eq(organizers.id, context.organizerId))
    .limit(1);

  if (!organizer) {
    redirect("/org");
  }

  return (
    <PageContainer className="space-y-8" size="wide">
      <PageHeader
        description="Informasi ini tampil pada halaman publik event Anda."
        eyebrow="Organizer"
        title="Profil organizer"
      />

      {message ? (
        <Alert tone={message.tone === "ok" ? "success" : "danger"}>
          {message.text}
        </Alert>
      ) : null}

      <section className="space-y-4 rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-lg font-semibold text-foreground">Logo</h2>
        <div className="flex flex-wrap items-center gap-4">
          {organizer.logo_file_id ? (
            <img
              alt={`Logo ${organizer.name}`}
              className="h-20 w-20 rounded-xl border border-border object-contain"
              src={`/api/files/${organizer.logo_file_id}`}
            />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted">
              Belum ada
            </div>
          )}
          <form
            action={uploadOrganizerLogoAction}
            className="flex w-full flex-wrap items-center gap-2 sm:w-auto"
          >
            <input
              accept="image/jpeg,image/png,image/webp"
              className="w-full text-sm text-muted file:mr-3 file:rounded-full file:border-0 file:bg-surface-2 file:px-3 file:py-2 file:text-sm file:text-foreground sm:w-auto"
              name="logo"
              required
              type="file"
            />
            <Button type="submit" variant="secondary">
              Unggah logo
            </Button>
          </form>
        </div>
        <p className="text-xs text-muted">
          Maksimal 2 MB, format JPEG, PNG, atau WebP.
        </p>
      </section>

      <section className="space-y-4 rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-lg font-semibold text-foreground">Informasi</h2>
        <form action={updateOrganizerProfileAction} className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-muted">
            <span className="block font-medium text-foreground">
              Nama organizer
            </span>
            <Input defaultValue={organizer.name} name="name" required />
          </label>
          <label className="space-y-1 text-xs text-muted">
            <span className="block font-medium text-foreground">
              Nama kontak
            </span>
            <Input defaultValue={organizer.contact_name ?? ""} name="contact_name" />
          </label>
          <label className="space-y-1 text-xs text-muted">
            <span className="block font-medium text-foreground">
              Telepon kontak
            </span>
            <Input
              defaultValue={organizer.contact_phone ?? ""}
              name="contact_phone"
            />
          </label>
          <label className="space-y-1 text-xs text-muted">
            <span className="block font-medium text-foreground">
              Email kontak
            </span>
            <Input
              defaultValue={organizer.contact_email ?? ""}
              name="contact_email"
              type="email"
            />
          </label>
          <label className="space-y-1 text-xs text-muted sm:col-span-2">
            <span className="block font-medium text-foreground">Deskripsi</span>
            <Textarea
              defaultValue={organizer.description ?? ""}
              name="description"
            />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit">Simpan profil</Button>
          </div>
        </form>
      </section>
    </PageContainer>
  );
}
