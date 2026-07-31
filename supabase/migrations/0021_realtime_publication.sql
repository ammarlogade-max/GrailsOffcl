-- ============================================================================
-- Grail's Official — 0021_realtime_publication.sql
--
-- Enables Supabase Realtime for a deliberately short list of tables — the
-- ones behind the meaningful events called out explicitly: new orders,
-- payment verification decisions, inventory/catalog changes, and admin
-- CRUD updates. Every other table (reviews, coupons, support tickets, CMS
-- content, settings, etc.) is NOT added here — broadcasting every table's
-- every change is exactly the "unnecessary load" this was scoped to avoid,
-- and none of those have the same "someone else needs to see this the
-- moment it happens" urgency that orders/payments/stock do.
--
-- RLS already does the access-control work here for free: Realtime's
-- postgres_changes evaluates each table's existing SELECT policy per
-- connected client before delivering an event, so a customer's browser
-- subscribing to `orders` (if it ever did) would only ever receive events
-- for their own order, never anyone else's, and a non-staff session
-- couldn't receive `payment_proofs` events at all — no new policies needed,
-- the existing ones from earlier phases already govern this correctly.
-- ============================================================================

do $$
declare
  t text;
begin
  foreach t in array array['products','categories','collections','orders','payment_proofs'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
