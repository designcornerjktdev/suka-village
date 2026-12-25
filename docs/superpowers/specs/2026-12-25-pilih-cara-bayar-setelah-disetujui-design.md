# Cara bayar dipilih setelah pesanan disetujui

Disetujui 25 Desember 2026.

**Kenapa:** tamu diminta memilih cara bayar di form booking, padahal belum bisa
membayar sebelum admin menyetujui. Pilihan yang sama muncul lagi di halaman
pesanan.

**Perilaku:**

- Langkah 4 form booking menjadi "Periksa & kirim": rincian harga, kode promo,
  kebijakan pembatalan, tombol kirim. Tanpa cara bayar.
- "Terima" menahan kamar, memulai batas waktu bayar, dan mengirim email berisi
  total, batas waktu, dan link. Tagihan DOKU belum dibuka.
- Tamu memilih cara bayar di halaman pesanan; saat itu tagihan DOKU dibuka.
  Kalau DOKU gagal, pilihan tetap tampil dengan pesan galat.
- Admin melihat "Belum dipilih" sampai tamu memilih.
- Pesanan lama yang sudah membawa cara bayar berjalan seperti sebelumnya:
  "Terima" langsung membuka tagihannya.

**Pendekatan:** (1) pilih setelah disetujui, dipakai. (2) Otomatis QRIS:
ditolak, tagihan QRIS dibuat walau tamu ingin VA. (3) Hapus langkah 4:
ditolak, promo dan kebijakan harus dijejalkan ke data tamu.

**Teknis:** `Payment.method` di database berisi `""` selama belum dipilih (tanpa
migrasi, sama seperti `reference`); di TypeScript menjadi `null`.

**Rencana:** tes server dulu, lalu tipe dan server, email, halaman tamu dan
admin, teks dua bahasa, dokumen; terakhir tes penuh, tsc, lint, dan cek di browser.
