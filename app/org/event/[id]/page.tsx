import Link from "next/link";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import {
  archiveEventAction,
  closeRegistrationAction,
  finishEventAction,
  publishEventAction,
  updateEventAction,
} from "@/actions/events";
import { requireOrganizerMember } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { events } from "@/lib/db/schema";
import { LogoUpload } from "@/components/event/LogoUpload";
import { PosterUpload } from "@/components/event/PosterUpload";
import {
  Alert,
  Badge,
  type BadgeTone,
  Button,
  buttonClasses,
  Input,
  PageContainer,
  PageHeader,
  Select,
  Textarea,
} from "@/components/ui";

const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  published: "Publikasi",
  registration_closed: "Pendaftaran ditutup",
  finished: "Selesai",
  archived: "Arsip",
};

const STATUS_TONE: Record<string, BadgeTone> = {
  draft: "neutral",
  published: "success",
  registration_closed: "warning",
  finished: "info",
  archived: "neutral",
};

const MESSAGES: Record<string, { tone: "ok" | "error"; text: string }> = {
  updated: { tone: "ok", text: "Event berhasil diperbarui." },
  published: { tone: "ok", text: "Event berhasil dipublikasikan." },
  closed: { tone: "ok", text: "Pendaftaran event ditutup." },
  finished: { tone: "ok", text: "Event ditandai selesai." },
  archived: { tone: "ok", text: "Event diarsipkan." },
  logo: { tone: "ok", text: "Logo event berhasil diperbarui." },
  slug: { tone: "error", text: "Slug event sudah dipakai." },
  transisi: { tone: "error", text: "Transisi status tidak diizinkan." },
  publish: {
    tone: "error",
    text: "Event belum memenuhi syarat publikasi (kategori, biaya, jendela pendaftaran, atau logo).",
  },
  logo_file: { tone: "error", text: "Pilih file logo terlebih dahulu." },
  logo_ukuran: { tone: "error", text: "Logo maksimal 2 MB." },
  logo_mime: {
    tone: "error",
    text: "Logo harus berupa JPEG, PNG, atau WebP.",
  },
  poster: { tone: "ok", text: "Poster event berhasil diperbarui." },
  poster_file: { tone: "error", text: "Pilih file poster terlebih dahulu." },
  poster_ukuran: { tone: "error", text: "Poster maksimal 4 MB." },
  poster_mime: {
    tone: "error",
    text: "Poster harus berupa JPEG, PNG, atau WebP.",
  },
  akses: { tone: "error", text: "Anda tidak berhak mengelola event ini." },
  gagal: { tone: "error", text: "Aksi event gagal. Coba lagi." },
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function localInput(value: string | null): string {
  return value ? value.slice(0, 16) : "";
}

export default async function EventDetailPage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  const context = await requireOrganizerMember(id, `/org/event/${id}`);
  const query = await searchParams;

  const messageKey = [
    "updated",
    "published",
    "closed",
    "finished",
    "archived",
    "logo",
    "poster",
  ]
    .find((key) => first(query[key]))
    ?? first(query.error);
  const message = messageKey ? MESSAGES[messageKey] : undefined;

  const db = getDb();
  const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);

  if (!event) {
    redirect("/org/event");
  }

  const editable = event.status === "draft" || event.status === "published";
  const labelClass = "space-y-1 text-xs text-muted";

  return (
    <PageContainer size="wide">
      <PageHeader
        back={
          <Link
            className="text-sm text-primary-text underline-offset-4 hover:underline"
            href="/org/event"
          >
            ← Kembali ke daftar event
          </Link>
        }
        description={
          <span className="break-all font-mono text-xs text-muted">
            {event.slug}
          </span>
        }
        title={
          <span className="flex flex-wrap items-center gap-3">
            {event.name}
            <Badge tone={STATUS_TONE[event.status] ?? "neutral"}>
              {STATUS_LABEL[event.status] ?? event.status}
            </Badge>
          </span>
        }
      />

      {message ? (
        <Alert tone={message.tone === "ok" ? "success" : "danger"}>
          {message.text}
        </Alert>
      ) : null}

      {!context.isSupport ? (
        <div className="flex flex-wrap gap-2">
          {event.status === "draft" ? (
            <form action={publishEventAction}>
              <input name="event_id" type="hidden" value={event.id} />
              <Button type="submit">Publikasikan</Button>
            </form>
          ) : null}
          {event.status === "published" ? (
            <form action={closeRegistrationAction}>
              <input name="event_id" type="hidden" value={event.id} />
              <Button type="submit" variant="secondary">
                Tutup pendaftaran
              </Button>
            </form>
          ) : null}
          {event.status === "registration_closed" ? (
            <form action={finishEventAction}>
              <input name="event_id" type="hidden" value={event.id} />
              <Button type="submit" variant="secondary">
                Tandai selesai
              </Button>
            </form>
          ) : null}
          {event.status === "finished" ? (
            <form action={archiveEventAction}>
              <input name="event_id" type="hidden" value={event.id} />
              <Button type="submit" variant="secondary">
                Arsipkan
              </Button>
            </form>
          ) : null}
        </div>
      ) : null}

      <LogoUpload
        disabled={context.isSupport || event.status === "archived"}
        eventId={event.id}
        logoFileId={event.logo_file_id}
      />

      <PosterUpload
        disabled={context.isSupport || event.status === "archived"}
        eventId={event.id}
        posterFileId={event.poster_file_id}
      />

      <form
        action={updateEventAction}
        className="grid gap-4 rounded-2xl border border-border bg-surface p-5 sm:grid-cols-2"
      >
        <input name="event_id" type="hidden" value={event.id} />
        <label className={labelClass}>
          <span className="block font-medium text-foreground">Nama event</span>
          <Input
            defaultValue={event.name}
            disabled={!editable}
            name="name"
            required
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">Slug</span>
          <Input
            defaultValue={event.slug}
            disabled={!editable}
            name="slug"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">
            Tanggal mulai
          </span>
          <Input
            defaultValue={event.event_date ?? ""}
            disabled={!editable}
            name="event_date"
            type="date"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">
            Tanggal selesai
          </span>
          <Input
            defaultValue={event.event_end_date ?? ""}
            disabled={!editable}
            name="event_end_date"
            type="date"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">Lokasi</span>
          <Input
            defaultValue={event.venue ?? ""}
            disabled={!editable}
            name="venue"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">Kota</span>
          <Input
            defaultValue={event.city ?? ""}
            disabled={!editable}
            name="city"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">
            Nama kontak
          </span>
          <Input
            defaultValue={event.contact_name ?? ""}
            disabled={!editable}
            name="contact_name"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">
            Telepon kontak
          </span>
          <Input
            defaultValue={event.contact_phone ?? ""}
            disabled={!editable}
            name="contact_phone"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">
            Pendaftaran dibuka
          </span>
          <Input
            defaultValue={localInput(event.registration_open_at)}
            disabled={!editable}
            name="registration_open_at"
            type="datetime-local"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">
            Pendaftaran ditutup
          </span>
          <Input
            defaultValue={localInput(event.registration_close_at)}
            disabled={!editable}
            name="registration_close_at"
            type="datetime-local"
          />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">
            Biaya per entry (Rp)
          </span>
          <Input
            defaultValue={event.fee_per_entry}
            disabled={!editable}
            min={0}
            name="fee_per_entry"
            type="number"
          />
        </label>
        <label className={labelClass + " sm:col-span-2"}>
          <span className="block font-medium text-foreground">
            Surat rekomendasi kontingen
          </span>
          <Select
            defaultValue={String(event.recommendation_letter_required)}
            disabled={!editable || Boolean(event.config_frozen_at)}
            name="recommendation_letter_required"
          >
            <option value="0">Opsional</option>
            <option value="1">Wajib diunggah</option>
          </Select>
          <span className="block text-xs text-muted">
            {event.config_frozen_at
              ? "Tidak dapat diubah setelah ada pendaftaran."
              : "Satu surat berlaku untuk semua atlet dalam satu pengajuan."}
          </span>
        </label>
        <label className={labelClass + " sm:col-span-2"}>
          <span className="block font-medium text-foreground">Deskripsi</span>
          <Textarea
            defaultValue={event.description ?? ""}
            disabled={!editable}
            name="description"
            rows={3}
          />
        </label>
        <label className={labelClass + " sm:col-span-2"}>
          <span className="block font-medium text-foreground">Aturan</span>
          <Textarea
            defaultValue={event.rules_text ?? ""}
            disabled={!editable}
            name="rules_text"
            rows={3}
          />
        </label>
        {editable && !context.isSupport ? (
          <div className="sm:col-span-2">
            <Button type="submit">Simpan perubahan</Button>
          </div>
        ) : null}
      </form>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-5">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            Kategori &amp; biaya
          </h2>
          <p className="mt-1 text-sm text-muted">
            Kelola kategori usia, kelas tanding, kategori seni, dan mode seni.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            className={buttonClasses({ variant: "secondary" })}
            href={`/org/event/${event.id}/kategori`}
          >
            Buka konfigurasi
          </Link>
          <Link
            className={buttonClasses({ variant: "secondary" })}
            href={`/org/event/${event.id}/verifikasi`}
          >
            Verifikasi pendaftaran
          </Link>
          <Link
            className={buttonClasses({ variant: "secondary" })}
            href={`/org/event/${event.id}/ekspor`}
          >
            Ekspor paket
          </Link>
          <Link
            className={buttonClasses({ variant: "secondary" })}
            href={`/org/event/${event.id}/audit`}
          >
            Audit
          </Link>
        </div>
      </section>
    </PageContainer>
  );
}
