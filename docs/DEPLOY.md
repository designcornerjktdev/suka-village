# Deploy ke produksi

Panduan memasang website + backend Suka Village di hosting. Target final:
**VPS AlmaLinux dengan Node.js, MariaDB, PM2, dan Nginx** (keputusan
Desember 2026).

Mulai dari checklist di §1: itu satu-satunya daftar go-live, dokumen lain
menautkan ke sini. Pertanyaan yang masih terbuka ada di
[open-questions.md](open-questions.md).

## 1. Checklist go-live

Status per 18 Desember 2026: kode backend selesai dan 278 test lulus
(TESTING.md). Yang tersisa butuh server, akun DOKU produksi, atau owner.
Kerjakan kira-kira berurutan; `SITE_URL` selalu paling akhir. Centang
langsung dari preview Markdown Preview Enhanced di VS Code (TESTING.md
menjelaskan caranya), lalu commit supaya progresnya terlihat semua orang.

**Server (developer)**
- [x] Server siap dengan HTTPS, aplikasi jalan di PM2 (§4).
- [x] Kedua cron terjadwal (§5).
- [ ] Backup database dan folder upload berjalan, dan pemulihan sudah dicoba (§8).
- [x] Akun admin produksi dibuat, akun `admin` bawaan dihapus (§4, Build).

**Pembayaran dan email (developer)**
- [x] Kunci DOKU produksi dan kunci RSA terpasang, Merchant BIN VA tiap bank
      diisi (VA lewat SNAP), Token URL dan Notification URL terdaftar dan
      terverifikasi (§6).
- [x] Domain pengirim email terverifikasi (SPF/DKIM), template email dicek (§7).

**Isi dari owner** (rinci di REPLACE.md)
- [ ] Harga asli diisi dan kamar dinyalakan di **Kamar & harga**. Setelah
      seed, kamar belum bisa dipesan sampai langkah ini selesai.
- [x] Kode promo contoh (`CONTOH10`, `CABIN200`) dihapus di **Promo**.
- [ ] Kebijakan pembatalan dan refund ditulis di **Pengaturan → Kebijakan &
      kontak** (open-questions.md, REFUND.md).
- [ ] Halaman kebijakan privasi dan syarat terbit (BACKEND.md §9).

**Uji dan buka**
- [ ] Checklist uji manual di TESTING.md dijalankan di staging, lalu sekali
      di produksi dengan transaksi kecil sungguhan.
- [ ] Paling akhir: `SITE_URL` diisi (§10), lalu langkah di §11.

## 2. Yang dibutuhkan

- Node.js **20.9 ke atas** (dikembangkan di Node 22 dan 24).
- **MariaDB 10.11** (MySQL 8 juga bisa), dengan charset **utf8mb4**. Cek
  versinya: `SELECT VERSION();`. Lokal, `docker compose up -d` menjalankan
  MariaDB 10.11 yang sama.
- **Disk yang permanen** untuk foto upload (`UPLOAD_DIR`). VPS punya; Vercel
  tidak (butuh object storage, lihat §9).
- Domain `sukavillage.com` dengan **akses DNS** (untuk SPF/DKIM email).
- Akun DOKU produksi: Client ID, Secret Key, VA BIN per bank, QRIS merchant.

## 3. Variabel environment

Salin `.env.example` menjadi `.env` di server.
Jangan pernah meng-commit `.env` atau folder `keys/`.

