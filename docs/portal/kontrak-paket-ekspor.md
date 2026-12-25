# Kontrak Paket Ekspor — Portal → Aplikasi Skor

> **Salinan.** Sumber kanonik dokumen ini ada di repo aplikasi skor: `trisula_navatara/docs/portal/kontrak-paket-ekspor.md`. Perubahan format harus disinkronkan ke kedua repo dalam satu rilis dan menaikkan `schema_version` bila tidak kompatibel. Portal tidak boleh mengubah nama kolom, arti nilai, atau struktur ZIP secara sepihak.

**Status:** Final v1.3
**Tanggal:** 2026-12-25
**Dipakai oleh:** Portal (menghasilkan) dan aplikasi Trisula Navatara (mengimpor)

---

## 1. Tujuan

Mendefinisikan satu format paket yang stabil antara portal dan aplikasi skor, sehingga:

- Penyelenggara hanya mengetik konfigurasi dan data atlet sekali.
- Aplikasi skor dapat membuat event, konfigurasi, dan daftar atlet dari satu unggahan.
- Format dapat diuji tanpa menunggu portal selesai (cukup contoh ZIP).

## 2. Struktur ZIP

```
portal-<slug>-v<versi>-<YYYYMMDD>.zip
├── manifest.json
├── event.json
├── config.json
├── atlet_tanding.xlsx
├── atlet_seni.xlsx
└── logo.<png|jpg|jpeg|webp>   (opsional)
```

Aturan:

- Maksimal **4 MB** (4 × 1024 × 1024 byte). Batas ini mengikuti batas body respons Vercel.
- Nama file yang diizinkan hanya: `manifest.json`, `event.json`, `config.json`, `atlet_tanding.xlsx`, `atlet_seni.xlsx`, dan satu logo bernama `logo.png`, `logo.jpg`, `logo.jpeg`, atau `logo.webp`.
- Semua nama file persis seperti di atas (huruf kecil).
- Tidak boleh ada folder di dalam ZIP.
- `atlet_tanding.xlsx` dan `atlet_seni.xlsx` selalu ada, walaupun hanya berisi header.
- `logo` opsional; jika ada, namanya harus tercatat di `event.json`.
- Logo di dalam ZIP di-resize/dikompres oleh portal menjadi maksimal 512 KB; file asli di tabel `files` portal tidak berubah. Hash di `manifest.files` dihitung dari file yang benar-benar ada di ZIP.

## 3. `manifest.json`

```json
{
  "schema_version": 2,
  "portal": "trisula-portal",
  "portal_version": "1.3.0",
  "export_version": 3,
  "exported_at": "2026-12-03T10:00:00.000Z",
  "event": {
    "portal_event_id": "01JABCDEF...",
    "portal_organizer_id": "01JORG...",
    "slug": "kejuaraan-pencak-silat-2026",
    "name": "Kejuaraan Pencak Silat 2026",
    "organizer_name": "IPS I Kota Bandung"
  },
  "counts": {
    "age_categories": 5,
    "tanding_classes": 40,
    "seni_categories": 8,
    "tanding_rows": 120,
    "seni_rows": 30
  },
  "files": [
    { "path": "event.json", "sha256": "<hex>", "bytes": 512 },
    { "path": "config.json", "sha256": "<hex>", "bytes": 4096 },
    { "path": "atlet_tanding.xlsx", "sha256": "<hex>", "bytes": 20480 },
    { "path": "atlet_seni.xlsx", "sha256": "<hex>", "bytes": 10240 },
    { "path": "logo.png", "sha256": "<hex>", "bytes": 8192 }
  ]
}
```

Aturan:

- `schema_version` wajib `2`. Versi lain ditolak dengan pesan "Paket dibuat oleh versi portal yang tidak didukung."
- `export_version` bilangan bulat naik satu setiap ekspor untuk event yang sama.
- `files[].sha256` adalah SHA-256 heksadesimal dari isi file; `manifest.json` sendiri tidak di-hash.
- Importer memverifikasi setiap file yang tercantum dan menolak paket bila hash tidak cocok.
- ZIP hanya boleh berisi `manifest.json` dan file yang tercantum pada `files`. Importer menolak seluruh paket jika:
  1. ada file yang tercantum di `files` tetapi tidak ada di ZIP;
  2. ada file di ZIP selain `manifest.json` yang tidak tercantum di `files`; atau
  3. ada nama file di luar allowlist pada §2.
