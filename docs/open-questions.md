# Pertanyaan terbuka

Hal yang masih perlu ditanyakan atau diputuskan, dikelompokkan menurut siapa
yang bisa menjawab. Begitu terjawab, hapus dari sini, catat jawabannya di
dokumen yang relevan (DEPLOY, REFUND, TECHNICAL-HANDOVER), dan sesuaikan
kodenya bila perlu. Data konten dari owner ada di
[REPLACE.md](REPLACE.md).

Diperbarui: 18 Desember 2026.

## Ke DOKU (support)

1. **Merchant BIN VA untuk produksi.** Akun produksi sudah ada; tinggal minta
   Merchant BIN BCA, BNI, BRI, dan Mandiri saat setup. **Wajib sebelum
   go-live**, karena VA lewat SNAP memakai BIN ini. (Nilai sandbox ada di DEPLOY.md §6.)
2. **Pembayaran OVO belum bisa sukses di sandbox** (16 Des 2026). Halaman
   Checkout OVO sudah terbuka, tetapi pembayarannya belum berhasil; diduga
   masalah di sisi DOKU. Rencana: dites di produksi dengan nominal kecil.
   OVO tetap mati di Pengaturan sampai tes itu berhasil.

## Ke owner Suka Village

3. **Kebijakan pembatalan.** Refund dikerjakan manual (diputuskan 16 Des
   2026). Yang masih perlu dari owner: teks kebijakan pembatalan untuk
   Pengaturan, termasuk berapa lama refund sampai ke tamu.

## Sudah diputuskan

Jawaban sebelumnya sudah dimasukkan ke dokumen yang berlaku: hosting VPS dan
DOKU (DEPLOY.md), refund manual (REFUND.md), website berdiri sendiri tanpa
BookandLink dan nomor WhatsApp dari Pengaturan (TECHNICAL-HANDOVER.md).
Pertanyaan kata-kata dan alur ke Reza ditutup 18 Desember 2026: teks dan
perilaku yang sudah ada di situs dipakai apa adanya.
Riwayat lengkapnya ada di git.
