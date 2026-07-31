-- ============================================================================
-- Grail's Official — 0019_qr_payment_flow.sql
--
-- QR/UPI manual payment verification flow, per the approved design
-- (GrailsOfficial-QR-Payment-Flow-Design.md). Razorpay's own code
-- (create-razorpay-order, verify-razorpay-payment, src/lib/razorpay.ts) is
-- untouched — this only adds a second, currently-active payment path
-- alongside it, toggled by store_settings.active_payment_gateway.
--
-- Standing rule applied: grepped every migration for the newest definition
-- of every function touched here before writing anything. place_order's
-- confirmed newest baseline is 0017_guest_checkout_enforcement.sql; the
-- rebuilt version below was diffed against it to confirm the only changes
-- are QR-related (see the design doc / phase report for the actual diff).
-- validate_coupon (0016), cancel_order (0013), and the state-machine
-- trigger (0014) are all read but not modified by this migration.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Schema additions
-- ---------------------------------------------------------------------------

alter table public.orders
  add column if not exists payment_due_at timestamptz;

alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check
  check (payment_method in ('cod','upi','online','whatsapp','qr'));

alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check
  check (payment_status in ('pending','paid','failed','refunded','awaiting_verification'));

alter table public.store_settings
  add column if not exists active_payment_gateway text not null default 'qr',
  add column if not exists qr_payment_expiry_hours int not null default 24,
  add column if not exists qr_max_payment_attempts int not null default 5;

alter table public.store_settings drop constraint if exists store_settings_gateway_check;
alter table public.store_settings add constraint store_settings_gateway_check
  check (active_payment_gateway in ('razorpay','qr'));

-- Full submission history, not just "current state" — a customer can be
-- rejected and re-submit; each attempt is its own row. order_total/
-- upi_id_used/currency/gateway are a snapshot at submission time (an
-- immutable payment record even if store settings change later).
create table public.payment_proofs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  storage_path text not null,
  amount_claimed numeric,
  order_total numeric not null,
  upi_id_used text,
  currency text not null default 'INR',
  gateway text not null default 'qr',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index payment_proofs_order_id_idx on public.payment_proofs(order_id);

-- Required Change #2: at most one *pending* proof per order at a time — a
-- real database constraint, not just an application-side check that a
-- different future code path could bypass.
create unique index payment_proofs_one_pending_per_order
  on public.payment_proofs(order_id) where status = 'pending';

alter table public.payment_proofs enable row level security;

-- No customer-facing insert/select policy: uploads go through the
-- submit-payment-proof edge function (service role), which is how guest
-- checkouts get to use QR too without a Supabase Auth session to gate RLS
-- against. Staff can read (and generate signed URLs for) every proof.
create policy "staff_read_payment_proofs" on public.payment_proofs for select
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 2. Private storage bucket for screenshots — the only private bucket in
-- the project; these can contain UPI transaction IDs and shouldn't be
-- served publicly like product images/banners are.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('payment-proofs', 'payment-proofs', false)
on conflict (id) do nothing;

create policy "staff_read_payment_proof_files" on storage.objects for select
  using (bucket_id = 'payment-proofs' and public.has_permission('orders.verify_payment'));

-- ---------------------------------------------------------------------------
-- 3. New permission
-- ---------------------------------------------------------------------------
insert into public.permissions (key, display_name, group_name) values
  ('orders.verify_payment', 'Verify Payment Proofs', 'Orders')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 4. get_order_confirmation — fixes a real pre-existing bug found while
