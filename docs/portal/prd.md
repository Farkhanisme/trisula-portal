# PRD — Portal Pendaftaran & Profil Trisula Navatara

**Status:** Final v1.3
**Tanggal:** 2026-12-03
**Dokumen terkait:** [spesifikasi-fitur.md](./spesifikasi-fitur.md), [kontrak-paket-ekspor.md](./kontrak-paket-ekspor.md), [task-pengerjaan.md](./task-pengerjaan.md), [revisi-dokumen-teknis.md](./revisi-dokumen-teknis.md)

---

## 1. Ringkasan

Portal publik dan pendaftaran multi-penyelenggara untuk kejuaraan pencak silat yang memakai aplikasi Trisula Navatara. Portal menjadi wajah publik produk, tempat penyelenggara membuka pendaftaran, dan tempat atlet/pelatih mendaftar. Data pendaftaran yang sudah terverifikasi diekspor sebagai satu paket ZIP yang diimpor satu klik ke aplikasi skor, sehingga tidak ada pengetikan ulang data atlet.

## 2. Latar belakang & masalah

- Pendaftaran peserta saat ini masuk lewat WhatsApp/Excel, lalu diketik ulang ke aplikasi skor. Setiap pengetikan ulang adalah peluang salah kelas, NIK ganda, atau atlet terlewat.
- Pembayaran dan verifikasi pendaftaran tidak punya jejak audit; panitia mencarinya di chat.
- Penyelenggara tidak punya wajah publik untuk mempromosikan event atau aplikasi.
- Verifikasi pendaftaran adalah pekerjaan penyelenggara, bukan admin platform. Saat ini semuanya menumpuk di satu orang.

## 3. Tujuan

1. Satu sumber data pendaftaran per event, dikelola penyelenggara sendiri.
2. Nol pengetikan ulang saat data masuk ke aplikasi skor.
3. Verifikasi pendaftaran dan pembayaran tercatat, dapat diaudit, dan bisa dilakukan penyelenggara.
4. Portal dapat melayani banyak penyelenggara dengan data yang terisolasi.
5. Halaman publik yang layak untuk promosi dan SEO event.

## 4. Metrik keberhasilan

| Metrik | Target |
|---|---|
| Waktu dari tutup pendaftaran sampai atlet siap di aplikasi skor | < 15 menit |
| Baris ditolak importer karena config tidak cocok | 0 pada event uji pertama |
| Pendaftaran terverifikasi tanpa koreksi manual | ≥ 90% |
| Bukti bayar yang bisa ditelusuri ke invoice | 100% |
| Penyalahgunaan akun (login gagal berulang) | dibatasi rate limit, tercatat |

## 5. Pengguna & peran

| Peran | Deskripsi | Kebutuhan utama |
|---|---|---|
| Platform admin | Pemilik platform (Anda) | Menyetujui/menangguhkan penyelenggara, reset password, akses dukungan yang tercatat |
| Organizer owner | Penyelenggara yang mendaftar | Mengelola event, konfigurasi, verifikasi, pembayaran, ekspor, staf |
| Organizer admin | Staf penyelenggara | Sama dengan owner, kecuali mengelola staf dan data penyelenggara |
| Pendaftar | Atlet, pelatih, atau perwakilan kontingen | Profil atlet, mendaftar sendiri/banyak atlet, tagihan, unggah bukti bayar |

## 6. Lingkup v1

- Akun username + password untuk semua peran; tanpa email verification dan tanpa reset mandiri.
- Pendaftaran penyelenggara → persetujuan platform admin → kelola staf.
- Event multi-penyelenggara dengan isolasi data.
- Konfigurasi event: kategori usia, kelas tanding, kategori seni, jenis pertandingan, kuota, biaya, jendela pendaftaran, `seni_mode`.
- Profil atlet reusable dengan NIK wajib 16 digit.
- Pendaftaran diri sendiri dan banyak atlet oleh satu akun.
- Snapshot data saat pendaftaran; aturan validasi kategori, kuota, dan NIK per event.
- Tagihan per pengajuan, pembayaran tunai/transfer, unggah bukti, verifikasi pembayaran.
- Verifikasi pendaftaran oleh penyelenggara, koreksi dengan audit log.
- Ekspor paket ZIP berversi dan fitur impor di aplikasi skor.
- Halaman publik event dengan SEO dasar.

