export type TutorialSegment = {
  id: string;
  kind: "cover" | "step" | "outro";
  step: string;
  title: string;
  caption: string;
  image: string | null;
  narration: string;
};

export const SEGMENTS: TutorialSegment[] = [
  {
    id: "00",
    kind: "cover",
    step: "",
    title: "Panduan Mendaftarkan Atlet",
    caption: "Portal Trisula Navatara · Kejuaraan Pencak Silat Nusantara 2026",
    image: null,
    narration:
      "Panduan mendaftarkan atlet di portal Trisula Navatara.",
  },
  {
    id: "01",
    kind: "step",
    step: "01",
    title: "Buka portal",
    caption: "Mulai dari halaman utama, lalu masuk ke menu Event.",
    image: "01-portal",
    narration:
      "Buka portal, lalu pilih menu Event.",
  },
  {
    id: "02",
    kind: "step",
    step: "02",
    title: "Pilih event",
    caption: "Pastikan status pendaftaran masih dibuka.",
    image: "02-event-list",
    narration:
      "Pilih kejuaraan dengan pendaftaran yang masih dibuka.",
  },
  {
    id: "03",
    kind: "step",
    step: "03",
    title: "Cek detail event",
    caption: "Perhatikan tanggal, lokasi, dan ketentuan surat rekomendasi.",
    image: "03-event-detail",
    narration:
      "Cek tanggal, lokasi, dan ketentuan surat rekomendasi.",
  },
  {
    id: "04",
    kind: "step",
    step: "04",
    title: "Cek kategori dan kuota",
    caption: "Kelas tanding tampil lengkap dengan bobot dan sisa kuota.",
    image: "04-event-kategori",
    narration:
      "Perhatikan kelas, bobot, dan sisa kuota.",
  },
  {
    id: "05",
    kind: "step",
    step: "05",
    title: "Buat akun",
    caption: "Gunakan format nama-kontingen, misalnya budi-trisula.",
    image: "05-buat-akun",
    narration:
      "Buat akun dengan format nama-kontingen, misalnya budi-trisula.",
  },
  {
    id: "06",
    kind: "step",
    step: "06",
    title: "Masuk",
    caption: "Gunakan username dan password yang baru dibuat.",
    image: "06-masuk",
    narration:
      "Masuk dengan akun tersebut.",
  },
  {
    id: "07",
    kind: "step",
    step: "07",
    title: "Lengkapi profil atlet",
    caption: "Isi identitas, tanggal lahir, alamat, dan sekolah.",
    image: "07-profil-atlet",
    narration:
      "Lengkapi profil atlet. NIK wajib enam belas digit. Isi juga tanggal lahir, alamat, dan sekolah.",
  },
  {
    id: "08",
    kind: "step",
    step: "08",
    title: "Pilih atlet dan data kontingen",
    caption: "Centang atlet, isi nama tim, kontingen, dan pelatih.",
    image: "08-pilih-atlet",
    narration:
      "Centang atlet. Isi nama tim bila perlu, lalu lengkapi kontingen dan pelatih. Data ini berlaku untuk semua atlet dalam pengajuan.",
  },
  {
    id: "09",
    kind: "step",
    step: "09",
    title: "Pilih kategori",
    caption: "Pilih kelas tanding sesuai bobot.",
    image: "09-pilih-kategori",
    narration:
      "Pilih kelas tanding sesuai bobot atlet.",
  },
  {
    id: "10",
    kind: "step",
    step: "10",
    title: "Tinjau pengajuan",
    caption: "Unggah surat rekomendasi bila event mewajibkannya.",
    image: "10-tinjau",
    narration:
      "Periksa biaya, unggah surat rekomendasi bila wajib, lalu ajukan.",
  },
  {
    id: "11",
    kind: "step",
    step: "11",
    title: "Pengajuan terkirim",
    caption: "Invoice dibuat otomatis untuk pembayaran.",
    image: "11-pengajuan-berhasil",
    narration:
      "Pengajuan terkirim dan invoice dibuat otomatis.",
  },
  {
    id: "12",
    kind: "step",
    step: "12",
    title: "Unggah bukti bayar",
    caption: "Pilih metode pembayaran, lalu unggah bukti transfer.",
    image: "12-tagihan",
    narration:
      "Pilih metode bayar, unggah bukti transfer, tunggu verifikasi.",
  },
  {
    id: "13",
    kind: "step",
    step: "13",
    title: "Pantau status",
    caption: "Status pendaftaran dapat dilihat di menu Pendaftaran saya.",
    image: "13-status",
    narration:
      "Status dapat dipantau di Pendaftaran saya.",
  },
  {
    id: "14",
    kind: "outro",
    step: "",
    title: "Siap mendaftarkan atlet?",
    caption: "Buka trisula-portal.vercel.app dan mulai dari menu Event.",
    image: null,
    narration:
      "Siap? Buka portal dan mulai dari menu Event.",
  },
];
