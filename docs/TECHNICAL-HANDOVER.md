# Technical handover

Untuk developer yang mengambil alih Suka Village. Dokumen ini memberi
gambaran teknis dan menunjuk ke dokumen yang lebih rinci. Status per
21 Desember 2026.

## 1. Yang diserahkan

| Item | Di mana |
|---|---|
| Repo dan source code | GitHub `designcornerjktdev/suka-village`, branch utama `main` |
| Situs demo | https://villa-landing-eight.vercel.app (Vercel `rsp2/villa-landing`, versi tanpa backend) |
| Dokumentasi | `README.md` (daftar semua dokumen) dan folder `docs/` |
| Test otomatis | `tests/`, 278 test, semua lulus. Lihat [TESTING.md](TESTING.md) |
| Rancangan dan keputusan | `docs/superpowers/` (`specs/`, `decisions.md`) |

## 2. Teknologi

- **Next.js 16** (App Router), React 19, TypeScript, Tailwind CSS v4.
  Next.js 16 berbeda dari versi lama: baca `node_modules/next/dist/docs/`
  sebelum memakai API yang belum dikenal (AGENTS.md).
- **Database:** MariaDB 10.11 / MySQL 8 lewat Prisma 6.
- **Pembayaran:** DOKU (SNAP dan Checkout): VA, QRIS, e-wallet, kartu.
- **Email:** Nodemailer lewat SMTP. Invoice PDF dibuat dengan pdf-lib.
- **Login admin:** kata sandi argon2, sesi di database.
- **Foto:** upload ke disk (`UPLOAD_DIR`), diproses dengan sharp.
- **Test:** Vitest. **Node.js** 20.9 ke atas.

## 3. Arsitektur singkat

Satu aplikasi Next.js berisi situs publik, admin, dan API. Tidak ada layanan
terpisah.

```
Pengunjung ──> app/[lang]/...      situs publik (id, en), baca konten dari DB
Admin ───────> app/admin/...       CMS dan operasional
Browser ─────> app/api/...         API publik dan admin
DOKU ────────> app/api/webhooks/doku   notifikasi pembayaran
Cron ────────> app/api/cron/{expire,reminder}   dipanggil dengan CRON_SECRET
                   │
                   └──> lib/server/ ──> MariaDB (Prisma), DOKU, SMTP, disk
```

| Folder | Isi |
|---|---|
| `app/[lang]/…/page.tsx` | Halaman publik |
| `app/admin/` | Halaman admin |
| `app/globals.css` | Semua gaya situs publik. `app/admin/admin.css` untuk admin |
| `app/api/` | Endpoint: `bookings`, `availability`, `rooms`, `promos`, `settings`, `admin/*`, `webhooks/doku`, `cron/*` |
| `lib/server/` | Logika backend: booking dan status (`bookings.ts`), auth, email (`mail.ts`), upload (`storage.ts`), cron (`jobs.ts`), pembayaran DOKU (`payments/`), konten publik |
| `lib/booking/` | Sisi klien booking/CMS: `api.ts` (tulis) dan `hooks.ts` (baca) memanggil API. Aturan yang juga dipakai server: `pricing.ts`, `promo.ts`, `occupancy.ts`. `seed.ts` untuk impor pertama, `email.ts` untuk template email |
| `content/site.ts` | Fakta dan foto: kamar, fasilitas, pengalaman, acara, Jelajah, galeri, alamat |
| `content/dict.ts` | Semua teks situs, Indonesia dan Inggris |
| `components/Showcase.tsx`, `Slides.tsx`, `PhotoViewer.tsx` | Pola baris, slider foto, viewer layar penuh |
| `components/SiteHeader.tsx`, `SiteFooter.tsx`, `Logo.tsx` | Header, footer, logo |
| `components/BookingBar.tsx`, `BookingDates.tsx`, `RangeCalendar.tsx` | Tombol dan kalender booking |
| `components/booking/`, `components/admin/` | Layar booking dan CMS. `components/admin/ui.tsx`: `Sheet`, `ConfirmDelete`, `RowActions`, `Badge` |
| `public/photos/`, `public/brand/` | Foto (sisi terpanjang 1800px) dan file logo SVG |
| `prisma/` | Skema, migrasi, seed |
| `scripts/` | `create-admin.ts`, `doku-sandbox-check.ts`, `backup.sh` (salinan skrip backup di VPS) |
| `tests/` | Test Vitest dan DOKU palsu |

Alur booking dan status lengkapnya ada di [BACKEND.md](BACKEND.md).