| Variabel | Isi |
|---|---|
| `DATABASE_URL` | `mysql://USER:PASSWORD@HOST:3306/NAMA_DB` (HOST `localhost` bila MariaDB di VPS yang sama). Karakter khusus di password harus di-URL-encode, misalnya `@` jadi `%40` |
| `CRON_SECRET` | String acak **minimal 16 karakter**. Kosong = semua cron ditolak |
| `DOKU_ENV` | `production` (atau `sandbox` untuk staging) |
| `DOKU_CLIENT_ID`, `DOKU_SECRET_KEY` | Dashboard DOKU → Integration → API Keys |
| `DOKU_PRIVATE_KEY_PATH` | Path kunci privat RSA merchant, misalnya `./keys/doku-private.pem`. **Wajib**, karena VA lewat SNAP. Hanya boleh kosong bila semua metode lewat Checkout |
| `DOKU_PUBLIC_KEY_PATH` | Path kunci publik **milik DOKU** (disalin dari dashboard). Hanya untuk SNAP, sama seperti di atas |
| `DOKU_VA_<BANK>` | Kolom **Merchant BIN** di tabel VA dashboard DOKU (misalnya `84923`), **bukan** kolom Partner Service ID atau Prefix Customer No: DOKU menolak keduanya (diuji di sandbox 18 Nov 2026). Bank yang tidak dipakai dibiarkan kosong |
| `DOKU_VA_CHECKOUT` | **Kosong** (keputusan 18 Des 2026): VA lewat SNAP, nomor VA tampil di halaman pesanan situs. Ini menggantikan keputusan 19 Nov (Checkout): notifikasi VA SNAP dulu tidak sampai karena Token URL belum diisi di dashboard DOKU (§6), bukan karena SNAP-nya. `1` = VA lewat DOKU Checkout (nomor di pop-up DOKU) |
| `DOKU_QRIS_CHECKOUT` | `1`: QRIS lewat DOKU Checkout (Non-SNAP); kode QR tampil di pop-up DOKU, tanpa perlu merchant/terminal id QRIS. Kosong = QRIS SNAP, yang butuh tiga variabel di bawah |
| `DOKU_EWALLET_CHECKOUT` | `1`: DANA, ShopeePay, dan OVO lewat DOKU Checkout, **selalu dibuka di tab baru** (bukan pop-up: halaman DANA menolak ditampilkan di dalam pop-up). OVO hanya bisa lewat jalur ini (SNAP butuh account binding); nyalakan di Admin → Pengaturan bila ingin dipakai. GoPay tidak tersedia di Checkout |
| `DOKU_CARD_CHECKOUT` | **Kosong** (keputusan 18 Des 2026): kartu lewat Credit Card Payment Page DOKU di tab baru. Halaman penuh di tab sendiri lebih aman untuk 3DS/OTP bank daripada pop-up. `1` = kartu lewat DOKU Checkout (pop-up) |
| `DOKU_QRIS_MERCHANT_ID`, `DOKU_QRIS_TERMINAL_ID`, `DOKU_QRIS_POSTAL_CODE` | Dari DOKU setelah QRIS disetujui, dan kode pos properti |
| `SMTP_URL` | Misalnya `smtps://resend:API_KEY@smtp.resend.com:465`, atau SMTP provider email lain. **Wajib di produksi**: tanpa ini email hanya dicatat, tidak terkirim, padahal admin melihatnya "terkirim" |
| `MAIL_FROM` | `Suka Village <reservasi@sukavillage.com>` (dipakai bila alamat pengirim di Pengaturan kosong) |
| `UPLOAD_DIR` | Folder foto upload. Di produksi `/home/suka/suka-village/uploads` (§4): di dalam folder aplikasi tapi diabaikan git, jadi aman saat `git pull`. Jangan sampai terhapus saat deploy ulang |
| `SITE_URL` | `https://sukavillage.com`. **Isi paling akhir** (§10): selama kosong semua halaman `noindex` |

### Membuat `CRON_SECRET`

Di Git Bash (Windows) atau terminal server, jalankan:

```bash
openssl rand -hex 32
```

Hasilnya 64 karakter acak; tempel ke `.env`. Buat baru untuk produksi,
jangan memakai nilai dari laptop developer. `CRON_SECRET` yang sama dipakai
pemanggil cron (§5).

### Alamat pengunjung dan rate limit

Batas percobaan (login admin, cek promo, booking, cek pesanan) memakai
alamat **terakhir** di header `X-Forwarded-For`, yaitu yang ditambahkan proxy
hosting; alamat sebelumnya bisa ditulis sendiri oleh pengunjung. Setelah
deploy, cek sekali: dua permintaan dari jaringan berbeda harus terhitung
terpisah. Bila hosting memakai lebih dari satu proxy di depan aplikasi,
sesuaikan `clientIp` di `lib/server/http.ts`.

### Kunci RSA untuk DOKU (SNAP)

**Wajib di produksi**, karena VA lewat SNAP. (Pop-up DOKU Checkout cukup
memakai `DOKU_CLIENT_ID` dan `DOKU_SECRET_KEY`.) Tanpa kunci, permintaan SNAP
gagal dengan pesan `DOKU_PRIVATE_KEY ... (needed for SNAP)` di log.

Kunci di `keys/` di laptop developer adalah kunci **sandbox**. Untuk produksi
buat pasangan baru di server:

```bash
mkdir -p keys
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out keys/doku-private.pem
chmod 600 keys/doku-private.pem
openssl pkey -in keys/doku-private.pem -pubout -out keys/doku-public.pem
```

Unggah `keys/doku-public.pem` ke dashboard DOKU produksi sebagai Merchant
Public Key, dan simpan DOKU Public Key dari dashboard ke
`keys/doku-server-public.pem`.

