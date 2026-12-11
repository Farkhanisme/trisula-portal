"use client";

import { Button, PageContainer } from "@/components/ui";

export default function AkunError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <PageContainer className="py-12">
      <div
        className="space-y-4 rounded-2xl border border-danger/30 bg-danger-soft p-6"
        role="alert"
      >
        <h1 className="font-display text-2xl font-semibold text-foreground">
          Gagal memuat dashboard
        </h1>
        <p className="text-sm text-danger-foreground">
          Data akun belum bisa diambil. Periksa koneksi Anda, lalu coba lagi.
        </p>
        <Button onClick={reset} type="button" variant="secondary">
          Coba lagi
        </Button>
      </div>
    </PageContainer>
  );
}
