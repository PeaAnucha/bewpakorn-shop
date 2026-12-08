-- BewpakornShop: เติมแคตตาล็อกสินค้ากลางจากสินค้าจริงที่มีอยู่แล้ว
-- ใช้ครั้งแรกตอนแคตตาล็อกของแมพยังว่าง: ดึงชื่อสินค้าที่ไม่ซ้ำกัน (ไม่รวมเซ็ต/บันเดิล และสินค้าที่ปิดใช้งาน)
-- จากทุกไอดีในแมพนั้นมาตั้งเป็นแคตตาล็อก กดซ้ำได้ปลอดภัย (ข้ามชื่อที่มีอยู่ในแคตตาล็อกแล้ว)
begin;

create or replace function public.seed_catalog_from_products(p_map_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_base     int;
  v_inserted int;
  v_skipped  jsonb;
begin
  if not public.has_perm('products', 'add') then raise exception 'ไม่มีสิทธิ์เพิ่มรายการแคตตาล็อก'; end if;
  if p_map_id is null or not exists (select 1 from public.maps where id = p_map_id) then
    raise exception 'ไม่พบแมพ';
  end if;

  select coalesce(max(sort_order), 0) into v_base from public.product_catalog where map_id = p_map_id;

  with distinct_products as (
    -- ชื่อซ้ำกันหลายไอดี -> เลือกตัวแทนที่มีรูป/รายละเอียดครบกว่าก่อน แล้วตามลำดับที่จัดไว้
    select distinct on (lower(trim(p.name)))
      p.name, p.description, p.image_url, p.sort_order, p.created_at
    from public.products p
    where p.map_id = p_map_id and not p.is_bundle and p.status <> 'inactive'
    order by lower(trim(p.name)), (p.image_url is null), (p.description is null),
      coalesce(p.sort_order, 999999), p.created_at
  ), to_insert as (
    select d.name, d.description, d.image_url,
      row_number() over (order by coalesce(d.sort_order, 999999), d.created_at) as rn
    from distinct_products d
    where not exists (
      select 1 from public.product_catalog c
      where c.map_id = p_map_id and lower(trim(c.name)) = lower(trim(d.name))
    )
  ), ins as (
    insert into public.product_catalog (map_id, name, description, image_url, sort_order)
    select p_map_id, name, description, image_url, v_base + rn
    from to_insert
    returning id
  )
  select
    (select count(*) from ins),
    (select coalesce(jsonb_agg(d.name order by d.name), '[]') from distinct_products d
      where exists (select 1 from public.product_catalog c
        where c.map_id = p_map_id and lower(trim(c.name)) = lower(trim(d.name))))
  into v_inserted, v_skipped;

  return jsonb_build_object('inserted', v_inserted, 'skipped', v_skipped);
end $$;
grant execute on function public.seed_catalog_from_products(text) to authenticated;
revoke execute on function public.seed_catalog_from_products(text) from anon, public;

commit;
