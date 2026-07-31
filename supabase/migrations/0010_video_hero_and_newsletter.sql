-- ============================================================================
-- Grail's Official - 0010_video_hero_and_newsletter.sql
-- Adds video hero fields and newsletter subscribers.
-- ============================================================================

alter table public.homepage_hero
  add column if not exists bg_type text not null default 'image' check (bg_type in ('image','video','color')),
  add column if not exists video_url text default '',
  add column if not exists poster_image text default '';

alter table public.homepage_sections drop constraint if exists homepage_sections_section_type_check;
alter table public.homepage_sections add constraint homepage_sections_section_type_check
  check (section_type in (
    'new_arrivals','best_sellers','trending','featured','collection',
    'categories_grid','brand_story','reviews','video','custom_banner'
  ));

create table public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  subscribed_at timestamptz not null default now(),
  active boolean not null default true
);
alter table public.newsletter_subscribers enable row level security;
create policy "anyone_can_subscribe" on public.newsletter_subscribers for insert with check (true);
create policy "staff_read_subscribers" on public.newsletter_subscribers for select using (public.is_staff());
create policy "staff_manage_subscribers" on public.newsletter_subscribers for update using (public.is_staff());

alter table public.store_settings add column if not exists newsletter_enabled boolean not null default true;
