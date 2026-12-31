-- =========================================================
-- RPC Atomik: public.create_sale
-- Membuat transaksi lunas + snapshot item + kurangi stok
-- dengan penguncian FOR UPDATE, idempotency_key, dan
-- nomor urut harian TRX-YYYYMMDD-NNN (Asia/Jakarta / WIB).
-- =========================================================

create or replace function public.create_sale(
  p_idempotency_key uuid,
  p_items jsonb,
  p_cash_received_rp integer,
  p_expected_total_rp integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_is_active boolean;
  v_existing public.transactions%rowtype;
  v_item jsonb;
  v_variant_id uuid;
  v_qty integer;
  v_seen_ids uuid[] := '{}'::uuid[];
  v_product_name text;
  v_variant_name text;
  v_price_rp integer;
  v_stock integer;
  v_product_active boolean;
  v_variant_active boolean;
  v_lines jsonb := '[]'::jsonb;
  v_total_rp bigint := 0;
  v_change_rp integer;
  v_today_wib text;
  v_tx_prefix text;
  v_next_seq integer;
  v_seq_str text;
  v_tx_number text;
  v_tx_id uuid;
  v_created_at timestamptz;
  v_rec record;
begin
  -- 1. Pastikan pengguna login & profil aktif
  if v_user_id is null then
    raise exception 'UNAUTHENTICATED: Sesi login tidak valid.' using errcode = '42501';
  end if;

  select p.is_active
    into v_is_active
  from public.profiles p
  where p.id = v_user_id;

  if coalesce(v_is_active, false) is not true then
    raise exception 'INACTIVE_USER: Akun tidak aktif atau profil tidak ditemukan.' using errcode = '42501';
  end if;

  -- 2. Validasi input dasar
  if p_idempotency_key is null then
    raise exception 'INVALID_INPUT: Kunci idempotensi wajib diisi.' using errcode = '22023';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY_CART: Keranjang belanja kosong.' using errcode = '22023';
  end if;

  if p_cash_received_rp is null or p_cash_received_rp < 0 then
    raise exception 'INVALID_CASH: Uang diterima harus berupa angka bulat 0 atau lebih.' using errcode = '22023';
  end if;

  if p_expected_total_rp is null or p_expected_total_rp < 0 then
    raise exception 'INVALID_INPUT: Total yang diharapkan tidak valid.' using errcode = '22023';
  end if;

  -- 3. Idempotensi (cegah klik ganda / retry jaringan)
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_idempotency_key::text, 0)
  );

  select *
    into v_existing
  from public.transactions t
  where t.idempotency_key = p_idempotency_key;

  if found then
    if v_existing.cashier_id <> v_user_id then
      raise exception 'FORBIDDEN: Kunci transaksi tidak valid untuk akun ini.' using errcode = '42501';
    end if;

    return pg_catalog.jsonb_build_object(
      'id', v_existing.id,
      'tx_number', v_existing.tx_number,
      'status', v_existing.status,
      'total_rp', v_existing.total_rp,
      'cash_received_rp', v_existing.cash_received_rp,
      'change_rp', v_existing.change_rp,
      'created_at', v_existing.created_at,
      'idempotent_replay', true
    );
  end if;

  -- 4. Validasi struktur item & cegah varian ganda
  for v_item in
    select elem from jsonb_array_elements(p_items) as elem
  loop
    if (v_item->>'variant_id') is null or btrim(v_item->>'variant_id') = '' then
      raise exception 'INVALID_INPUT: ID varian wajib diisi.' using errcode = '22023';
    end if;
    v_variant_id := (v_item->>'variant_id')::uuid;

    if (v_item->>'qty') is null or not ((v_item->>'qty') ~ '^[0-9]+$') then
      raise exception 'INVALID_QTY: Jumlah item harus angka bulat lebih dari 0.' using errcode = '22023';
    end if;
    v_qty := (v_item->>'qty')::integer;

    if v_qty <= 0 then
      raise exception 'INVALID_QTY: Jumlah item harus lebih dari 0.' using errcode = '22023';
    end if;

    if v_variant_id = any(v_seen_ids) then
      raise exception 'DUPLICATE_ITEM: Terdapat varian ganda di keranjang.' using errcode = '22023';
    end if;
    v_seen_ids := array_append(v_seen_ids, v_variant_id);
  end loop;

  -- 5. Kunci baris varian berurutan menurut UUID (bebas deadlock) & hitung total resmi
  for v_rec in
    select
      (elem->>'variant_id')::uuid as variant_id,
      (elem->>'qty')::integer as qty
    from jsonb_array_elements(p_items) as elem
    order by (elem->>'variant_id')::uuid
  loop
    select
      p.name,
      v.variant_name,
      v.price_rp,
      v.stock,
      p.is_active,
      v.is_active
      into
        v_product_name,
        v_variant_name,
        v_price_rp,
        v_stock,
        v_product_active,
        v_variant_active
    from public.product_variants v
    join public.products p on p.id = v.product_id
    where v.id = v_rec.variant_id
    for update of v for share of p;

    if not found then
      raise exception 'INACTIVE_ITEM: Salah satu produk atau varian tidak ditemukan.' using errcode = 'P0001';
    end if;

    if not v_product_active or not v_variant_active then
      raise exception 'INACTIVE_ITEM: % (%) sudah nonaktif dan tidak dapat dijual.', v_product_name, v_variant_name
        using errcode = 'P0001';
    end if;

    if v_stock <= 0 then
      raise exception 'OUT_OF_STOCK: % (%) sudah habis (sisa stok 0).', v_product_name, v_variant_name
        using errcode = 'P0001';
    end if;

    if v_rec.qty > v_stock then
      raise exception 'OUT_OF_STOCK: Stok % (%) tidak mencukupi (sisa stok %).', v_product_name, v_variant_name, v_stock
        using errcode = 'P0001';
    end if;

    v_total_rp := v_total_rp + (v_price_rp::bigint * v_rec.qty::bigint);

    v_lines := v_lines || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'variant_id', v_rec.variant_id,
        'product_name', v_product_name,
        'variant_name', v_variant_name,
        'unit_price_rp', v_price_rp,
        'qty', v_rec.qty,
        'subtotal_rp', v_price_rp * v_rec.qty
      )
    );
  end loop;

  if v_total_rp > 2147483647 then
    raise exception 'INVALID_INPUT: Total transaksi melebihi batas yang didukung.' using errcode = '22023';
  end if;

  if v_total_rp::integer <> p_expected_total_rp then
    raise exception 'PRICE_CHANGED: Harga produk berubah. Total terbaru Rp%.', v_total_rp
      using errcode = 'P0001';
  end if;

  if p_cash_received_rp < v_total_rp::integer then
    raise exception 'INSUFFICIENT_CASH: Uang kurang Rp%.', (v_total_rp::integer - p_cash_received_rp)
      using errcode = 'P0001';
  end if;

  v_change_rp := p_cash_received_rp - v_total_rp::integer;

  -- 6. Nomor urut harian TRX-YYYYMMDD-NNN (zona waktu Asia/Jakarta / WIB)
  v_today_wib := pg_catalog.to_char(pg_catalog.now() at time zone 'Asia/Jakarta', 'YYYYMMDD');
  v_tx_prefix := 'TRX-' || v_today_wib || '-';

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_tx_prefix, 42)
  );

  select coalesce(max(substring(t.tx_number from length(v_tx_prefix) + 1)::integer), 0) + 1
    into v_next_seq
  from public.transactions t
  where t.tx_number like v_tx_prefix || '%'
    and substring(t.tx_number from length(v_tx_prefix) + 1) ~ '^[0-9]+$';

  v_seq_str := case
    when v_next_seq < 1000 then pg_catalog.lpad(v_next_seq::text, 3, '0')
    else v_next_seq::text
  end;
  v_tx_number := v_tx_prefix || v_seq_str;

  -- 7. Simpan transaksi, snapshot item, & kurangi stok secara atomik
  insert into public.transactions (
    tx_number,
    idempotency_key,
    cashier_id,
    status,
    total_rp,
    cash_received_rp,
    change_rp
  )
  values (
    v_tx_number,
    p_idempotency_key,
    v_user_id,
    'lunas',
    v_total_rp::integer,
    p_cash_received_rp,
    v_change_rp
  )
  returning id, created_at into v_tx_id, v_created_at;

  insert into public.transaction_items (
    transaction_id,
    variant_id,
    product_name_snapshot,
    variant_name_snapshot,
    unit_price_rp_snapshot,
    qty,
    subtotal_rp
  )
  select
    v_tx_id,
    line.variant_id,
    line.product_name,
    line.variant_name,
    line.unit_price_rp,
    line.qty,
    line.subtotal_rp
  from jsonb_to_recordset(v_lines) as line(
    variant_id uuid,
    product_name text,
    variant_name text,
    unit_price_rp integer,
    qty integer,
    subtotal_rp integer
  )
  order by line.variant_id;

  update public.product_variants v
  set stock = v.stock - line.qty
  from jsonb_to_recordset(v_lines) as line(
    variant_id uuid,
    qty integer
  )
  where v.id = line.variant_id;

  return pg_catalog.jsonb_build_object(
    'id', v_tx_id,
    'tx_number', v_tx_number,
    'status', 'lunas',
    'total_rp', v_total_rp::integer,
    'cash_received_rp', p_cash_received_rp,
    'change_rp', v_change_rp,
    'created_at', v_created_at,
    'idempotent_replay', false
  );
end;
$$;

revoke all on function public.create_sale(uuid, jsonb, integer, integer) from public, anon;
grant execute on function public.create_sale(uuid, jsonb, integer, integer) to authenticated;
