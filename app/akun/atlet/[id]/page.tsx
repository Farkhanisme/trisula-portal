import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { deleteAthleteAction, updateAthleteAction } from "@/actions/athletes";
import {
  Alert,
  Button,
  Card,
  Field,
  Input,
  PageContainer,
  Select,
  Textarea,
  buttonClasses,
} from "@/components/ui";
import { requireUser } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { athlete_profiles } from "@/lib/db/schema";

const MESSAGES: Record<string, { tone: "ok" | "error"; text: string }> = {
  updated: { tone: "ok", text: "Profil atlet berhasil diperbarui." },
  validasi: {
    tone: "error",
    text: "Data atlet tidak valid. NIK 16 digit, tanggal lahir, dan alamat wajib diisi. Nomor KK opsional, tetapi jika diisi harus 16 digit.",
  },
  duplikat: { tone: "error", text: "NIK sudah terdaftar pada akun ini." },
  dipakai: {
    tone: "error",
    text: "Profil sudah dipakai pada pendaftaran dan tidak bisa dihapus.",
  },
  gagal: { tone: "error", text: "Aksi gagal. Coba lagi." },
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AthleteDetailPage({
  params,
  searchParams,
}: PageProps) {
  const auth = await requireUser("/akun/atlet");
  const { id } = await params;
  const query = await searchParams;

  const db = getDb();
  const [athlete] = await db
    .select()
    .from(athlete_profiles)
    .where(
      and(
        eq(athlete_profiles.id, id),
        eq(athlete_profiles.user_id, auth.user.id),
      ),
    )
    .limit(1);

  if (!athlete) {
    notFound();
  }

  const messageKey = first(query.updated)
    ? "updated"
    : first(query.error);
  const message = messageKey ? MESSAGES[messageKey] : undefined;

  return (
    <PageContainer size="narrow">
      <div className="space-y-2">
        <Link
          className="text-sm text-primary-text underline-offset-4 hover:underline"
          href="/akun/atlet"
        >
          ← Kembali ke daftar atlet
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {athlete.nama}
        </h1>
      </div>

      {message ? (
        <Alert tone={message.tone === "ok" ? "success" : "danger"}>
          {message.text}
        </Alert>
      ) : null}

      <Card>
        <form
          action={updateAthleteAction}
          className="grid gap-4 sm:grid-cols-2"
        >
          <input name="athlete_id" type="hidden" value={athlete.id} />
          <Field className="sm:col-span-2" htmlFor="nama" label="Nama lengkap">
            <Input
              defaultValue={athlete.nama}
              id="nama"
              name="nama"
              required
            />
          </Field>
          <Field htmlFor="nik" label="NIK (16 digit)">
            <Input
              defaultValue={athlete.nik}
              id="nik"
              inputMode="numeric"
              maxLength={16}
              minLength={16}
              name="nik"
              pattern="\d{16}"
              required
            />
          </Field>
          <Field htmlFor="no_kk" label="Nomor KK (opsional)">
            <Input
              defaultValue={athlete.no_kk ?? ""}
              id="no_kk"
              inputMode="numeric"
              maxLength={16}
              minLength={16}
              name="no_kk"
              pattern="\d{16}"
            />
          </Field>
          <Field htmlFor="jenkel" label="Jenis kelamin">
            <Select
              defaultValue={athlete.jenkel}
              id="jenkel"
              name="jenkel"
              required
            >
              <option value="Putra">Putra</option>
              <option value="Putri">Putri</option>
            </Select>
          </Field>
          <Field htmlFor="ttl" label="Tempat/tanggal lahir">
            <Input
              defaultValue={athlete.ttl}
              id="ttl"
              name="ttl"
              required
            />
          </Field>
          <Field htmlFor="tanggal_lahir" label="Tanggal lahir">
            <Input
              defaultValue={athlete.tanggal_lahir ?? ""}
              id="tanggal_lahir"
              max={new Date().toISOString().slice(0, 10)}
              name="tanggal_lahir"
              required
              type="date"
            />
          </Field>
          <Field htmlFor="sekolah" label="Sekolah (opsional)">
            <Input
              defaultValue={athlete.sekolah ?? ""}
              id="sekolah"
              name="sekolah"
            />
          </Field>
          <Field
            htmlFor="kelas_sekolah"
            label="Kelas sekolah (1–6; relatif jenjang)"
          >
            <Select
              defaultValue={athlete.kelas_sekolah ?? ""}
              id="kelas_sekolah"
              name="kelas_sekolah"
            >
              <option value="">— kosong —</option>
              {[1, 2, 3, 4, 5, 6].map((kelas) => (
                <option key={kelas} value={kelas}>
                  Kelas {kelas}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            className="sm:col-span-2"
            htmlFor="alamat"
            label="Alamat lengkap"
          >
            <Textarea
              defaultValue={athlete.alamat ?? ""}
              id="alamat"
              maxLength={500}
              minLength={10}
              name="alamat"
              required
              rows={3}
            />
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit">Simpan perubahan</Button>
          </div>
        </form>
      </Card>

      <form
        action={deleteAthleteAction}
        className="flex items-center justify-between gap-3 rounded-2xl border border-danger/20 bg-danger-soft p-4"
      >
        <input name="athlete_id" type="hidden" value={athlete.id} />
        <p className="text-sm text-danger-foreground">
          Hapus profil ini jika belum dipakai pada pendaftaran.
        </p>
        <button
          className={buttonClasses({
            variant: "danger",
            className: "rounded-full!",
          })}
          type="submit"
        >
          Hapus atlet
        </button>
      </form>
    </PageContainer>
  );
}