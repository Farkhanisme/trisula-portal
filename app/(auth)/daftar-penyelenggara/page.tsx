import Link from "next/link";
import { registerOrganizerAction } from "@/actions/auth";
import { Alert, Button, Field, Input } from "@/components/ui";

const ERRORS: Record<string, string> = {
  username: "Username 3–30 karakter: huruf kecil, angka, titik, garis bawah, atau strip.",
  "username-terpakai": "Username sudah dipakai. Pilih username lain.",
  password: "Password minimal 8 karakter.",
  nama: "Nama penanggung jawab wajib diisi.",
  organisasi: "Nama organisasi wajib diisi.",
  gagal: "Pendaftaran gagal. Coba lagi atau hubungi platform admin.",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function DaftarPenyelenggaraPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const error = first(params.error);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold sm:text-xl">Daftar penyelenggara</h2>
        <p className="text-sm text-muted">
          Organizer baru berstatus menunggu persetujuan platform admin.
        </p>
      </div>

      {error && ERRORS[error] ? (
        <Alert role="alert" tone="danger">
          {ERRORS[error]}
        </Alert>
      ) : null}

      <form action={registerOrganizerAction} className="space-y-4">
        <Field htmlFor="organizer_name" label="Nama organisasi">
          <Input id="organizer_name" name="organizer_name" required />
        </Field>
        <Field htmlFor="display_name" label="Nama penanggung jawab">
          <Input
            autoComplete="name"
            id="display_name"
            name="display_name"
            required
          />
        </Field>
        <Field htmlFor="contact_phone" label="Nomor HP (opsional)">
          <Input
            autoComplete="tel"
            id="contact_phone"
            name="contact_phone"
          />
        </Field>
        <Field htmlFor="username" label="Username">
          <Input
            autoComplete="username"
            id="username"
            name="username"
            required
          />
        </Field>
        <Field htmlFor="password" label="Password">
          <Input
            autoComplete="new-password"
            id="password"
            minLength={8}
            name="password"
            required
            type="password"
          />
        </Field>
        <Button className="w-full" type="submit">
          Daftar penyelenggara
        </Button>
      </form>

      <p className="text-sm text-muted">
        Sudah punya akun?{" "}
        <Link className="text-primary-text underline-offset-4 hover:underline" href="/masuk">
          Masuk
        </Link>
        .
      </p>
    </div>
  );
}
