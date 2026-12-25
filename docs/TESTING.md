# Testing

Cara menjalankan test otomatis Suka Village, apa yang diuji, dan checklist
uji manual sebelum go-live.

## Hasil terakhir

18 Desember 2026, di laptop developer (Windows, MariaDB 10.11 lewat Docker):

```
Test Files  30 passed (30)
     Tests  278 passed (278)
```

Waktu jalan sekitar 4 sampai 5 menit. Sebagian besar dipakai test yang menulis
ke database.

## Menjalankan

Test backend butuh database. Tanpa database, test yang memakainya gagal
setelah sekitar 4 detik per test (timeout koneksi), bukan karena kodenya salah.

```bash
# 1. Nyalakan Docker Desktop, lalu MariaDB lokal (port 3307):
docker compose up -d
#    Membuat database `suka` dan `suka_test` (docker/init-test-db.sql).

# 2. Sekali saja: buat tabel di database test.
#    Git Bash:
DATABASE_URL="mysql://suka:suka@localhost:3307/suka_test" npx prisma migrate deploy
#    PowerShell:
$env:DATABASE_URL="mysql://suka:suka@localhost:3307/suka_test"; npx prisma migrate deploy

# 3. Jalankan semua test:
npm test

# Satu file saja:
npx vitest run tests/server/doku-flow.test.ts
```

Ulangi langkah 2 setiap ada migrasi baru di `prisma/migrations/`.

### Yang perlu diketahui

- **Database terpisah.** Test selalu memakai `suka_test`, tidak pernah
  `suka`. Diatur di `vitest.config.ts`. Bisa diganti dengan variabel
  `TEST_DATABASE_URL`. Isi `suka_test` dikosongkan oleh test, jadi jangan
  arahkan ke database yang berisi data penting.
- **Email tidak pernah terkirim saat test.** `vitest.config.ts` mengosongkan
  `SMTP_URL`, walau `.env` berisi SMTP sungguhan. Sebelum perbaikan ini
  (18 Des 2026), test mengirim email asli. Server SMTP lalu membatasi koneksi
  dan 13 test gagal karena timeout.
- **DOKU tidak dipanggil.** Test pembayaran memakai DOKU palsu
  (`tests/doku-fake.ts`), jadi tidak butuh kunci atau koneksi DOKU. Untuk
  mengecek sandbox DOKU sungguhan pakai `npm run doku:check -- va_bni`.
- **File dijalankan berurutan** (`fileParallelism: false`) karena semua
  memakai satu database.
- Peringatan Vite "ESM syntax in a file loaded as CommonJS" hanya peringatan.

## Apa yang diuji

Test ada di `tests/`. Alat: Vitest 5.

| Area | File | Isi |
|---|---|---|
| Booking | `create-booking`, `transitions`, `guest-api` | Membuat booking, harga dan promo, kamar terkunci per malam, perpindahan status, kedaluwarsa, batal oleh tamu, token akses halaman pesanan |
| Pembayaran DOKU | `doku-flow`, `doku-va`, `doku-qris`, `doku-card`, `doku-ewallet`, `doku-snap`, `doku-no-rsa` | Membuka tagihan per metode, tanda tangan SNAP, notifikasi bayar (dobel, nominal salah, tanpa token, setelah kedaluwarsa), ganti metode, cek status, mode Checkout tanpa RSA |
| Admin | `admin-api`, `admins`, `auth`, `seed-admin` | Login dan sesi, akun admin, API admin, akun pertama dari seed |
| Konten | `content`, `seed`, `mappers`, `storage` | Konten CMS, impor awal, upload foto ke disk |
| Email dan pesan | `mail`, `whatsapp` | Template email, status terkirim/gagal/tidak terkirim, link WhatsApp |
| Sistem | `jobs`, `db`, `mariadb`, `http`, `proxy`, `request-origin`, `format-time`, `channel` | Cron (kedaluwarsa, pengingat), koneksi dan perilaku MariaDB, keamanan request, format waktu |
| Komponen | `components/qris-code`, `components/store-photo` | Kode QRIS dan foto toko |

