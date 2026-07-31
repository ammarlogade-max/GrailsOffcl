-- ============================================================================
-- Grail's Official — 0012_admin_customers_and_dashboard_security.sql
--
-- Phase 2 foundation cleanup: the admin Customers page and the Dashboard's
-- "Customers" stat were reading from a static mock file (src/data/customers.ts)
-- instead of any real data. This migration adds the one missing backend piece
-- needed to replace that mock: a staff-only, security-definer function that
-- returns real customers (profiles + their real auth email + real aggregated
-- order stats), following the exact same pattern already used by
-- admin_dashboard_stats() below.
--
-- It also closes a gap found while wiring this up: admin_dashboard_stats()
-- (added in 0003_functions_triggers.sql) had no permission check at all, so
-- any authenticated user could call it directly via supabase.rpc(...) and
-- read store-wide revenue/order/customer counts. It's re-created here with
-- the same is_staff() guard used everywhere else in the app.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- admin_list_customers: real customer directory for the admin Customers page.
-- Joins profiles (name/phone/joined date) with auth.users (email, not
-- otherwise readable by the client) and aggregates each customer's real
-- order count/spend from public.orders. Staff-only.
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_customers()
returns table (
  id uuid,
  full_name text,
  email text,
  phone text,
  avatar_initials text,
  joined_at timestamptz,
  total_orders bigint,
  total_spent numeric
) language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then
    raise exception 'Access denied';
  end if;

  return query
  select
    p.id,
    p.full_name,
    u.email::text,
    p.phone,
    p.avatar_initials,
    p.created_at as joined_at,
    coalesce(o.total_orders, 0) as total_orders,
    coalesce(o.total_spent, 0) as total_spent
  from public.profiles p
  join auth.users u on u.id = p.id
  left join (
    select customer_id, count(*) as total_orders, sum(total) as total_spent
    from public.orders
    where customer_id is not null and status <> 'cancelled'
    group by customer_id
  ) o on o.customer_id = p.id
  order by p.created_at desc;
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_dashboard_stats: re-created with a staff-only guard (see note above).
-- Same shape/behavior as before for callers who already have access; callers
-- without it now get a clean error instead of the data.
-- ---------------------------------------------------------------------------
create or replace function public.admin_dashboard_stats()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then
    raise exception 'Access denied';
  end if;

  return jsonb_build_object(
    'total_revenue', coalesce((select sum(total) from public.orders where payment_status = 'paid'), 0),
    'total_orders', (select count(*) from public.orders),
    'pending_orders', (select count(*) from public.orders where status in ('pending','confirmed','processing')),
    'total_customers', (select count(*) from public.profiles),
    'low_stock_count', (select count(*) from public.products where stock <= low_stock_threshold and status = 'published')
  );
end;
$$;
