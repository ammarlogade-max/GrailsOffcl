-- ============================================================================
-- Grail's Official — 0022_single_customer_lookup.sql
--
-- Phase 11.5 (realtime expansion): a new signup should update the admin
-- Customers list/Dashboard count without a full re-fetch of every customer.
-- admin_list_customers() (0012) has no per-id variant, and a raw `profiles`
-- realtime payload doesn't carry the joined auth.users email or the order
-- aggregates the admin UI needs — so this mirrors admin_list_customers()'s
-- exact join logic, filtered to one id, for a genuinely targeted update
-- instead of re-running the full-list query on every signup.
-- ============================================================================

create or replace function public.get_single_customer(p_id uuid)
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
    where customer_id = p_id and status <> 'cancelled'
    group by customer_id
  ) o on o.customer_id = p.id
  where p.id = p_id;
end;
$$;
