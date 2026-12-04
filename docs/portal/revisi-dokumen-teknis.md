# Daftar Revisi Teknis Dokumen Portal (v1.3)

**Status:** Diterapkan (v1.3)  
**Tanggal:** 2026-12-04  
**Dasar:** review kelaikan implementasi dokumen v1.2 (terutama cara `db.batch` bekerja)  
**Ruang lingkup:** `docs/portal/prd.md`, `docs/portal/spesifikasi-fitur.md`, `docs/portal/task-pengerjaan.md`, `docs/portal/revisi-dokumen.md`, `docs/portal/revisi-dokumen-lanjutan.md`, `docs/portal/README.md`

> Dokumen ini melengkapi `revisi-dokumen.md` (v1.1) dan `revisi-dokumen-lanjutan.md` (v1.2). Fokusnya adalah celah teknis yang akan menghambat implementasi, bukan perubahan lingkup produk.
>
> **Kontrak paket tidak berubah.** `kontrak-paket-ekspor.md` (salinan maupun kanonik) tetap v1.2 dengan `schema_version` 1. Perubahan hanya di dokumen portal.

---

## Ringkasan

| No | Topik | Dokumen utama | Prioritas | Jenis |
|---|---|---|---|---|
| 1 | `RETURNING` dipakai lintas statement dalam satu batch | spec §5.7/§5.10/§7; task A17/A24 | P0 | Kebenaran transaksi |
| 2 | Aturan biaya entry belum didefinisikan | spec §5.5/§5.7; PRD §11; task A17 | P0 | Aturan bisnis |
| 3 | Guard baca dan mutasi memakai fungsi yang sama | spec §4/§5.2/§9; task A4/A5/A6/A9b/A20 | P0 | Keamanan |
| 4 | Enforce `must_change_password` di middleware Edge | spec §4; task A4/A5 | P0 | Keamanan & arsitektur |
| 5 | `organizers.slug` wajib tetapi tidak dibuat di A8 | task A8 | P2 | Kelengkapan |
| 6 | Status `finished` tidak punya aksi transisi | spec §5.4; task A11 | P2 | Kelengkapan |
| 7 | `organizerCancelSubmission` didefinisikan di dashboard pendaftar | task A19/A20 | P2 | Struktur kode |
| 8 | Rute audit tidak ada di tabel rute | spec §6 | P2 | Dokumentasi |
| 9 | Klaim "batch gagal utuh" tidak menyebut sumber atomisitas | spec §5.7/§7; task Global Constraints | P2 | Kejelasan |
| 10 | Platform admin bisa membuka bukti bayar tanpa `support_access` | spec §9; PRD §12; task A6 | P2 | Keamanan |
| 11 | Dua definisi segmen `[slug]` di pohon rute berbeda | spec §5.7/§6; task A17 | Minor | Routing |
| 12 | Prioritas backup di PRD terlalu rendah | PRD §9 | Minor | Prioritas |

---

## 1. `RETURNING` lintas statement dalam satu batch

**Lokasi:** spec §5.7, §5.10, §7; task A17, A24.

**Masalah:** `db.batch([...])` menerima daftar statement yang sudah disusun. Nilai `RETURNING` dari statement pertama tidak bisa dipakai untuk menyusun statement berikutnya di batch yang sama. Pola lama (`UPDATE ... RETURNING` lalu `INSERT` dengan nilai tersebut) tidak dapat diimplementasikan.

**Perbaikan v1.3:**

- Invoice: `UPDATE events SET invoice_seq = invoice_seq + 1 WHERE id = ?` lalu
  `INSERT INTO invoices (...) SELECT ?, ?, 'INV/' || slug || '/' || invoice_seq, ?, 'unpaid', ... FROM events WHERE id = ?`.
  `UPDATE` wajib mendahului `INSERT ... SELECT`. Setelah batch, periksa `rowsAffected`; jika bukan 1, ulangi maksimal 3 kali.
- Ekspor: `UPDATE events SET last_export_version = last_export_version + 1 WHERE id = ? AND last_export_version = ?` lalu
  `INSERT INTO event_exports (...) SELECT ?, id, last_export_version, ... FROM events WHERE id = ? AND last_export_version = ?`
  (parameter terakhir = versi baru). Indeks unik `(event_id, version)` menjadi penjaga kedua. Jika `rowsAffected` bukan 1, buang ZIP dan ulangi dari awal.
- `RETURNING` hanya boleh dipakai untuk memeriksa hasil, bukan untuk menyusun statement berikutnya.

---

## 2. Aturan biaya entry

**Lokasi:** spec §5.5/§5.7; PRD §11; task A17.

**Masalah:** `fee_per_entry` dan `fee_override` ada di skema, tetapi tidak ada aturan mana yang dipakai dan kapan di-snapshot.

