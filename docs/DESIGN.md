# Desain: Suka Village

Aturan desain dan keputusan tampilan yang tidak terlihat dari kode. Untuk
siapa pun (atau sesi Claude mana pun) yang mengubah tampilan: baca ini, lalu
PRODUCT.md. Sisi teknis ada di TECHNICAL-HANDOVER.md; daftar semua dokumen di
README.md. Riwayat revisi per tanggal (Oktober sampai November 2026) ada di
riwayat git file ini (dulu `HANDOFF.md`).

## Aturan yang selalu berlaku

- Komunikasi dengan Reza (desainer) dalam bahasa Indonesia. Perubahan
  tampilan dicek Reza lewat link preview sebelum live.
- Jangan mengarang angka, harga, atau rating. Foto yang ditampilkan sebagai
  properti harus foto properti sungguhan (sumbernya folder Drive owner).
- Tanpa tanda pisah panjang (em dash) di teks situs.
- Mobile first, target sentuh minimal 44px, kontras WCAG AA.
- Data contoh selalu diberi label.
- Situs publik bersudut kotak (tanpa radius); admin boleh membulat.
  Pengecualian: kalender booking boleh bulat (izin Reza, 28 Oktober 2026).
- Animasi tenang: fade saja, tanpa zoom, tanpa gerak saat hover.
- Font: judul Helvetica (dari sistem pengunjung), teks Poppins.
- Revisi klien datang sebagai Google Slides berisi tangkapan layar, catatan,
  dan link folder Drive. Deck bisa diunduh lewat `/export/pdf`; folder Drive
  publik bisa didaftar lewat `drive.google.com/embeddedfolderview?id=...`.

## Sistem

- **Situs publik:** putih, kotak, palet "Calm Garden" (`@theme` di
  `app/globals.css`). Semua halaman isi memakai satu pola baris: foto 7
  bagian, teks 5, bergantian (`components/Showcase.tsx`).
- **Admin:** satu sistem di `app/admin/admin.css`: Poppins saja, teks 12
  sampai 24px, ikon 16px stroke 1.75, kontrol 40px (44px di layar sentuh).
  Isi halaman selebar penuh sampai 100rem (`--ad-max`). Setiap menu yang
  berisi data memakai pola yang sama: daftar dengan menu "⋯" per baris,
  Tambah di kanan atas, form di panel kanan (`Sheet`), hapus selalu minta
  konfirmasi.
- **Breakpoint:** di bawah 900px tata letak HP; navigasi halaman
  (`components/PageNav.tsx`) tampil di bawah 1100px; footer satu baris dengan
  lokasi di tengah mulai 1024px.

## Keputusan yang perlu dijaga

Hal yang mudah "diperbaiki" tanpa sengaja padahal disengaja:

- **Home:** satu foto Main Villa penuh di bawah header putih, tanpa slideshow
  dan tanpa keterangan. Tidak ada blok judul di halaman mana pun; `h1`
  disembunyikan secara visual (DEPLOY.md §10).
- **Foto detail kamar:** selebar halaman, 16:9, boleh terpotong; di HP 4:3
  dari tepi ke tepi. Tingginya dihitung dari lebar halaman, **bukan** lewat
  `aspect-ratio`: dengan `aspect-ratio`, di jendela browser yang pendek
  (laptop klien) foto menyempit dan menempel ke kiri (perbaikan 2 Nov).
- **Viewer foto** (`components/PhotoViewer.tsx`, dipakai kamar dan galeri):
  latar putih, foto utuh dalam bentuk aslinya, zoom, panah di dalam tepi
  foto. Di layar sentuh tanpa panah: swipe, dengan titik posisi.
- **Kalender booking** (`components/RangeCalendar.tsx`, `StayEnds.tsx`): hari
  bulat, rentang menginap satu kapsul, tanggal penuh berupa lingkaran tanah
  liat dengan coretan. Tanpa titik "sisa sedikit" per hari; gantinya satu
  baris ringkas di atas kalender ("4 malam · 2 dari 3 kamar tersedia"). Di HP
  bulan disusun ke bawah, 3 bulan dulu lalu tombol sampai 12 bulan.
- **Kalender admin:** tiap status punya warna dan ikon sendiri, juga di
  legenda. Arsir **hanya** berarti ditutup manual; hari yang sudah lewat
  berwarna datar supaya tidak tertukar.
- **Harga:** setiap harga dan total diberi "Termasuk pajak", tanpa baris
  pajak terpisah sampai owner memberi tarifnya (REPLACE.md).
- **"Segera hadir":** Fasilitas, Pengalaman, dan Acara bisa diberi status ini
  dari CMS (Padel Court dan Equestrian House memakainya).
- **Jelajah:** tanpa jarak tempuh dan tanpa blok alamat. Kredit foto CC BY-SA
  yang wajib cukup satu baris kecil di kaki halaman.
- **Pengalaman** tanpa tombol Book now; **Kontak** tanpa nomor baris dan
  tanpa jarak; **Galeri** foto saja.
- **Kecepatan di HP:** kalender header dimuat saat dibuka, gambar AVIF/WebP,
  foto slider berikutnya dimuat setelah halaman siap, tanpa blur. Jangan
  tambahkan library animasi.

## Lingkungan Claude (tidak wajib untuk menjalankan situs)

Skill **impeccable** dan **ui-ux-pro-max** ada di `~/.claude/skills/`, agent
impeccable di `~/.claude/agents/`; keduanya file lokal di Mac, jadi tetap ada
walau akun Claude berganti. Di komputer lain, salin kedua folder itu. Plugin
dan connector (Figma, Notion, dll.) mengikuti akun Claude dan perlu diaktifkan
lagi di akun baru.
