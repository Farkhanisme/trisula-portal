# Video Tutorial Pendaftaran Atlet

Panduan untuk pendaftar (atlet, pelatih, atau pengurus kontingen). Semua
rekaman memakai data demo lokal, bukan data produksi.

## Versi pendek (±98 detik)

| File | Ukuran | Rasio |
|---|---|---|
| `daftar-atlet-mobile.mp4` | 1080×1920 | 9:16 |
| `daftar-atlet-desktop.mp4` | 1920×1080 | 16:9 |

Cocok untuk teaser, status WhatsApp, atau tautan cepat di halaman event.

## Versi lengkap (±5 menit 7 detik)

| File | Ukuran | Rasio |
|---|---|---|
| `daftar-atlet-mobile-detail.mp4` | 1080×1920 | 9:16 |
| `daftar-atlet-desktop-detail.mp4` | 1920×1080 | 16:9 |

Versi ini menjelaskan setiap tombol dan navigasi dengan sorotan pada elemen
yang harus diklik: menu Event, Daftar sekarang, Lanjut pilih kategori,
Lanjut tinjau, Ajukan pendaftaran, Lihat tagihan, Transfer bank, dan Unggah
bukti. Kontingen dan pelatih diisi sekali per pengajuan, lalu berlaku untuk
semua atlet. Termasuk penjelasan surat rekomendasi, status pengajuan, dan
status invoice.

## Berkas pendukung

- `daftar-atlet.srt` — subtitle versi pendek.
- `daftar-atlet-detail.srt` — subtitle versi lengkap.
- `narasi.md`, `narasi-detail.md` — skrip narasi beserta timecode.
- `cover-*.png` — thumbnail untuk kedua versi.

Narasi memakai suara Bahasa Indonesia `id-ID-GadisNeural` (edge-tts) dan audio
dinormalisasi.

## Akun demo

| Versi | Username | Nama tampil |
|---|---|---|
| Mobile | `sari-trisula` | `Sari Dewi — Trisula` |
| Desktop | `budi-trisula` | `Budi Santoso — Trisula` |

Password akun demo diisi lewat environment `TUTORIAL_DEMO_PASSWORD` saat
capture dan tidak disimpan di repositori.

## Membuat ulang

Pipeline ada di `scripts/tutorial/`:

```bash
# 1. Siapkan database demo
TURSO_DATABASE_URL=file:/tmp/opencode/tutorial/demo.db bunx drizzle-kit migrate
TURSO_DATABASE_URL=file:/tmp/opencode/tutorial/demo.db bun scripts/tutorial/seed.ts

# 2. Jalankan server demo di port 3200 dengan TELEGRAM_API_BASE ke mock
#    (lihat scripts/tutorial) lalu ambil screenshot:
TUTORIAL_DEMO_PASSWORD=... bun scripts/tutorial/capture.ts mobile
TUTORIAL_DEMO_PASSWORD=... bun scripts/tutorial/capture-detail.ts mobile

# 3. Narasi, slide, video
bun scripts/tutorial/tts.ts
bun scripts/tutorial/tts-detail.ts
bun scripts/tutorial/render-slides.ts
bun scripts/tutorial/render-detail.ts
bun scripts/tutorial/build-video.ts
bun scripts/tutorial/build-video-detail.ts
```