## 7. Di luar lingkup v1

- Payment gateway otomatis, refund otomatis, rekonsiliasi bank.
- Login Google/email, verifikasi email, reset password mandiri.
- Notifikasi email/WhatsApp otomatis.
- Publikasi hasil pertandingan live di portal.
- Sinkronisasi dua arah portal ↔ aplikasi skor.
- Waitlist kuota.
- Template penilaian, juri, jadwal, dan gelanggang di portal.
- Aplikasi mobile native.
- Channel Telegram per penyelenggara (v1 satu bot platform + dua channel privat: bukti bayar dan arsip backup; tidak ada channel per penyelenggara).

## 8. Alur utama

1. **Penyelenggara:** daftar akun + profil → menunggu persetujuan → buat event → isi konfigurasi → buka pendaftaran.
2. **Pendaftar:** daftar akun → lengkapi profil atlet → pilih event → pilih atlet & kategori → tinjau → ajukan → terima tagihan → pilih tunai/transfer → unggah bukti bila transfer.
3. **Verifikasi:** penyelenggara membuka antrean → cek data per pendaftaran → cek bukti bayar → verifikasi/tolak/koreksi.
4. **Ekspor:** tutup pendaftaran → ekspor ZIP berversi → unduh.
5. **Impor:** buka aplikasi skor → Manajemen Event → Impor dari portal → unggah ZIP → pratinjau → terapkan → atlet siap.

## 9. Kebutuhan fungsional

| Modul | Kebutuhan | Prioritas | Referensi |
|---|---|---|---|
| Akun | Login username/password, sesi, logout, ganti password | Wajib | Spec §5.1 |
| Platform | Persetujuan/penangguhan penyelenggara, reset password, audit akses | Wajib | Spec §5.2 |
| Penyelenggara | Profil organisasi, staf owner/admin | Wajib | Spec §5.3 |
| Event | CRUD event, slug publik, status, jendela pendaftaran | Wajib | Spec §5.4 |
| Konfigurasi | Kategori usia, kelas tanding, kategori seni, kuota, biaya, `seni_mode`, freeze | Wajib | Spec §5.5 |
| Atlet | Profil atlet, NIK wajib, atlet yang dikelola | Wajib | Spec §5.6 |
| Pendaftaran | Wizard, snapshot, validasi, klaim NIK, kuota, tagihan | Wajib | Spec §5.7 |
| Pembayaran | Metode, unggah bukti ke Telegram, status invoice | Wajib | Spec §5.8 |
| Verifikasi | Antrean, verifikasi/tolak, koreksi, audit | Wajib | Spec §5.9 |
| Ekspor | ZIP berversi, manifest, config, dua xlsx, logo | Wajib | Spec §5.10, kontrak |
| Impor skor | Pratinjau, terapkan, eventname/auth, laporan error | Wajib | Kontrak §10 |
| Publik | Beranda, daftar event, detail event, cara daftar, SEO | Wajib | Spec §6 |
| Operasional | Backup harian, rate limit, audit viewer | Wajib | Spec §8–§10 |

## 10. Kebutuhan non-fungsional

- **Performa:** halaman publik ter-cache, query halaman utama ≤ 3 query, LCP < 2,5 detik di 4G.
- **Keamanan:** password di-hash scrypt, sesi opaque di cookie HttpOnly, otorisasi per organizer/event di setiap mutasi, rate limit login, audit log untuk aksi sensitif.
- **Privasi:** NIK, tanggal lahir, dan bukti bayar tidak pernah tampil publik; file bukti hanya lewat route ber-otorisasi.
- **Ketersediaan:** cocok untuk Vercel serverless; tidak bergantung disk lokal atau state proses.
- **Aksesibilitas:** form mobile-first, label eksplisit, error per kolom, navigasi keyboard.
- **Bahasa:** seluruh antarmuka Bahasa Indonesia.
- **Portabilitas:** skema netral SQLite → Postgres (id TEXT, timestamp ISO, JSON TEXT).

