# Pertanyaan terbuka

Hal yang masih perlu ditanyakan atau diputuskan, dikelompokkan menurut siapa
yang bisa menjawab. Begitu terjawab, pindahkan ke "Sudah terjawab" dan
sesuaikan kodenya bila perlu. Data konten dari owner ada di
[REPLACE.md](REPLACE.md).

Diperbarui: 16 Desember 2026.

## Ke DOKU (support)

1. **Merchant BIN VA untuk produksi.** Akun produksi sudah ada; tinggal minta
   Merchant BIN BCA, BNI, BRI, dan Mandiri saat setup. Tidak menghalangi
   pekerjaan lain. (Nilai sandbox ada di "Sudah terjawab".)
2. **Pembayaran OVO belum bisa sukses di sandbox** (16 Des 2026). Halaman
   Checkout OVO sudah terbuka, tetapi pembayarannya belum berhasil; diduga
   masalah di sisi DOKU. Rencana: dites di produksi dengan nominal kecil.
   OVO tetap mati di Pengaturan sampai tes itu berhasil.
3. **Signature notifikasi SNAP (VA).** Kami memverifikasi token Bearer yang
   kami terbitkan sendiri. Apakah `X-SIGNATURE` pada notifikasi juga harus
   diverifikasi, dan string apa yang ditandatangani?

## Ke owner Suka Village

4. **Kebijakan pembatalan.** Refund dikerjakan manual (diputuskan 16 Des
   2026). Yang masih perlu dari owner: teks kebijakan pembatalan untuk
   Pengaturan, termasuk berapa lama refund sampai ke tamu.

## Ke Reza (desainer)

5. **Pesan saat pembayaran gagal dibuat.** Di langkah pembayaran, UI masih
   menampilkan pesan umum. Usulan: "Pembayaran tidak dapat dibuat, coba cara
   bayar lain".
6. **Kembali dari e-wallet di browser lain.** Tamu yang menyelesaikan
   pembayaran di browser lain kembali ke halaman "Cek pesanan" (kode + email),
   bukan langsung ke pesanannya. Apakah itu bisa diterima?
7. **Nomor WhatsApp.** Nomor di Admin → Pengaturan hanya dipakai sebagai nomor
   yang tampil di halaman Kontak. Semua link WhatsApp (termasuk di halaman
   Kontak), email, dan invoice memakai nomor di `content/site.ts`. Kalau owner
   mengganti nomor di Pengaturan, keduanya jadi berbeda. Apakah semuanya harus
   ikut Pengaturan?
8. **Cek kata-kata:**
   - login admin: "Isi email dan kata sandi." dan "Email atau kata sandi
     salah.";
   - acara baru dari CMS, pesan WhatsApp: "Halo Suka Village, saya ingin
     bertanya tentang {nama acara}." (EN: "Hello Suka Village, I would like to
     ask about {name}.");
   - kamar baru dari CMS: judul SEO "{nama kamar} · Suka Village", deskripsi
     dari teks kamarnya, gambar share halaman Kamar;
   - fasilitas baru dari CMS: memakai ikon taman bermain.

## Hanya kalau kembali ke SNAP

QRIS dan e-wallet sekarang lewat DOKU Checkout, jadi ini tidak menghalangi
go-live. Perlu dijawab bila `DOKU_QRIS_CHECKOUT` atau `DOKU_EWALLET_CHECKOUT`
dikosongkan:

- `merchantId` dan `terminalId` QRIS, serta kode pos properti
  (`DOKU_QRIS_*`). Pembuatan QRIS SNAP gagal di sandbox (kode QR kosong).
- Contoh body notifikasi QRIS dan DANA/ShopeePay, dan apakah
  `latestTransactionStatus: "00"` berarti lunas.
- `serviceCode` yang benar untuk cek status e-wallet
  (`/orders/v1.0/debit/status`); kode memakai `54`.

## Sudah terjawab

- **Notifikasi SNAP tidak terkirim:** Token URL belum diisi di dashboard DOKU
  (dikonfirmasi support DOKU, 27 Nov 2026). Lihat DEPLOY.md §5.
- **Merchant BIN VA sandbox** (19 Nov 2026): BCA 190089, BNI 84923, BRI 139256,
  Mandiri 861880.
- **Jenis VA:** DGPC dengan Doku General BIN. API SNAP memakai **Merchant BIN**
  sebagai `partnerServiceId`, bukan Partner Service ID; DOKU membuat nomor
  VA-nya sendiri (diuji di sandbox 18 Nov 2026).
- **Cek status VA:** DOKU sandbox tidak mengirim `paymentFlagStatus`, melainkan
  `paymentFlagReason` "Success" dengan jumlah yang dibayar. Kode menerima
  keduanya (18 Nov 2026).
- **Refund:** transfer manual dari dana terpisah, bukan lewat DOKU dan bukan
  dari uang yang masuk ke DOKU (16 Des 2026). Di DOKU transaksinya tetap
  tercatat sukses. Admin meminta nomor rekening tamu, mentransfer, lalu
  mencatat tanggal dan buktinya di catatan internal booking.
  Tandanya (`refundOwed`) baru ada di database: admin melihat pengingat hanya
  untuk booking yang ditolak, dan menerima email hanya untuk pembayaran yang
  masuk setelah booking berakhir. Booking yang dibatalkan setelah bayar tidak
  punya pengingat. Belum ada daftar refund atau tombol "sudah direfund".
- **ShopeePay lewat Checkout:** sudah bisa (16 Des 2026). Seed mematikannya,
  jadi nyalakan di Admin → Pengaturan.
- **OVO tanpa account binding:** bisa lewat Checkout, jadi tidak perlu layar
  binding. Masih terhalang nomor 2.
- **GoPay:** tidak tersedia di SNAP Direct API maupun Checkout, jadi tidak
  ditawarkan.
- **Hosting:** VPS AlmaLinux dengan Node.js, MariaDB, PM2, dan Nginx (Desember
  2026). Lihat DEPLOY.md §3.
- **BookandLink:** website berdiri sendiri dan tidak disambungkan (27 Nov 2026).
