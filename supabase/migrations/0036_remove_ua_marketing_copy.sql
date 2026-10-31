-- Remove legacy "UA" wording from customer-facing CMS content without changing
-- product, order, or payment records.
create or replace function pg_temp.remove_ua_terms(value text)
returns text
language sql
immutable
as $$
  select trim(both ', ' from regexp_replace(
    regexp_replace(
      regexp_replace(value, '\mUA\M', '', 'gi'),
      '[[:space:]]+', ' ', 'g'
    ),
    '[[:space:]]*,[[:space:]]*', ', ', 'g'
  ))
$$;

update public.store_settings
set brand_tagline = pg_temp.remove_ua_terms(brand_tagline),
    seo_default_title = pg_temp.remove_ua_terms(seo_default_title),
    seo_default_description = pg_temp.remove_ua_terms(seo_default_description),
    seo_default_keywords = pg_temp.remove_ua_terms(seo_default_keywords),
    footer_about_text = pg_temp.remove_ua_terms(footer_about_text)
where concat_ws(' ', brand_tagline, seo_default_title, seo_default_description, seo_default_keywords, footer_about_text) ~* '\mUA\M';

update public.homepage_hero
set heading = pg_temp.remove_ua_terms(heading),
    subheading = pg_temp.remove_ua_terms(subheading)
where concat_ws(' ', heading, subheading) ~* '\mUA\M';

update public.categories
set name = pg_temp.remove_ua_terms(name),
    description = pg_temp.remove_ua_terms(description),
    seo_title = pg_temp.remove_ua_terms(seo_title),
    seo_description = pg_temp.remove_ua_terms(seo_description)
where concat_ws(' ', name, description, seo_title, seo_description) ~* '\mUA\M';

update public.faqs
set question = pg_temp.remove_ua_terms(question),
    answer = pg_temp.remove_ua_terms(answer)
where concat_ws(' ', question, answer) ~* '\mUA\M';
