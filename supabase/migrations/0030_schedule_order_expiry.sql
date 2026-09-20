-- ============================================================================
-- Grail's Official — 0020_schedule_order_expiry.sql
--
-- Wires up automatic hourly execution of expire_unpaid_orders() (added in
-- 0019) via pg_cron, which is available as an extension on hosted Supabase
-- projects. Deliberately kept in its own migration file: if pg_cron isn't
-- enabled on your plan/project, only this one file fails to apply — the
-- rest of the QR payment feature (which doesn't depend on it) still works.
-- You can enable the extension in the Supabase dashboard (Database →
-- Extensions → pg_cron) and re-run just this file if it fails the first
-- time.
--
-- Even without this file applied at all, nothing breaks: expire_unpaid_
-- orders() can still be called manually (e.g. from an admin action or a
-- one-off script) — this migration only adds the automatic schedule.
-- ============================================================================

create extension if not exists pg_cron with schema extensions;

select cron.schedule(
  'expire-unpaid-qr-orders',
  '0 * * * *',  -- hourly, on the hour
  $$select public.expire_unpaid_orders();$$
);
