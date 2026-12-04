import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-8 px-6 py-16">
      <div className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-amber-400">
          Trisula Navatara
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Portal Pendaftaran
        </h1>
      </div>
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-xl shadow-slate-950/30">
        {children}
      </section>
    </main>
  );
}