## 4. Pasang dan build

### Lokasi di server produksi

Di VPS produksi, aplikasi ada di **`/home/suka/suka-village`** (user `suka`).
File milik server ada di dalam folder itu:

| Apa | Path | Isi |
|---|---|---|
| `.env` | `/home/suka/suka-village/.env` | Semua variabel §3 untuk produksi |
| Folder upload | `/home/suka/suka-village/uploads` (`UPLOAD_DIR`) | Semua foto yang diunggah admin |
| Kunci RSA DOKU | `/home/suka/suka-village/keys/` (bawaan `DOKU_*_KEY_PATH`) | `doku-private.pem`, `doku-public.pem`, `doku-server-public.pem` |

Ketiganya diabaikan git (`.gitignore`), jadi tidak ada di repo dan aman saat
`git pull`. **Jangan** menjalankan `git clean -fdx` atau menghapus lalu
meng-clone ulang folder aplikasi: ketiganya ikut terhapus. Ketiganya wajib
masuk backup (§8).

### Database

Di VPS, sebagai root MariaDB (nama tamu bisa memuat huruf non-Latin, jadi
wajib utf8mb4):

```sql
CREATE DATABASE suka CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'suka'@'localhost' IDENTIFIED BY 'PASSWORD_KUAT';
GRANT ALL PRIVILEGES ON suka.* TO 'suka'@'localhost';
```

Susun `DATABASE_URL` dari nilai itu (§3).

### Build

Halaman publik dibuat statis dari isi database (kamar, konten) dan diperbarui
sendiri saat admin menyimpan. **Bila langkah build tidak bisa menjangkau
database**, build tetap berhasil: halaman itu dirender saat dibuka (log build
menulis `database not reachable during the build`). Build ulang setelah
database bisa dijangkau untuk kembali ke halaman statis.

```bash
npm ci                          # juga menjalankan prisma generate
npx prisma migrate deploy       # membuat / memperbarui tabel
npm run db:seed                 # kamar, konten, pengaturan, dan admin pertama (lihat bawah)
npm run build
npm start                       # port dari env PORT, standar 3000
```

`db:seed` aman dijalankan ulang: hanya mengisi yang belum ada dan tidak pernah
menimpa editan owner. **Admin pertama** dibuat hanya kalau belum ada admin sama
sekali: `admin` / `admin@sukavillage.com`, dengan kata sandi dari
`SEED_ADMIN_PASSWORD` atau, kalau kosong, kata sandi acak yang **ditampilkan
sekali** di terminal (catat). Nama, username, dan email diganti di Pengguna. Masuk
dengan akun itu, buat akun owner di Admin → Pengguna, lalu hapus akun `admin`.
`npm run admin:create -- <email>` tetap bisa dipakai sebagai cadangan. Setelah seed, **semua kamar belum bisa dipesan** sampai
owner mengisi harga dan menyalakannya di Admin → Kamar & harga.

### PM2 dan Nginx

Setelah langkah Build di atas:

```bash
pm2 start npm --name suka-village -- start
pm2 save && pm2 startup
```

Nginx meneruskan ke `127.0.0.1:3000`:

```nginx
client_max_body_size 25m;          # foto upload sampai 20 MB

location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

- **HTTPS wajib sebelum admin bisa login.** Cookie session bertanda `Secure`,
  jadi lewat HTTP browser tidak menyimpannya dan halaman login tidak pernah
  masuk. Pasang dengan `certbot --nginx`.
- Buka port 80, 443, dan SSH saja. Port 3000 dan 3306 jangan dibuka.
- Header keamanan (HSTS dan lainnya) dikirim aplikasi dari `next.config.ts`,
  tidak perlu diulang di Nginx.

Memperbarui versi yang sudah jalan:

```bash
git pull
npm ci && npx prisma migrate deploy && npm run build
pm2 restart suka-village
```

## 5. Cron (dua tugas terjadwal)

| Endpoint | Jadwal | Isi |
|---|---|---|
| `/api/cron/expire` | **setiap menit** | Mengakhiri hold yang lewat batas bayar, email `expired` |
| `/api/cron/reminder` | **setiap hari pukul 09.00 WIB** (02.00 UTC) | Email pengingat H-1 untuk booking terkonfirmasi |

Di crontab VPS:

```
* * * * *   curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://sukavillage.com/api/cron/expire > /dev/null
0 2 * * *   curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://sukavillage.com/api/cron/reminder > /dev/null
```

Jadwal di atas untuk server berzona waktu UTC. Bila server memakai
`Asia/Jakarta` (cek `timedatectl`), reminder ditulis `0 9 * * *`.

Ganti `$CRON_SECRET` dengan nilainya bila crontab tidak membaca variabel itu.
Kalau cron terlambat, tidak ada malam yang terkunci: setiap transaksi booking
juga mengakhiri hold yang lewat waktu.

## 6. DOKU produksi

Di dashboard DOKU produksi:

1. Unggah Merchant Public Key (§3) dan salin DOKU Public Key.
2. **Token URL**, sekali untuk seluruh akun: Settings → API Keys →
   Pengaturan SNAP → Token URL, lalu Simpan:
   `https://sukavillage.com/authorization/v1/access-token/b2b`
   Tanpa ini DOKU **tidak mengirim notifikasi SNAP sama sekali** (riwayat
   HTTP Notification kosong, tanpa error; dikonfirmasi support DOKU, 27 Nov
   2026). Pastikan path itu tidak diblokir.
