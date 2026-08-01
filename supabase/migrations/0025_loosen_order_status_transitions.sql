-- ============================================================================
-- Grail's Official — 0025_loosen_order_status_transitions.sql
--
-- Remove the strict order status graph so admins can change any order to any
-- state at any time. The only rule that remains is that new orders are still
-- created in pending state.
-- ============================================================================

-- The existing order status state machine was enforced by this trigger.
-- Rather than keep a restrictive graph, drop the trigger and the transition
-- table used only for admin UI guidance.

-- NOTE: this migration does not affect the `status` column values themselves.
-- Any status may still be written; this simply removes the graph constraint.

drop trigger if exists trg_orders_status_transition on public.orders;

drop function if exists public.enforce_order_status_transition();

-- The transition table is no longer required for enforcement.
-- Keep it as historical data if needed, but drop it to avoid accidental use.

drop policy if exists "staff_read_order_status_transitions" on public.order_status_transitions;

drop table if exists public.order_status_transitions;
