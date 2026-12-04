export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 px-6 py-16">
      <p className="text-sm font-medium uppercase tracking-[0.3em] text-amber-400">
        Trisula Navatara
      </p>
      <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">
        Portal Pendaftaran
      </h1>
      <p className="max-w-xl text-lg leading-relaxed text-slate-300">
        Pendaftaran atlet tanding dan seni untuk banyak penyelenggara, dengan
        ekspor paket berversi ke aplikasi skor.
      </p>
      <div className="flex flex-wrap gap-3">
        <a
          className="rounded-full bg-amber-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
          href="/event"
        >
          Lihat event
        </a>
        <a
          className="rounded-full border border-slate-700 px-5 py-3 text-sm font-semibold text-slate-100 transition hover:border-slate-500"
          href="/masuk"
        >
          Masuk
        </a>
      </div>
    </main>
  );
}