## 11. Batasan & asumsi

- Deploy v1 di Vercel, region Singapura; VPS menyusul tanpa mengubah kode.
- Database Turso (libSQL); transaksi lewat `batch`, bukan transaksi interaktif panjang.
- Penyimpanan file di Telegram: satu bot platform dan dua channel privat — `TELEGRAM_CHAT_ID` untuk bukti bayar dan `TELEGRAM_ARCHIVE_CHAT_ID` untuk arsip backup. Batas unggah bukti 4 MB karena body Vercel 4,5 MB.
- Paket ekspor maksimal 4 MB; logo di-resize/dikompres ≤512 KB saat ekspor agar logo dan isi xlsx muat dalam batas ini.
- Backup arsip dikirim tanpa enkripsi pada v1; channel arsip wajib privat dan terpisah dari channel bukti bayar.
- Autentikasi username + password; tidak ada email. Reset password manual oleh platform admin atau owner.
- Akses dukungan platform bersifat baca-saja (cookie bertanda tangan 30 menit, alasan wajib); semua mutasi memakai `requireOrganizerMutation` yang menolak sesi dukungan.
- NIK wajib 16 digit; tidak ada atlet tanpa NIK di portal.
- Biaya per entry; satu invoice per pengajuan. Biaya entry = `fee_override ?? fee_per_entry` dan di-snapshot saat submit.
- `seni_mode = single` berarti satu entri total per atlet per event; `multiple` berarti satu entri per kategori.
- Tanding selalu maksimal satu kelas per atlet per event.

## 12. Risiko & mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Config portal beda dengan aplikasi skor | Impor ditolak | Config hanya diketik di portal; impor menulis config dari paket; freeze setelah pengajuan pertama |
| NIK ganda antar akun | Atlet terdaftar dua kali | Klaim NIK per event dengan unique index; blokir saat submit; organizer bisa pindahkan |
| File bukti hilang dari Telegram | Bukti tidak bisa dilihat | Simpan hash + metadata; backup berkala; verifikasi mencatat status |
| Turso remote lambat | Form terasa berat | Region dekat, query minim, indeks, cache halaman publik |
| Serverless timeout saat unggah | Bukti gagal | Batas 4 MB, kompres di browser, `maxDuration` eksplisit |
| Paket ekspor melebihi batas respons Vercel | Ekspor gagal saat event besar | Batas paket 4 MB; logo dikompres ≤512 KB saat ekspor; cek ukuran sebelum respons; pesan 413 yang jelas |
| Backup arsip tidak terenkripsi | NIK dan hash password terbaca bila channel bocor | Channel arsip privat dan terpisah; bot hanya admin di dua channel; akses dibatasi; enkripsi ditunda ke v2 |
| Retensi backup tidak otomatis | Salinan lama dan PII tetap di channel | Bot hanya menghapus pesan dalam batas API; pembersihan manual di `docs/DEPLOY.md`; `deleted_at` menandai pesan yang sudah dihapus |
| Admin platform menyalahgunakan akses | Kebocoran data | Audit log akses dukungan; cookie dukungan baca-saja 30 menit; bukti bayar hanya bisa dibuka dengan `support_access` aktif; migrasi ke channel per penyelenggara nanti |
| Aturan umur tidak otomatis | Salah kategori usia | Penyelenggara verifikasi; tampilkan kategori usia yang tersedia per jenkel |

## 13. Fase rilis

| Fase | Hasil |
|---|---|
| 0 | Fondasi: scaffold, skema, auth, file service, rate limit |
| 1 | Penyelenggara & event: persetujuan, config, halaman publik |
| 2 | Pendaftaran & pembayaran: profil atlet, wizard, invoice, bukti |
| 3 | Verifikasi & ekspor: antrean, koreksi, ZIP berversi |
| 4 | Impor di aplikasi skor: pratinjau, terapkan, laporan error |
| 5 | Operasional: backup, audit viewer, E2E, deploy |
