-- ============================================================================
-- Grail's Official - 0027_visitor_analytics.sql
-- Real visitor analytics: durable unique visitors, page views, and admin
-- aggregate queries. No seed data is inserted by this migration.
-- ============================================================================

create table if not exists public.visitors (
  id uuid primary key default gen_random_uuid(),
  visitor_id text not null unique,
  ip_hash text,
  user_agent text,
  first_visit_at timestamptz not null default now(),
  last_visit_at timestamptz not null default now(),
  visit_count int not null default 1 check (visit_count >= 1),
  source text not null default 'Direct' check (source in ('Google','Instagram','Facebook','WhatsApp','Direct','Other')),
  campaign text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  device_type text not null default 'Desktop' check (device_type in ('Mobile','Desktop','Tablet')),
  country text,
  city text
);

create table if not exists public.page_views (
  id uuid primary key default gen_random_uuid(),
  visitor_id text not null references public.visitors(visitor_id) on delete cascade,
  page_url text not null,
  product_id uuid references public.products(id) on delete set null,
  collection_id uuid references public.collections(id) on delete set null,
  viewed_at timestamptz not null default now()
);

create index if not exists visitors_visitor_id_idx on public.visitors(visitor_id);
create index if not exists visitors_last_visit_at_idx on public.visitors(last_visit_at desc);
create index if not exists visitors_first_visit_at_idx on public.visitors(first_visit_at desc);
create index if not exists visitors_source_idx on public.visitors(source);
create index if not exists visitors_device_type_idx on public.visitors(device_type);
create index if not exists page_views_visitor_id_idx on public.page_views(visitor_id);
create index if not exists page_views_viewed_at_idx on public.page_views(viewed_at desc);
create index if not exists page_views_product_id_idx on public.page_views(product_id) where product_id is not null;
create index if not exists page_views_collection_id_idx on public.page_views(collection_id) where collection_id is not null;
create unique index if not exists page_views_unique_product_visitor_idx
  on public.page_views(visitor_id, product_id)
  where product_id is not null;
create unique index if not exists page_views_unique_collection_visitor_idx
  on public.page_views(visitor_id, collection_id)
  where collection_id is not null;

alter table public.visitors enable row level security;
alter table public.page_views enable row level security;

drop policy if exists "visitors_staff_read" on public.visitors;
create policy "visitors_staff_read" on public.visitors for select
  using (public.has_permission('analytics.view'));

drop policy if exists "page_views_staff_read" on public.page_views;
create policy "page_views_staff_read" on public.page_views for select
  using (public.has_permission('analytics.view'));

create or replace function public.analytics_clean_text(value text, max_len int)
returns text language sql immutable as $$
  select nullif(left(regexp_replace(coalesce(value, ''), '[[:cntrl:]]', '', 'g'), greatest(max_len, 1)), '')
$$;

create or replace function public.analytics_source_from(value text)
returns text language plpgsql immutable as $$
declare
  v text := lower(coalesce(value, ''));
begin
  if v = '' or v = 'direct' then
    return 'Direct';
  elsif v like '%google%' then
    return 'Google';
  elsif v like '%instagram%' or v = 'ig' then
    return 'Instagram';
  elsif v like '%facebook%' or v like '%fb.%' or v = 'fb' then
    return 'Facebook';
  elsif v like '%whatsapp%' or v like '%wa.me%' then
    return 'WhatsApp';
  else
    return 'Other';
  end if;
end;
$$;

