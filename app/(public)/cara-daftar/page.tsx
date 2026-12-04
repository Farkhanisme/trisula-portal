import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cara Daftar | Trisula Navatara",
  description:
    "Panduan mendaftarkan atlet tanding dan seni lewat portal Trisula Navatara.",
};

const STEPS = [
  {
    title: "Buat akun",
    body: "Daftar dengan username dan password. Akun dipakai untuk mengelola profil atlet dan pendaftaran.",
  },
  {
    title: "Lengkapi profil atlet",
    body: "Isi nama, NIK 16 digit, jenis kelamin, tempat/tanggal lahir, dan sekolah. Profil dapat dipakai di banyak event.",
  },
  {
    title: "Pilih event dan kategori",
    body: "Buka event publik, pilih kategori tanding atau seni, dan pastikan kuota masih tersedia.",
  },
  {
    title: "Kirim pengajuan",
    body: "Periksa ringkasan biaya, lalu kirim pengajuan. Biaya dihitung otomatis dari biaya per entry atau override kategori.",
  },
  {
    title: "Unggah bukti bayar",
    body: "Bayar sesuai invoice, unggah bukti transfer, lalu tunggu verifikasi penyelenggara.",
  },
];

export default function HowToRegisterPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-8 px-6 py-12">
      <div className="space-y-3">
        <p className="text-sm font-medium uppercase tracking-[0.3em] text-amber-400">
          Panduan
        </p>
        <h1 className="text-4xl font-semibold tracking-tight">Cara daftar</h1>
        <p className="text-slate-400">
          Alur singkat dari membuat akun sampai pendaftaran diverifikasi
          penyelenggara.
        </p>
      </div>

      <ol className="space-y-4">
        {STEPS.map((step, index) => (
          <li
            className="flex gap-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-5"
            key={step.title}
          >
            <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-amber-400 text-sm font-semibold text-slate-950">
              {index + 1}
            </span>
            <div className="space-y-1">
              <h2 className="font-semibold text-slate-100">{step.title}</h2>
              <p className="text-sm leading-relaxed text-slate-400">
                {step.body}
              </p>
            </div>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap gap-2">
        <Link
          className="rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
          href="/daftar"
        >
          Buat akun
        </Link>
        <Link
          className="rounded-full border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-slate-500"
          href="/event"
        >
          Lihat event
        </Link>
      </div>
    </main>
  );
}