-- BewpakornShop: แคตตาล็อกสินค้ากลางต่อแมพ
-- ใช้ตั้งชุดสินค้าที่ทุกไอดีในแมพเดียวกันขายเหมือนกันไว้ครั้งเดียว แล้วกด "ดึงจากแคตตาล็อก"
-- ที่หน้า Shop IDs เพื่อสร้างสินค้าจริงให้ไอดีไหนก็ได้ (สต็อกเริ่มที่ 0 รอใส่เอง)
-- แทนการพิมพ์สินค้าทีละชิ้นทุกครั้งที่เพิ่มไอดีใหม่
begin;

create table public.product_catalog (
  id          text primary key default public.gen_short_id(),
  map_id      text not null references public.maps(id) on delete cascade,
  name        text not null,
  description text,
  image_url   text,
  sort_order  integer,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index product_catalog_map_idx on public.product_catalog(map_id);
create trigger trg_product_catalog_updated before update on public.product_catalog
  for each row execute function public.set_updated_at();

-- รายการใหม่ที่ไม่ระบุลำดับ ไปต่อท้ายสุดของแมพนั้นอัตโนมัติ (เหมือน maps_set_sort)
create or replace function public.product_catalog_set_sort() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.sort_order is null then
    select coalesce(max(sort_order), 0) + 1 into new.sort_order from public.product_catalog where map_id = new.map_id;
  end if;
  return new;
end $$;
create trigger trg_product_catalog_sort before insert on public.product_catalog
  for each row execute function public.product_catalog_set_sort();

alter table public.product_catalog enable row level security;
revoke all on public.product_catalog from anon, authenticated;
grant select, insert, update, delete on public.product_catalog to authenticated;

-- ใช้สิทธิ์หน้า "products" ชุดเดียวกัน (เหมือน ghost_items) ไม่ต้องเพิ่มหน้าสิทธิ์ใหม่
create policy product_catalog_sel on public.product_catalog for select to authenticated using (public.has_perm('products','view'));
create policy product_catalog_ins on public.product_catalog for insert to authenticated with check (public.has_perm('products','add'));
create policy product_catalog_upd on public.product_catalog for update to authenticated using (public.has_perm('products','edit')) with check (public.has_perm('products','edit'));
create policy product_catalog_del on public.product_catalog for delete to authenticated using (public.has_perm('products','delete'));

-- บันทึกลำดับรายการแคตตาล็อกของแมพเดียวทั้งชุด (เหมือน reorder_maps)
create or replace function public.reorder_product_catalog(p_ids text[]) returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.has_perm('products', 'edit') then raise exception 'ไม่มีสิทธิ์จัดเรียงแคตตาล็อก'; end if;
  update public.product_catalog c set sort_order = v.ord::int
    from unnest(p_ids) with ordinality as v(id, ord)
   where c.id = v.id and c.sort_order is distinct from v.ord::int;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function public.reorder_product_catalog(text[]) to authenticated;
revoke execute on function public.reorder_product_catalog(text[]) from anon, public;

-- ดึงแคตตาล็อกของแมพที่ Shop ID นี้ผูกอยู่ มาสร้างเป็นสินค้าจริง (สต็อกเริ่ม 0)
-- ข้ามชื่อที่มีอยู่แล้วของไอดีนี้ในแมพเดียวกัน จึงกดซ้ำได้โดยไม่สร้างซ้ำ (ใช้ซ่อมไอดีเก่าที่ยังไม่ครบได้ด้วย)
create or replace function public.apply_catalog_to_shop_id(p_shop_id_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_map_id   text;
  v_base     int;
  v_inserted int := 0;
  v_skipped  jsonb;
begin
  if not public.has_perm('products', 'add') then raise exception 'ไม่มีสิทธิ์เพิ่มสินค้า'; end if;
  select map_id into v_map_id from public.shop_ids where id = p_shop_id_id;
  if v_map_id is null then raise exception 'ไอดีนี้ยังไม่ได้ผูกกับแมพ จึงไม่มีแคตตาล็อกให้ดึง'; end if;

  select coalesce(max(sort_order), 0) into v_base from public.products where map_id = v_map_id;

  with ordered as (
    select c.name, c.description, c.image_url,
      row_number() over (order by coalesce(c.sort_order, 999999), c.created_at) as rn
    from public.product_catalog c
    where c.map_id = v_map_id
      and not exists (
        select 1 from public.products p
        where p.map_id = v_map_id and p.shop_id_ref = p_shop_id_id and lower(trim(p.name)) = lower(trim(c.name))
      )
  ), ins as (
    insert into public.products (name, map_id, shop_id_ref, stock, description, status, image_url, is_bundle, bundle_items, sort_order)
    select name, v_map_id, p_shop_id_id, 0, description, 'active', image_url, false, '[]'::jsonb, v_base + rn
    from ordered
    returning id
  )
  select count(*) into v_inserted from ins;

  select coalesce(jsonb_agg(c.name order by c.name), '[]') into v_skipped
  from public.product_catalog c
  where c.map_id = v_map_id
    and exists (
      select 1 from public.products p
      where p.map_id = v_map_id and p.shop_id_ref = p_shop_id_id and lower(trim(p.name)) = lower(trim(c.name))
    );

  return jsonb_build_object('inserted', v_inserted, 'skipped', v_skipped);
end $$;
grant execute on function public.apply_catalog_to_shop_id(text) to authenticated;
revoke execute on function public.apply_catalog_to_shop_id(text) from anon, public;

commit;
