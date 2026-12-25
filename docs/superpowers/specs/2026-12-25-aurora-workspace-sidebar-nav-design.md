# Design — Aurora Workspace + Navigasi Sidebar

**Tanggal:** 2026-12-25
**Status:** Disetujui
**Cakupan:** seluruh permukaan (publik, akun, org, platform), navigasi, shell, primitif UI, wizard pendaftaran
**Dokumen terkait:** [Aurora Glass Public](./2026-12-11-aurora-glass-public-design.md), [Mobile Friendly Portal](./2026-12-06-mobile-friendly-portal-design.md), [Restyle UI Dark/Light](./2026-12-04-restyle-ui-dark-light-design.md)
**Revisi:** 2026-12-25 — dropdown ruang kerja dihapus: sidebar dan drawer menampilkan label area aktif di atas menu, lalu tautan "Ruang kerja lain" di bawah menu untuk pengguna multi-ruang kerja. Identitas workspace + badge dihapus dari navigasi.

---

## 1. Intent

Dua masalah yang diselesaikan bersama:

1. **Navigasi membingungkan.** Dropdown area di header mencampur "Publik" (situs) dengan ruang kerja (Akun/Organizer/Platform). Saat user login membuka halaman publik, link Beranda/Event hilang dan yang tersisa hanya dropdown "Publik". Pendaftar biasa melihat dropdown berisi "Publik" dan "Akun" padahal hanya satu yang berguna.
2. **Tampilan belum seragam.** Bahasa Aurora Glass baru dipakai di halaman publik, auth, dan sebagian komponen event. 25 halaman workspace (`akun`, `org`, `platform`), wizard pendaftaran, dan sidebar masih memakai gaya datar lama.

Keputusan: navigasi situs publik pindah ke header untuk semua orang; pengalih ruang kerja pindah ke sidebar workspace; bahasa Aurora Glass dibawa ke primitif bersama dan shell workspace.

## 2. Goals

1. Header menampilkan Beranda & Event untuk semua orang (tamu maupun login), tanpa dropdown area.
2. Sidebar workspace menampilkan label area aktif di atas menu. Pengguna multi-ruang kerja melihat tautan "Ruang kerja lain" di bagian bawah sidebar (tanpa dropdown).
3. User login di halaman publik punya satu tombol langsung ke ruang kerja utamanya (`Dashboard` → `/akun`).
4. Drawer mobile dikelompokkan: Jelajahi (Beranda, Event), label area aktif + seksi area, tautan ruang kerja lain (multi-ruang kerja), lalu akun/keluar.
5. Halaman workspace dan wizard memakai satu bahasa visual dengan halaman publik: `hero-mesh` halus di area konten workspace, glass terukur, kartu data solid, tipografi/ritme/radius konsisten.
6. Semua warna lewat token; `bun run check:theme` lolos; light/dark sama-sama benar; `data-testid` yang diuji e2e dipertahankan kecuali navigasi yang memang diubah.

## 3. Non-goals

- Perubahan alur bisnis, API, query data, atau copy bisnis.
- Fitur baru, dependency baru, atau library ikon baru.
- Restyle ulang halaman publik (hero, showcase, detail event, cara-daftar) — hanya chrome navigasi yang berubah.
- Glass di tabel, form, dan kartu data padat.
- Perubahan mekanisme tema (`trisula-theme`).

## 4. Anti-goals

- Blur bertumpuk atau glass di semua kartu.
- Dropdown berisi "Publik".
- Link publik hilang saat user login.
- Warna literal di TSX.
- Lebih dari 2 permukaan glass per viewport workspace.

## 5. Pendekatan

### Navigasi

