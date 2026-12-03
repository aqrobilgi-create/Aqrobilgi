-- AgroMarket üçün Supabase sxemi (Postgres + Row Level Security)
-- Necə işlədilir: Supabase panelində SQL Editor > New query, bu faylın hamısını yapışdırın, Run basın.
-- Frontend-ə YALNIZ "Project URL" və "anon/publishable" açar qoyulur. service_role açarını heç vaxt yerləşdirməyin.
-- Qeyd: bu fayl telefonda real Supabase layihəsi ilə hələ sınanmayıb. Yerli Postgres-də yoxlanılıb.

create extension if not exists pgcrypto;

-- ============ CƏDVƏLLƏR ============
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) <= 80),
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  name jsonb not null default '{}'::jsonb,
  icon text not null default '📦' check (char_length(icon) <= 8),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.seller_stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles (id) on delete cascade,
  seller_type text not null check (seller_type in ('farmer', 'company', 'shop', 'individual', 'equipment')),
  name text not null check (char_length(name) between 2 and 80),
  logo_path text,
  description text check (description is null or char_length(description) <= 600),
  region text not null check (char_length(region) <= 60),
  city text check (city is null or char_length(city) <= 60),
  phone text not null check (phone ~ '^[0-9+ ()-]{7,24}$'),
  whatsapp text check (whatsapp is null or whatsapp ~ '^[0-9+ ()-]{7,24}$'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores (id) on delete cascade,
  category_id uuid not null references public.categories (id),
  name text not null check (char_length(name) between 2 and 100),
  description text check (description is null or char_length(description) <= 1500),
  price numeric(12, 2) not null check (price > 0),
  currency text not null default 'AZN' check (currency = 'AZN'),
  unit text not null check (unit in ('kg', 'ton', 'l', 'pcs', 'pack', 'bag', 'service')),
  quantity numeric(14, 3) check (quantity is null or quantity >= 0),
  region text not null check (char_length(region) <= 60),
  city text check (city is null or char_length(city) <= 60),
  phone text check (phone is null or phone ~ '^[0-9+ ()-]{7,24}$'),
  whatsapp text check (whatsapp is null or whatsapp ~ '^[0-9+ ()-]{7,24}$'),
  status text not null default 'pending' check (status in ('pending', 'active', 'rejected', 'inactive')),
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists products_store_idx on public.products (store_id);
create index if not exists products_cat_idx on public.products (category_id);
create index if not exists products_region_idx on public.products (region);
create index if not exists products_status_idx on public.products (status, created_at desc);

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  path text not null check (char_length(path) <= 300),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists product_images_product_idx on public.product_images (product_id, sort_order);

create table if not exists public.favorites (
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (reason in ('fraud', 'wrong', 'banned', 'spam', 'other')),
  details text check (details is null or char_length(details) <= 500),
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  created_at timestamptz not null default now()
);

-- ============ KÖMƏKÇİ FUNKSİYALAR (RLS dövrəsinə düşməmək üçün security definer) ============
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Brauzerdən gələn (giriş etmiş, admin olmayan) sorğu. SQL Editor / server kontekstində auth.uid() boşdur, ona görə qoruyucular tətbiq olunmur.
create or replace function public.is_client() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and not public.is_admin();
$$;

create or replace function public.owns_store(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.seller_stores where id = sid and owner_id = auth.uid());
$$;

create or replace function public.store_is_approved(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.seller_stores where id = sid and status = 'approved');
$$;

create or replace function public.store_allows_posting(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.seller_stores where id = sid and owner_id = auth.uid() and status in ('pending', 'approved'));
$$;

-- ============ TRİGGERLƏR ============
-- Yeni istifadəçi üçün profil. Rol həmişə 'user' başlayır.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name) values (new.id, left(coalesce(new.raw_user_meta_data ->> 'name', ''), 80));
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- İstifadəçi öz rolunu qaldıra bilməz
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_client() and new.role is distinct from old.role then
    raise exception 'role cannot be changed';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_profile_trg on public.profiles;