3. **Notification URL**, sama untuk semua metode:
   `https://sukavillage.com/api/webhooks/doku`
   (sub-path yang ditambahkan DOKU juga diterima). URL ini diisi **per
   metode**: tombol Configure di tiap baris bank/metode punya kolom Payment
   Notification URL sendiri. Isi di baris yang sesuai setelan `.env`:
   - SNAP (setelan `DOKU_*_CHECKOUT` kosong): VA BCA, BNI, BRI, Mandiri,
     DANA, ShopeePay, QRIS.
   - Non-SNAP: Credit Card, dan metode yang `DOKU_*_CHECKOUT="1"`.
   Jangan salin dari address bar situs: `/id/api/...` ditolak 404.
4. Aktifkan hanya metode yang dipakai. Metode yang mati di Admin → Pengaturan
   juga harus mati di DOKU. **GoPay tidak tersedia**, dan OVO tetap mati
   sampai tes pembayaran di produksi berhasil (open-questions.md, OVO). ShopeePay
   sudah bisa; nyalakan di Admin → Pengaturan.
5. Catatan dari uji sandbox: Merchant BIN VA sandbox adalah BCA 190089,
   BNI 84923, BRI 139256, Mandiri 861880 (19 Nov 2026). Saat cek status VA,
   DOKU sandbox mengirim `paymentFlagReason` "Success" (bukan
   `paymentFlagStatus`) dengan jumlah yang dibayar; kode menerima keduanya.
6. Uji sebelum dibuka ke publik: `npm run doku:check` (menolak berjalan bila
   `DOKU_ENV=production`, jadi lakukan di staging/sandbox), lalu satu booking
   nyata bernominal kecil dan refund lewat transfer manual ([REFUND.md](REFUND.md)).

## 7. Email

- Verifikasi domain di provider email (misalnya Resend) dan pasang
  record **SPF** dan **DKIM** di DNS `sukavillage.com` (biasanya juga DMARC).
- Isi alamat pengirim di Admin → Pengaturan → Kebijakan & kontak.
- Kirim satu email uji: buat booking manual berstatus dibayar, atau pakai
  "Kirim ulang email" di detail booking. Status pengiriman tercatat di
  detail booking (terkirim/gagal).

## 8. Backup

Yang **wajib** di-backup, minimal harian:

1. **Database** (`mysqldump`), berisi booking, pembayaran, konten, dan
   pengaturan.
2. **Folder `UPLOAD_DIR`**, berisi semua foto yang diunggah admin. Database
   hanya menyimpan alamatnya, jadi tanpa folder ini foto hilang.
3. **`keys/` dan `.env`**, disimpan terpisah dan aman (berisi rahasia).

Contoh crontab di VPS:

```
30 3 * * *  mysqldump --single-transaction -h HOST -u USER -pPASSWORD NAMA_DB | gzip > /home/suka/backup/db-$(date +\%F).sql.gz
45 3 * * *  tar czf /home/suka/backup/uploads-$(date +\%F).tgz -C /home/suka/suka-village uploads
50 3 * * *  tar czf /home/suka/backup/secrets-$(date +\%F).tgz -C /home/suka/suka-village .env keys
```

Uji pemulihan sekali sebelum launch.

## 9. Pindah platform

### Ke Vercel

Vercel tidak punya disk permanen. Ganti tiga fungsi di
`lib/server/storage.ts` (`putUpload`, `readUpload`, `removeUpload`) dengan
object storage (misalnya Cloudflare R2), dan jadwalkan cron di `vercel.json`
(Vercel Cron memanggil dengan GET dan header Bearer `CRON_SECRET`).