- `manifest.json` tidak di-hash dan **tidak boleh** tercantum di `files`.
- `files[].path` harus unik dan hanya boleh berisi nama file dari allowlist §2. Paling banyak satu file logo.
- Importer menolak paket jika `files` memuat `manifest.json`, ada path duplikat, atau ada lebih dari satu file logo.

## 4. `event.json`

```json
{
  "name": "Kejuaraan Pencak Silat 2026",
  "eventname_suggestion": "kejuaraan-pencak-silat-2026",
  "description": "Kejuaraan antar pelajar se-Jawa Barat.",
  "location": "GOR Pajajaran",
  "city": "Bandung",
  "event_date": "2026-12-20",
  "event_end_date": "2026-12-21",
  "logo": "logo.png",
  "contact_name": "Panitia Pendaftaran",
  "contact_phone": "081234567890",
  "kategori_pertandingan": "Tanding, Seni",
  "timezone": "Asia/Jakarta"
}
```

Aturan:

- `eventname_suggestion` adalah usulan untuk kolom `eventname` aplikasi skor. Importer menampilkan kolom ini di pratinjau dan mengizinkan penyelenggara mengubahnya.
- `eventname` final harus unik di `master.db`. Jika bentrok, importer menolak dan meminta nama lain.
- Semua field teks (`description`, `location`, `city`, `contact_name`, `contact_phone`, `kategori_pertandingan`, `timezone`) wajib berupa string; nilai kosong ditulis `""`, bukan `null`.
- `event_date` dan `event_end_date` wajib diisi dengan format `YYYY-MM-DD`; `event_end_date` boleh sama. Bila event belum memiliki tanggal, portal menolak ekspor dengan pesan yang jelas.
- `logo` boleh `null` atau string kosong **hanya jika ZIP tidak memuat file logo**; jika diisi, harus cocok dengan nama file logo di ZIP.

## 5. `config.json`

```json
{
  "seni_mode": "single",
  "age_categories": [
    { "key": "01JAGE1", "name": "Usia Dini", "order": 1, "pool_enabled": false }
  ],
  "tanding_classes": [
    {
      "key": "01JCLS1",
      "age_category": "Usia Dini",
      "jenkel": "Putra",
      "name": "A",
      "weight_min": 30,
      "weight_max": 35,
      "active": true
    }
  ],
  "seni_categories": [
    {
      "key": "01JSEN1",
      "age_category": "Usia Dini",
      "jenkel": "Putri",
      "name": "Tunggal Putri Usia Dini",
      "kategori_seni": "TUNGGAL",
      "team_size": 1,
      "active": true
    }
  ]
}
```

Aturan:

