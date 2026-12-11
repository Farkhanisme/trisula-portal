import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { GlassPanel } from "@/components/ui";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="hero-mesh relative flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-6 sm:py-16">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-xl space-y-8">
        <div className="space-y-2">
          <p className="text-sm font-medium uppercase tracking-[0.3em] text-primary-text">
            Trisula Navatara
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            Portal Pendaftaran
          </h1>
        </div>

        <GlassPanel data-testid="auth-shell" padding="lg">
          {children}
        </GlassPanel>
      </div>
    </main>
  );
}