- **A. Pisahkan situs publik & ruang kerja, pengalih di header** — ditolak: user memilih sidebar.
- **B. Tab area selalu terlihat** — ditolak: header penuh untuk multi-peran dan mencampur situs dengan ruang kerja.
- **C. Dropdown dikelompokkan ulang (Publik vs Ruang kerja)** — ditolak: masalah "publik di dalam dropdown" tetap ada.
- **D. Header situs publik + tautan ruang kerja di sidebar (dipilih).** Publik keluar dari dropdown; ruang kerja ditampilkan sebagai daftar tautan langsung di sidebar workspace; header fokus ke situs publik dan aksi akun.

### Tampilan

- **A. Primitif bersama + shell workspace (dipilih).** Aurora Glass masuk lewat komponen bersama dan `AppShell`, plus sentuhan layout di halaman ringkasan, filter, detail, dan wizard.
- **B. Restyle penuh tiap halaman workspace** — ditolak: 25 halaman, blur bertumpuk, mengganggu keterbacaan tabel/form.
- **C. Sekadar samakan token/spacing** — ditolak: belum terasa menyatu dengan halaman publik.

## 6. Navigasi

### 6.1 Model area

- `NavAreaKey` tetap: `public | akun | org | platform`.
- Area yang bisa dipilih di pengalih hanya ruang kerja: `workspaceLinks(auth, hasOrganizer)` → `Akun` (semua user login), `Organizer` (anggota organizer / akses dukungan), `Platform` (platform admin / akses dukungan), dengan urutan itu.
- `Publik` bukan area pilihan; halaman publik dijangkau lewat link Beranda/Event di header atau logo.

### 6.2 Header

- **Kiri (desktop `lg` ke atas):** logo Trisula → `/`; link publik **Beranda** (`/`) dan **Event** (`/event`) tampil di semua permukaan dan untuk semua user.
- **Kanan (desktop):**
  - Tamu: ThemeToggle, Masuk, Daftar.
  - Login di area publik: nama + peran, ThemeToggle, tombol `Dashboard` → `/akun`, Keluar.
  - Login di area workspace: nama + peran, ThemeToggle, Keluar (pengalih ruang kerja ada di sidebar).
- Tidak ada dropdown area di header.
- Status aktif: `Beranda` aktif hanya di `/`; `Event` aktif di `/event` dan turunannya.

### 6.3 Sidebar workspace (desktop `lg` ke atas)

- **Judul atas = label area aktif** (`AKUN` / `ORGANIZER` / `PLATFORM`), hanya berupa teks judul tanpa nama workspace atau badge.
- **`SectionNav`** langsung di bawah label area: ikon + label, sub-link Event (Ringkasan/Kategori/Verifikasi/Ekspor/Audit).
- **Bagian bawah (hanya jika user punya lebih dari satu ruang kerja):** garis pemisah + label `Ruang kerja lain` + tautan langsung ke ruang kerja selain area aktif (Akun, Organizer, Platform sesuai akses). Tidak ada dropdown dan tidak ada tautan ke area aktif.
- Jika hanya satu ruang kerja: bagian bawah tidak ditampilkan.
- `WorkspaceBlock` (nama workspace + badge status) **dihapus** dari sidebar.
- Tautan "Lihat halaman publik" di bawah sidebar **dihapus** karena Beranda/Event selalu ada di header dan drawer mobile.

### 6.4 Drawer mobile (`< lg`)

- Top bar tetap: logo, ThemeToggle, hamburger (`data-testid="mobile-nav-toggle"`, panel `mobile-nav-panel`, fokus/Escape seperti sekarang).
- Isi drawer, berurutan:
  1. **Jelajahi**: Beranda, Event.
  2. **Ruang kerja** (hanya di halaman publik untuk user login): daftar langsung — Akun, Organizer, Platform sesuai akses — tanpa dropdown.
  3. **Label area aktif + seksi area** (hanya di area workspace): label `AKUN`/`ORGANIZER`/`PLATFORM`, langsung diikuti menu area termasuk sub-link Event.
  4. **Ruang kerja lain** (hanya area workspace dengan >1 ruang kerja): tautan ke area selain area aktif.
  5. **Bawah**: blok akun (nama, peran) + Keluar; atau Masuk/Daftar untuk tamu.