## 10. SEO

Audit dan implementasi 12 Oktober 2026, diperbarui setelah revisi desain
15 Oktober: 24 URL publik, ID dan EN. Tabel audit lengkap ada di riwayat git
`docs/SEO.md`. Skor Lighthouse terakhir: TESTING.md.

### Saklar `SITE_URL`

Mesin pencari hanya diizinkan masuk lewat satu variabel di `.env` server
produksi, lalu build ulang dan restart:

| Variabel | Isi | Akibat |
|---|---|---|
| `SITE_URL` | `https://<domain asli>`, tanpa garis miring di akhir | Halaman publik bisa diindeks. Canonical, hreflang, sitemap, gambar share, dan structured data memakai domain ini |
| `GOOGLE_SITE_VERIFICATION` | Token dari Search Console (metode "HTML tag") | Menambah meta tag verifikasi. Opsional: verifikasi lewat DNS tidak butuh variabel |

**Tanpa `SITE_URL` situs menyembunyikan diri:** setiap halaman menjawab
`noindex` (meta tag dan header `X-Robots-Tag`) dan `/robots.txt` berisi
`Disallow: /`. Ini disengaja sampai launch, supaya tamu tidak menemukan demo
atau situs yang belum selesai disetel di Google. Isi `SITE_URL` paling
akhir, setelah semua di §1. Logikanya di `lib/site-url.ts`.

### Letak file SEO

| Apa | File |
|---|---|
| Judul dan deskripsi, ID dan EN | `content/dict.ts` → `seo` |
| Canonical, hreflang, Open Graph, X card, aturan robots | `lib/seo.ts` → `pageMetadata`, `siteRobots` |
| Default bersama (template judul, base URL, verifikasi) | `app/[lang]/layout.tsx` |
| Structured data (JSON-LD) | `lib/seo.ts` → `siteGraph`, `roomSchema`, `breadcrumbs`; dirender `components/JsonLd.tsx` |
| `/sitemap.xml`, `/robots.txt` | `app/sitemap.ts`, `app/robots.ts` |
| Header `X-Robots-Tag` | `next.config.ts` → `headers()` |
| Gambar share 1200×630 | `public/og/`, dibuat `node scripts/og-images.mjs` dari `share` di `content/site.ts` |

Menambah halaman publik: tambahkan path-nya ke `PUBLIC_PATHS` di
`lib/seo.ts` (masuk sitemap), beri entri `seo` di dua bahasa, dan kembalikan
`pageMetadata(...)` dari `generateMetadata` halaman itu.

## 11. Setelah live

1. **Isi `SITE_URL`** paling akhir (§10), lalu nonaktifkan link demo
   `villa-landing-eight.vercel.app`.
2. **Google Search Console:** tambahkan domain, verifikasi (DNS, atau HTML tag
   lewat `GOOGLE_SITE_VERIFICATION`), kirim `https://<domain>/sitemap.xml`,
   lalu URL Inspection untuk `/id` dan satu halaman kamar. Butuh akun Google
   owner.
3. **Rich Results Test** (search.google.com/test/rich-results) dan Schema
   Markup Validator di `/id`, `/id/rooms`, dan `/id/rooms/main-villa`.
   JSON-LD-nya valid, tapi hanya alat Google yang memastikan apa yang akan
   tampil.
4. **Google Business Profile.** Untuk pencarian seperti "villa keluarga
   Sukabumi", hasil peta tampil di atas situs web dan diambil dari Business
   Profile, bukan dari situs ini. Pakai nama, alamat, dan telepon yang persis
   sama dengan situs.
5. **Link ke situs:** pasang domain di bio Instagram dan Linktree. Domain baru
   tanpa link masuk lambat ditemukan.
6. **Data lapangan:** Lighthouse hanya simulasi. Google memakai Core Web
   Vitals dari pengunjung sungguhan di Search Console, yang muncul sekitar
   empat minggu setelah launch. Jalankan juga PageSpeed Insights di URL live.
   Di HP lambat simulasi, LCP 2.4 sampai 3.4 detik (18 Des 2026; target Google 2.5).
7. **Pantau log aplikasi** untuk `[payments]`, `[mail]`, dan `[channel]`.

Menunggu owner: fakta yang belum ada di structured data (kode pos,
koordinat, jam check-in dan check-out, kisaran harga; REPLACE.md #31, #34),
pemakaian kata "Resort" di judul (REPLACE.md #33), dan halaman kebijakan
privasi serta syarat (BACKEND.md §9).
