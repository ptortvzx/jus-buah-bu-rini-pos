-- =========================================================
-- RPC Atomik: public.void_sale (khusus Admin aktif)
-- Mengubah status transaksi 'lunas' -> 'batal' dengan alasan
-- wajib, lalu mengembalikan stok varian secara atomik.
-- =========================================================

create or replace function public.void_sale(
  p_transaction_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_role text;
  v_is_active boolean;
  v_cleaned_reason text := btrim(coalesce(p_reason, ''));
  v_tx public.transactions%rowtype;
  v_voided_at timestamptz := pg_catalog.now();
  v_item record;
begin
  -- 1. Validasi sesi login, status aktif, dan peran Admin
  if v_user_id is null then
    raise exception 'UNAUTHENTICATED: Sesi login tidak valid.' using errcode = '42501';
  end if;

  select p.role, p.is_active
    into v_role, v_is_active
  from public.profiles p
  where p.id = v_user_id;

  if coalesce(v_is_active, false) is not true then
    raise exception 'INACTIVE_USER: Akun tidak aktif atau profil tidak ditemukan.' using errcode = '42501';
  end if;

  if v_role <> 'admin' then
    raise exception 'FORBIDDEN: Hanya Admin yang dapat membatalkan transaksi.' using errcode = '42501';
  end if;

  -- 2. Validasi input
  if p_transaction_id is null then
    raise exception 'INVALID_INPUT: ID transaksi wajib diisi.' using errcode = '22023';
  end if;

  if v_cleaned_reason = '' then
    raise exception 'INVALID_REASON: Alasan pembatalan wajib diisi.' using errcode = '22023';
  end if;

  -- 3. Kunci baris transaksi agar tidak bisa void ganda bersamaan
  select *
    into v_tx
  from public.transactions t
  where t.id = p_transaction_id
  for update;

  if not found then
    raise exception 'NOT_FOUND: Transaksi tidak ditemukan.' using errcode = 'P0002';
  end if;

  if v_tx.status = 'batal' then
    raise exception 'DUPLICATE_VOID: Transaksi ini sudah dibatalkan sebelumnya.' using errcode = 'P0001';
  end if;

  -- 4. Kunci baris product_variants berurutan (bebas deadlock) & kembalikan stok
  for v_item in
    select ti.variant_id, sum(ti.qty)::integer as restore_qty
    from public.transaction_items ti
    where ti.transaction_id = p_transaction_id
    group by ti.variant_id
    order by ti.variant_id
  loop
    perform 1
    from public.product_variants v
    where v.id = v_item.variant_id
    for update;

    update public.product_variants
    set stock = stock + v_item.restore_qty
    where id = v_item.variant_id;
  end loop;

  -- 5. Tandai transaksi batal
  update public.transactions
  set
    status = 'batal',
    void_reason = v_cleaned_reason,
    voided_by = v_user_id,
    voided_at = v_voided_at
  where id = p_transaction_id;

  return pg_catalog.jsonb_build_object(
    'id', v_tx.id,
    'tx_number', v_tx.tx_number,
    'status', 'batal',
    'void_reason', v_cleaned_reason,
    'voided_by', v_user_id,
    'voided_at', v_voided_at
  );
end;
$$;

revoke all on function public.void_sale(uuid, text) from public, anon;
grant execute on function public.void_sale(uuid, text) to authenticated;