-- building this: OrderSuccess.tsx did a raw table select gated by RLS
-- (customer_id = auth.uid() or is_staff()), which returns nothing for a
-- guest's own order (auth.uid() is null, customer_id is null, and null =
-- null is not true in SQL). A blanket "customer_id is null" RLS policy
-- would fix that but would also let anyone enumerate every guest order in
-- the store. This function takes the specific order id as a parameter —
-- Postgres UUIDs aren't practically guessable (unlike order_number, which
-- is a sequential counter — that's exactly why track_order() already
-- requires a phone number alongside it) — so returning one order by its
-- exact id is a normal, safe pattern, the same trust model the
-- /order-success/:id link itself already relies on.
-- ---------------------------------------------------------------------------
create or replace function public.get_order_confirmation(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_order public.orders%rowtype;
  v_latest_proof public.payment_proofs%rowtype;
  v_attempt_count int;
begin
  select * into v_order from public.orders where id = p_order_id;
  if v_order.id is null then
    return null;
  end if;

  select * into v_latest_proof from public.payment_proofs
    where order_id = p_order_id order by created_at desc limit 1;
  select count(*) into v_attempt_count from public.payment_proofs where order_id = p_order_id;

  return jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'status', v_order.status,
    'payment_method', v_order.payment_method,
    'payment_status', v_order.payment_status,
    'payment_due_at', v_order.payment_due_at,
    'total', v_order.total,
    'shipping_name', v_order.shipping_name,
    'shipping_line1', v_order.shipping_line1,
    'shipping_city', v_order.shipping_city,
    'shipping_state', v_order.shipping_state,
    'shipping_pincode', v_order.shipping_pincode,
    'created_at', v_order.created_at,
    'attempt_count', v_attempt_count,
    'latest_proof', case when v_latest_proof.id is null then null else jsonb_build_object(
      'id', v_latest_proof.id,
      'status', v_latest_proof.status,
      'admin_note', v_latest_proof.admin_note,
      'created_at', v_latest_proof.created_at
    ) end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. review_payment_proof — staff approve/reject action.
-- ---------------------------------------------------------------------------
create or replace function public.review_payment_proof(
  p_proof_id uuid, p_approve boolean, p_admin_note text default null
)
returns public.payment_proofs
language plpgsql security definer set search_path = public as $$
declare
  v_proof public.payment_proofs%rowtype;
begin
  if not public.has_permission('orders.verify_payment') then
    raise exception 'Access denied';
  end if;

  select * into v_proof from public.payment_proofs where id = p_proof_id for update;
  if v_proof.id is null then
    raise exception 'Payment proof not found';
  end if;
  if v_proof.status != 'pending' then
    raise exception 'This proof has already been reviewed';
  end if;

  if p_approve then
    update public.payment_proofs
      set status = 'approved', admin_note = p_admin_note, reviewed_by = auth.uid(), reviewed_at = now()
      where id = p_proof_id returning * into v_proof;

    update public.orders set payment_status = 'paid' where id = v_proof.order_id;
    update public.orders set status = 'confirmed' where id = v_proof.order_id and status = 'pending';
    insert into public.order_status_history (order_id, status) values (v_proof.order_id, 'confirmed');
  else
    update public.payment_proofs
      set status = 'rejected', admin_note = p_admin_note, reviewed_by = auth.uid(), reviewed_at = now()
      where id = p_proof_id returning * into v_proof;

    -- Back to 'pending' so the customer can submit a new attempt (subject
    -- to the max-attempts cap enforced by the edge function). Order status
    -- itself doesn't move — it was never confirmed in the first place.
    update public.orders set payment_status = 'pending' where id = v_proof.order_id;
  end if;

  return v_proof;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. expire_unpaid_orders — Required Change #1. Restocks and cancels any QR
-- order whose payment window has passed with no verified payment. Does NOT
-- call cancel_order() — that RPC checks has_permission(...)/customer_id =
-- auth.uid(), neither of which means anything in a scheduled/background
-- context with no signed-in caller. This does the same restock-and-cancel
-- logic directly, since a trusted system process doesn't need (and
-- shouldn't borrow) a user-facing RPC's identity check.
--
-- "Notify customer" is in-app only: the cancelled status + admin_note is
-- visible via get_order_confirmation() and the existing order pages. There
-- is no email/SMS sending infrastructure anywhere in this codebase to
-- notify anyone any other way (EmailTemplatesAdmin.tsx composes templates
-- but nothing actually sends them) — flagging that honestly rather than
-- claiming a notification "sends" when nothing does.
-- ---------------------------------------------------------------------------
create or replace function public.expire_unpaid_orders()
returns int language plpgsql security definer set search_path = public as $$
declare
  v_order record;
  v_item record;
  v_count int := 0;
begin
  for v_order in
    select id from public.orders
    where payment_method = 'qr'
      and status = 'pending'
      and payment_status in ('pending', 'awaiting_verification')
      and payment_due_at is not null
      and payment_due_at < now()
  loop
    for v_item in select * from public.order_items where order_id = v_order.id loop
      if v_item.product_id is not null then
        update public.products
          set stock = stock + v_item.quantity,
              total_sold = greatest(0, total_sold - v_item.quantity)
          where id = v_item.product_id;
      end if;
    end loop;

    update public.orders
      set status = 'cancelled',
          admin_note = trim(both E'\n' from coalesce(admin_note, '') || E'\nAuto-cancelled: payment not completed within the allowed window')
      where id = v_order.id;

    insert into public.order_status_history (order_id, status) values (v_order.id, 'cancelled');
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. place_order — rebuilt from the confirmed 0017 baseline. The only
-- changes: QR orders are created at status='pending'/payment_status=
-- 'pending' (not auto-confirmed/auto-paid like every other method) and get
-- a payment_due_at deadline. Everything else — shipping, coupons, stock
-- locking, coupon redemption, admin notification — is unchanged.
-- ---------------------------------------------------------------------------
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
  v_guest_checkout_enabled boolean;
  v_qr_expiry_hours int;
  v_payment_status text;
  v_order_status text;
  v_payment_due_at timestamptz;
begin
  select free_shipping_threshold, standard_shipping_charge, express_shipping_charge, cod_charge, guest_checkout_enabled, qr_payment_expiry_hours
    into v_free_shipping_threshold, v_standard_shipping, v_express_shipping, v_cod_fee, v_guest_checkout_enabled, v_qr_expiry_hours
    from public.store_settings limit 1;

  -- The actual fix: guest checkout is now really enforced, not just a
  -- setting that looks like it does something. coalesce(...,true) means a
  -- store that somehow has no settings row at all still defaults to
  -- allowing guest checkout, rather than breaking checkout entirely.
  if p_customer_id is null and not coalesce(v_guest_checkout_enabled, true) then
    raise exception 'Guest checkout is currently disabled. Please sign in to continue.';
  end if;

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

  -- 2. Coupon — passes p_customer_id so the per-user limit is enforced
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

  -- 4. Create order. QR orders sit at status='pending'/payment_status='pending'
  -- until an admin verifies the uploaded screenshot (see review_payment_proof) —
  -- unlike COD (verified on delivery) and online/Razorpay (already verified
  -- before this function is even called), a QR order hasn't actually been
  -- paid for yet at the moment it's placed.
  v_payment_status := case when p_payment_method = 'cod' then 'pending' when p_payment_method = 'qr' then 'pending' else 'paid' end;
  v_order_status := case when p_payment_method = 'qr' then 'pending' else 'confirmed' end;
  v_payment_due_at := case when p_payment_method = 'qr' then now() + (coalesce(v_qr_expiry_hours, 24) || ' hours')::interval else null end;

  insert into public.orders (
    order_number, customer_id, guest_email, guest_phone,
    shipping_name, shipping_phone, shipping_line1, shipping_line2, shipping_city, shipping_state, shipping_pincode,
    subtotal, discount_amount, shipping_charge, cod_charge, total,
    payment_method, payment_status, razorpay_order_id, coupon_code, status, payment_due_at
  ) values (
    public.generate_order_number(), p_customer_id, p_guest_email, p_guest_phone,
    p_shipping->>'name', p_shipping->>'phone', p_shipping->>'line1', p_shipping->>'line2',
    p_shipping->>'city', p_shipping->>'state', p_shipping->>'pincode',
    v_subtotal, v_discount, v_shipping_charge, v_cod_charge,
    v_subtotal - v_discount + v_shipping_charge + v_cod_charge,
    p_payment_method, v_payment_status,
    p_razorpay_order_id, p_coupon_code, v_order_status, v_payment_due_at
  ) returning * into v_order;

  insert into public.order_status_history (order_id, status) values (v_order.id, 'pending');
  if v_order_status = 'confirmed' then
    insert into public.order_status_history (order_id, status) values (v_order.id, 'confirmed');
  end if;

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
