# Panduan refund

Untuk admin Suka Village. Berlaku sejak 16 Desember 2026.

**Aturan saat ini:** semua refund dibayar lewat **transfer bank manual** dari
dana terpisah, apa pun cara bayar tamu. Refund tidak lewat DOKU, dan website
tidak mengirim uang secara otomatis.

## Kapan tamu harus direfund

| Kejadian | Nominal | Dari mana admin tahu |
|---|---|---|
| Admin **menolak** booking yang sudah dibayar | Penuh; halaman pesanan dan email tamu sudah menjanjikannya | Kotak merah di detail booking |
| Pembayaran masuk **setelah booking berakhir** (kedaluwarsa atau dibatalkan) | Penuh | Email "Perlu refund" ke admin |
| Booking **dibatalkan setelah dibayar** | Sesuai kebijakan pembatalan **[menunggu owner]** | **Tidak ada pengingat.** Kerjakan refund begitu membatalkan |

Tamu tidak bisa membatalkan sendiri booking yang sudah dibayar. Mereka harus
menghubungi Suka Village, lalu admin yang membatalkan.

## Langkah refund

1. **Periksa booking.** Buka Admin → Booking → kode pesanan. Pastikan statusnya
   sudah dibayar, lihat nominalnya, dan baca **Catatan internal** untuk
   memastikan refund belum pernah dikirim.
2. **Cocokkan dengan DOKU.** Cari transaksinya di dashboard DOKU dan pastikan
   berstatus sukses dengan nominal yang sama.
3. **Hubungi tamu** lewat nomor telepon atau email yang tercatat di booking.
   Minta nama bank, nomor rekening, dan nama pemilik rekening.
4. **Verifikasi rekening.** Cocokkan nama pemilik rekening dengan nama tamu.
   Kalau berbeda, minta konfirmasi lewat email yang dipakai saat booking.
5. **Transfer** sesuai nominal. Tulis kode pesanan di berita transfer, misalnya
   `Refund SV-ABC123`.
6. **Catat** di Catatan internal, lalu tekan **Simpan catatan**.
7. **Kirim bukti transfer** ke tamu dan simpan salinannya untuk pembukuan.

Jangan pernah meminta PIN, OTP, kata sandi, atau nomor kartu lengkap dan CVV.

### Format catatan internal

```
REFUND SELESAI
Tanggal: 16-12-2026
Nominal: Rp 1.650.000
Ke: BCA a.n. Nama Tamu, rekening berakhiran 1234
Referensi transfer: ...
Oleh: nama admin
```

Kalau belum ditransfer, tulis `REFUND BELUM` beserta alasannya, supaya admin
lain tahu.

### Contoh pesan ke tamu

> Halo Bapak/Ibu {nama}, kami dari Suka Village. Pembayaran untuk pesanan
> {kode} sebesar {nominal} akan kami kembalikan lewat transfer bank. Mohon
> kirimkan nama bank, nomor rekening, dan nama pemilik rekening. Kami tidak
> pernah meminta PIN atau kode OTP. Terima kasih.

## Yang perlu diperhatikan

- **Di DOKU transaksinya tetap tercatat sukses** dan dananya tetap masuk
  settlement. Catat refund sebagai pengeluaran terpisah di pembukuan.
- **Kartu kredit:** tamu masih bisa mengajukan sengketa (chargeback) ke bank
  walau sudah ditransfer. Simpan bukti transfer dan percakapan dengan tamu
  supaya refund tidak terbayar dua kali.
- **Jangan hapus booking** sebelum refund selesai dan buktinya disimpan di luar
  website. Catatan internal ikut hilang saat booking dihapus.
- **Email "Dibatalkan" ke tamu tidak menyebut refund**, jadi admin perlu
  menghubungi tamu sendiri.
- **Cek mingguan:** belum ada daftar refund di admin. Periksa booking yang
  ditolak dan dibatalkan, dan pastikan yang sudah dibayar punya catatan
  `REFUND SELESAI`.

## Masih menunggu owner

- Siapa yang bertugas mentransfer dan siapa yang menyetujui.
- Berapa lama refund dijanjikan sampai ke tamu.
- Kebijakan pembatalan: batas waktu dan persentase refund. Setelah ada, isi di
  Admin → Pengaturan → Kebijakan & kontak. Teks itu tampil sebelum tamu
  membayar.

## Pilihan nanti: refund lewat DOKU

Belum dipakai. Ringkasan dokumentasi DOKU per 16 Desember 2026:

- **Kartu kredit:** bisa dari dashboard (Reports → Transactions → pilih
  transaksi → Refund Payment), hanya setelah settlement. Sampai ke tamu sekitar
  7 sampai 14 hari kerja.
- **Non-kartu:** diajukan ke care@doku.com atau tiket support, dikirim ke
  rekening bank tamu maksimal 10 hari kerja. Aturan khusus QRIS, OVO, DANA, dan
  ShopeePay **perlu konfirmasi DOKU**.
- Biaya transaksi awal tidak dikembalikan, dan DOKU bisa memotong refund dari
  settlement.

Sumber:
[refund akun bisnis](https://docs.doku.com/get-started/manage-business/manage-finances/refund-transactions/business-account.md),
[ketentuan refund dan chargeback](https://docs.doku.com/accept-payments/finance-and-settlement/refund-and-chargeback/refund-and-chargeback.md).