- `name` pada kategori usia dan kelas adalah **sumber kebenaran** dan harus sama persis dengan `k_usia`/`kelas` di baris atlet setelah normalisasi spasi. Untuk kategori seni, pencocokan memakai `age_category`, `jenkel`, dan `kategori_seni`; `name` hanya nama tampilan.
- `key` hanya untuk ketertelusuran dan re-impor; aplikasi skor tidak menyimpannya sebagai ID.
- Untuk sementara `kategori_seni` hanya boleh `TUNGGAL` atau `BEREGU` (uppercase). `GANDA` dan kategori kreatif ditunda.
- `team_size`: `TUNGGAL` = 1, `BEREGU` = 3. Kombinasi lain ditolak.
- `team_size = 1` selalu berupa baris individu; `team_size > 1` selalu berupa baris tim.
- `age_categories[].pool_enabled` adalah boolean (default `false`). Hanya boleh `true` untuk kategori usia bernama `Usia Dini` atau `Pra Remaja` (setelah normalisasi spasi, case-insensitive). Kategori lain wajib `false`.
- `registration_scope` (bila dikirim) adalah field tambahan yang harus diabaikan importer; tidak disimpan sebagai konfigurasi event.
- `active: false` berarti kategori/kelas tidak ditawarkan lagi, tetapi data lama tetap valid. Importer tetap menulisnya sebagai nonaktif.
- `seni_mode` disertakan agar importer dapat memvalidasi aturan duplikat. Importer tidak menyimpan nilai ini sebagai konfigurasi event.
- Setiap baris `atlet_seni` harus cocok dengan salah satu `seni_categories` berdasarkan `age_category`, `jenkel`, dan `kategori_seni`. Kombinasi `(age_category, jenkel, kategori_seni)` harus unik di dalam `config.json`; `name` hanya nama tampilan. Untuk baris tim, jumlah anggota harus sama dengan `team_size`; untuk baris individu (`team_size = 1`), seluruh kolom anggota kosong.
- Aplikasi skor tidak memiliki tabel master kategori seni. `seni_categories` hanya dipakai untuk validasi dan pratinjau; `kategori_seni` disimpan sebagai teks pada `peserta_seni`.

## 6. `atlet_tanding.xlsx`

Sheet: `Atlet`.

Urutan kolom mengikuti template referensi `trisula-portal/docs/referensi/Template_Impor_Atlet_Tanding.xlsx` (sheet `Atlet`). Sheet `Referensi` dan `Petunjuk` pada template tidak dibaca importer.

Kolom (urutan ini, nama header persis):

| Kolom | Wajib | Catatan |
|---|---|---|
| `nama_atlet` | ya | |
| `jenkel` | ya | `Putra`/`Putri` |
| `k_usia` | ya | harus cocok dengan `age_categories[].name` |
| `kelas` | ya | harus cocok dengan `tanding_classes[].name` untuk usia + jenkel |
| `kontingen` | ya | |
| `sekolah` | tidak | |
| `nik` | ya | 16 digit, ditulis sebagai **teks** |
| `ttl` | tidak | teks bebas; exporter menggabungkan tempat lahir dan tanggal lahir menjadi `Tempat lahir, DD-MM-YYYY` |
| `pelatih` | tidak | |
| `no_pelatih` | tidak | teks, jaga angka 0 di depan |
| `kelas_sekolah` | kondisional | wajib untuk `Usia Dini` (1–6), `Pra Remaja` (1–3), `Remaja` (1–3); kosong untuk kategori usia lain. Angka relatif terhadap jenjang yang ditentukan kategori usia (bukan 1–12 absolut). |

Aturan:

- Satu baris = satu atlet pada satu kelas. Tanding selalu satu kelas per atlet, jadi NIK tidak boleh muncul dua kali.
- NIK ganda dalam file → seluruh impor dibatalkan.
- `kelas_sekolah` wajib berupa bilangan bulat dalam rentang kategori usia; nilai di luar rentang atau kosong untuk kategori kanonik menggagalkan seluruh paket.
- Baris hanya berasal dari registrasi `verified` dengan invoice `paid`.
- Pengajuan baru mewajibkan `kontingen`, `pelatih`, dan `no_pelatih`; data lama yang tersimpan sebelum aturan ini dapat berisi kosong.

## 7. `atlet_seni.xlsx`

Sheet: `Atlet`.

Urutan kolom mengikuti template referensi `trisula-portal/docs/referensi/Template_Impor_Atlet_Seni.xlsx` (sheet `Atlet`) untuk kolom wajib, ditambah kolom `kategori_seni`, `nama_tim`, dan `anggota_*` yang diperkenalkan kontrak ini. Sheet `Referensi` dan `Petunjuk` pada template tidak dibaca importer.

Kolom:

| Kolom | Wajib | Catatan |
|---|---|---|
| `nama_atlet` | ya | nama atlet untuk individu; nama tim untuk tim |
| `jenkel` | ya | `Putra`/`Putri` |
| `k_usia` | ya | cocok dengan kategori usia |
| `kontingen` | ya | |
| `sekolah` | tidak | |
| `nik` | kondisional | wajib untuk individu; **kosong** untuk tim |
| `ttl` | tidak | gabungan tempat lahir dan tanggal lahir (`Tempat lahir, DD-MM-YYYY`) dari exporter |
| `pelatih` | tidak | |
| `no_pelatih` | tidak | |
| `kategori_seni` | ya | `TUNGGAL` atau `BEREGU` |
| `nama_tim` | kondisional | wajib untuk `BEREGU`, kosong untuk `TUNGGAL` |
| `anggota_1_nama` … `anggota_6_nama` | kondisional | untuk `BEREGU` saat ini tepat 3 anggota berurutan tanpa lubang; kolom ke-4 s.d. ke-6 kosong (disisakan untuk kategori tim lain di masa depan) |
| `anggota_1_nik` … `anggota_6_nik` | kondisional | diisi untuk tim |

Aturan:

- **Individu:** `nik` terisi, `nama_tim` dan kolom anggota kosong.
- **Tim:** `nik` kosong, `nama_atlet` = `nama_tim` setelah normalisasi spasi, kolom anggota terisi berurutan tanpa lubang.
- `TUNGGAL` wajib berupa baris individu: `nik` terisi, `nama_tim` kosong, dan seluruh kolom `anggota_*` kosong. `team_size` = 1.
- `BEREGU` wajib berupa baris tim: `nik` kosong, `nama_atlet` sama dengan `nama_tim` setelah normalisasi spasi, dan tepat 3 anggota (nama + NIK 16 digit), tanpa lubang. `team_size` = 3.
- Untuk baris tim, jumlah anggota harus sama dengan `team_size`; untuk baris individu, seluruh kolom anggota kosong.
- Kunci duplikat dalam file:
  - NIK terisi → `nik + kategori_seni`.
  - NIK kosong (tim) → `nama_atlet + jenkel + k_usia + kategori_seni`.
- Jika `seni_mode = single`, satu NIK hanya boleh muncul pada satu baris `atlet_seni`. NIK pada `anggota_*_nik` juga dihitung. Pelanggaran menggagalkan seluruh paket.
- Jika `seni_mode = multiple`, NIK yang sama boleh muncul di beberapa baris asalkan `kategori_seni` berbeda. Pasangan `(nik, kategori_seni)` tidak boleh berulang, termasuk bila NIK muncul sebagai anggota tim.
- Baris hanya berasal dari registrasi `verified` dengan invoice `paid`.
- Pengajuan baru mewajibkan `kontingen`, `pelatih`, dan `no_pelatih`; data lama yang tersimpan sebelum aturan ini dapat berisi kosong.

## 8. Normalisasi dan pencocokan

| Nilai | Aturan |
|---|---|
| Nama atlet, tim, kelas, kategori, kontingen, pelatih, sekolah | trim + rapikan spasi ganda; huruf tidak diubah |
| `jenkel` | hanya `Putra`/`Putri` (case-insensitive saat dibaca) |
| `k_usia`, `kelas` | pencocokan case-insensitive setelah normalisasi spasi |
| `nik` | hanya digit, tepat 16; sel Excel bertipe teks |
| `kelas_sekolah` | bilangan bulat relatif; wajib 1–6 untuk `Usia Dini`, 1–3 untuk `Pra Remaja`/`Remaja`; kosong untuk kategori lain |
| `ttl` | teks bebas; trim; exporter menggabungkan tempat lahir + tanggal lahir (`Tempat lahir, DD-MM-YYYY`) |
| `no_pelatih` | teks; leading zero dipertahankan |
| Angka berat | bilangan bulat ≥ 0 atau kosong |

Excel:

- NIK dan nomor pelatih **wajib** ditulis sebagai sel teks agar tidak berubah menjadi notasi ilmiah.
- Baris header harus ada di baris pertama sheet `Atlet`.
- Baris kosong diabaikan.
- Maksimal 5.000 baris per file (batas keamanan server).
- Portal wajib memastikan paket maksimum (logo + dua xlsx 5.000 baris) tetap ≤ 4 MB, antara lain dengan mengompres logo saat ekspor. Bila masih melebihi, batas baris per file diturunkan.

