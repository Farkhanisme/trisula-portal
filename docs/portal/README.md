# Dokumen Portal Pendaftaran

Folder ini berisi dokumen produk dan teknis untuk portal pendaftaran Trisula Navatara.

## Isi

| File | Isi | Untuk siapa |
|---|---|---|
| [prd.md](./prd.md) | Latar belakang, tujuan, peran, lingkup, metrik, risiko, fase | Pemilik produk & pemangku kepentingan |
| [spesifikasi-fitur.md](./spesifikasi-fitur.md) | Model data, aturan validasi, alur, rute, keamanan, deployment | Engineer yang membangun portal |
| [kontrak-paket-ekspor.md](./kontrak-paket-ekspor.md) | Format ZIP, JSON, kolom xlsx, aturan impor dan re-impor | Engineer portal **dan** engineer aplikasi skor |
| [task-pengerjaan.md](./task-pengerjaan.md) | Rencana implementasi portal (Bagian A dan C) | Engineer yang mengeksekusi portal |
| [revisi-dokumen.md](./revisi-dokumen.md) | Catatan historis revisi v1.0 → v1.1 | Auditor & pemelihara dokumen |
| [revisi-dokumen-lanjutan.md](./revisi-dokumen-lanjutan.md) | Catatan historis revisi v1.1 → v1.2 | Auditor & pemelihara dokumen |
| [revisi-dokumen-teknis.md](./revisi-dokumen-teknis.md) | Catatan historis revisi teknis v1.2 → v1.3 | Auditor & pemelihara dokumen |

Template impor referensi ada di [`../referensi/`](../referensi/).

## Urutan baca

1. `prd.md` — pahami kenapa dan untuk siapa.
2. `spesifikasi-fitur.md` — pahami bentuk data dan aturannya.
3. `kontrak-paket-ekspor.md` — pahami batas antara portal dan aplikasi skor.
4. `task-pengerjaan.md` — eksekusi per task.
5. `revisi-dokumen.md`, `revisi-dokumen-lanjutan.md`, dan `revisi-dokumen-teknis.md` — hanya bila perlu menelusuri alasan perubahan.

## Catatan penting

- **Kontrak adalah salinan.** Sumber kanonik `kontrak-paket-ekspor.md` ada di repo aplikasi skor: `trisula_navatara/docs/portal/kontrak-paket-ekspor.md`. Perubahan format harus disinkronkan ke kedua repo dalam satu rilis.
- **Bagian B tidak ada di sini.** Task impor paket (B1–B6) dikerjakan di repo `trisula_navatara` dan disimpan di `docs/superpowers/plans/2026-12-03-portal-import.md` pada repo tersebut.
- **Template xlsx** di `docs/referensi/` hanya acuan urutan kolom. Sheet `Referensi` dan `Petunjuk` tidak dibaca importer.

## Aturan perubahan kontrak

- `schema_version` di `manifest.json` hanya naik bila ada perubahan yang tidak kompatibel.
- Penambahan kolom opsional di xlsx tidak menaikkan versi; importer harus mengabaikan kolom tak dikenal.
- Perubahan nama kolom wajib, tipe data, atau arti nilai menaikkan versi dan harus disepakati kedua sisi.
- Portal tidak boleh mengubah nama kolom, arti nilai, atau struktur ZIP secara sepihak.
