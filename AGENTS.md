# AGENTS.md — Aturan Agent untuk POS Jus buah bu rini

File ini menjadi panduan utama sebelum membaca kode, membuat perubahan, atau menjalankan perintah di proyek **Jus buah bu rini POS**.

## 1. Sumber Kebenaran & Ruang Lingkup

- Baca ketiga dokumen sebelum membangun fitur:
  - `docs/01-prd.md` — kebutuhan, peran, aturan, MVP vs **Menyusul**.
  - `docs/02-system-design.md` — skema DB, RLS, RPC atomik, keamanan, deployment.
  - `docs/03-information-architecture.md` — route, alur layar, state, gaya desain.
- **Tetap di dalam MVP.** Jangan menambahkan fitur dari daftar **Menyusul** (diskon, scan barcode, struk cetak, offline, bayar online, tahan pesanan, kategori, level gula/es/topping, log stok masuk/keluar, multi cabang) kecuali diminta eksplisit oleh pengguna.
- **Ekspor Excel (`.xlsx`) adalah bagian MVP** (khusus Admin di `/riwayat`).

## 2. Stack Wajib

- **Frontend:** **React + Vite (JavaScript)** — jangan pindah ke TypeScript atau Next.js tanpa izin pengguna.
- **Styling:** Tailwind CSS v4 (atau CSS terstruktur) mengikuti token **`ledgerline` UI Kit**.
- **Backend / Auth / DB:** **Supabase** (Auth + Postgres + RLS + Edge Function).
  - Target proyek yang sudah disepakati: `ptortvzx's Project` (`nvdxnwtooiyjklgcrxus`, `eu-west-1`). **Jangan** membuat proyek Supabase baru tanpa izin.
- **Repositori & Deploy:** GitHub `ptortvzx/jus-buah-bu-rini-pos` (`PRIVATE`) → Vercel (team `ptor's`).
  - Saat menginisialisasi Git repo, atur identitas **lokal di repo** (jangan ubah global): `user.name = ptortvzx`, `user.email = 292053190+ptortvzx@users.noreply.github.com`.

## 3. Aturan Data, Uang & Keamanan (Tidak Boleh Dilanggar)

1. **Uang = rupiah bulat (`integer`)** — tanpa desimal, tanpa float, tanpa pajak/biaya layanan. Di UI selalu format `Rp12.000` dengan `font-feature-settings: "ss01", "tnum"; font-variant-numeric: tabular-nums;`.
2. **Nonaktif, bukan hapus:** Produk, varian, dan akun Kasir yang pernah dipakai transaksi hanya diubah `is_active = false`. Jangan menambahkan aksi hapus permanen.
3. **Snapshot transaksi:** Simpan `product_name_snapshot`, `variant_name_snapshot`, dan `unit_price_rp_snapshot` di `transaction_items`.
4. **Stok atomik & anti-minus:** Checkout dan Void wajib lewat Postgres RPC (`FOR UPDATE` + `idempotency_key`). Tolak stok `0` atau `qty > stock`. Cegah klik ganda.
5. **Login `username`:** UI hanya menampilkan `Username` + `Password` (pemetaan ke email internal di balik layar). Tidak ada fitur daftar mandiri.
6. **Otorisasi di server:** Aktifkan RLS di semua tabel dan validasi peran (`admin` / `kasir`) + `is_active` di RPC & Edge Function. Jangan pernah hanya menyembunyikan tombol di UI.
7. **Rahasia:** Jangan pernah menaruh `service_role`, password DB, atau token di `VITE_*`, kode browser, Git, atau log. File `.env.local` wajib di `.gitignore`.
8. **Perubahan DB:** Gunakan migrasi SQL berversi dan verifikasi hasil + RLS sebelum mengklaim selesai.
9. **Zona waktu:** Semua perhitungan "hari ini" memakai **`Asia/Jakarta` (WIB)**.

## 4. Gaya Desain (`ledgerline` UI Kit — 2 Warna Utama)

- Referensi: `stripe-ledgerline-ui-kit-20261226T131436Z-1-001.zip` (Light Mode default).
- 2 warna utama di atas kanvas bersih (`#ffffff` / `#f6f9fc`): **Ink `#0d253d`** dan **Indigo `#533afd`** (hover `#4434d4`, tekan `#2e2b8c`).
- Font **Inter**, tombol & badge pill (`9999px`), input `6px` (border `#6e869f`), kartu `12px`, ikon SVG seragam (bukan emoji), fokus `:focus-visible` `2px` ink, tanpa gradien/glow berlebihan atau `transition: all`.
- Semua label dan pesan error dalam **Bahasa Indonesia** yang ringkas dan jelas.

## 5. Cara Kerja & Verifikasi

- Kerjakan dalam irisan kecil sesuai urutan: Fondasi & Auth → Produk/Varian/Stok → Kasir/Keranjang/Bayar Tunai → Riwayat/Laporan/Void/Ekspor Excel → Kelola Akun Kasir.
- Jangan membuat klaim berhasil tanpa bukti (cek build, error konsol, uji alur negatif & positif).
- Deployment pertama Vercel menjadi **Production** — minta konfirmasi pengguna sebelum push/deploy pertama.
- Sebelum membuat/mengubah file besar di luar yang diminta, jelaskan rencana singkat terlebih dahulu.
