-- =========================================================
-- Skema & Tabel Inti POS Jus buah bu rini (MVP)
-- =========================================================

-- 1. Skema private (tidak diekspos oleh Data API) untuk helper RLS
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- 2. Tabel profiles (terhubung ke auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  username text not null unique
    check (username = lower(username) and username ~ '^[a-z0-9_]{3,32}$'),
  full_name text not null check (btrim(full_name) <> ''),
  role text not null check (role in ('admin', 'kasir')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. Tabel products (nonaktif, bukan hapus permanen)
create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Tabel product_variants (harga rupiah bulat & stok anti-minus)
create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  variant_name text not null check (btrim(variant_name) <> ''),
  price_rp integer not null check (price_rp >= 0),
  stock integer not null check (stock >= 0),
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (product_id, variant_name)
);

-- 5. Tabel transactions (uang integer rupiah bulat, idempoten)
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  tx_number text not null unique,
  idempotency_key uuid not null unique,
  cashier_id uuid not null references public.profiles(id) on delete restrict,
  status text not null check (status in ('lunas', 'batal')),
  total_rp integer not null check (total_rp >= 0),
  cash_received_rp integer not null check (cash_received_rp >= total_rp),
  change_rp integer not null check (change_rp = cash_received_rp - total_rp),
  void_reason text,
  voided_by uuid references public.profiles(id) on delete restrict,
  voided_at timestamptz,
  created_at timestamptz not null default now(),
  constraint transactions_void_state_check check (
    (status = 'lunas' and void_reason is null and voided_by is null and voided_at is null)
    or
    (status = 'batal' and void_reason is not null and btrim(void_reason) <> '' and voided_by is not null and voided_at is not null)
  )
);

-- 6. Tabel transaction_items (snapshot nama produk, varian, harga)
create table public.transaction_items (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions(id) on delete restrict,
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  product_name_snapshot text not null check (btrim(product_name_snapshot) <> ''),
  variant_name_snapshot text not null check (btrim(variant_name_snapshot) <> ''),
  unit_price_rp_snapshot integer not null check (unit_price_rp_snapshot >= 0),
  qty integer not null check (qty > 0),
  subtotal_rp integer not null check (subtotal_rp = unit_price_rp_snapshot * qty)
);

-- =========================================================
-- Indeks (performa query & foreign key)
-- =========================================================
create index product_variants_product_active_idx
  on public.product_variants (product_id, is_active);

create index transactions_created_at_idx
  on public.transactions (created_at desc);

create index transactions_cashier_created_at_idx
  on public.transactions (cashier_id, created_at desc);

create index transactions_voided_by_idx
  on public.transactions (voided_by);

create index transaction_items_transaction_id_idx
  on public.transaction_items (transaction_id);

create index transaction_items_variant_id_idx
  on public.transaction_items (variant_id);

-- =========================================================
-- Trigger updated_at otomatis
-- =========================================================
create or replace function private.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

create trigger set_products_updated_at
  before update on public.products
  for each row execute function private.set_updated_at();

create trigger set_product_variants_updated_at
  before update on public.product_variants
  for each row execute function private.set_updated_at();

-- =========================================================
-- Helper Otorisasi RLS (di skema private, anti-rekursi)
-- =========================================================
create or replace function private.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and is_active = true
  );
$$;

create or replace function private.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and is_active = true
      and role = 'admin'
  );
$$;

revoke execute on function private.is_active_user() from public, anon;
revoke execute on function private.is_active_admin() from public, anon;
grant execute on function private.is_active_user() to authenticated;
grant execute on function private.is_active_admin() to authenticated;

-- =========================================================
-- Hak Akses Data API (Least Privilege)
-- =========================================================
revoke all on public.profiles, public.products, public.product_variants,
              public.transactions, public.transaction_items
  from public, anon, authenticated;

grant usage on schema public to authenticated;

-- profiles, transactions, transaction_items: hanya SELECT dari klien
grant select on public.profiles, public.transactions, public.transaction_items
  to authenticated;

-- products & product_variants: SELECT/INSERT/UPDATE (tanpa DELETE)
grant select, insert, update on public.products, public.product_variants
  to authenticated;

-- =========================================================
-- Row Level Security (RLS)
-- =========================================================
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_items enable row level security;

create policy profiles_select_self_or_admin
  on public.profiles for select
  to authenticated
  using (
    id = (select auth.uid())
    or (select private.is_active_admin())
  );

create policy products_select_active_users
  on public.products for select
  to authenticated
  using ((select private.is_active_user()));

create policy products_insert_admin_only
  on public.products for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy products_update_admin_only
  on public.products for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy product_variants_select_active_users
  on public.product_variants for select
  to authenticated
  using ((select private.is_active_user()));

create policy product_variants_insert_admin_only
  on public.product_variants for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy product_variants_update_admin_only
  on public.product_variants for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy transactions_select_admin_or_own_today
  on public.transactions for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_user())
      and cashier_id = (select auth.uid())
      and (created_at at time zone 'Asia/Jakarta')::date = (now() at time zone 'Asia/Jakarta')::date
    )
  );

create policy transaction_items_select_admin_or_own_today
  on public.transaction_items for select
  to authenticated
  using (
    exists (
      select 1
      from public.transactions t
      where t.id = transaction_items.transaction_id
        and (
          (select private.is_active_admin())
          or (
            (select private.is_active_user())
            and t.cashier_id = (select auth.uid())
            and (t.created_at at time zone 'Asia/Jakarta')::date = (now() at time zone 'Asia/Jakarta')::date
          )
        )
    )
  );