- `WorkspaceBlock` (nama workspace + badge status) **dihapus** dari drawer.

### 6.5 Layout

- `app/(public)/layout.tsx`: kirim `area="public"`, `workspaces`, `user`; tetap tanpa sidebar.
- `app/akun/layout.tsx`, `app/org/layout.tsx`, `app/platform/layout.tsx`: kirim `workspaces` (bukan `areas`), `area`, `sections`, `user` (tanpa prop `workspace`).
- `AppShell` memuat link publik sebagai konstanta.

### 6.6 Aksesibilitas

- Judul sidebar memakai teks label area; tautan bawah memakai `nav aria-label="Ruang kerja lain"` (drawer publik: `nav aria-label="Ruang kerja"`); tidak ada tombol switcher/dropdown maupun `aria-current` untuk area aktif.
- Fokus terlihat, target sentuh ≥44px; perilaku Escape/klik luar tidak lagi diperlukan untuk ruang kerja.
- Drawer: fokus pindah ke panel saat dibuka, Escape menutup dan mengembalikan fokus ke toggle.

## 7. Sistem visual workspace (Aurora Workspace)

- **Token:** semua token yang ada dipertahankan (`--background`, `--surface`, `--surface-2`, `--border`, `--primary*`, status, `--glass*`, `--hero-mesh`, `--accent-2`, `--overlay-scrim`). Tidak ada warna literal baru di TSX.
- **Mesh konten workspace:** `AppShell` workspace memberi lapisan `hero-mesh` halus di bagian atas `<main>` (dekoratif, `pointer-events-none`, memudar ke bawah via mask, `aria-hidden`), sehingga header halaman workspace duduk di atas mesh tanpa hero per halaman. Aman di terang dan gelap.
- **Glass:** `GlassPanel` dipakai maksimal 2 permukaan per tampilan workspace (mis. panel ringkasan/spotlight di dashboard), tidak untuk kartu data, tabel, atau form. Aturan Aurora tetap: glass hanya di atas mesh/poster.
- **Kartu data:** solid `bg-surface` + `border-border` + radius `2xl`; `Card` tetap satu-satunya primitif kartu.
- **`PageHeader`:** struktur seragam (eyebrow kapital emas, judul Space Grotesk, deskripsi muted, actions di kanan). Semua halaman workspace yang punya judul halaman memakai `PageHeader`; bila halaman tidak punya eyebrow/deskripsi, slot itu dihilangkan — tidak menulis copy baru.
- **`StatTile`:** dipakai untuk semua ringkasan angka (dashboard akun sudah; platform & org mengganti kartu angka manual ke `StatTile`; halaman ringkasan event bila ada).
- **Tabel:** `ResponsiveTable` tetap kartu di mobile, tabel di desktop; header `bg-surface-2`, hover baris, radius `2xl`, konsisten di semua daftar.
- **Form:** `Input`, `Select`, `Textarea`, `Field` disamakan: tinggi, radius 10px, border, fokus ring, state invalid (`aria-invalid`) memakai token danger, placeholder muted. Tombol: varian sama, fokus konsisten.
- **`EmptyState`, `Alert`, `Badge`, `ActionBar`, `Stepper`, `Skeleton`:** diselaraskan radius/warna lewat token; tidak ada perubahan API yang memutus pemakaian.
- **Wizard:** tetap di layout publik; dibungkus panel solid + `Stepper` + `ActionBar` sticky; field mengikuti primitif; tanpa glass di form.

## 8. File tersentuh (perkiraan)

