import Link from "next/link";
import { createAthleteAction } from "@/actions/athletes";
import { Alert, Button, Card, Field, Input, PageContainer, Select, Textarea } from "@/components/ui";
import { requireUser } from "@/lib/auth/guards";

const MESSAGES: Record<string, string> = {
  validasi:
    "Periksa kembali data: nama, NIK 16 digit, jenkel, tanggal lahir, dan alamat wajib diisi. Nomor KK opsional, tetapi jika diisi harus 16 digit.",
  duplikat: "NIK sudah terdaftar pada akun ini.",
  gagal: "Gagal menyimpan profil. Coba lagi.",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function NewAthletePage({ searchParams }: PageProps) {
  await requireUser("/akun/atlet/baru");
  const query = await searchParams;
  const message = MESSAGES[first(query.error) ?? ""];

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
          Tambah atlet
        </h1>
      </div>

      {message ? <Alert tone="danger">{message}</Alert> : null}

      <Card>
        <form
          action={createAthleteAction}
          className="grid gap-4 sm:grid-cols-2"
        >
          <Field className="sm:col-span-2" htmlFor="nama" label="Nama lengkap">
            <Input id="nama" name="nama" required />
          </Field>
          <Field htmlFor="nik" label="NIK (16 digit)">
            <Input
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
              id="no_kk"
              inputMode="numeric"
              maxLength={16}
              minLength={16}
              name="no_kk"
              pattern="\d{16}"
            />
          </Field>
          <Field htmlFor="jenkel" label="Jenis kelamin">
            <Select id="jenkel" name="jenkel" required>
              <option value="Putra">Putra</option>
              <option value="Putri">Putri</option>
            </Select>
          </Field>
          <Field htmlFor="ttl" label="Tempat/tanggal lahir">
            <Input
              id="ttl"
              name="ttl"
              placeholder="Bandung, 01-01-2010"
              required
            />
          </Field>
          <Field htmlFor="tanggal_lahir" label="Tanggal lahir">
            <Input
              id="tanggal_lahir"
              max={new Date().toISOString().slice(0, 10)}
              name="tanggal_lahir"
              required
              type="date"
            />
          </Field>
          <Field htmlFor="sekolah" label="Sekolah (opsional)">
            <Input id="sekolah" name="sekolah" />
          </Field>
          <Field
            htmlFor="kelas_sekolah"
            label="Kelas sekolah (1–6; relatif jenjang)"
          >
            <Select defaultValue="" id="kelas_sekolah" name="kelas_sekolah">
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
              id="alamat"
              maxLength={500}
              minLength={10}
              name="alamat"
              required
              rows={3}
            />
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit">Simpan atlet</Button>
          </div>
        </form>
      </Card>
    </PageContainer>
  );
}
