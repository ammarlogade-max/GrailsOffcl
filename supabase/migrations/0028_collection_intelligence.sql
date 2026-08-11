-- ============================================================================
-- Grail's Official - 0028_collection_intelligence.sql
-- Adds MANUAL/AUTO collection behavior while preserving the existing
-- collections and collection_products architecture.
-- ============================================================================

alter table public.collections
  add column if not exists collection_type text not null default 'MANUAL'
    check (collection_type in ('AUTO','MANUAL')),
  add column if not exists collection_rule text
    check (collection_rule in ('NEW_ARRIVALS','UNDER_4999','JORDAN_ESSENTIALS','TRENDING')),
  add column if not exists auto_product_limit int not null default 20
    check (auto_product_limit between 1 and 100);

alter table public.collection_products
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists created_at timestamptz not null default now();

update public.collection_products set id = gen_random_uuid() where id is null;
alter table public.collection_products alter column id set not null;
create unique index if not exists collection_products_id_idx on public.collection_products(id);
create index if not exists collection_products_collection_sort_idx on public.collection_products(collection_id, sort_order);
create index if not exists collection_products_product_id_idx on public.collection_products(product_id);
create index if not exists products_price_published_idx on public.products(price) where status = 'published';
create index if not exists products_created_at_published_idx on public.products(created_at desc) where status = 'published';

