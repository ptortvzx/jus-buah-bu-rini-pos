# PRD — POS Jus buah bu rini (MVP)

**Versi:** 1.0 (Draft Perencanaan) · **Tanggal:** 2026-12-27 · **Perangkat Utama:** PC (meja konter)

> **Catatan bukti:** Dokumen ini disusun dari wawancara kebutuhan pemilik skenario fiktif (**Dilaporkan**) dan pilihan default paling sederhana untuk jawaban *"terserah"* (**Asumsi**). Belum merupakan hasil observasi lapangan.

---

## 1. Tujuan & Masalah

**Masalah:** Pencatatan penjualan jus di konter berisiko salah hitung kembalian, stok cup/varian tidak akurat, dan rekap harian lambat.
**Tujuan MVP:** Aplikasi POS berbasis web di PC agar **Kasir** dapat mencatat transaksi tunai dengan cepat dan akurat, sementara **Admin (Bu Rini)** mengelola produk/varian/stok, akun kasir, memantau omzet hari ini, dan mengekspor laporan ke Excel.

---

## 2. Pengguna & Batas Akses

| Peran | Tujuan Utama | Boleh Dilakukan | Dibatasi |
| :--- | :--- | :--- | :--- |
| **Admin** *(Bu Rini)* | Mengelola menu, stok, akun kasir, dan memantau penjualan | Login/logout; kelola produk, varian, harga, stok, aktif/nonaktif; kelola akun Kasir (buat, nonaktifkan, reset sandi); transaksi kasir; lihat semua riwayat & laporan; filter tanggal; **Batal/Void** transaksi; **Ekspor Excel** | Tidak boleh menghapus permanen produk/varian/transaksi; tidak bisa void dua kali |
| **Kasir** *(>1 akun)* | Melayani pembeli per shift | Login/logout; cari & pilih produk/varian aktif; atur keranjang; bayar tunai + kembalian; simpan transaksi; lihat riwayat & laporan **miliknya hari ini** *(Asumsi)* | Tidak boleh ubah produk/harga/stok, kelola akun, void transaksi, atau ekspor seluruh toko |

---

## 3. Cakupan MVP

1. **Login `username` & Peran:** Masuk dengan `username + password`; akun Kasir dibuatkan Admin (tanpa daftar mandiri).
2. **Produk, Varian & Stok (Admin):** Tambah/ubah produk dengan varian (mis. *Regular*, *Large*), harga & stok terpisah per varian, ubah stok langsung, status **Aktif/Nonaktif** (tidak dihapus permanen).
3. **Layar Kasir & Keranjang (PC):** Cari & klik produk/varian aktif, tampil harga & sisa stok, ubah jumlah/hapus item, hitung subtotal & total otomatis.
4. **Bayar Tunai & Kembalian:** Input nominal tunai bulat, validasi `>= total`, hitung kembalian otomatis, tombol nominal cepat *(Asumsi: Uang Pas, Rp10.000, Rp20.000, Rp50.000, Rp100.000)*.
5. **Simpan Transaksi & Pengurangan Stok:** Simpan atomik berstatus `Lunas` dengan salinan (*snapshot*) nama produk, nama varian, dan harga; stok varian otomatis berkurang; cegah klik ganda & stok minus.
6. **Riwayat & Laporan Hari Ini:** Total omzet bersih (`Lunas`), jumlah transaksi (`Lunas` & `Batal`), varian terlaris, daftar transaksi; Admin dapat memfilter tanggal dan membatalkan (**Batal/Void**) transaksi dengan alasan (stok otomatis kembali).
7. **Ekspor Excel (Admin):** Unduh laporan transaksi/item terjual dalam format `.xlsx` sesuai rentang tanggal/hari ini.

---

## 4. Aturan Transaksi & Data Inti

- **Uang:** Disimpan sebagai **rupiah bulat** (`integer`, tanpa desimal, tanpa pajak/biaya layanan).
- **Nonaktif, bukan hapus:** Produk, varian, dan akun Kasir yang pernah dipakai transaksi hanya di-nonaktifkan agar riwayat tetap utuh.
- **Snapshot transaksi:** Nama produk, nama varian, dan harga satuan disalin saat transaksi disimpan agar perubahan menu kemudian tidak mengubah riwayat lama.
- **Stok keras:** Item stok `0` atau jumlah melebihi stok **langsung ditolak** (stok tidak pernah minus).
- **Atomik & idempoten:** Simpan transaksi + kurangi stok berjalan dalam satu transaksi database; klik ganda tidak boleh menyimpan dua kali.
- **Batal/Void:** Hanya Admin, wajib alasan singkat; transaksi `Lunas` → `Batal` dan stok kembali otomatis satu kali.

---

## 5. Kasus Gagal Utama

- **Stok habis/berubah saat checkout:** Simpan ditolak, tampil varian & sisa stok terbaru, keranjang tetap utuh.
- **Klik ganda tombol bayar:** Tombol dikunci saat proses + kunci idempotensi di server.
- **Uang kurang / input tidak valid / keranjang kosong:** Tombol bayar nonaktif & ditolak di server.
- **Harga/status varian berubah saat di keranjang:** Server cek ulang harga & status aktif; minta konfirmasi ulang.
- **Koneksi gagal saat simpan:** Tampil pesan gagal & tombol coba lagi tanpa mengosongkan keranjang.
- **Kasir akses fitur Admin / void ganda:** Ditolak di server (RLS/otorisasi).

---

## 6. Kriteria Penerimaan MVP

Skenario uji wajib: Kasir login → pilih 2 *Jus Mangga Regular* + 1 *Jus Alpukat Large* → uang kurang ditolak → bayar tunai lebih → kembalian benar → stok tiap varian berkurang tepat → beli melebihi sisa stok ditolak → Admin batal transaksi (stok kembali) → laporan hari ini & ekspor Excel sesuai.

---

## 7. Label Bukti (Dilaporkan · Asumsi · Terbuka)

- **Dilaporkan:** Toko **Jus buah bu rini** (jus buah); perangkat PC; peran Admin & Kasir (banyak akun Kasir buatan Admin); login `username`; data online; produk bervarian; tolak stok minus; alur 1–8 (*cari/pilih*, tanpa scan barcode); Ekspor Excel masuk MVP; daftar *Menyusul*.
- **Asumsi:** Transaksi langsung lunas di tempat; tanpa kategori produk; ubah stok langsung oleh Admin; varian 1 tingkat (harga & stok per varian); void hanya Admin; Kasir hanya lihat transaksi miliknya hari ini; rupiah bulat WIB tanpa pajak; tombol nominal tunai cepat.
- **Terbuka:** Tidak ada penghambat MVP; pilihan tampilan akhir detail (*spacing*/label tombol) mengikuti `ledgerline` UI Kit.

---

## 8. Menyusul (Di Luar MVP)

- Diskon / promo / voucher
- Scan barcode
- Struk cetak (printer thermal / PDF)
- Mode offline & sinkronisasi ulang
- Pembayaran online (QRIS / transfer / e-wallet)
- Tahan pesanan / bayar nanti
- Kategori produk, varian bertingkat (level gula/es/topping), & pelacakan bahan baku (kg buah)
- Log riwayat stok masuk/keluar terpisah & peringatan stok menipis
- Laporan mingguan/bulanan otomatis & multi cabang
