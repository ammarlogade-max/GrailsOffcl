-- ============================================================================
-- Grail's Official — 0014_order_state_machine.sql
--
-- A proper order state machine, enforced at the database layer so it can
-- never be bypassed regardless of which code path updates an order — the
-- existing admin status dropdown (a raw, RLS-gated UPDATE), cancel_order()
-- (a security-definer RPC), a future RPC, or a manual fix from the Supabase
-- dashboard all go through the same trigger.
--
-- Design:
--   - order_status_transitions is a plain reference table: one row per
--     allowed (from_status -> to_status) edge. It IS the source of truth —
--     not a comment, not duplicated app logic. The admin frontend reads this
--     same table to decide which statuses to even offer in the dropdown, so
--     there's exactly one place that defines "what's allowed," not two
--     copies that can drift apart.
--   - A BEFORE UPDATE trigger on orders blocks any status change that isn't
--     a row in that table (same-status "changes" are always allowed as a
--     no-op). This is backend enforcement — it cannot be skipped by any
--     application code, which is the actual requirement here, not just a
--     nicer error message in one RPC.
--   - Terminal states (cancelled, delivered*, returned, refunded) never have
--     an edge back into an active fulfilment state (pending/confirmed/
--     processing/packed/shipped/out_for_delivery). *delivered has exactly
--     one forward edge, to return_requested — starting a return is not "back
--     into an active fulfilment state," so it isn't blocked by that rule;
--     see the seed rows below for the full, explicit graph.
--   - cancelled and refunded have zero outgoing edges — fully dead ends.
-- ============================================================================

create table public.order_status_transitions (
  from_status text not null check (from_status in
    ('pending','confirmed','processing','packed','shipped','out_for_delivery','delivered',
     'cancelled','return_requested','returned','refunded')),
  to_status text not null check (to_status in
    ('pending','confirmed','processing','packed','shipped','out_for_delivery','delivered',
     'cancelled','return_requested','returned','refunded')),
  primary key (from_status, to_status)
);

comment on table public.order_status_transitions is
  'The order status state machine. Each row is one allowed transition. This table is the single source of truth for what''s allowed — enforced by trg_orders_status_transition below, and read directly by the admin UI to build its status dropdown. Add/remove rows here to change the state machine; no code change needed on either side.';

insert into public.order_status_transitions (from_status, to_status) values
  -- Normal fulfilment progression (strictly sequential — no step-skipping).
  ('pending', 'confirmed'),
  ('confirmed', 'processing'),
  ('processing', 'packed'),
  ('packed', 'shipped'),
  ('shipped', 'out_for_delivery'),
  ('out_for_delivery', 'delivered'),
  -- Cancellation is reachable from every pre-delivery active state.
  ('pending', 'cancelled'),
  ('confirmed', 'cancelled'),
  ('processing', 'cancelled'),
  ('packed', 'cancelled'),
  ('shipped', 'cancelled'),
  ('out_for_delivery', 'cancelled'),
  -- Post-delivery returns process. Not "back into an active fulfilment
  -- state," so allowed even though delivered/returned are otherwise terminal.
  ('delivered', 'return_requested'),
  ('return_requested', 'returned'),
  ('return_requested', 'delivered'), -- return request rejected/withdrawn
  ('returned', 'refunded');
  -- cancelled and refunded intentionally have no outgoing rows at all.

alter table public.order_status_transitions enable row level security;
create policy "staff_read_order_status_transitions" on public.order_status_transitions for select using (public.is_staff());

create or replace function public.enforce_order_status_transition()
returns trigger language plpgsql as $$
begin
  if new.status = old.status then
    return new;
  end if;

  if not exists (
    select 1 from public.order_status_transitions
    where from_status = old.status and to_status = new.status
  ) then
    raise exception 'Invalid order status transition: % -> %', old.status, new.status;
  end if;

  return new;
end;
$$;

create trigger trg_orders_status_transition
  before update of status on public.orders
  for each row execute function public.enforce_order_status_transition();
