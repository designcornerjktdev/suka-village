# Suka Village

Website Suka Village (villa dan kabin keluarga di Sukalarang, Sukabumi), dua
bahasa (Indonesia di `/id`, Inggris di `/en`), plus booking online dan
CMS admin.

- **Tampilan dan alur:** final. Semua halaman, layar booking, dan layar admin
  sudah jadi.
- **Booking dan CMS:** tersambung ke backend (November 2026): database
  MariaDB/MySQL (Prisma), pembayaran DOKU (VA, QRIS, DANA, ShopeePay, kartu),
  email otomatis, login admin, upload foto, dan cron. Halaman publik membaca
  kamar dan konten dari database. Cara pasang di [docs/DEPLOY.md](docs/DEPLOY.md); yang
  masih ditanyakan di [docs/open-questions.md](docs/open-questions.md).
- **Demo:** https://villa-landing-eight.vercel.app (akun Vercel desainer, hanya
  untuk demo; produksi di-deploy dari hosting owner).

## Menjalankan

Butuh Node.js 20.9 atau lebih baru (dikembangkan di Node 24) dan npm.

```bash
npm ci
npm run dev        # http://localhost:3000
```

Admin: `/admin/login`; akun pertama dibuat oleh `npm run db:seed` (lihat di bawah).

Build produksi, di hosting apa pun yang menjalankan Next.js (Vercel, VPS,
Docker):

```bash
npm run build
npm start
```

Cek sebelum deploy (`next typegen` membuat tipe rute seperti `PageProps`;
tanpa itu `tsc` gagal di salinan yang belum pernah di-build):

```bash
npx next typegen
npx tsc --noEmit
npx eslint app components lib content
npm run build
```

Lalu lihat di lebar HP (390px) dan desktop (1440px).

## Environment

Semua variabel ada di `.env.example` (salin ke `.env`) dan dijelaskan di
[docs/DEPLOY.md](docs/DEPLOY.md) §3: database, DOKU, SMTP, folder upload, cron.
Tidak ada secret di repo ini; `.env` dan `keys/` tidak di-commit.

`SITE_URL` tetap saklar SEO: **isi hanya di produksi, dan paling akhir.**
Selama kosong, semua halaman `noindex` dan robots.txt menolak crawler. Detail
di [docs/DEPLOY.md](docs/DEPLOY.md) §10.

## Menjalankan dengan backend (lokal)

```bash
docker compose up -d          # MariaDB 10.11 di port 3307 (suka + suka_test), sama dengan produksi
cp .env.example .env          # lalu isi DOKU_* dan CRON_SECRET
npm ci
npx prisma migrate dev        # tabel
npm run db:seed               # kamar, konten, pengaturan, admin pertama (kata sandi tampil sekali)
npm run dev
npm run doku:check -- va_bni  # cek koneksi sandbox DOKU
```

Test (butuh database test yang sudah dimigrasi): [docs/TESTING.md](docs/TESTING.md).

## Dokumen, urutan baca

Ini satu-satunya daftar dokumen; file lain menautkan ke sini.

| File | Isi |
|---|---|
| [docs/DESIGN.md](docs/DESIGN.md) | Aturan desain dan keputusan tampilan yang perlu dijaga. **Baca dulu** sebelum mengubah tampilan. |
| [docs/TECHNICAL-HANDOVER.md](docs/TECHNICAL-HANDOVER.md) | Serah terima teknis: teknologi, arsitektur, peta kode, akun dan akses. |
| [docs/PRODUCT.md](docs/PRODUCT.md) | Brief klien yang mengikat, aturan desain, identitas brand. |
| [docs/BACKEND.md](docs/BACKEND.md) | Kontrak backend: model data, status booking, endpoint, payment, email, akses admin. |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Checklist go-live (§1) dan cara memasang di VPS (AlmaLinux, MariaDB, PM2, Nginx): env, database, build, cron, DOKU, email, backup, SEO dan langkah setelah live. |
| [docs/TESTING.md](docs/TESTING.md) | Test otomatis (278), cakupannya, checklist uji manual. |
| [docs/REFUND.md](docs/REFUND.md) | Panduan admin untuk refund lewat transfer manual. |
| [docs/REPLACE.md](docs/REPLACE.md) | Data yang masih menunggu owner (harga, kebijakan, foto, dll.). Tidak boleh live sebelum terisi. |
| [docs/open-questions.md](docs/open-questions.md) | Pertanyaan yang masih menunggu DOKU dan owner. |
| [docs/superpowers/](docs/superpowers/) | Spec dan catatan keputusan backend. |
| [AGENTS.md](AGENTS.md) | Next.js 16 berbeda dari versi lama. Baca `node_modules/next/dist/docs/` sebelum memakai API yang belum dikenal. |

Information architecture (sitemap website dan CMS, inventaris halaman, alur
booking) ada di PDF terpisah, `IA Suka Village v1.0.pdf`, yang dikirim bersama
source code ini.

## Teknologi

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Prisma dengan
MariaDB/MySQL, DOKU. Rincian, arsitektur, dan peta kode:
[docs/TECHNICAL-HANDOVER.md](docs/TECHNICAL-HANDOVER.md).

## Perubahan tampilan

Desain dijaga oleh aturan di docs/DESIGN.md dan
docs/PRODUCT.md. Untuk perubahan tampilan, libatkan desainer (Reza) dan kirim link
preview deploy supaya tampilannya bisa dicek sebelum live.