**Yang tidak diuji otomatis:** tampilan situs publik dan admin di browser,
dan koneksi ke DOKU, SMTP, serta hosting sungguhan. Semua itu dicek dengan
checklist di bawah.

## Skor Lighthouse terakhir

18 Desember 2026: Lighthouse 12.8, profil HP, build
produksi lokal yang sudah tersambung ke database, dengan `SITE_URL` diisi
sementara ke alamat lokal. Tanpa `SITE_URL` skor SEO turun, karena saklar di DEPLOY.md §10 memang menutup situs.

| Halaman | Performance | SEO | Accessibility | Best practices | LCP | CLS |
|---|---|---|---|---|---|---|
| `/id` | 95 | 100 | 100 | 100 | 2.7 s | 0 |
| `/id/rooms` | 98 | 100 | 100 | 100 | 2.4 s | 0 |
| `/id/rooms/family-cabin` | 95 | 100 | 100 | 100 | 3.0 s | 0 |
| `/id/facilities` | 95 | 100 | 100 | 100 | 2.9 s | 0 |
| `/id/experience` | 91 | 100 | 100 | 100 | 3.4 s | 0 |
| `/id/event` | 93 | 100 | 100 | 100 | 3.2 s | 0.004 |
| `/en/explore` | 94 | 100 | 100 | 100 | 3.0 s | 0 |
| `/id/gallery` | 98 | 100 | 100 | 100 | 2.4 s | 0 |
| `/id/contact` | 95 | 100 | 100 | 100 | 2.9 s | 0 |

Dibanding 22 Oktober: skor tetap di kisaran 91 sampai 98.
Hasil simulasi bisa berbeda beberapa poin antar-run di build yang sama.
Ukur ulang di server produksi setelah live.

## Cek sebelum deploy

```bash
npx tsc --noEmit
npx eslint app components lib content
npm test
npm run build
```

Lalu lihat situs di lebar HP (390px) dan desktop (1440px).

## Checklist uji manual (staging atau produksi)

Pakai DOKU sandbox dulu, lalu ulangi bagian pembayaran dengan satu transaksi
kecil sungguhan di produksi.

Centang langsung dari preview: buka file ini di VS Code dengan ekstensi
**Markdown Preview Enhanced** (direkomendasikan di `.vscode/extensions.json`),
`Ctrl+K V`, lalu klik kotaknya; file ikut berubah. Checklist ini dipakai
berulang, jadi kosongkan lagi centangnya sebelum putaran uji berikutnya dan
jangan commit centangnya.

**Situs publik**
- [x] Semua halaman terbuka di `/id` dan `/en`, di HP dan desktop.
- [x] Foto kamar, galeri, dan viewer layar penuh berjalan (swipe di HP).
- [x] 404 bermerek tampil untuk alamat yang salah.

**Booking dan pembayaran**
- [x] Pilih tanggal dan kamar, isi data tamu, pakai kode promo.
- [x] Bayar dengan VA, QRIS, e-wallet, dan kartu. Status berubah jadi
      "Perlu dikonfirmasi" setelah dibayar.
- [x] Email "menunggu pembayaran" dan "pembayaran diterima" masuk ke tamu.
- [x] Booking yang tidak dibayar kedaluwarsa setelah batas waktu (cron
      `expire`) dan malamnya terbuka lagi.
- [ ] Form booking tanpa cara bayar; setelah disetujui, tamu memilihnya di
      halaman pesanan.
- [x] Tamu bisa ganti metode bayar dan membatalkan dari halaman pesanan.
- [x] Cek pesanan lewat kode booking dan email.

**Admin**
- [x] Login dengan email dan username; salah kata sandi ditolak.
- [x] Konfirmasi booking: tamu menerima email konfirmasi dengan invoice PDF.
- [x] Tutup tanggal di Kalender; tanggal itu tidak bisa dipesan.
- [x] Ubah konten satu halaman dan upload foto; perubahan tampil di situs.
- [x] Buat, ubah, dan hapus promo dan pengguna admin.

**Sistem**
- [x] Kedua cron terpanggil sesuai jadwal (DEPLOY.md §5).
- [x] Notifikasi DOKU sampai ke situs (cek riwayat booking).
- [x] Backup database dan folder upload berjalan dan bisa dipulihkan.