## 9. Aturan impor di aplikasi skor

### 9.1 Validasi paket

1. ZIP terbaca, maksimal **4 MB**, sesuai allowlist §2, tanpa folder dan tanpa path traversal.
2. `manifest.json` ada, `schema_version = 2`.
3. Semua file di `files` ada dan SHA-256 cocok; tidak ada file tambahan di ZIP selain `manifest.json` dan file yang tercantum di `files`.
4. `event.json` dan `config.json` valid menurut skema.
5. Kedua xlsx punya sheet `Atlet` dan header yang dikenal.
6. `files` tidak memuat `manifest.json`, tidak ada path duplikat, dan paling banyak satu file logo. Jika ada logo, `event.json.logo` harus menunjuk file logo yang ada di ZIP.

Jika salah satu gagal → tolak seluruh paket, tampilkan pesan.

### 9.2 Pratinjau

Menampilkan:

- Nama event, penyelenggara, tanggal.
- Jumlah kategori usia, kelas, kategori seni, baris tanding, baris seni.
- `eventname` usulan (bisa diedit) dan status ketersediaannya.
- Mode: **event baru** atau **perbarui event tertaut** (berdasarkan `portal_event_id`).
- Konflik: NIK sudah ada dengan nama berbeda, kelas tidak ditemukan, kategori seni tidak ditemukan, duplikat dalam file.
- Daftar baris bermasalah (maksimal 50 ditampilkan; sisanya di laporan unduhan).

Pratinjau tidak menulis apa pun.

### 9.3 Terapkan

Dalam satu transaksi logis:

1. Buat/perbarui baris `event` di `master.db`:
   - `eventname` final (unik), `authentication` acak 6–8 karakter alfanumerik (bisa diedit di pratinjau), `event_name`, `description`, `location`, `event_date`, `event_end_date`, `kategori_pertandingan`, `status = 'draft'`. Aktivasi event memakai aksi aktifkan event yang sudah ada setelah impor.
   - Simpan `portal_event_id`, `portal_export_version`, dan `portal_organizer_name`.
2. Buat direktori dan database event (`server/db/events/<id>/match.db`), terapkan migrasi.
3. Tulis `kategori_usia` (termasuk `pool_enabled`) dan `tanding_kelas` dari `config.json` (`sumber_master_id = NULL`).
3b. `seni_categories` **tidak** ditulis sebagai master data karena aplikasi skor tidak memiliki tabel master kategori seni. Config ini hanya dipakai untuk validasi dan pratinjau; nilai `kategori_seni` disimpan sebagai teks pada `peserta_seni` saat impor atlet.
4. Impor `atlet_tanding.xlsx` memakai aturan impor tanding yang ada.
5. Impor `atlet_seni.xlsx` memakai aturan seni yang diperluas (membaca `kategori_seni` dan anggota).
6. Salin logo ke `uploads/`, set `logo_path`.
7. Catat ringkasan impor.

Jika ada satu baris invalid → batalkan seluruh penerapan (atomik) dan kembalikan laporan error.

### 9.4 Impor ulang

- Paket dengan `export_version` ≤ versi terakhir yang diterapkan ditolak.
- Konfigurasi: hanya menambah kategori/kelas yang belum ada; tidak pernah rename atau hapus. `pool_enabled` kategori yang sudah ada di aplikasi skor tidak ditimpa oleh paket re-impor.
- Atlet: tambah berdasarkan NIK; perbarui data atlet yang sudah ada hanya jika event belum punya jadwal/partai.
- Jika sudah ada jadwal/partai: hanya atlet baru yang ditambahkan; perubahan pada atlet lama dilewati dan dilaporkan.
- Atlet yang tidak ada di paket baru **tidak dihapus**; penghapusan manual oleh admin.
- Penerapan paket ditolak bila event tertaut sedang memiliki partai/penampilan aktif.

### 9.5 Eventname dan authentication

