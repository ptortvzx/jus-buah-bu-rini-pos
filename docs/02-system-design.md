# System Design — POS Jus buah bu rini (MVP)

**Stack:** React + Vite (JavaScript) · Supabase (Auth, Postgres, RLS, Edge Function) · GitHub · Vercel

> **Target layanan (belum disentuh/dimigrasi):** GitHub `ptortvzx/jus-buah-bu-rini-pos` (`PRIVATE`, kosong) · Supabase `ptortvzx's Project` (`nvdxnwtooiyjklgcrxus`, `eu-west-1`, kosong) · Vercel team `ptor's` (`hobby`).

---

## 1. Arsitektur Tingkat Tinggi

```text
Browser PC (React + Vite JS, host di Vercel)
  ├── Anon/Publishable Key + Sesi JWT ──► Supabase Auth (email internal dari username)
  ├── Anon/Publishable Key + RLS      ──► Supabase Postgres (tabel + RPC atomik)
  └── Sesi JWT Admin                  ──► Supabase Edge Function (manajemen akun Kasir)
```

- **Keamanan kunci:** Variabel browser (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` / publishable key) **tidak pernah** berisi `service_role`, password DB, atau secret lain.
- **Login `username`:** Di UI pengguna hanya mengisi `username` + `password`. Aplikasi memetakan `username` (huruf kecil, alfanumerik/garis bawah, unik) ke email internal (`<username>@jusburini.internal`) sebelum memanggil Supabase Auth.
- **Pembuatan/reset akun Kasir:** Karena aplikasi berbasis Vite (SPA), hanya **Edge Function** terautentikasi yang memverifikasi role `admin` lalu memakai `service_role` di sisi server untuk membuat user, menonaktifkan user, atau mereset password.
- **Ekspor Excel (MVP):** Dilakukan di browser Admin memakai pustaka `.xlsx` (mis. `xlsx` atau `exceljs`) dari hasil query terfilter tanggal yang dilindungi RLS (tanpa membocorkan data ke Kasir).

---

## 2. Skema Database (PostgreSQL — skema `public`)

Semua nilai uang bertipe **`integer` rupiah bulat** (`>= 0`). Total agregat laporan memakai `bigint` saat dijumlahkan agar aman. Tidak ada penghapusan permanen pada master data maupun transaksi.

| Tabel | Kolom Penting | Aturan / Constraint |
| :--- | :--- | :--- |
| `profiles` | `id` (PK, FK `auth.users`), `username`, `full_name`, `role`, `is_active`, `created_at` | `username` unik lowercase; `role in ('admin','kasir')`; `is_active boolean default true` |
| `products` | `id` (uuid PK), `name`, `is_active`, `created_at`, `updated_at` | Tidak dihapus permanen (`is_active`) |
| `product_variants` | `id` (uuid PK), `product_id` (FK), `variant_name`, `price_rp` (`integer`), `stock` (`integer`), `is_active`, `updated_at` | `price_rp >= 0`, `stock >= 0`; unik `(product_id, variant_name)` |
| `transactions` | `id` (uuid PK), `tx_number` (unik), `idempotency_key` (uuid unik), `cashier_id` (FK `profiles`), `status`, `total_rp` (`integer`), `cash_received_rp` (`integer`), `change_rp` (`integer`), `void_reason`, `voided_by` (FK), `voided_at`, `created_at` | `status in ('lunas','batal')`; `total_rp >= 0`; `cash_received_rp >= total_rp`; `change_rp = cash_received_rp - total_rp` |
| `transaction_items` | `id` (uuid PK), `transaction_id` (FK), `variant_id` (FK `product_variants`), `product_name_snapshot`, `variant_name_snapshot`, `unit_price_rp_snapshot` (`integer`), `qty` (`integer`), `subtotal_rp` (`integer`) | `qty > 0`, `unit_price_rp_snapshot >= 0`, `subtotal_rp = unit_price_rp_snapshot * qty` |

**Indeks minimal:** `transactions(created_at desc)`, `transactions(cashier_id, created_at desc)`, `transaction_items(transaction_id)`, `product_variants(product_id, is_active)`.

---

## 3. Otorisasi (RLS) & Operasi Atomik (RPC)

**Row Level Security (RLS) aktif di semua tabel:**
- Helper fungsi SQL untuk cek user aktif (`is_active = true`) dan role (`admin` / `kasir`) memakai `(select auth.uid())`.
- `profiles`: user baca profil sendiri; Admin baca semua. Insert/update hanya lewat Edge Function atau Admin terverifikasi.
- `products` & `product_variants`: user aktif (`admin`/`kasir`) boleh `SELECT`; hanya `admin` boleh `INSERT`/`UPDATE`. Tidak ada policy `DELETE`.
- `transactions` & `transaction_items`: `kasir` hanya `SELECT` transaksi miliknya pada hari ini (zona waktu `Asia/Jakarta`); `admin` `SELECT` semua. Tidak ada `INSERT`/`UPDATE`/`DELETE` langsung dari klien — semua lewat **RPC**.

**Fungsi RPC atomik (`SECURITY DEFINER`, `set search_path = ''`, cek auth + role + `is_active`):**
1. **`create_sale(p_idempotency_key, p_items, p_cash_received_rp, p_expected_total_rp)`**
   - Jika `p_idempotency_key` sudah ada, kembalikan transaksi lama (mencegah klik ganda).
   - Kunci baris `product_variants` dengan `FOR UPDATE` (urut `id` agar bebas deadlock).
   - Cek tiap varian `is_active = true` dan produk induk `is_active = true` serta `stock >= qty`; jika gagal, batalkan seluruh transaksi dengan error jelas (`OUT_OF_STOCK` / `INACTIVE_ITEM`).
   - Hitung ulang total resmi di server; tolak jika berbeda dari `p_expected_total_rp` (`PRICE_CHANGED`) atau `p_cash_received_rp < total`.
   - Insert `transactions` + `transaction_items` (dengan snapshot nama/varian/harga) + kurangi `stock`.
2. **`void_sale(p_transaction_id, p_reason)`** *(khusus `admin`)*
   - Wajib alasan tidak kosong.
   - Kunci baris `transactions` (`FOR UPDATE`); tolak jika sudah `batal`.
   - Ubah status ke `batal`, catat `void_reason`, `voided_by`, `voided_at`, lalu kembalikan `qty` ke `product_variants.stock`.

---

## 4. Lingkungan, Error & Waktu

- **Zona waktu laporan:** Hari transaksi dihitung dalam **`Asia/Jakarta` (WIB)** baik di UI maupun filter SQL.
- **Format error ke UI:** Kode terstruktur (`OUT_OF_STOCK`, `INSUFFICIENT_CASH`, `PRICE_CHANGED`, `INACTIVE_USER`, `DUPLICATE_VOID`, `FORBIDDEN`) diterjemahkan ke pesan bahasa Indonesia yang mudah dipahami.
- **Deploy:** `main` branch di GitHub terhubung ke Vercel. Ingat: deployment pertama Vercel selalu menjadi Production, sehingga env var produksi & pemeriksaan akses dilakukan sebelum deploy pertama.
- **Identitas commit Git (lokal repo):** `ptortvzx` / `292053190+ptortvzx@users.noreply.github.com`.