create trigger guard_profile_trg before update on public.profiles for each row execute function public.guard_profile();

-- Satıcı statusunu özü təsdiqləyə bilməz. Rədd edilmiş mağaza düzəliş edəndə yenidən "pending" olur.
create or replace function public.guard_store() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if public.is_client() then new.status := 'pending'; end if;
  else
    new.updated_at := now();
    if public.is_client() then
      new.owner_id := old.owner_id;
      new.status := case when old.status = 'rejected' then 'pending' else old.status end;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists guard_store_trg on public.seller_stores;
create trigger guard_store_trg before insert or update on public.seller_stores for each row execute function public.guard_store();

-- Elan statusu və "featured" yalnız admin tərəfindən dəyişdirilir.
-- Satıcı: aktiv elanı deaktiv edə bilər; deaktiv elanı yenidən yoxlamaya göndərə bilər; məzmunu dəyişsə elan yenidən "pending" olur.
create or replace function public.guard_product() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if public.is_client() then new.status := 'pending'; new.featured := false; end if;
  else
    new.updated_at := now();
    if public.is_client() then
      new.store_id := old.store_id;
      new.featured := old.featured;
      if new.status is distinct from old.status then
        if not ((old.status = 'active' and new.status = 'inactive') or (old.status = 'inactive' and new.status = 'pending')) then
          new.status := old.status;
        end if;
      elsif (new.name, new.description, new.price, new.unit, new.quantity, new.category_id, new.region, new.city, new.phone, new.whatsapp)
            is distinct from (old.name, old.description, old.price, old.unit, old.quantity, old.category_id, old.region, old.city, old.phone, old.whatsapp)
            and old.status in ('active', 'rejected') then
        new.status := 'pending';
      end if;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists guard_product_trg on public.products;
create trigger guard_product_trg before insert or update on public.products for each row execute function public.guard_product();

-- ============ ROW LEVEL SECURITY ============
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.seller_stores enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.favorites enable row level security;
alter table public.reports enable row level security;

-- profiles
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- categories: hamı oxuyur, yalnız admin yazır
drop policy if exists categories_select on public.categories;
create policy categories_select on public.categories for select to anon, authenticated using (true);
drop policy if exists categories_admin_write on public.categories;
create policy categories_admin_write on public.categories for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- seller_stores
drop policy if exists stores_select on public.seller_stores;
create policy stores_select on public.seller_stores for select to anon, authenticated
  using (status = 'approved' or owner_id = auth.uid() or public.is_admin());
drop policy if exists stores_insert on public.seller_stores;
create policy stores_insert on public.seller_stores for insert to authenticated
  with check (owner_id = auth.uid() and status = 'pending');
drop policy if exists stores_update on public.seller_stores;
create policy stores_update on public.seller_stores for update to authenticated
  using (owner_id = auth.uid() or public.is_admin()) with check (owner_id = auth.uid() or public.is_admin());
drop policy if exists stores_delete on public.seller_stores;
create policy stores_delete on public.seller_stores for delete to authenticated using (owner_id = auth.uid() or public.is_admin());

-- products
drop policy if exists products_select on public.products;
create policy products_select on public.products for select to anon, authenticated
  using ((status = 'active' and public.store_is_approved(store_id)) or public.owns_store(store_id) or public.is_admin());
drop policy if exists products_insert on public.products;
create policy products_insert on public.products for insert to authenticated
  with check ((public.store_allows_posting(store_id) and status = 'pending') or public.is_admin());
drop policy if exists products_update on public.products;
create policy products_update on public.products for update to authenticated
  using ((public.owns_store(store_id) and public.store_allows_posting(store_id)) or public.is_admin())
  with check (public.owns_store(store_id) or public.is_admin());
drop policy if exists products_delete on public.products;
create policy products_delete on public.products for delete to authenticated using (public.owns_store(store_id) or public.is_admin());

