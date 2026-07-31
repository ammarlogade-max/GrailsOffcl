-- ============================================================================
-- Grail's Official — 0015_zone_based_shipping.sql  (corrected)
--
-- Confirmed in the audit: the Shipping Zones admin module (per-state rates,
-- free-above thresholds, delivery ETAs) was fully built and saved to
-- Supabase, but place_order() never looked at it — it only ever used the
-- flat global store_settings values, so nothing an admin configured in
-- Shipping Zones had any effect on what a customer was actually charged.
--
-- CORRECTION: this file originally re-created place_order() based on the
-- *original* 0003 definition, which still called the two-argument
-- validate_coupon(text, numeric). But 0008_coupon_scoping.sql had already
-- replaced that with validate_coupon(text, jsonb) — and explicitly DROPPED
-- the old two-argument overload. Basing this migration on the wrong
-- baseline would have made every coupon-code checkout fail outright
-- ("function validate_coupon(text, numeric) does not exist"), and would
-- have silently reverted the category/product coupon-scoping feature 0008
-- added. Fixed by rebuilding this from the actual 0008 baseline, with only
-- the intended zone/express shipping changes layered on top.
-- ============================================================================

create or replace function public.place_order(
  p_customer_id uuid,
  p_guest_email text,
  p_guest_phone text,
  p_shipping jsonb,        -- { name, phone, line1, line2, city, state, pincode }
  p_items jsonb,           -- [{ product_id, product_name, brand, sku, size, color, unit_price, original_price, quantity, photo_url }]
  p_payment_method text,
  p_coupon_code text default null,
  p_razorpay_order_id text default null,
  p_express boolean default false
)
returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  v_item jsonb;
  v_product public.products%rowtype;
  v_subtotal numeric := 0;
  v_discount numeric := 0;
  v_coupon record;
  v_shipping_charge numeric := 0;
  v_cod_charge numeric := 0;
  v_free_shipping_threshold numeric;
  v_standard_shipping numeric;
  v_express_shipping numeric;
  v_cod_fee numeric;
  v_zone_base_rate numeric;
  v_zone_free_above numeric;
  v_order public.orders%rowtype;
  v_cart_items jsonb := '[]'::jsonb;
begin
  select free_shipping_threshold, standard_shipping_charge, express_shipping_charge, cod_charge
    into v_free_shipping_threshold, v_standard_shipping, v_express_shipping, v_cod_fee
    from public.store_settings limit 1;

  -- Real, zone-based shipping rate for the customer's actual delivery state.
  -- Prefers a zone that explicitly lists the state; falls back to a
  -- catch-all zone (empty states array, meaning "all remaining states" per
  -- the admin UI's own label) if one exists; falls back further to the flat
  -- global settings above if no shipping zone is configured at all, so
  -- checkout never breaks on a store that hasn't set up zones yet.
  select r.base_rate, r.free_above
    into v_zone_base_rate, v_zone_free_above
    from public.shipping_zones z
    join public.shipping_rates r on r.zone_id = z.id
    where z.active and (p_shipping->>'state' = any(z.states) or z.states = '{}')
    order by (z.states = '{}') asc
    limit 1;

  -- 1. Validate stock & compute subtotal, locking rows to prevent oversell
  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_product from public.products
      where id = (v_item->>'product_id')::uuid
      for update;

    if v_product.id is null then
      raise exception 'Product % no longer exists', (v_item->>'product_id');
    end if;
    if v_product.stock < (v_item->>'quantity')::int then
      raise exception 'Insufficient stock for %', v_product.name;
    end if;

    v_subtotal := v_subtotal + (v_item->>'unit_price')::numeric * (v_item->>'quantity')::int;
    v_cart_items := v_cart_items || jsonb_build_object(
      'product_id', v_item->>'product_id',
      'subtotal', (v_item->>'unit_price')::numeric * (v_item->>'quantity')::int
    );
  end loop;

  -- 2. Coupon (scope-aware — passes cart contents, not just a total)
  if p_coupon_code is not null then
    select * into v_coupon from public.validate_coupon(p_coupon_code, v_cart_items);
    if not v_coupon.valid then
      raise exception '%', v_coupon.message;
    end if;
    v_discount := v_coupon.discount_amount;
  end if;

  -- 3. Shipping & COD charge. Express is a flat add-on on top of whatever
  -- standard/free shipping came out to — a free-shipping threshold doesn't
  -- make expedited delivery free too, matching how most carriers price it.
  v_shipping_charge := case
    when v_subtotal >= coalesce(v_zone_free_above, v_free_shipping_threshold) then 0
    else coalesce(v_zone_base_rate, v_standard_shipping)
  end;
  if p_express then
    v_shipping_charge := v_shipping_charge + v_express_shipping;
  end if;
  v_cod_charge := case when p_payment_method = 'cod' then v_cod_fee else 0 end;

  -- 4. Create order
  insert into public.orders (
    order_number, customer_id, guest_email, guest_phone,
    shipping_name, shipping_phone, shipping_line1, shipping_line2, shipping_city, shipping_state, shipping_pincode,
    subtotal, discount_amount, shipping_charge, cod_charge, total,
    payment_method, payment_status, razorpay_order_id, coupon_code, status
  ) values (
    public.generate_order_number(), p_customer_id, p_guest_email, p_guest_phone,
    p_shipping->>'name', p_shipping->>'phone', p_shipping->>'line1', p_shipping->>'line2',
    p_shipping->>'city', p_shipping->>'state', p_shipping->>'pincode',
    v_subtotal, v_discount, v_shipping_charge, v_cod_charge,
    v_subtotal - v_discount + v_shipping_charge + v_cod_charge,
    p_payment_method,
    case when p_payment_method = 'cod' then 'pending' else 'paid' end,
    p_razorpay_order_id, p_coupon_code, 'confirmed'
  ) returning * into v_order;

  insert into public.order_status_history (order_id, status) values (v_order.id, 'pending');
  insert into public.order_status_history (order_id, status) values (v_order.id, 'confirmed');

  -- 5. Order items + stock decrement + total_sold increment
  for v_item in select * from jsonb_array_elements(p_items) loop
    insert into public.order_items (
      order_id, product_id, product_name, brand, sku, size, color,
      unit_price, original_price, quantity, photo_url
    ) values (
      v_order.id, (v_item->>'product_id')::uuid, v_item->>'product_name', v_item->>'brand', v_item->>'sku',
      (v_item->>'size')::numeric, v_item->>'color',
      (v_item->>'unit_price')::numeric, (v_item->>'original_price')::numeric,
      (v_item->>'quantity')::int, v_item->>'photo_url'
    );

    update public.products
      set stock = stock - (v_item->>'quantity')::int,
          total_sold = total_sold + (v_item->>'quantity')::int
      where id = (v_item->>'product_id')::uuid;
  end loop;

  -- 6. Coupon redemption
  if p_coupon_code is not null then
    update public.coupons set current_uses = current_uses + 1 where upper(code) = upper(p_coupon_code);
    insert into public.coupon_redemptions (coupon_id, order_id, user_id)
      select id, v_order.id, p_customer_id from public.coupons where upper(code) = upper(p_coupon_code);
  end if;

  -- 7. Notify admins
  insert into public.admin_notifications (type, title, body, link)
  values ('new_order', 'New order received', format('Order %s worth ₹%s', v_order.order_number, v_order.total), '/admin/orders');

  return v_order;
end;
$$;
