# Daftar Revisi Lanjutan Dokumen Portal

**Status:** Disetujui dan diterapkan (v1.2)  
**Tanggal:** 2026-12-03  
**Dasar:** hasil review dokumen v1.1 setelah 10 poin revisi pertama diterapkan  
**Ruang lingkup:** `docs/portal/prd.md`, `docs/portal/spesifikasi-fitur.md`, `docs/portal/kontrak-paket-ekspor.md`, `docs/portal/task-pengerjaan.md`, `docs/portal/revisi-dokumen.md`

> Dokumen ini melengkapi `revisi-dokumen.md`. Fokusnya adalah sisa temuan setelah revisi utama, bukan mengulang 10 poin yang sudah selesai.
>
> **Catatan:** Semua temuan di bawah sudah diterapkan pada v1.2. Teks "kondisi saat ini" dan "masalah" dipertahankan sebagai catatan historis.
>
> **v1.3:** revisi teknis tambahan (batch `RETURNING`, fee, guard baca/mutasi, `must_change_password`, slug, `finished`, rute audit, dan akses bukti bayar) ada di [revisi-dokumen-teknis.md](./revisi-dokumen-teknis.md).

---

## Ringkasan

| No | Topik | Dokumen utama | Prioritas | Jenis | Perlu keputusan produk |
|---|---|---|---|---|---|
| 1 | Status `cancelled` bisa berubah menjadi `submitted` | spec §3.10; task A19/A21 | P1 | Bug logika status | Tidak |
| 2 | `backup_runs` tidak bisa menyimpan run gagal | spec §3.20; task C1 | P1 | Skema data | Tidak |
| 3 | Retensi backup 14 hari vs batas `deleteMessage` | spec §10; task C1; PRD §12 | P1 | Operasional & privasi | Ya |
| 4 | `manifest.json` bisa tercantum di `files` | kontrak §3/§9.1 | P2 | Validasi kontrak | Tidak |
| 5 | Baris `TUNGGAL` belum dibatasi sebagai individu | kontrak §7/§10 | P2 | Validasi kontrak | Tidak |
| 6 | Pembatalan saat invoice sudah dibayar | spec §5.8/§3.15; task A19 | P2 | Aturan bisnis | Ya |
| 7 | Kapasitas 4 MB vs logo 2 MB + 5.000 baris | kontrak §2/§8; PRD §11; task A24 | P2 | QA & batas produk | Ya |
| 8 | Audit pembatalan belum ada | spec §3.17; task A19 | P2 | Audit | Tidak |
| 9 | Seed admin belum memastikan `must_change_password` | task A5 | P2 | Keamanan | Tidak |
| 10 | Status `revisi-dokumen.md` masih "Draf" | revisi-dokumen.md | P2 | Dokumentasi | Tidak |

---

## 1. Status `cancelled` bisa berubah menjadi `submitted`

**Lokasi**

- `spesifikasi-fitur.md` §3.10.
- `task-pengerjaan.md` Task A19 dan A21.

**Kondisi saat ini**

- `cancelled`: pendaftar membatalkan submission sebelum ada registrasi `verified`/`rejected`; semua registrasi menjadi `cancelled`.
- `submitted`: ada registrasi `submitted`/`draft`, **atau belum semua registrasi final**.
- `final` hanya `verified` atau `rejected`.

**Masalah**

Jika seluruh registrasi `cancelled`, tidak ada registrasi `submitted`/`draft`, tetapi “belum semua final” tetap benar karena `cancelled` bukan final. Akibatnya `recomputeSubmissionStatus` bisa mengubah submission yang sudah `cancelled` menjadi `submitted`.

**Usulan revisi**

Tambahkan aturan terminal dan urutan evaluasi di spec §3.10:

> Status `cancelled` bersifat terminal. `recomputeSubmissionStatus` tidak mengubah submission yang sudah `cancelled`.
>
> Urutan evaluasi status submission:
>
> 1. Jika submission sudah `cancelled`, atau seluruh registrasi `cancelled` → `cancelled`.
> 2. Jika seluruh registrasi `rejected` → `rejected`.
> 3. Jika minimal satu registrasi `verified` dan seluruh registrasi `final` → `completed`.
> 4. Jika ada registrasi `submitted` → `submitted`.
> 5. Selain itu → `draft`.

Tambahkan test:

- A19: batalkan submission → recompute → tetap `cancelled`.
- A21: semua registrasi `cancelled` → submission `cancelled`, bukan `submitted`.

**Dampak jika tidak diperbaiki:** dashboard pendaftar menampilkan pengajuan yang sudah dibatalkan sebagai masih berjalan; status invoice dan ekspor bisa tidak konsisten.

**Keputusan:** tidak, ini perbaikan logika.

---

## 2. `backup_runs` tidak bisa menyimpan run gagal

**Lokasi**

- `spesifikasi-fitur.md` §3.20.
- `task-pengerjaan.md` Task C1.

**Kondisi saat ini**

| Kolom | Tipe | Catatan |
|---|---|---|
| `telegram_message_id` | TEXT NOT NULL | untuk rotasi |
| `file_name` | TEXT NOT NULL | |
| `size_bytes` | INTEGER NOT NULL | ≤ 20 MB |
| `sha256` | TEXT NOT NULL | hash file yang dikirim |
| `status` | TEXT NOT NULL | `success`/`failed` |
| `error_message` | TEXT | |

**Masalah**

Run dengan `status = failed` bisa gagal sebelum dump selesai atau sebelum upload berhasil. Pada kondisi itu `telegram_message_id`, `file_name`, dan `sha256` belum tentu ada, sehingga baris gagal tidak bisa ditulis. Selain itu, restore membutuhkan `telegram_file_id`; `getFile` Telegram tidak menerima `message_id`.

**Usulan revisi**

Ubah skema `backup_runs`:

| Kolom | Tipe | Catatan |
|---|---|---|
| `telegram_message_id` | TEXT | nullable; kosong bila upload gagal |
| `telegram_file_id` | TEXT | nullable; dibutuhkan untuk restore |
| `file_name` | TEXT | nullable; kosong bila dump gagal |
| `size_bytes` | INTEGER NOT NULL DEFAULT 0 | 0 bila dump gagal |
| `sha256` | TEXT | nullable; kosong bila dump gagal |
| `status` | TEXT NOT NULL | `success`/`failed` |
| `error_message` | TEXT | wajib untuk `failed` |

Tambahkan test C1:

- dump gagal → baris `failed` tersimpan dengan field file kosong;
- upload gagal → baris `failed` tersimpan tanpa `telegram_message_id`;
- run sukses menyimpan `telegram_file_id` dan `sha256`.

**Dampak jika tidak diperbaiki:** kegagalan backup tidak tercatat, atau implementasi terpaksa mengisi nilai palsu.

**Keputusan:** tidak, ini perbaikan skema.

---

## 3. Retensi backup 14 hari vs batas `deleteMessage`

**Lokasi**

- `spesifikasi-fitur.md` §10 "Backup".
- `task-pengerjaan.md` Task C1.
- `prd.md` §12 risiko backup.

**Kondisi saat ini**

> Simpan 14 salinan `success` terakhir; pesan Telegram dan baris yang lebih lama dihapus (`deleteMessage`).

**Masalah**

Telegram Bot API `deleteMessage` memiliki batas waktu untuk menghapus pesan yang dikirim bot (umumnya 48 jam; perlu diverifikasi untuk kanal). Jika batas itu berlaku, backup hari ke-3 dan seterusnya tidak bisa dihapus lewat bot, sehingga retensi 14 hari tidak dapat dijamin. Ini juga berarti data pribadi tetap tersimpan di channel lebih lama dari yang direncanakan.

**Usulan revisi**

Pilih salah satu:

**Opsi A — object storage dengan lifecycle (paling aman):**

