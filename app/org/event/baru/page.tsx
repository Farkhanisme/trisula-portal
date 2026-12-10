import Link from "next/link";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { createEventAction } from "@/actions/events";
import { Alert, Button, Input, PageContainer, Select, Textarea } from "@/components/ui";
import { requireOrganizerMember } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { organizers } from "@/lib/db/schema";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function NewEventPage({ searchParams }: PageProps) {
  const context = await requireOrganizerMember(undefined, "/org/event/baru");
  if (context.isSupport) {
    redirect("/org/event");
  }

  const query = await searchParams;
  const error = first(query.error);

  const db = getDb();
  const [organizer] = await db
    .select({ status: organizers.status })
    .from(organizers)
    .where(eq(organizers.id, context.organizerId))
    .limit(1);

  if (organizer?.status !== "approved") {
    redirect("/org/event?error=pending");
  }

  const labelClass = "space-y-1 text-xs text-muted";

  return (
    <PageContainer size="wide">
      <div className="space-y-2">
        <Link
          className="text-sm text-primary-text underline-offset-4 hover:underline"
          href="/org/event"
        >
          ← Kembali ke daftar event
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Buat event
        </h1>
        <p className="text-muted">
          Event dibuat sebagai draft. Publikasikan setelah kategori dan biaya
          lengkap.
        </p>
      </div>

      {error === "pending" ? (
        <Alert tone="danger">Organizer belum disetujui.</Alert>
      ) : null}
      {error === "slug" ? (
        <Alert tone="danger">Slug event sudah dipakai.</Alert>
      ) : null}
      {error === "validasi" ? (
        <Alert tone="danger">Nama event wajib diisi.</Alert>
      ) : null}

      <form
        action={createEventAction}
        className="grid gap-4 rounded-2xl border border-border bg-surface p-5 sm:grid-cols-2"
      >
        <label className={labelClass}>
          <span className="block font-medium text-foreground">Nama event</span>
          <Input name="name" required />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">
            Slug (opsional)
          </span>
          <Input name="slug" placeholder="otomatis dari nama" />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">
            Tanggal mulai
          </span>
          <Input name="event_date" type="date" />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">
            Tanggal selesai
          </span>
          <Input name="event_end_date" type="date" />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">Lokasi</span>
          <Input name="venue" />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">Kota</span>
          <Input name="city" />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">
            Nama kontak
          </span>
          <Input name="contact_name" />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">
            Telepon kontak
          </span>
          <Input name="contact_phone" />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">
            Pendaftaran dibuka
          </span>
          <Input name="registration_open_at" type="datetime-local" />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">
            Pendaftaran ditutup
          </span>
          <Input name="registration_close_at" type="datetime-local" />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">
            Biaya per entry (Rp)
          </span>
          <Input min={0} name="fee_per_entry" type="number" />
        </label>
        <label className={labelClass}>
          <span className="block font-medium text-foreground">
            Cakupan pendaftaran
          </span>
          <Select defaultValue="open" name="registration_scope">
            <option value="open">Bebas lintas kategori</option>
            <option value="single_entry">Hanya satu entri per atlet</option>
          </Select>
          <span className="block text-xs text-muted">
            Bebas: atlet boleh ikut tanding dan seni sekaligus. Satu entri: atlet
            hanya boleh terdaftar di satu kelas tanding atau satu kategori seni.
          </span>
        </label>
        <label className={labelClass + " sm:col-span-2"}>
          <span className="block font-medium text-foreground">
            Surat rekomendasi kontingen
          </span>
          <Select defaultValue="0" name="recommendation_letter_required">
            <option value="0">Opsional</option>
            <option value="1">Wajib diunggah</option>
          </Select>
          <span className="block text-xs text-muted">
            Satu surat berlaku untuk semua atlet dalam satu pengajuan.
          </span>
        </label>
        <label className={labelClass + " sm:col-span-2"}>
          <span className="block font-medium text-foreground">Deskripsi</span>
          <Textarea name="description" rows={3} />
        </label>
        <label className={labelClass + " sm:col-span-2"}>
          <span className="block font-medium text-foreground">Aturan</span>
          <Textarea name="rules_text" rows={3} />
        </label>
        <div className="sm:col-span-2">
          <Button type="submit">Simpan event</Button>
        </div>
      </form>
    </PageContainer>
  );
}
