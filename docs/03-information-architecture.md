# Information Architecture & Desain — POS Jus buah bu rini

**Target Perangkat:** PC (desktop lebar ≥ 1024px) · **Bahasa:** Indonesia · **Gaya:** `ledgerline` UI Kit (2 warna utama)

---

## 1. Peta Halaman & Navigasi Berbasis Tugas

| Route | Akses | Fungsi Utama | Navigasi di Sidebar/Topbar |
| :--- | :--- | :--- | :--- |
| `/login` | Publik (redirect jika sudah login) | Form `Username` + `Password` + pesan error jelas | Tanpa menu |
| `/kasir` | **Admin & Kasir** *(beranda setelah login)* | Kiri: pencarian + daftar produk/varian aktif & stok. Kanan: keranjang, total rupiah, input tunai + tombol cepat + kembalian + **Bayar & Simpan** | Kasir · Riwayat · *(Admin)* Produk · Pengguna · Keluar |
| `/riwayat` | **Admin & Kasir** | Ringkasan **Laporan Hari Ini** (omzet bersih, jml lunas/batal, varian terlaris) + tabel transaksi + modal detail. **Admin** melihat filter tanggal, tombol **Batal/Void**, dan **Ekspor Excel** | Aktif |
| `/produk` | **Admin saja** | Daftar produk & varian, tambah/ubah produk & varian, ubah stok langsung, toggle **Aktif/Nonaktif** | Aktif (Admin) |
| `/pengguna` | **Admin saja** | Daftar akun Kasir, tambah akun (`nama`, `username`, `password awal`), toggle **Aktif/Nonaktif**, reset password | Aktif (Admin) |

*Aturan rute:* Kasir yang membuka `/produk` atau `/pengguna` langsung diarahkan ke `/kasir` (serta ditolak di server/RLS).

---

## 2. Skenario Dasar & Alur Layar (1–8)

1. **Admin memasukkan produk, varian, harga, dan stok** → halaman `/produk`.
2. **Kasir masuk ke aplikasi** → halaman `/login` (`Username` + `Password`) → masuk ke `/kasir`.
3. **Kasir mencari atau memilih produk & varian** → kotak cari nama + klik kartu/tombol varian aktif di `/kasir`. *(Scan barcode berada di **Menyusul**.)*
4. **Barang masuk ke keranjang** → panel kanan `/kasir`, tombol `+` / `−` / hapus; item stok `0` berlabel **Habis** dan terkunci.
5. **Aplikasi menghitung total** → subtotal tiap baris & total besar otomatis dalam format `Rp12.000` (tabular).
6. **Kasir mencatat pembayaran** → input tunai (atau klik tombol cepat *Uang Pas / Rp10.000 / Rp20.000 / Rp50.000 / Rp100.000*) → kembalian tampil otomatis.
7. **Transaksi tersimpan dan stok berkurang** → klik **Bayar & Simpan** (loading/disabled) → sukses singkat + nomor transaksi + keranjang kosong & stok terbarukan.
8. **Admin (dan Kasir terbatas) melihat transaksi & laporan** → halaman `/riwayat`; Admin memantau semua transaksi, filter tanggal, **Batal/Void**, dan **Ekspor Excel**.

---

## 3. State Kosong, Error & Konfirmasi

- **Belum ada produk aktif:** Tampilkan pesan *"Belum ada menu aktif."* + tombol menuju `/produk` (untuk Admin).
- **Keranjang kosong:** Ringkasan tetap rapi, tombol **Bayar & Simpan** nonaktif.
- **Pencarian tidak ditemukan:** Pesan *"Menu tidak ditemukan."* + tombol reset pencarian.
- **Stok habis / berubah saat bayar:** Alert inline merah-jelas dengan nama varian & sisa stok terbaru; keranjang **tidak** dikosongkan.
- **Konfirmasi Void (Admin):** Modal berisi ringkasan transaksi + alasan wajib diisi + catatan bahwa stok akan dikembalikan.
- **Gagal jaringan:** Pesan *"Koneksi bermasalah, transaksi belum dipastikan tersimpan."* + tombol **Coba Lagi** (dengan `idempotency_key` sama).

---

## 4. Gaya Desain — `ledgerline` UI Kit (2 Warna Utama)

Referensi lokal: `stripe-ledgerline-ui-kit-20261226T131436Z-1-001.zip` *(Light Mode sebagai default MVP kasir)*.

- **Palet 2 warna utama di atas kanvas bersih:**
  - **Netral / Ink:** `#0d253d` (teks utama, kontras 15.57:1), `#273951` (teks sekunder), kanvas `#ffffff`, permukaan halus `#f6f9fc`.
  - **1 Aksen — Indigo:** `#533afd` (CTA utama & tautan aktif, hover `#4434d4`, tekan `#2e2b8c`).
  - **Batas & teks redup:** Border input `#6e869f` (WCAG 1.4.11), garis pemisah dekoratif `#e3e8ee`, teks redup `#64748d` di atas putih (`#61718a` di atas `#f6f9fc`).
  - **Status semantik** *(non-brand, hanya untuk indikator stok/status transaksi)*: `Lunas` / sukses hijau kontras, `Habis` / `Batal` / error merah kontras.
- **Tipografi:** Font **Inter** (OFL). Heading bobot sedang/bersih, body `400`. **Semua angka rupiah & kolom tabel wajib tabular:** `font-feature-settings: "ss01", "tnum"; font-variant-numeric: tabular-nums;`.
- **Bentuk & Elevation:** Tombol utama & badge **pill** (`9999px`), input `6px`, kartu `12px`, maksimal 2 tingkat bayangan halus. Tanpa gradien mencolok, tanpa glow, tanpa emoji sebagai ikon (pakai SVG ikon sederhana seragam 16–20px).
- **Aksesibilitas & Motion:** Fokus keyboard `:focus-visible` `2px` ink tajam, kontras WCAG AA, `cursor: pointer`/`not-allowed`, transisi ringan 150ms (`prefers-reduced-motion`). Tidak pakai `transition: all`.
