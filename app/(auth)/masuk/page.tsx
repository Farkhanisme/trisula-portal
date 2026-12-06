import Link from "next/link";
import { loginAction } from "@/actions/auth";
import { Alert, Button, Field, Input } from "@/components/ui";

const ERRORS: Record<string, string> = {
  generik: "Username atau password salah.",
  kosong: "Username dan password wajib diisi.",
  batas: "Terlalu banyak percobaan. Coba lagi dalam 15 menit.",
  ditangguhkan: "Akun ditangguhkan. Hubungi panitia penyelenggara.",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function MasukPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const error = first(params.error);
  const registered = first(params.daftar);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold sm:text-xl">Masuk</h2>
        <p className="text-sm text-muted">
          Gunakan akun pendaftar atau penyelenggara Anda.
        </p>
      </div>

      {error && ERRORS[error] ? (
        <Alert role="alert" tone="danger">
          {ERRORS[error]}
        </Alert>
      ) : null}

      {registered ? (
        <Alert role="status" tone="success">
          {registered === "penyelenggara"
            ? "Akun penyelenggara dibuat. Anda bisa masuk setelah organizer disetujui platform admin."
            : "Akun berhasil dibuat. Silakan masuk."}
        </Alert>
      ) : null}

      <form action={loginAction} className="space-y-4">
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
            autoComplete="current-password"
            id="password"
            name="password"
            required
            type="password"
          />
        </Field>
        <Button className="w-full" type="submit">
          Masuk
        </Button>
      </form>

      <p className="text-sm text-muted">
        Belum punya akun?{" "}
        <Link className="text-primary-text underline-offset-4 hover:underline" href="/daftar">
          Daftar sebagai pendaftar
        </Link>{" "}
        atau{" "}
        <Link
          className="text-primary-text underline-offset-4 hover:underline"
          href="/daftar-penyelenggara"
        >
          daftar penyelenggara
        </Link>
        .
      </p>
    </div>
  );
}