**Perbaikan v1.3:** `fee_amount = fee_override ?? fee_per_entry`, dihitung saat submit, disimpan di `registration_entries.fee_amount`, dan `invoices.amount` = jumlah snapshot tersebut. Perubahan biaya setelah freeze hanya berlaku untuk entry baru.

---

## 3. Guard baca vs mutasi

**Lokasi:** spec §4, §5.2, §9; task A4, A5, A6, A9b, A20.

**Masalah:** `requireOrganizerMember` saja tidak bisa membedakan baca dan tulis. Jika semua mutasi memakai guard yang sama, cookie `support_access` bisa ikut lolos.

**Perbaikan v1.3:**

- `requireOrganizerMember(eventId)` untuk halaman baca dan menerima sesi dukungan.
- `requireOrganizerMutation(eventId)` untuk semua Server Action/route mutasi dan **selalu menolak** sesi dukungan.
- `requireEventOwner(eventId)` tetap untuk aksi khusus owner.
- Platform admin tanpa cookie `support_access` aktif ditolak membuka `payment_proof`.

---

## 4. Lokasi enforcement `must_change_password`

**Lokasi:** spec §4; task A4, A5.

**Masalah:** `middleware.ts` berjalan di Edge dan tidak nyaman mengakses Turso per request. Rencana lama menaruh enforcement di sana tanpa menjelaskan mekanismenya.

**Perbaikan v1.3:** enforcement ada di `requireUser()` dan layout server. Selama `must_change_password = 1`, semua halaman selain `/akun/password` dan `/keluar` dialihkan ke `/akun/password`. `middleware.ts` dihapus dari daftar file A5.

---

## 5. Slug organizer

**Lokasi:** task A8.

**Masalah:** `organizers.slug` NOT NULL UNIQUE, tetapi A8 tidak menyebut pembuatannya.

**Perbaikan v1.3:** `slugifyOrganizerName(name)` + suffix `-2`, `-3`, ... bila bentrok, dibuat dalam batch registrasi. Unique constraint menjadi penjaga; ulangi maksimal 3 kali bila bentrok.

---

## 6. Transisi status `finished`

**Lokasi:** spec §5.4; task A11.

**Masalah:** `finished` ada di enum, tetapi hanya ada aksi `closeRegistration` dan `archiveEvent`.

**Perbaikan v1.3:** tambah `finishEvent(eventId)` hanya dari `registration_closed`, dan `archiveEvent` hanya dari `finished`. Transisi mundur ditolak. Koreksi data setelah `finished` tetap boleh lewat verifikasi.

---

## 7. Lokasi `organizerCancelSubmission`

**Lokasi:** task A19, A20.

**Masalah:** fungsi didefinisikan di task dashboard pendaftar (A19), padahal dipakai antrean verifikasi (A20).

**Perbaikan v1.3:** `cancelSubmission` dan `organizerCancelSubmission` dipindahkan ke `lib/registration/cancel.ts`; A19 membuat modul, A20 mengonsumsinya.

---

## 8. Rute audit

**Lokasi:** spec §6.

**Perbaikan v1.3:** tambah `/org/event/[id]/audit` dan `/platform/audit` ke tabel rute, sesuai §8 dan Task C2.

---

## 9. Sumber atomisitas batch

**Lokasi:** spec §5.7, §7; task Global Constraints.

**Masalah:** kalimat "trigger ... sehingga batch gagal utuh" membuat trigger tampak sebagai sumber atomisitas.

**Perbaikan v1.3:** atomisitas berasal dari `db.batch([...], "write")` yang berjalan sebagai satu transaksi. Trigger `RAISE(ABORT)` hanya membatalkan transaksi tersebut. Unique index dan trigger adalah penjaga, bukan pengganti transaksi.

---

## 10. Akses platform admin ke bukti bayar

**Lokasi:** spec §9; PRD §12; task A6.

**Masalah:** platform admin disebut boleh membuka `payment_proof` "dengan alasan", tetapi tidak diwajibkan memegang cookie dukungan.

**Perbaikan v1.3:** akses hanya jika cookie `support_access` aktif untuk organizer terkait; alasan wajib dan audit `support.access`. Platform admin tanpa cookie ditolak.

---

## 11. Rute wizard pendaftaran

**Lokasi:** spec §5.7/§6; task A17.

**Masalah:** `app/(public)/event/[slug]/page.tsx` dan `app/event/[slug]/daftar/page.tsx` mendefinisikan segmen `[slug]` di dua pohon berbeda.

**Perbaikan v1.3:** wizard dipindah ke `app/(public)/event/[slug]/daftar/page.tsx` (URL tetap `/event/[slug]/daftar`).

---

## 12. Prioritas backup

**Lokasi:** PRD §9.

**Masalah:** backup harian berstatus "Sebaiknya", padahal menyangkut PII dan bagian operasional wajib.

**Perbaikan v1.3:** baris Operasional (backup harian, rate limit, audit viewer) menjadi **Wajib**.