- Simpan backup di S3/R2/object storage privat.
- Atur lifecycle 14 hari.
- `backup_runs` menyimpan object key, bukan `telegram_message_id`.
- Channel Telegram hanya menerima notifikasi backup berhasil/gagal.

**Opsi B — tetap Telegram, akui keterbatasan:**

- Ubah spec menjadi: "Metadata 14 salinan terakhir disimpan di `backup_runs`. Penghapusan pesan lama dilakukan manual atau dengan alat di luar bot; bot hanya menghapus pesan yang masih dalam batas API."
- Catat risiko retensi dan PII di PRD §12.
- Tambahkan prosedur pembersihan manual di `docs/DEPLOY.md`.

**Opsi C — MTProto/userbot:** tidak disarankan untuk v1 karena menambah kerumitan autentikasi dan risiko akun.

**Rekomendasi:** Opsi A jika backup berisi data pribadi dan retensi harus benar-benar ditegakkan. Opsi B hanya jika tim menerima bahwa pesan lama tetap ada di channel privat.

**Dampak jika tidak diperbaiki:** retensi yang diklaim tidak sesuai kenyataan; data pribadi tersimpan lebih lama.

**Keputusan:** Opsi B — tetap Telegram; retensi tidak otomatis, pesan lama dibersihkan manual; risiko dicatat di PRD §12.

---

## 4. `manifest.json` bisa tercantum di `files`

**Lokasi**

- `kontrak-paket-ekspor.md` §3 dan §9.1.

**Kondisi saat ini**

> ZIP hanya boleh berisi `manifest.json` dan file yang tercantum pada `files`.
>
> `manifest.json` tidak di-hash dan tidak perlu tercantum di `files`.

**Masalah**

Tidak ada larangan eksplisit bahwa `manifest.json` tercantum di `files`. Jika portal atau pihak lain mencantumkannya, hash-nya tidak mungkin valid karena isi manifest memuat daftar hash itu sendiri.

**Usulan revisi**

Tambahkan di §3:

> `manifest.json` tidak boleh tercantum di `files`. `files[].path` harus unik dan hanya boleh berisi nama file dari allowlist §2. ZIP hanya boleh berisi paling banyak satu file logo.

Tambahkan di §9.1:

> Tolak paket jika `files` memuat `manifest.json`, path duplikat, atau lebih dari satu file logo.

**Dampak jika tidak diperbaiki:** validasi hash bisa membingungkan; paket cacat bisa lolos ke tahap pratinjau.

**Keputusan:** tidak.

---

## 5. Baris `TUNGGAL` belum dibatasi sebagai individu

**Lokasi**

- `kontrak-paket-ekspor.md` §7 dan §10.

**Kondisi saat ini**

- `TUNGGAL` wajib `team_size = 1`.
- Individu: `nik` terisi, `nama_tim` dan kolom anggota kosong.
- Tim: `nik` kosong, `nama_atlet` = `nama_tim`, kolom anggota terisi sesuai `team_size`.

**Masalah**

Dengan aturan sekarang, baris `TUNGGAL` bisa dibuat sebagai “tim” berisi satu anggota: `nik` kosong, `nama_tim` terisi, satu anggota. Secara domain, `TUNGGAL` adalah kategori individu, bukan tim satu orang. Ini juga membuat `nama_tim` dan `nama_atlet` ambigu untuk baris tim.

**Usulan revisi**

Tambahkan di §7:

> `TUNGGAL` wajib berupa baris individu: `nik` terisi, `nama_tim` kosong, dan seluruh kolom `anggota_*` kosong.
>
> `GANDA`, `BEREGU`, dan label kustom dengan `team_size > 1` wajib berupa baris tim: `nik` kosong, `nama_atlet` sama dengan `nama_tim`, dan jumlah anggota sama dengan `team_size`.
>
> Untuk baris tim, `nama_tim` wajib sama dengan `nama_atlet` setelah normalisasi spasi.

Tambahkan di §10 butir validasi:

> Validasi bentuk baris berdasarkan `kategori_seni` dan `team_size`: `TUNGGAL` harus individu; `team_size > 1` harus tim; campuran bentuk yang tidak sesuai menggagalkan paket.

