-- ============================================================================
-- Grail's Official — 0016_coupon_per_user_limit.sql
--
-- Confirmed in the audit: coupons.uses_per_user (default 1) and the
-- coupon_redemptions table (which already records coupon_id/order_id/
-- user_id on every successful redemption — see place_order()) both exist,
-- but validate_coupon() never actually checked a customer's own redemption
-- history against that limit — only the store-wide max_uses counter was
-- enforced. A "one per customer" coupon could be reused indefinitely by the
-- same signed-in account, real revenue leak.
--
-- validate_coupon() now takes an optional p_customer_id and, when provided,
-- checks how many times *that customer* has already redeemed the coupon
-- against uses_per_user. Guest checkouts (no customer id) skip this check —
-- coupon_redemptions.user_id is only ever populated for signed-in accounts,
-- so there's no reliable identity to enforce a per-user limit against for a
-- guest; see the accompanying report for why this is a deliberate,
-- flagged limitation rather than a guest-blocking workaround.
-- ============================================================================

create or replace function public.validate_coupon(p_code text, p_cart_items jsonb, p_customer_id uuid default null)
returns table (
  valid boolean,
  message text,
  discount_amount numeric,
  coupon_type text
) language plpgsql security definer set search_path = public as $$
declare
  c public.coupons%rowtype;
  computed_discount numeric := 0;
  v_subtotal numeric := 0;
  v_scoped_subtotal numeric := 0;
  v_item jsonb;
  v_category_id uuid;
  v_customer_uses int;
begin
  select * into c from public.coupons where upper(code) = upper(p_code) and active = true;

  if c.id is null then
    return query select false, 'Invalid or expired coupon code', 0::numeric, ''::text;
    return;
  end if;

  if now() < c.starts_at or now() > c.ends_at then
    return query select false, 'This coupon is not currently active', 0::numeric, ''::text;
    return;
  end if;

  -- Sum the full cart (min_order_amount always applies to the whole order)
  -- and separately the portion of the cart this coupon actually scopes to.
  for v_item in select * from jsonb_array_elements(p_cart_items) loop
    v_subtotal := v_subtotal + (v_item->>'subtotal')::numeric;

    if c.applies_to = 'all' then
      v_scoped_subtotal := v_scoped_subtotal + (v_item->>'subtotal')::numeric;
    elsif c.applies_to = 'product' then
      if (v_item->>'product_id')::uuid = any(c.product_ids) then
        v_scoped_subtotal := v_scoped_subtotal + (v_item->>'subtotal')::numeric;
      end if;
    elsif c.applies_to = 'category' then
      select category_id into v_category_id from public.products where id = (v_item->>'product_id')::uuid;
      if v_category_id = any(c.category_ids) then
        v_scoped_subtotal := v_scoped_subtotal + (v_item->>'subtotal')::numeric;
      end if;
    end if;
  end loop;

  if p_cart_items is null or jsonb_array_length(p_cart_items) = 0 then
    v_subtotal := 0;
  end if;

  if v_subtotal < c.min_order_amount then
    return query select false, format('Minimum order of ₹%s required', c.min_order_amount), 0::numeric, ''::text;
    return;
  end if;

  if c.applies_to != 'all' and v_scoped_subtotal = 0 then
    return query select false, 'This coupon doesn''t apply to the items in your cart', 0::numeric, ''::text;
    return;
  end if;

  if c.max_uses is not null and c.current_uses >= c.max_uses then
    return query select false, 'This coupon has reached its usage limit', 0::numeric, ''::text;
    return;
  end if;

  -- Per-customer usage limit — the actual fix this migration adds.
  if p_customer_id is not null then
    select count(*) into v_customer_uses
      from public.coupon_redemptions
      where coupon_id = c.id and user_id = p_customer_id;
    if v_customer_uses >= c.uses_per_user then
      return query select false, 'You''ve already used this coupon the maximum number of times', 0::numeric, ''::text;
      return;
    end if;
  end if;

  if c.type = 'percentage' then
    computed_discount := v_scoped_subtotal * (c.value / 100);
    if c.max_discount is not null then
      computed_discount := least(computed_discount, c.max_discount);
    end if;
  elsif c.type = 'fixed' then
    computed_discount := least(c.value, v_scoped_subtotal); -- never discount more than the scoped portion
  else
    computed_discount := 0; -- free_shipping handled separately by the client/place_order
  end if;

  return query select true, 'Coupon applied', computed_discount, c.type;
end;
$$;

-- place_order now passes the customer id through to validate_coupon so the
-- per-user limit above is actually enforced at checkout, not just when a
-- customer previews applying the coupon in their cart. Everything else here
-- is unchanged from 0015 — only the coupon-validation call (step 2) differs.
create or replace function public.place_order(
  p_customer_id uuid,
  p_guest_email text,
  p_guest_phone text,
  p_shipping jsonb,
  p_items jsonb,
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

  -- 2. Coupon — now passes p_customer_id so the per-user limit is enforced
  if p_coupon_code is not null then
    select * into v_coupon from public.validate_coupon(p_coupon_code, v_cart_items, p_customer_id);
    if not v_coupon.valid then
      raise exception '%', v_coupon.message;
    end if;
    v_discount := v_coupon.discount_amount;
  end if;

  -- 3. Shipping & COD charge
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
