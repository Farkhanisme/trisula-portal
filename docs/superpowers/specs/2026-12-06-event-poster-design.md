# Design — Poster Event (Satu Poster per Event)

**Tanggal:** 2026-12-06
**Status:** Disetujui (opsi A)
**Topik:** Unggah & tampilkan satu poster per event
**Hubungan:** Menambah gambar poster terpisah dari logo event, mengikuti pola `event_logo`.

---

## 1. Intent (kenapa)

Event butuh gambar promosi besar (poster) selain logo kecil. Saat ini hanya logo yang
bisa diunggah, dan halaman publik bahkan belum menampilkan logo sama sekali. Poster
memberi konteks visual di kartu daftar event dan halaman detail.

## 2. Tujuan

1. Penyelenggara bisa mengunggah **satu** poster per event.
2. Poster tampil di halaman publik: thumbnail di daftar event dan gambar besar di detail.
3. Poster dipakai sebagai `og:image` halaman detail event.
4. Akses publik poster mengikuti status event, sama seperti logo.

## 3. Non-tujuan

- Galeri / multi poster.
- Poster ikut ke paket ekspor ZIP.
- Menghapus atau menggantikan logo.
- Crop / kompresi otomatis.
- Tombol hapus poster.

## 4. Anti-tujuan (dianggap gagal walau "jalan")

- Poster milik event `draft`/`archived` bisa diakses publik.
- Upload poster merusak atau menggantikan logo.
- Halaman publik error ketika event belum punya poster.

## 5. Constraints

- Pola unggah identik logo: simpan byte ke Telegram, catat baris di tabel `files`,
  lalu set kolom di `events`.
- Jenis file baru: `event_poster` (di `FileKind`).
- Batas ukuran **4 MB**, format **JPEG / PNG / WebP**.
- Poster **opsional** (tidak diperiksa saat publikasi; berbeda dari logo).
- Tanpa dependency runtime baru.

## 6. Approaches

- **A. Kolom baru `events.poster_file_id` + `FileKind` baru + route unggah baru** —
  paling selaras dengan pola logo yang sudah ada. **Dipilih.**
- B. Ambil "poster terbaru" dari tabel `files` tanpa kolom di `events` — lebih sedikit
  perubahan skema tapi query tidak langsung dan tidak konsisten dengan logo. Ditolak.
- C. Poster menggantikan logo sebagai satu gambar — menghilangkan ikon kecil. Ditolak.

## 7. Keputusan

- `events.poster_file_id` bertipe `text` dan nullable, tanpa foreign key (sama seperti
  `logo_file_id`).
- `getAuthorizedFile` memakai cabang akses yang sama untuk `event_logo` dan `event_poster`.
- `/api/files/[id]` menambahkan `event_poster` ke daftar file yang boleh di-cache publik.
- `og:image` memakai `NEXT_PUBLIC_SITE_URL` (sudah ada di `.env.local`) lewat
  `metadataBase` di root layout.
- Tidak ada tombol hapus poster (paritas dengan logo).

## 8. Yang diserahkan ke builder

- Ukuran preview poster dan breakpoint responsif.
- Teks bantuan di komponen unggah.
```