- `eventname` dipakai untuk login aplikasi skor; harus unik.
- `authentication` adalah password login event; dibuat acak dan ditampilkan sekali di ringkasan impor.
- Keduanya dapat diubah kemudian lewat Manajemen Event.

## 10. Perluasan importer seni di aplikasi skor

Perubahan yang diperlukan:

1. `validateImportRows` menerima `kategori_seni` dan tidak menolak baris seni yang punya kategori.
2. `duplicateKey` untuk seni memakai `nik + kategori_seni`, atau `nama|jenkel|k_usia|kategori_seni` bila NIK kosong.
3. `importAtletSeni` menulis `kategori_seni` ke `peserta_seni`.
4. Baris tim: `nama_atlet` = nama tim, `nik` = NULL, `kategori_seni` = `BEREGU`; penerapan menyimpan `anggota` sebagai referensi.
5. Kolom opsional `anggota` pada `peserta_seni` menyimpan `Nama (NIK); ...` untuk referensi; tidak wajib ditampilkan di UI v1.
6. Impor tetap atomik: satu baris invalid membatalkan seluruh paket.
7. Validasi `seni_mode`: kumpulkan seluruh NIK dari kolom `nik` dan `anggota_*_nik`. Untuk `single`, tolak jika ada NIK yang muncul lebih dari sekali. Untuk `multiple`, tolak jika ada pasangan `(nik, kategori_seni)` yang berulang.
8. Setiap baris seni harus cocok dengan `config.seni_categories` berdasarkan `age_category`, `jenkel`, dan `kategori_seni`; untuk baris tim, jumlah anggota harus sama dengan `team_size`; untuk baris individu, kolom anggota kosong.
9. Validasi bentuk baris berdasarkan `kategori_seni` dan `team_size`: `TUNGGAL` (`team_size = 1`) harus individu; `BEREGU` (`team_size = 3`) harus tim; campuran bentuk yang tidak sesuai menggagalkan paket.
10. Tolak `config.json` bila kombinasi `(age_category, jenkel, kategori_seni)` pada `seni_categories` duplikat.
11. Tolak baris `atlet_tanding.xlsx` bila `kelas_sekolah` kosong/di luar rentang untuk `Usia Dini`, `Pra Remaja`, atau `Remaja`; aturan nilai mengikuti §6 dan §8.

## 11. Laporan error

Jika penerapan gagal, unduh `Laporan_Impor_Paket.xlsx`:

Sheet `Kesalahan`:

| Kolom | Isi |
|---|---|
| `baris` | nomor baris di sheet asal (2 = baris data pertama) |
| `sheet` | `atlet_tanding`/`atlet_seni`/`config`/`manifest` |
| `nik` | NIK terkait, atau kosong |
| `pesan` | alasan yang bisa dibaca penyelenggara |

Sheet `Ringkasan`:

| Kolom | Isi |
|---|---|
| `total` | jumlah baris dibaca |
| `valid` | jumlah baris valid |
| `invalid` | jumlah baris bermasalah |
| `diterapkan` | `ya`/`tidak` |

## 12. Contoh manifest minimal

```json
{
  "schema_version": 2,
  "portal": "trisula-portal",
  "portal_version": "1.3.0",
  "export_version": 1,
  "exported_at": "2026-12-03T10:00:00.000Z",
  "event": {
    "portal_event_id": "01JEVENT0000000000000000",
    "portal_organizer_id": "01JORG00000000000000000",
    "slug": "contoh-kejuaraan",
    "name": "Contoh Kejuaraan",
    "organizer_name": "Contoh Organizer"
  },
  "counts": {
    "age_categories": 1,
    "tanding_classes": 1,
    "seni_categories": 1,
    "tanding_rows": 1,
    "seni_rows": 0
  },
  "files": [
    { "path": "event.json", "sha256": "<hex>", "bytes": 512 },
    { "path": "config.json", "sha256": "<hex>", "bytes": 1024 },
    { "path": "atlet_tanding.xlsx", "sha256": "<hex>", "bytes": 8192 },
    { "path": "atlet_seni.xlsx", "sha256": "<hex>", "bytes": 4096 }
  ]
}
```
