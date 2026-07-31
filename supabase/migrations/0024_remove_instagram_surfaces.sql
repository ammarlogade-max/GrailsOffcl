-- Remove Instagram surfaces from the storefront/admin CMS.
delete from public.homepage_sections
where section_type = 'instagram';

alter table public.store_settings
  drop column if exists instagram_url;

alter table public.homepage_sections drop constraint if exists homepage_sections_section_type_check;
alter table public.homepage_sections add constraint homepage_sections_section_type_check
  check (section_type in (
    'new_arrivals',
    'best_sellers',
    'trending',
    'featured',
    'collection',
    'categories_grid',
    'brand_story',
    'reviews',
    'video',
    'custom_banner'
  ));
