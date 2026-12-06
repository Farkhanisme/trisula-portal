import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="relative mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-8 px-4 py-10 sm:px-6 sm:py-16">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-primary-text">
          Trisula Navatara
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Portal Pendaftaran
        </h1>
      </div>
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-lg sm:p-6">
        {children}
      </section>
    </main>
  );
}