create or replace function public.record_analytics_event(
  p_visitor_id text,
  p_ip_hash text,
  p_user_agent text,
  p_page_url text,
  p_product_id uuid default null,
  p_collection_id uuid default null,
  p_source text default 'Direct',
  p_utm_source text default null,
  p_utm_medium text default null,
  p_utm_campaign text default null,
  p_device_type text default 'Desktop',
  p_country text default null,
  p_city text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_visitor_id text := public.analytics_clean_text(p_visitor_id, 80);
  v_page_url text := public.analytics_clean_text(p_page_url, 500);
  v_source text := public.analytics_source_from(coalesce(p_utm_source, p_source));
  v_device text := case when p_device_type in ('Mobile','Desktop','Tablet') then p_device_type else 'Desktop' end;
  v_campaign text := public.analytics_clean_text(coalesce(p_utm_campaign, p_utm_source), 120);
  v_recent_duplicate boolean;
  v_inserted_count int := 0;
begin
  if v_visitor_id is null or v_page_url is null then
    raise exception 'Missing analytics visitor_id or page_url';
  end if;

  select exists (
    select 1
    from public.page_views
    where visitor_id = v_visitor_id
      and page_url = v_page_url
      and viewed_at > now() - interval '30 seconds'
  ) into v_recent_duplicate;

  if exists (select 1 from public.visitors where visitor_id = v_visitor_id) then
    update public.visitors
    set
      ip_hash = coalesce(public.analytics_clean_text(p_ip_hash, 128), ip_hash),
      user_agent = coalesce(public.analytics_clean_text(p_user_agent, 500), user_agent),
      last_visit_at = now(),
      visit_count = visit_count + case when v_recent_duplicate then 0 else 1 end,
      source = case when source = 'Direct' and v_source <> 'Direct' then v_source else source end,
      campaign = coalesce(campaign, v_campaign),
      utm_source = coalesce(utm_source, public.analytics_clean_text(p_utm_source, 120)),
      utm_medium = coalesce(utm_medium, public.analytics_clean_text(p_utm_medium, 120)),
      utm_campaign = coalesce(utm_campaign, public.analytics_clean_text(p_utm_campaign, 120)),
      device_type = v_device,
      country = coalesce(public.analytics_clean_text(p_country, 80), country),
      city = coalesce(public.analytics_clean_text(p_city, 120), city)
    where visitor_id = v_visitor_id;
  else
    insert into public.visitors (
      visitor_id, ip_hash, user_agent, source, campaign, utm_source,
      utm_medium, utm_campaign, device_type, country, city
    ) values (
      v_visitor_id,
      public.analytics_clean_text(p_ip_hash, 128),
      public.analytics_clean_text(p_user_agent, 500),
      v_source,
      v_campaign,
      public.analytics_clean_text(p_utm_source, 120),
      public.analytics_clean_text(p_utm_medium, 120),
      public.analytics_clean_text(p_utm_campaign, 120),
      v_device,
      public.analytics_clean_text(p_country, 80),
      public.analytics_clean_text(p_city, 120)
    );
  end if;

  if not v_recent_duplicate then
    insert into public.page_views (visitor_id, page_url, product_id, collection_id)
    values (v_visitor_id, v_page_url, p_product_id, p_collection_id)
    on conflict do nothing;
    get diagnostics v_inserted_count = row_count;
  end if;

  return jsonb_build_object('ok', true, 'accepted', not v_recent_duplicate, 'page_view_inserted', v_inserted_count > 0);
end;
$$;

revoke all on function public.record_analytics_event(text, text, text, text, uuid, uuid, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.record_analytics_event(text, text, text, text, uuid, uuid, text, text, text, text, text, text, text) to service_role;

create or replace function public.admin_analytics_summary(p_days int default 30)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_days int := least(greatest(coalesce(p_days, 30), 1), 90);
begin
  if not public.has_permission('analytics.view') then
    raise exception 'Access denied';
  end if;

  return jsonb_build_object(
    'cards', jsonb_build_object(
      'uniqueVisitors', (select count(*) from public.visitors),
      'totalVisits', (select coalesce(sum(visit_count), 0) from public.visitors),
      'todayVisitors', (select count(distinct visitor_id) from public.page_views where viewed_at >= current_date),
      'returningVisitors', (select count(*) from public.visitors where visit_count > 1),
      'liveVisitors', (select count(*) from public.visitors where last_visit_at >= now() - interval '5 minutes')
    ),
    'trafficSources', coalesce((
      select jsonb_agg(jsonb_build_object('source', source, 'visitors', visitors) order by visitors desc, source)
      from (
        select source, count(*) as visitors
        from public.visitors
        group by source
      ) s
    ), '[]'::jsonb),
    'devices', coalesce((
      select jsonb_agg(jsonb_build_object('deviceType', device_type, 'visitors', visitors) order by visitors desc, device_type)
      from (
        select device_type, count(*) as visitors
        from public.visitors
        group by device_type
      ) d
    ), '[]'::jsonb),
    'trend', jsonb_build_object(
      'last7Days', public.analytics_daily_visitors(7),
      'last30Days', public.analytics_daily_visitors(30),
      'last90Days', public.analytics_daily_visitors(90)
    ),
    'topProducts', coalesce((
      select jsonb_agg(jsonb_build_object('productId', product_id, 'productName', name, 'uniqueViews', unique_views) order by unique_views desc, name)
      from (
        select pv.product_id, p.name, count(distinct pv.visitor_id) as unique_views
        from public.page_views pv
        join public.products p on p.id = pv.product_id
        where pv.product_id is not null
        group by pv.product_id, p.name
        order by unique_views desc, p.name
        limit 10
      ) tp
    ), '[]'::jsonb),
    'topCollections', coalesce((
      select jsonb_agg(jsonb_build_object('collectionId', collection_id, 'collectionName', name, 'uniqueViews', unique_views) order by unique_views desc, name)
      from (
        select pv.collection_id, c.name, count(distinct pv.visitor_id) as unique_views
        from public.page_views pv
        join public.collections c on c.id = pv.collection_id
        where pv.collection_id is not null
        group by pv.collection_id, c.name
        order by unique_views desc, c.name
        limit 10
      ) tc
    ), '[]'::jsonb),
    'recentVisitors', coalesce((
      select jsonb_agg(jsonb_build_object(
        'timestamp', last_visit_at,
        'source', source,
        'deviceType', device_type,
        'country', country,
        'city', city
      ) order by last_visit_at desc)
      from (
        select last_visit_at, source, device_type, country, city
        from public.visitors
        order by last_visit_at desc
        limit 12
      ) rv
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.analytics_daily_visitors(p_days int)
returns jsonb language sql stable security definer set search_path = public as $$
  with days as (
    select generate_series(
      current_date - (least(greatest(coalesce(p_days, 30), 1), 90) - 1),
      current_date,
      interval '1 day'
    )::date as day
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'date', days.day,
    'visitors', coalesce(counts.visitors, 0)
  ) order by days.day), '[]'::jsonb)
  from days
  left join (
    select viewed_at::date as day, count(distinct visitor_id) as visitors
    from public.page_views
    where viewed_at >= current_date - (least(greatest(coalesce(p_days, 30), 1), 90) - 1)
    group by viewed_at::date
  ) counts on counts.day = days.day;
$$;

revoke all on function public.admin_analytics_summary(int) from public, anon;
grant execute on function public.admin_analytics_summary(int) to authenticated;
revoke all on function public.analytics_daily_visitors(int) from public, anon, authenticated;
