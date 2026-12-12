export type DetailSegment = {
  id: string;
  kind: "cover" | "step" | "outro";
  step: string;
  title: string;
  caption: string;
  action: string;
  narration: string;
};

export const DETAIL_SEGMENTS: DetailSegment[] = [
  {
    id: "00",
    kind: "cover",
    step: "",
    title: "Panduan Lengkap Mendaftarkan Atlet",
    caption: "Dari membuat akun sampai bukti pembayaran diverifikasi",
    action: "",
    narration:
      "Versi lengkap: panduan mendaftarkan atlet di portal Trisula Navatara, dari membuat akun sampai bukti pembayaran diverifikasi.",
  },
  {
    id: "01",
    kind: "step",
    step: "01",
    title: "Navigasi ke Event",
    caption: "Menu utama ada di header. Di ponsel, buka menu hamburger.",
    action: "Klik «Event»",
    narration:
      "Di halaman utama, navigasi ada di bagian atas. Di desktop, klik menu Event. Di ponsel, ketuk ikon menu di kanan atas, lalu pilih Event.",
  },
  {
    id: "02",
    kind: "step",
    step: "02",
    title: "Pilih kejuaraan",
    caption: "Pastikan status pendaftaran masih dibuka.",
    action: "Klik kartu event",
    narration:
      "Halaman Event menampilkan daftar kejuaraan. Perhatikan status pendaftaran. Klik kartu Kejuaraan Pencak Silat Nusantara 2026.",
  },
  {
    id: "03",
    kind: "step",
    step: "03",
    title: "Periksa detail event",
    caption: "Tanggal, lokasi, cakupan, dan surat rekomendasi.",
    action: "",
    narration:
      "Di halaman detail, periksa tanggal, lokasi, cakupan pendaftaran, dan ketentuan surat rekomendasi. Semua informasi ini menentukan syarat pendaftaran.",
  },
  {
    id: "04",
    kind: "step",
    step: "04",
    title: "Cek kelas dan kuota",
    caption: "Bobot dan sisa kuota tampil di tabel kategori.",
    action: "",
    narration:
      "Gulir ke bawah. Tabel kategori tanding menampilkan kelas, bobot, dan sisa kuota. Pastikan kelas yang dituju masih tersedia.",
  },
  {
    id: "05",
    kind: "step",
    step: "05",
    title: "Isi data akun",
    caption: "Username format nama-kontingen, password minimal 8 karakter.",
    action: "Klik «Daftar»",
    narration:
      "Isi formulir akun. Username memakai format nama-kontingen, misalnya budi-trisula. Isi nama tampil, nomor HP, dan password minimal delapan karakter. Setelah lengkap, klik Daftar.",
  },
  {
    id: "06",
    kind: "step",
    step: "06",
    title: "Masuk ke akun",
    caption: "Gunakan username dan password yang baru dibuat.",
    action: "Klik «Masuk»",
    narration:
      "Anda diarahkan ke halaman masuk. Isi username dan password yang sama, lalu klik Masuk.",
  },
  {
    id: "07",
    kind: "step",
    step: "07",
    title: "Buka menu Atlet",
    caption: "Kelola profil atlet dari halaman akun.",
    action: "Klik «Atlet»",
    narration:
      "Setelah masuk, Anda berada di halaman Akun. Buka menu Atlet di navigasi atas, atau klik tombol Profil atlet, untuk mengelola profil.",
  },
  {
    id: "08",
    kind: "step",
    step: "08",
    title: "Tambah profil atlet",
    caption: "Satu profil bisa dipakai untuk banyak event.",
    action: "Klik «Tambah atlet»",
    narration:
      "Halaman Atlet menampilkan daftar profil. Untuk atlet baru, klik tombol Tambah atlet.",
  },
  {
    id: "09",
    kind: "step",
    step: "09",
    title: "Lengkapi profil atlet",
    caption: "Isi identitas, tanggal lahir, alamat, dan sekolah.",
    action: "Klik «Simpan atlet»",
    narration:
      "Isi nama lengkap, NIK enam belas digit, jenis kelamin, tempat dan tanggal lahir, alamat, serta sekolah. Nomor KK opsional. Periksa kembali, lalu klik Simpan atlet.",
  },
  {
    id: "10",
    kind: "step",
    step: "10",
    title: "Mulai pendaftaran",
    caption: "Kembali ke event, lalu buka formulir pendaftaran.",
    action: "Klik «Daftar sekarang»",
    narration:
      "Kembali ke halaman event. Karena sudah masuk, tombol Daftar sekarang tersedia. Klik tombol itu di kanan atas.",
  },
  {
    id: "11",
    kind: "step",
    step: "11",
    title: "Pilih atlet dan data kontingen",
    caption: "Centang atlet, isi nama tim, kontingen, dan pelatih.",
    action: "Klik «Lanjut pilih kategori»",
    narration:
      "Di langkah Atlet, centang atlet yang akan didaftarkan. Isi nama tim bila perlu. Lengkapi juga Kontingen, Pelatih, dan nomor pelatih.",
  },
  {
    id: "12",
    kind: "step",
    step: "12",
    title: "Data kontingen cukup sekali",
    caption: "Kontingen dan pelatih berlaku untuk semua atlet.",
    action: "Isi kolom Kontingen",
    narration:
      "Kontingen dan pelatih cukup diisi sekali di langkah Atlet. Nilainya dipakai untuk semua atlet dalam pengajuan ini. Jika data lama berbeda antar atlet, periksa peringatan sebelum menyimpan.",
  },
  {
    id: "13",
    kind: "step",
    step: "13",
    title: "Pilih kelas tanding",
    caption: "Setiap kelas menampilkan kategori usia, nama, dan bobot.",
    action: "Pilih kelas",
    narration:
      "Pilih kelas tanding pada menu dropdown. Setiap kelas menampilkan kategori usia, nama, dan bobot. Untuk event seni, pilih kategori seni di bawahnya.",
  },
  {
    id: "14",
    kind: "step",
    step: "14",
    title: "Lanjut ke tinjau",
    caption: "Ringkasan biaya dihitung otomatis.",
    action: "Klik «Lanjut tinjau»",
    narration:
      "Setelah kategori dipilih, klik Lanjut tinjau untuk melihat ringkasan.",
  },
  {
    id: "15",
    kind: "step",
    step: "15",
    title: "Unggah surat rekomendasi",
    caption: "PDF, JPG, atau PNG maksimal 4 MB. Wajib bila disyaratkan.",
    action: "Pilih file surat",
    narration:
      "Di langkah Tinjau, periksa atlet, kontingen, kelas, dan total biaya. Jika event mewajibkan surat rekomendasi, klik pilih file dan unggah PDF, JPG, atau PNG maksimal empat megabita.",
  },
  {
    id: "16",
    kind: "step",
    step: "16",
    title: "Ajukan pendaftaran",
    caption: "Data terkunci setelah pengajuan dikirim.",
    action: "Klik «Ajukan pendaftaran»",
    narration:
      "Setelah surat terpilih, klik Ajukan pendaftaran. Pastikan semua data benar karena pengajuan akan dikirim ke panitia.",
  },
  {
    id: "17",
    kind: "step",
    step: "17",
    title: "Pengajuan terkirim",
    caption: "Invoice dibuat otomatis untuk pembayaran.",
    action: "Klik «Pendaftaran saya»",
    narration:
      "Pengajuan berhasil. Invoice otomatis dibuat. Klik Pendaftaran saya untuk melihat detail pengajuan.",
  },
  {
    id: "18",
    kind: "step",
    step: "18",
    title: "Buka detail pengajuan",
    caption: "Status pengajuan dan invoice terlihat di sini.",
    action: "Klik baris event",
    narration:
      "Di daftar Pendaftaran saya, klik baris event untuk membuka detail pengajuan.",
  },
  {
    id: "19",
    kind: "step",
    step: "19",
    title: "Buka tagihan",
    caption: "Invoice berisi nomor, nominal, dan status.",
    action: "Klik «Lihat tagihan»",
    narration:
      "Halaman detail menampilkan status dan invoice. Klik Lihat tagihan untuk membuka halaman pembayaran.",
  },
  {
    id: "20",
    kind: "step",
    step: "20",
    title: "Pilih metode pembayaran",
    caption: "Transfer bank atau tunai ke panitia.",
    action: "Klik «Transfer bank»",
    narration:
      "Pilih metode pembayaran. Untuk transfer, klik Transfer bank. Untuk tunai, klik Tunai ke panitia dan bayar langsung.",
  },
  {
    id: "21",
    kind: "step",
    step: "21",
    title: "Unggah bukti bayar",
    caption: "Maksimal 4 MB, 10 unggahan per jam.",
    action: "Klik «Unggah bukti»",
    narration:
      "Setelah metode dipilih, klik pilih file, pilih bukti transfer, lalu klik Unggah bukti. Format PDF, JPG, atau PNG maksimal empat megabita.",
  },
  {
    id: "22",
    kind: "step",
    step: "22",
    title: "Menunggu verifikasi",
    caption: "Entri terkunci sampai panitia memverifikasi.",
    action: "",
    narration:
      "Bukti berhasil diunggah dan sedang diverifikasi panitia. Entri terkunci sampai verifikasi selesai.",
  },
  {
    id: "23",
    kind: "step",
    step: "23",
    title: "Pantau status",
    caption: "Status pengajuan dan invoice diperbarui panitia.",
    action: "",
    narration:
      "Pantau status di Pendaftaran saya. Status invoice dan pengajuan akan berubah setelah panitia memverifikasi.",
  },
  {
    id: "24",
    kind: "outro",
    step: "",
    title: "Selesai",
    caption: "Simpan video ini untuk panduan pendaftaran atlet.",
    action: "",
    narration:
      "Itulah alur lengkap pendaftaran atlet. Simpan video ini untuk panduan.",
  },
];
