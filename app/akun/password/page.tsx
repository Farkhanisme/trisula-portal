import Link from "next/link";
import { changePasswordAction, logoutAction } from "@/actions/auth";
import { Alert, Button, Card, Field, Input, PageContainer, PageHeader } from "@/components/ui";
import { PASSWORD_CHANGE_PATH, requireUser } from "@/lib/auth/guards";

const ERRORS: Record<string, string> = {
  password: "Password baru minimal 8 karakter.",
  konfirmasi: "Konfirmasi password tidak cocok.",
  lama: "Password lama salah.",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function GantiPasswordPage({ searchParams }: PageProps) {
  const auth = await requireUser(PASSWORD_CHANGE_PATH);
  const params = await searchParams;
  const error = first(params.error);
  const mustChange = auth.user.must_change_password === 1;

  return (
    <PageContainer className="max-w-xl" size="narrow">
      <PageHeader eyebrow="Akun" title="Ganti password" />

      {mustChange ? (
        <Alert role="status" tone="warning">
          Anda wajib mengganti password sebelum membuka halaman lain.
        </Alert>
      ) : null}

      {error && ERRORS[error] ? (
        <Alert role="alert" tone="danger">
          {ERRORS[error]}
        </Alert>
      ) : null}

      <Card className="p-6!">
        <form action={changePasswordAction} className="space-y-4">
          <Field htmlFor="old_password" label="Password lama">
            <Input
              autoComplete="current-password"
              id="old_password"
              name="old_password"
              required
              type="password"
            />
          </Field>
          <Field htmlFor="new_password" label="Password baru">
            <Input
              autoComplete="new-password"
              id="new_password"
              minLength={8}
              name="new_password"
              required
              type="password"
            />
          </Field>
          <Field htmlFor="confirm_password" label="Ulangi password baru">
            <Input
              autoComplete="new-password"
              id="confirm_password"
              minLength={8}
              name="confirm_password"
              required
              type="password"
            />
          </Field>
          <Button className="w-full" type="submit">
            Simpan password baru
          </Button>
        </form>
      </Card>

      <div className="flex items-center justify-between text-sm">
        <Link className="text-primary-text underline-offset-4 hover:underline" href="/akun">
          Kembali ke akun
        </Link>
        <form action={logoutAction}>
          <button className="text-muted hover:text-foreground" type="submit">
            Keluar
          </button>
        </form>
      </div>
    </PageContainer>
  );
}