**Dampak jika tidak diperbaiki:** importer bisa menerima tim satu orang untuk kategori tunggal, atau menafsirkan nama tim secara berbeda.

**Keputusan:** tidak, ini klarifikasi domain.

---

## 6. Pembatalan saat invoice sudah dibayar

**Lokasi**

- `spesifikasi-fitur.md` §5.8 dan §3.15.
- `task-pengerjaan.md` Task A19.

**Kondisi saat ini**

- `cancelSubmission(id, reason)` diizinkan selama belum ada registrasi `verified`/`rejected`.
- Invoice bisa berstatus `paid` atau `awaiting_verification` sebelum registrasi diverifikasi.
- Refund otomatis di luar scope v1.

**Masalah**

Pendaftar bisa membatalkan submission yang invoice-nya sudah `paid` atau `awaiting_verification`. Invoice lalu menjadi `cancelled`, tetapi pembayaran tidak otomatis dikembalikan. Ini bisa menimbulkan selisih pembayaran dan data yang membingungkan.

**Usulan revisi**

Tambahkan aturan di §5.8 dan Task A19:

> Pembatalan oleh pendaftar hanya diizinkan jika invoice berstatus `unpaid` atau `rejected`.
>
> Jika invoice `awaiting_verification` atau `paid`, pendaftar diarahkan menghubungi panitia. Pembatalan dan refund ditangani manual oleh organizer/platform; jika disetujui, organizer membatalkan submission dengan audit dan invoice menjadi `cancelled`.

Tambahkan test A19:

- invoice `paid` → cancel ditolak dengan pesan yang mengarah ke panitia;
- invoice `unpaid` → cancel berhasil dan melepas kuota/klaim.

**Dampak jika tidak diperbaiki:** pembayaran masuk tetapi pendaftaran hilang dari antrean tanpa jejak refund.

**Keputusan:** Tolak pembatalan mandiri saat invoice `paid`/`awaiting_verification`; arahkan ke panitia. Organizer/platform membatalkan dengan audit dan refund manual.

---

## 7. Kapasitas 4 MB vs logo 2 MB + 5.000 baris

**Lokasi**

- `kontrak-paket-ekspor.md` §2 dan §8.
- `prd.md` §11.
- `task-pengerjaan.md` Task A24.

**Kondisi saat ini**

- ZIP maksimal 4 MB.
- Logo maksimal 2 MB.
- Maksimal 5.000 baris per file xlsx.
- Dua file xlsx selalu ada.

**Masalah**

Kombinasi maksimum (logo 2 MB + dua xlsx 5.000 baris) bisa melewati 4 MB. Jika itu terjadi, event besar akan selalu mendapat 413 dan tidak bisa ekspor, meskipun data valid.

**Usulan revisi**

Tambahkan test kapasitas di A24:

> Buat paket dengan 5.000 baris tanding, 5.000 baris seni, dan logo 2 MB. Pastikan `zip.byteLength <= 4 MB`. Jika melebihi, uji harus gagal dan batas produk harus disesuaikan.

Jika tidak muat, pilih salah satu:

- Turunkan batas logo menjadi 1 MB.
- Turunkan batas baris menjadi 2.500 per file.
- Kompres/resize logo saat ekspor (misalnya maksimal 512 KB) tanpa mengubah file asli.
- Naikkan batas ZIP dan pindahkan unduhan ke object storage (kembali ke opsi B item 1 revisi utama).

**Rekomendasi:** kompres logo saat ekspor dan tetap 4 MB; jika masih tidak muat, turunkan batas baris.

**Dampak jika tidak diperbaiki:** event besar gagal ekspor tepat di akhir proses.

**Keputusan:** Kompres logo saat ekspor (≤512 KB), tetap 4 MB; tambah test kapasitas; fallback turunkan baris bila masih melebihi.

---

## 8. Audit pembatalan belum ada

**Lokasi**

