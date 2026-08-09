-- ============================================================================
-- Grail's Official — 0013_cancel_order.sql
--
-- Adds real order cancellation with inventory restock. Confirmed in the
-- audit: place_order() correctly decrements stock on purchase, but nothing
-- anywhere ever put it back — there was no cancellation flow at all, for
-- either the customer or an admin. This closes that gap the same way
-- place_order() itself works: one atomic, row-locked, security-definer
-- function, callable via supabase.rpc('cancel_order', {...}).
--
-- Rules:
--   - A customer can cancel their own order only while it's still
--     pre-shipment and before it reaches the packed stage (pending/confirmed/processing).
--   - Staff with orders.update_status can cancel from any non-terminal
--     status (operational override — e.g. an order that's already been
--     handed to a courier but needs to be pulled back).
--   - Already-cancelled/delivered/returned/refunded orders can't be
--     cancelled again — this function is intentionally the only path that
--     ever fires this restock logic, so it also has to be the only path
--     that can't double-fire it on an order already in a terminal state.
--   - Every line item's stock is restored and total_sold is rolled back
--     (floored at 0, in case of any historical drift), mirroring exactly
--     what place_order() subtracted.
-- ============================================================================

create or replace function public.cancel_order(p_order_id uuid, p_reason text default null)
returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  v_order public.orders%rowtype;
  v_item public.order_items%rowtype;
  v_is_owner boolean;
  v_is_staff boolean;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Order not found';
  end if;

  v_is_staff := public.has_permission('orders.update_status');
  v_is_owner := v_order.customer_id is not null and v_order.customer_id = auth.uid();

  if not v_is_staff and not v_is_owner then
    raise exception 'Access denied';
  end if;

  if v_order.status in ('cancelled', 'delivered', 'return_requested', 'returned', 'refunded') then
    raise exception 'This order is % and can no longer be cancelled', v_order.status;
  end if;

  if v_is_owner and not v_is_staff and v_order.status not in ('pending', 'confirmed', 'processing') then
    raise exception 'This order has already progressed beyond the cancellable window — contact support to request assistance';
  end if;

  -- Restock every line item and roll back total_sold, mirroring place_order()'s decrement.
  for v_item in select * from public.order_items where order_id = p_order_id loop
    if v_item.product_id is not null then
      update public.products
        set stock = stock + v_item.quantity,
            total_sold = greatest(0, total_sold - v_item.quantity)
        where id = v_item.product_id;
    end if;
  end loop;

  update public.orders
    set status = 'cancelled',
        admin_note = case when v_is_staff and p_reason is not null
                          then trim(both E'\n' from coalesce(admin_note, '') || E'\nCancelled by staff: ' || p_reason)
                          else admin_note end,
        customer_note = case when v_is_owner and not v_is_staff and p_reason is not null
                          then trim(both E'\n' from coalesce(customer_note, '') || E'\nCancellation reason: ' || p_reason)
                          else customer_note end
    where id = p_order_id
    returning * into v_order;

  insert into public.order_status_history (order_id, status) values (p_order_id, 'cancelled');

  return v_order;
end;
$$;