-- product_images: görünmə qaydası elanın görünməsindən miras alınır
drop policy if exists images_select on public.product_images;
create policy images_select on public.product_images for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id));
drop policy if exists images_write on public.product_images;
create policy images_write on public.product_images for all to authenticated
  using (public.is_admin() or exists (select 1 from public.products p where p.id = product_id and public.owns_store(p.store_id)))
  with check (public.is_admin() or exists (select 1 from public.products p where p.id = product_id and public.owns_store(p.store_id)));

-- favorites: hər kəs yalnız öz sevimlilərini görür və dəyişir
drop policy if exists favorites_own on public.favorites;
create policy favorites_own on public.favorites for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- reports: giriş etmiş istifadəçi şikayət göndərir; yalnız admin və göndərən görür; yalnız admin dəyişir
drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid());
drop policy if exists reports_select on public.reports;
create policy reports_select on public.reports for select to authenticated using (reporter_id = auth.uid() or public.is_admin());
drop policy if exists reports_admin_update on public.reports;
create policy reports_admin_update on public.reports for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists reports_admin_delete on public.reports;
create policy reports_admin_delete on public.reports for delete to authenticated using (public.is_admin());

-- ============ ŞƏKİL SAXLANCI (Storage) ============
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('market-images', 'market-images', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Fayl yolu həmişə "<istifadəçi_id>/..." ilə başlamalıdır
drop policy if exists market_images_read on storage.objects;
create policy market_images_read on storage.objects for select to anon, authenticated using (bucket_id = 'market-images');
drop policy if exists market_images_insert on storage.objects;
create policy market_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'market-images' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists market_images_update on storage.objects;
create policy market_images_update on storage.objects for update to authenticated
  using (bucket_id = 'market-images' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
drop policy if exists market_images_delete on storage.objects;
create policy market_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'market-images' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- ============ BAŞLANĞIC KATEQORİYALAR ============
insert into public.categories (slug, name, icon, sort_order) values
  ('fert', '{"az":"Gübrələr","en":"Fertilizers"}', '🧪', 0),
  ('prot', '{"az":"Bitki mühafizə vasitələri","en":"Plant protection products"}', '🛡️', 1),
  ('seed', '{"az":"Toxumlar","en":"Seeds"}', '🌱', 2),
  ('sapling', '{"az":"Meyvə ağacları və tinglər","en":"Fruit trees and seedlings"}', '🌳', 3),
  ('machinery', '{"az":"Kənd təsərrüfatı texnikası","en":"Agricultural machinery"}', '🚜', 4),
  ('irrig', '{"az":"Suvarma sistemləri","en":"Irrigation systems"}', '💧', 5),
  ('parts', '{"az":"Ehtiyat hissələri","en":"Spare parts"}', '⚙️', 6),
  ('fruit', '{"az":"Təzə meyvələr","en":"Fresh fruits"}', '🍎', 7),
  ('veg', '{"az":"Tərəvəzlər","en":"Vegetables"}', '🥕', 8),
  ('grain', '{"az":"Taxıllar","en":"Grains"}', '🌾', 9),
  ('nuts', '{"az":"Qoz-fındıq və badam","en":"Nuts and almonds"}', '🥜', 10),
  ('services', '{"az":"Kənd təsərrüfatı xidmətləri","en":"Agricultural services"}', '🤝', 11),
  ('other', '{"az":"Digər kənd təsərrüfatı məhsulları","en":"Other agricultural products"}', '📦', 12)
on conflict (slug) do nothing;

-- ============ İLK ADMİNİ TƏYİN ETMƏK ============
-- Əvvəlcə tətbiqdə (və ya Supabase Authentication bölməsində) öz hesabınızı yaradın, sonra SQL Editor-da YALNIZ bir dəfə işlədin:
--   update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'SIZIN_EMAIL@example.com');
-- Admin rolu heç vaxt frontend koddan verilmir.
