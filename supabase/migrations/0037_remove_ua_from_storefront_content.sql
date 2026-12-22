-- Remove "UA" wording from live storefront content and preserve redirects for
-- public product, category, and collection URLs whose slugs are changed.
create or replace function pg_temp.remove_ua_terms(value text)
returns text
language sql
immutable
as $$
  select trim(both ' ,.;:!?' from regexp_replace(
    regexp_replace(
      regexp_replace(value, '\mUA\M', '', 'gi'),
      '[[:space:]]+', ' ', 'g'
    ),
    '[[:space:]]*([,.;:!?])[[:space:]]*', '\1 ', 'g'
  ))
$$;

create or replace function pg_temp.remove_ua_jsonb(value jsonb)
returns jsonb
language plpgsql
immutable
as $$
declare
  result jsonb;
  entry record;
  clean_key text;
  key_suffix integer;
begin
  case jsonb_typeof(value)
    when 'string' then
      return to_jsonb(pg_temp.remove_ua_terms(value #>> '{}'));
    when 'array' then
      select coalesce(jsonb_agg(pg_temp.remove_ua_jsonb(element)), '[]'::jsonb)
      into result
      from jsonb_array_elements(value) as items(element);
      return result;
    when 'object' then
      result := '{}'::jsonb;
      for entry in
        select object_key, object_value
        from jsonb_each(value) as pairs(object_key, object_value)
      loop
        clean_key := pg_temp.remove_ua_terms(entry.object_key);
        key_suffix := 2;
        while result ? clean_key loop
          clean_key := pg_temp.remove_ua_terms(entry.object_key) || ' ' || key_suffix::text;
          key_suffix := key_suffix + 1;
        end loop;
        result := result || jsonb_build_object(clean_key, pg_temp.remove_ua_jsonb(entry.object_value));
      end loop;
      return result;
    else
      return value;
  end case;
end
$$;

create or replace function pg_temp.remove_ua_slug(value text)
returns text
language sql
immutable
as $$
  select trim(both '-' from regexp_replace(
    regexp_replace(value, '(^|-)ua(-|$)', '\1', 'gi'),
    '-+', '-', 'g'
  ))
$$;

create table if not exists public.legacy_url_redirects (
  source_hash text primary key,
  target_path text not null,
  created_at timestamptz not null default now(),
  constraint legacy_url_redirects_local_targets check (
    target_path like '/%' and target_path not like '//%'
  )
);
alter table public.legacy_url_redirects enable row level security;

create or replace function public.resolve_legacy_url(p_source_path text)
returns text
language sql
stable
security definer
set search_path = pg_catalog, public, extensions, pg_temp
as $$
  select target_path
  from public.legacy_url_redirects
  where source_hash = md5(p_source_path)
  limit 1
$$;
revoke all on function public.resolve_legacy_url(text) from public;
grant execute on function public.resolve_legacy_url(text) to anon, authenticated;

update public.store_settings
set brand_name = pg_temp.remove_ua_terms(brand_name),
    brand_tagline = pg_temp.remove_ua_terms(brand_tagline),
    seo_default_title = pg_temp.remove_ua_terms(seo_default_title),
    seo_default_description = pg_temp.remove_ua_terms(seo_default_description),
    seo_default_keywords = pg_temp.remove_ua_terms(seo_default_keywords),
    seo_title_template = pg_temp.remove_ua_terms(seo_title_template),
    footer_about_text = pg_temp.remove_ua_terms(footer_about_text),
    footer_copyright_text = pg_temp.remove_ua_terms(footer_copyright_text)
where concat_ws(' ', brand_name, brand_tagline, seo_default_title, seo_default_description,
  seo_default_keywords, seo_title_template, footer_about_text, footer_copyright_text) ~* '\mUA\M';

update public.homepage_hero
set heading = pg_temp.remove_ua_terms(heading),
    subheading = pg_temp.remove_ua_terms(subheading),
    offer_badge_text = pg_temp.remove_ua_terms(offer_badge_text),
    cta_primary_text = pg_temp.remove_ua_terms(cta_primary_text),
    cta_secondary_text = pg_temp.remove_ua_terms(cta_secondary_text)
where concat_ws(' ', heading, subheading, offer_badge_text, cta_primary_text,
  cta_secondary_text) ~* '\mUA\M';

update public.announcement_bar
set text = pg_temp.remove_ua_terms(text)
where text ~* '\mUA\M';

update public.homepage_banners
set title = pg_temp.remove_ua_terms(title),
    subtitle = pg_temp.remove_ua_terms(subtitle),
    button_text = pg_temp.remove_ua_terms(button_text),
    badge_text = pg_temp.remove_ua_terms(badge_text)
where concat_ws(' ', title, subtitle, button_text, badge_text) ~* '\mUA\M';

update public.homepage_sections
set title = pg_temp.remove_ua_terms(title),
    subtitle = pg_temp.remove_ua_terms(subtitle)
where concat_ws(' ', title, subtitle) ~* '\mUA\M';

update public.footer_link_groups
set group_name = pg_temp.remove_ua_terms(group_name)
where group_name ~* '\mUA\M';

update public.footer_links
set label = pg_temp.remove_ua_terms(label)
where label ~* '\mUA\M';

update public.faqs
set question = pg_temp.remove_ua_terms(question),
    answer = pg_temp.remove_ua_terms(answer)
where concat_ws(' ', question, answer) ~* '\mUA\M';

update public.categories
set name = pg_temp.remove_ua_terms(name),
    description = pg_temp.remove_ua_terms(description),
    seo_title = pg_temp.remove_ua_terms(seo_title),
    seo_description = pg_temp.remove_ua_terms(seo_description)
where concat_ws(' ', name, description, seo_title, seo_description) ~* '\mUA\M';

update public.collections
set name = pg_temp.remove_ua_terms(name),
    description = pg_temp.remove_ua_terms(description),
    section_title = pg_temp.remove_ua_terms(section_title)
where concat_ws(' ', name, description, section_title) ~* '\mUA\M';

update public.products
set name = pg_temp.remove_ua_terms(name),
    brand = pg_temp.remove_ua_terms(brand),
    description = pg_temp.remove_ua_terms(description),
    highlights = array(
      select pg_temp.remove_ua_terms(item)
      from unnest(highlights) as items(item)
    ),
    specifications = pg_temp.remove_ua_jsonb(specifications),
    shipping_info = pg_temp.remove_ua_terms(shipping_info),
    return_policy = pg_temp.remove_ua_terms(return_policy),
    material = pg_temp.remove_ua_terms(material),
    seo_title = pg_temp.remove_ua_terms(seo_title),
    seo_description = pg_temp.remove_ua_terms(seo_description),
    seo_keywords = pg_temp.remove_ua_terms(seo_keywords)
where concat_ws(' ', name, brand, description, shipping_info, return_policy, material,
  seo_title, seo_description, seo_keywords, array_to_string(highlights, ' '),
  specifications::text) ~* '\mUA\M';

update public.product_colors
set name = pg_temp.remove_ua_terms(name)
where name ~* '\mUA\M';

update public.offers
set name = pg_temp.remove_ua_terms(name),
    description = pg_temp.remove_ua_terms(description),
    badge_text = pg_temp.remove_ua_terms(badge_text)
where concat_ws(' ', name, description, badge_text) ~* '\mUA\M';

update public.coupons
set description = pg_temp.remove_ua_terms(description)
where description ~* '\mUA\M';

update public.spin_campaigns
set name = pg_temp.remove_ua_terms(name)
where name ~* '\mUA\M';

update public.spin_segments
set label = pg_temp.remove_ua_terms(label)
where label ~* '\mUA\M';

create temporary table ua_slug_rewrites (
  entity text not null,
  entity_id uuid not null,
  old_slug text not null,
  candidate_slug text not null,
  new_slug text
);

insert into ua_slug_rewrites (entity, entity_id, old_slug, candidate_slug)
select 'product', id, slug, pg_temp.remove_ua_slug(slug)
from public.products
where slug ~* '(^|-)ua(-|$)'
union all
select 'category', id, slug, pg_temp.remove_ua_slug(slug)
from public.categories
where slug ~* '(^|-)ua(-|$)'
union all
select 'collection', id, slug, pg_temp.remove_ua_slug(slug)
from public.collections
where slug ~* '(^|-)ua(-|$)';

create temporary table ua_existing_slugs as
select 'product'::text as entity, id as entity_id, slug from public.products
union all
select 'category', id, slug from public.categories
union all
select 'collection', id, slug from public.collections;

with ranked_candidates as (
  select rewrites.*,
         count(*) over (partition by entity, candidate_slug) as candidate_count
  from ua_slug_rewrites as rewrites
)
update ua_slug_rewrites as rewrites
set new_slug = case
  when ranked.candidate_slug = '' then 'item-' || ranked.entity_id::text
  when ranked.candidate_count > 1 or exists (
    select 1
    from ua_existing_slugs as existing
    where existing.entity = ranked.entity
      and existing.slug = ranked.candidate_slug
      and not exists (
        select 1
        from ua_slug_rewrites as other_rewrite
        where other_rewrite.entity = existing.entity
          and other_rewrite.entity_id = existing.entity_id
      )
  ) then ranked.candidate_slug || '-' || ranked.entity_id::text
  else ranked.candidate_slug
end
from ranked_candidates as ranked
where rewrites.entity = ranked.entity and rewrites.entity_id = ranked.entity_id;

insert into public.legacy_url_redirects (source_hash, target_path)
select md5('/' || case entity
         when 'product' then 'product'
         when 'category' then 'category'
         else 'collections'
       end || '/' || old_slug),
       '/' || case entity
         when 'product' then 'product'
         when 'category' then 'category'
         else 'collections'
       end || '/' || new_slug
from ua_slug_rewrites
on conflict (source_hash) do update
set target_path = excluded.target_path;

update public.products as products
set slug = rewrites.new_slug
from ua_slug_rewrites as rewrites
where rewrites.entity = 'product' and rewrites.entity_id = products.id;
update public.categories as categories
set slug = rewrites.new_slug
from ua_slug_rewrites as rewrites
where rewrites.entity = 'category' and rewrites.entity_id = categories.id;
update public.collections as collections
set slug = rewrites.new_slug
from ua_slug_rewrites as rewrites
where rewrites.entity = 'collection' and rewrites.entity_id = collections.id;

update public.homepage_hero
set cta_primary_link = redirect.target_path
from public.legacy_url_redirects as redirect
where md5(homepage_hero.cta_primary_link) = redirect.source_hash;

update public.homepage_hero
set cta_secondary_link = redirect.target_path
from public.legacy_url_redirects as redirect
where md5(homepage_hero.cta_secondary_link) = redirect.source_hash;

update public.homepage_banners
set button_link = redirect.target_path
from public.legacy_url_redirects as redirect
where md5(homepage_banners.button_link) = redirect.source_hash;

update public.footer_links
set url = redirect.target_path
from public.legacy_url_redirects as redirect
where md5(footer_links.url) = redirect.source_hash;