- `spesifikasi-fitur.md` §3.17.
- `task-pengerjaan.md` Task A19.

**Kondisi saat ini**

Daftar audit wajib memuat `registration.verify`, `registration.reject`, `registration.correct`, `invoice.verify`, `invoice.reject`, tetapi tidak memuat pembatalan submission.

**Masalah**

Pembatalan melepas klaim NIK dan kuota, dan bisa mengubah invoice menjadi `cancelled`. Tanpa audit, perubahan ini sulit ditelusuri.

**Usulan revisi**

- Tambahkan `submission.cancel` ke daftar aksi wajib di §3.17.
- Tulis audit `submission.cancel` di batch yang sama dengan `cancelSubmission`.
- Metadata audit: `submission_id`, `event_id`, `reason`, jumlah entry yang dilepas, status invoice sebelum/sesudah.

Tambahkan test A19: cancel menulis audit dengan alasan dan jumlah kuota yang dilepas.

**Dampak jika tidak diperbaiki:** penyalahgunaan pembatalan atau salah lepas kuota tidak bisa diaudit.

**Keputusan:** tidak.

---

## 9. Seed admin belum memastikan `must_change_password`

**Lokasi**

- `task-pengerjaan.md` Task A5.
- `spesifikasi-fitur.md` §10.

**Kondisi saat ini**

Spec §10 menyebut `ADMIN_PASSWORD` “wajib diganti setelah login pertama”, tetapi Task A5 belum eksplisit bahwa seed harus mengisi `must_change_password = 1`.

**Usulan revisi**

Tambahkan ke interface/test A5:

> `scripts/seed-admin.ts` selalu membuat admin dengan `must_change_password = 1`. Login pertama diarahkan ke `/akun/password` dan tidak bisa mengakses halaman lain sebelum password diganti.

Tambahkan test:

- seed admin → login → diarahkan ke halaman ganti password;
- setelah ganti password → `must_change_password = 0`;
- password awal tidak muncul di log.

**Dampak jika tidak diperbaiki:** password admin awal bisa dipakai terus, bertentangan dengan asumsi keamanan.

**Keputusan:** tidak.

---

## 10. Status `revisi-dokumen.md` masih "Draf"

**Lokasi**

- `docs/portal/revisi-dokumen.md` bagian header dan beberapa bagian "Usulan".

**Kondisi saat ini**

- Header masih "Status: Draf untuk diskusi".
- Item 7 masih menjelaskan opsi enkripsi, sedangkan keputusan final "tanpa enkripsi".
- Item 9 masih menjelaskan opsi master kategori seni, sedangkan keputusan final "validasi saja".

**Masalah**

Dokumen revisi bisa dibaca sebagai rekomendasi yang belum diputuskan, padahal dokumen utama sudah v1.2 dan keputusan final sudah ada.

**Usulan revisi**

- Ubah status menjadi "Diterapkan" atau "Catatan historis".
- Tambahkan catatan di atas:
  > Bagian "Usulan" di dokumen ini adalah catatan historis. Keputusan yang berlaku ada di tabel "Keputusan final" dan di dokumen utama v1.2.
- Atau hapus opsi yang tidak dipilih dari item 7 dan 9.

**Dampak jika tidak diperbaiki:** pembaca baru bisa mengira enkripsi backup atau tabel master seni masih akan diimplementasikan.

**Keputusan:** tidak.

---

## Keputusan final

| No | Pertanyaan | Keputusan |
|---|---|---|
| 3 | Retensi backup 14 hari | **Opsi B**: tetap Telegram, retensi tidak otomatis, pembersihan manual; risiko dicatat |
| 6 | Pembatalan setelah invoice dibayar | **Tolak**, arahkan ke panitia; organizer membatalkan dengan audit + refund manual |
| 7 | Jika paket maksimum > 4 MB | **Kompres logo saat ekspor** (≤512 KB); fallback turunkan baris |

---

## Urutan penerapan yang disarankan

