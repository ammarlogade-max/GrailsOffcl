-- ============================================================================
-- Grail's Official — 0023_realtime_publication_expansion.sql
--
-- Phase 11.5: expands the realtime publication (started in 0021) to the
-- additional tables where a live update genuinely helps — see the phase
-- report for the full reasoning per module. Same idempotent pattern as
-- 0021 (checks pg_publication_tables first, safe to re-run).
--
-- Deliberately NOT added here (see report for full reasoning):
--   - footer_link_groups / footer_links — footer content changes are rare,
--     non-urgent admin corrections; a normal page load already shows the
--     current footer, and almost nobody is staring at the footer waiting
--     for it to change mid-visit.
--   - carts — there is no server-side cart table in this schema at all
--     (cart is zustand + localStorage only), so there is nothing to
--     subscribe to; building server-side cart storage would be a new
--     feature, not a realtime wiring task.
--   - audit_logs, error_logs, email_templates, faqs, permissions,
--     role_permissions, shipping_zones, shipping_rates, staff_members,
--     order_status_transitions — all genuinely static/rarely-touched
--     reference or config data with no "someone else needs to see this
--     the moment it happens" case.
-- ============================================================================

do $$
declare
  t text;
begin
  foreach t in array array[
    'reviews', 'profiles', 'support_tickets', 'support_messages', 'return_requests',
    'coupons', 'offers', 'wishlist_items',
    'store_settings', 'homepage_hero', 'announcement_bar', 'homepage_banners', 'homepage_sections'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