- **Navigasi:** `components/nav/AppShell.tsx`, `components/nav/AreaDropdown.tsx` (diganti `WorkspaceNav.tsx`), `components/nav/roles.ts`, `components/nav/types.ts`, empat layout (`(public)`, `akun`, `org`, `platform`).
- **Visual:** `app/globals.css`, `components/ui/*`, `components/nav/AppShell.tsx`, `components/registration/Wizard.tsx`, `app/(public)/event/[slug]/daftar/page.tsx`, halaman dashboard org/platform/akun (`StatTile` + header + panel ringkasan), halaman detail/daftar yang judulnya perlu diseragamkan ke `PageHeader`.
- **Test:** `e2e/navigation.spec.ts` ditulis ulang; `e2e/mobile.spec.ts` dan `e2e/support-access.spec.ts` bila terdampak; test unit tema tetap.

## 9. Risiko & mitigasi

| Risiko | Mitigasi |
|---|---|
| E2E lama mengunci perilaku nav lama | Tulis ulang `navigation.spec.ts` (tamu, login di publik, pendaftar 1 ruang kerja, owner 2 ruang kerja, admin, dukungan); jaga testid drawer |
| Pengalih ruang kerja kurang terlihat di sidebar | Label area aktif di atas menu; tautan "Ruang kerja lain" di bagian bawah sidebar untuk multi-ruang kerja, tombol `Dashboard` di halaman publik untuk masuk |
| Glass berlebihan | Batas ≤2 permukaan glass per tampilan; data padat selalu solid |
| Mesh mengganggu keterbacaan | Opasitas rendah lewat token `--hero-mesh`, mask memudar, kartu solid di atasnya |
| Kontras light/dark | Token tidak diubah; uji kontras unit + manual light/dark |
| Multi-peran di mobile | Daftar ruang kerja langsung di drawer, tanpa dropdown bertumpuk |
| Perubahan API primitif memutus halaman | Hanya props opsional; nama export dipertahankan; build + e2e terpilih |

## 10. Verifikasi

`bun run check:theme` → `bun test` → `bun run build` → e2e (`navigation`, `mobile`, `theme`, `theme-forms`, `theme-layout`, `theme-screenshots`, `dashboard`, `support-access`, `public`, `showcase`, `registrant`, `verification-queue`, `single-entry`) → cek manual 390/768/1280/1440 light/dark (header, tautan ruang kerja sidebar, drawer mobile, mesh, form, fokus keyboard, reduced motion).

## 11. Keputusan

1. Pengalih ruang kerja di sidebar (usulan user), bukan di header.
2. "Publik" tidak pernah menjadi item dropdown.
3. User login di halaman publik: tombol langsung `Dashboard` → `/akun`, bukan dropdown.
4. Sidebar menampilkan label area aktif di atas menu; tautan "Ruang kerja lain" di bawah menu hanya untuk multi-ruang kerja. Identitas workspace + badge dihapus dari navigasi.
5. Drawer mobile menampilkan ruang kerja sebagai daftar langsung, bukan dropdown.
6. Glass workspace dibatasi ≤2 permukaan per tampilan; tabel/form/kartu data solid.
7. Tidak ada dependency baru; ikon tetap inline SVG.
8. Test navigasi lama diubah karena mengunci perilaku yang diganti.
9. Perubahan primitif bersama berlaku global (termasuk halaman publik/auth) selama tetap berbasis token; layout, hero, dan showcase publik tidak diubah dan tidak ada varian baru kecuali terpaksa.
10. Semua halaman workspace yang punya judul halaman memakai `PageHeader` tanpa menulis eyebrow/deskripsi baru; halaman error dan sejenisnya tidak dipaksa.
11. Drawer mobile disamakan: label area aktif di atas menu, tautan "Ruang kerja lain" di bawah menu; identitas workspace + badge dihapus.
12. Revisi: dropdown ruang kerja dihapus; sidebar dan drawer memakai label area + menu, lalu tautan ruang kerja lain di bawah.

## 12. Yang diserahkan ke builder

- Detail kelas Tailwind dan penyesuaian kecil tiap primitif.
- Halaman mana yang mendapat panel glass (maksimal 2 per tampilan).
- Nama komponen navigasi ruang kerja (`WorkspaceNav`) dan struktur file.
- Penulisan ulang skenario e2e navigasi.