create or replace function public.sync_auto_collection(p_collection_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  target public.collections%rowtype;
begin
  select * into target
  from public.collections
  where id = p_collection_id;

  if not found or target.collection_type <> 'AUTO' or target.collection_rule is null then
    return;
  end if;

  delete from public.collection_products
  where collection_id = target.id;

  if target.collection_rule = 'NEW_ARRIVALS' then
    insert into public.collection_products (collection_id, product_id, sort_order)
    select target.id, ranked.id, ranked.sort_order
    from (
      select p.id, row_number() over (order by p.created_at desc, p.id) - 1 as sort_order
      from public.products p
      where p.status = 'published'
      order by p.created_at desc, p.id
      limit target.auto_product_limit
    ) ranked;
  elsif target.collection_rule = 'UNDER_4999' then
    insert into public.collection_products (collection_id, product_id, sort_order)
    select target.id, ranked.id, ranked.sort_order
    from (
      select p.id, row_number() over (order by p.price asc, p.created_at desc, p.id) - 1 as sort_order
      from public.products p
      where p.status = 'published' and p.price <= 4999
      order by p.price asc, p.created_at desc, p.id
      limit target.auto_product_limit
    ) ranked;
  elsif target.collection_rule = 'JORDAN_ESSENTIALS' then
    insert into public.collection_products (collection_id, product_id, sort_order)
    select target.id, ranked.id, ranked.sort_order
    from (
      select p.id, row_number() over (order by p.created_at desc, p.id) - 1 as sort_order
      from public.products p
      join public.categories c on c.id = p.category_id
      where p.status = 'published'
        and (lower(c.slug) = 'air-jordan' or lower(c.name) = 'air jordan')
      order by p.created_at desc, p.id
      limit target.auto_product_limit
    ) ranked;
  elsif target.collection_rule = 'TRENDING' then
    insert into public.collection_products (collection_id, product_id, sort_order)
    select target.id, ranked.product_id, ranked.sort_order
    from (
      select
        pv.product_id,
        row_number() over (order by count(distinct pv.visitor_id) desc, max(pv.viewed_at) desc, pv.product_id) - 1 as sort_order
      from public.page_views pv
      join public.products p on p.id = pv.product_id
      where pv.product_id is not null and p.status = 'published'
      group by pv.product_id
      order by count(distinct pv.visitor_id) desc, max(pv.viewed_at) desc, pv.product_id
      limit target.auto_product_limit
    ) ranked;
  end if;
end;
$$;

create or replace function public.sync_all_auto_collections()
returns void language plpgsql security definer set search_path = public as $$
declare
  row record;
begin
  for row in
    select id from public.collections
    where collection_type = 'AUTO' and collection_rule is not null
  loop
    perform public.sync_auto_collection(row.id);
  end loop;
end;
$$;

create or replace function public.sync_auto_collections_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.sync_all_auto_collections();
  return null;
end;
$$;

create or replace function public.sync_changed_auto_collection_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.collection_type = 'AUTO' then
    perform public.sync_auto_collection(new.id);
  elsif tg_op = 'UPDATE' and old.collection_type = 'AUTO' then
    delete from public.collection_products where collection_id = old.id;
  end if;
  return new;
end;
$$;

create or replace function public.sync_trending_collections_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  row record;
begin
  for row in
    select id from public.collections
    where collection_type = 'AUTO' and collection_rule = 'TRENDING'
  loop
    perform public.sync_auto_collection(row.id);
  end loop;
  return new;
end;
$$;

drop trigger if exists sync_auto_collections_on_products on public.products;
create trigger sync_auto_collections_on_products
after insert or update of status, price, category_id, created_at or delete on public.products
for each statement execute function public.sync_auto_collections_trigger();

drop trigger if exists sync_auto_collections_on_categories on public.categories;
create trigger sync_auto_collections_on_categories
after update of name, slug on public.categories
for each statement execute function public.sync_auto_collections_trigger();

drop trigger if exists sync_trending_collection_on_page_views on public.page_views;
create trigger sync_trending_collection_on_page_views
after insert on public.page_views
for each row
when (new.product_id is not null)
execute function public.sync_trending_collections_trigger();

drop trigger if exists sync_collection_after_rule_change on public.collections;
create trigger sync_collection_after_rule_change
after insert or update of collection_type, collection_rule, auto_product_limit on public.collections
for each row execute function public.sync_changed_auto_collection_trigger();

insert into public.collections (
  name, slug, description, section_title, show_on_homepage,
  homepage_sort_order, active, collection_type, collection_rule, auto_product_limit
) values
  ('Premium Picks', 'premium-picks', 'Curated premium sneakers selected by the Grail''s Official team.', 'Premium Picks', false, 10, true, 'MANUAL', null, 20),
  ('New Arrivals', 'new-arrivals', 'Newest products, automatically updated from the catalog.', 'New Arrivals', false, 20, true, 'AUTO', 'NEW_ARRIVALS', 20),
  ('Trending Now', 'trending-now', 'Products ranked by real unique product views.', 'Trending Now', false, 30, true, 'AUTO', 'TRENDING', 20),
  ('Under ₹4,999', 'under-4999', 'Products priced at ₹4,999 or below.', 'Under ₹4,999', false, 40, true, 'AUTO', 'UNDER_4999', 20),
  ('Hype Collection', 'hype-collection', 'A manually curated hype rotation.', 'Hype Collection', false, 50, true, 'MANUAL', null, 20),
  ('Daily Wear', 'daily-wear', 'A manually curated everyday sneaker edit.', 'Daily Wear', false, 60, true, 'MANUAL', null, 20),
  ('Jordan Essentials', 'jordan-essentials', 'Air Jordan products, automatically updated from the category.', 'Jordan Essentials', false, 70, true, 'AUTO', 'JORDAN_ESSENTIALS', 20)
on conflict (slug) do update set
  collection_type = excluded.collection_type,
  collection_rule = excluded.collection_rule,
  auto_product_limit = excluded.auto_product_limit,
  section_title = coalesce(nullif(public.collections.section_title, ''), excluded.section_title),
  description = coalesce(nullif(public.collections.description, ''), excluded.description),
  active = public.collections.active;

select public.sync_all_auto_collections();

revoke all on function public.sync_auto_collection(uuid) from public, anon, authenticated;
revoke all on function public.sync_all_auto_collections() from public, anon, authenticated;
revoke all on function public.sync_trending_collections_trigger() from public, anon, authenticated;
grant execute on function public.sync_auto_collection(uuid) to service_role;
grant execute on function public.sync_all_auto_collections() to service_role;