**Batasan yang disengaja:** situs berdiri sendiri, tidak tersambung ke
BookandLink atau channel manager/OTA (keputusan 27 Nov 2026).
`lib/server/channel.ts` hanya titik sambung yang tidak aktif. Ketersediaan
diatur di Kalender admin.

**Nomor WhatsApp:** semua link, email, dan invoice memakai nomor di Admin →
Pengaturan. Nomor di `content/site.ts` hanya cadangan kalau Pengaturan kosong
atau bukan nomor telepon.

## 4. Menjalankan lokal

Langkahnya ada di `README.md` ("Menjalankan dengan backend"). Test:
[TESTING.md](TESTING.md).

**Akun admin:** login di `/admin/login` dengan email atau username. Akun
pertama dibuat oleh `npm run db:seed` (`admin`; kata sandi dari
`SEED_ADMIN_PASSWORD`, atau acak dan tampil sekali), atau lewat
`npm run admin:create -- <email>`. Akun berikutnya di menu admin **Pengguna**
(tambah, ubah, reset kata sandi, hapus). Semua akun punya akses yang sama.

## 5. Environment variable

Daftar lengkap dan penjelasannya ada di `.env.example` dan
[DEPLOY.md §3](DEPLOY.md). Ringkasnya:

| Kelompok | Variabel |
|---|---|
| Database | `DATABASE_URL` |
| Cron | `CRON_SECRET` (minimal 16 karakter) |
| Admin pertama | `SEED_ADMIN_PASSWORD` |
| DOKU | `DOKU_CLIENT_ID`, `DOKU_SECRET_KEY`, `DOKU_ENV`, `DOKU_*_KEY_PATH`, `DOKU_VA_<BANK>`, `DOKU_*_CHECKOUT`, `DOKU_QRIS_*` |
| Email | `SMTP_URL`, `MAIL_FROM` |
| Upload | `UPLOAD_DIR` (di luar folder aplikasi) |
| SEO | `SITE_URL`, diisi paling akhir |

`.env` dan folder `keys/` tidak boleh masuk repo. **Di VPS produksi:** kode di `/var/www/suka-village`, `.env` di
`/home/suka/suka-village/.env`, foto upload di `/home/suka/suka-village/uploads`,
kunci RSA DOKU di `/home/suka/suka-village/keys/` (DEPLOY.md §4).

## 6. Akun dan akses

Isi kolom Pemilik sebelum serah terima. Kredensial **tidak** ditulis di sini
atau di repo: serahkan lewat password manager, atau langsung ke pemilik.

| Layanan | Untuk apa | Pemilik / pemegang akses |
|---|---|---|
| GitHub `designcornerjktdev/suka-village` | Source code | |
| Vercel `rsp2/villa-landing` | Situs demo | |
| VPS (AlmaLinux) | Hosting produksi dan database | |
| DOKU (sandbox dan produksi) | Pembayaran | |
| SMTP (misalnya Resend) | Email otomatis | |
| Domain `sukavillage.com` dan DNS | Situs, SPF/DKIM email | |
| Google Search Console | SEO setelah go-live | |

Saat serah terima:
- Tambahkan developer baru ke tiap layanan, lalu cabut akses yang tidak
  dipakai lagi.
- Buat `CRON_SECRET` dan kata sandi admin baru untuk produksi.
- Ganti kunci DOKU dan SMTP kalau sempat terlihat oleh pihak yang tidak perlu.

## 7. Dokumen lain

Daftar semua dokumen dan urutan bacanya ada di `README.md` ("Dokumen, urutan
baca").

## 8. Status dan sisa pekerjaan

**Selesai:** situs publik dua bahasa, booking dengan pembayaran DOKU (diuji di
sandbox), CMS admin lengkap, email otomatis dengan invoice PDF, cron, dan
278 test otomatis yang lulus.

**Backup:** `backup.sh` di VPS dijadwalkan setiap hari pukul 03.30 WIB dan
menyimpan database, foto upload, `.env`, dan `keys/` selama 14 hari.
Pemulihan database sudah diuji di laptop (21 Desember 2026). Belum ada:
salinan otomatis ke luar VPS, serta uji pemulihan foto dan pemulihan di server. Langkah lengkap:
[DEPLOY.md §8](DEPLOY.md).

**Belum:** checklist go-live di [DEPLOY.md §1](DEPLOY.md), cara
mengerjakannya di [DEPLOY.md](DEPLOY.md), data dari owner di
[REPLACE.md](REPLACE.md).

**Catatan teknis**
- `npm run build` memakai webpack (`next build --webpack`).
- Situs demo di Vercel tidak punya disk permanen untuk upload. Produksi
  di VPS (DEPLOY.md).