1. **Sebelum Fase 0:** item 1 (status cancelled), 2 (skema `backup_runs`), 8 (audit cancel), 9 (seed admin).
2. **Sebelum Fase 2:** item 6 (pembatalan vs invoice).
3. **Sebelum Fase 3:** item 3 (retensi backup), 7 (kapasitas 4 MB).
4. **Sebelum Task B (repo skor):** item 4 (manifest) dan 5 (`TUNGGAL`).
5. **Dokumentasi:** item 10.

---

## File yang perlu diubah

| File | Bagian |
|---|---|
| `docs/portal/spesifikasi-fitur.md` | §3.10, §3.15, §3.17, §3.20, §5.8, §10 |
| `docs/portal/task-pengerjaan.md` | A5, A19, A21, A24, C1 |
| `docs/portal/kontrak-paket-ekspor.md` | §2, §3, §7, §9.1, §10 |
| `docs/portal/prd.md` | §11, §12 |
| `docs/portal/revisi-dokumen.md` | Header dan item 7/9 (status historis) |
| `trisula_navatara/docs/portal/kontrak-paket-ekspor.md` | Salinan kanonik; samakan perubahan item 4 dan 5 |

**Catatan sinkronisasi:** perubahan item 4 dan 5 adalah aturan validasi, bukan perubahan format file. `schema_version` tidak perlu naik jika format ZIP dan kolom tetap sama, tetapi rilis portal dan importer harus disepakati bersama. Jika tim memutuskan paket lama harus ditolak secara eksplisit, naikkan `schema_version` dan dokumentasikan di kedua repo.

---

## Perubahan tambahan saat penerapan v1.2

Selain 10 item di atas, hal-hal berikut ikut dirapikan saat penerapan:

| Perubahan | Lokasi |
|---|---|
| Kontradiksi `TUNGGAL` vs `team_size` dihapus; `team_size = 1` selalu baris individu, `team_size > 1` selalu baris tim | kontrak §5, §7, §10 |
| Validasi `event.json.logo` harus menunjuk file logo yang ada di ZIP | kontrak §9.1 |
| Pembatalan oleh organizer eksplisit mengubah semua registrasi menjadi `cancelled`, melepas klaim/kuota, dan membatalkan invoice | spec §3.10, §5.8; task A19 |
| Aksi pembatalan organizer ditempatkan di detail verifikasi dengan alasan wajib dan peringatan bila event sudah pernah diekspor | task A20 |
| Keunikan kategori seni memakai `(event_id, age_category_id, jenkel, kategori_seni)`; nama tampilan boleh sama | spec §3.9, §5.5; task A12 |
| `event.json.logo` kosong hanya valid bila ZIP tidak memuat file logo; importer menolak `seni_categories` duplikat | kontrak §4, §9.1, §10 |
| Halaman minimal `/akun/password` dibuat di A5 agar redirect `must_change_password` tidak bergantung pada A19 | task A5, A19 |
| Backup memakai satu read transaction/snapshot; fallback jam sepi + risiko dicatat bila snapshot tidak didukung | spec §10; task C1 |
| Audit `organizer.*`, `user.login_failed`, `staff.*`, `event.publish`, `event.config_update`, `event.freeze_config`, `registration.*`, `invoice.*`, dan `submission.cancel` diselaraskan dengan daftar aksi wajib | spec §3.17; task A4–A5, A9–A12, A17–A25 |
| Referensi PRD untuk modul operasional diperbaiki ke Spec §8–§10 | PRD §9 |
| README mencantumkan dua dokumen revisi | README |

**Status akhir:** dokumen portal v1.2 siap dijadikan dasar implementasi. Kontrak sudah disinkronkan ke `trisula_navatara/docs/portal/kontrak-paket-ekspor.md`; rilis portal dan importer tetap harus dilakukan bersamaan.

> **v1.3:** revisi teknis setelah review implementasi ada di [revisi-dokumen-teknis.md](./revisi-dokumen-teknis.md). Dokumen utama kini v1.3; kontrak tetap v1.2 (`schema_version` 1).
