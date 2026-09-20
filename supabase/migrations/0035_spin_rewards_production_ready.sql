-- Production hardening for Spin & Win rewards.
-- Fixes intermittent RNG integer overflow, adds customer reward listing and
-- checkout preview RPCs, and makes reward redemption work from trusted payment
-- verification calls while still enforcing reward ownership.

create or replace function public.spin_and_win(p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_campaign public.spin_campaigns%rowtype;
  v_segment public.spin_segments%rowtype;
  v_spin public.spin_records%rowtype;
  v_reward public.spin_rewards%rowtype;
  v_last_spin timestamptz;
  v_total int;
  v_random int;
  v_cursor int := 0;
  v_candidate record;
  v_bytes bytea;
  v_coupon_code text;
begin
  if v_user is null then raise exception 'You must be signed in to spin'; end if;
  if p_request_id is null then raise exception 'A request id is required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  select * into v_campaign from public.spin_campaigns
  where active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())
  order by created_at desc limit 1;
  if v_campaign.id is null then raise exception 'Spin & Win is currently unavailable'; end if;

  select created_at into v_last_spin from public.spin_records
  where user_id = v_user order by created_at desc limit 1;
  if v_last_spin is not null and v_last_spin + make_interval(hours => v_campaign.cooldown_hours) > now() then
    raise exception 'You have already used this week''s spin';
  end if;

  select coalesce(sum(probability_basis_points), 0) into v_total
  from public.spin_segments where campaign_id = v_campaign.id and active and probability_basis_points > 0;
  if v_total <> 10000 then raise exception 'Spin campaign probabilities must total 10000 basis points'; end if;

  v_bytes := extensions.gen_random_bytes(4);
  v_random := (
    (
      get_byte(v_bytes, 0)::bigint * 16777216
      + get_byte(v_bytes, 1)::bigint * 65536
      + get_byte(v_bytes, 2)::bigint * 256
      + get_byte(v_bytes, 3)::bigint
    ) % 10000
  )::int;

  for v_candidate in
    select * from public.spin_segments where campaign_id = v_campaign.id and active and probability_basis_points > 0 order by sort_order, id
  loop
    v_cursor := v_cursor + v_candidate.probability_basis_points;
    if v_random < v_cursor then v_segment := v_candidate; exit; end if;
  end loop;

  insert into public.spin_records(campaign_id, user_id, segment_id, request_id)
  values (v_campaign.id, v_user, v_segment.id, p_request_id)
  on conflict (user_id, request_id) do nothing
  returning * into v_spin;

  if v_spin.id is null then
    select * into v_spin from public.spin_records where user_id = v_user and request_id = p_request_id;
    select * into v_segment from public.spin_segments where id = v_spin.segment_id;
  end if;

  insert into public.spin_rewards(spin_id, user_id, segment_id, reward_type, coupon_id, product_id, discount_amount, minimum_cart_value, expires_at)
  values (v_spin.id, v_user, v_segment.id, v_segment.reward_type, v_segment.coupon_id, v_segment.product_id, v_segment.discount_amount, v_segment.minimum_cart_value, now() + interval '24 hours')
  on conflict (spin_id) do nothing
  returning * into v_reward;

  if v_reward.id is null then select * into v_reward from public.spin_rewards where spin_id = v_spin.id; end if;
  if v_reward.coupon_id is not null then select code into v_coupon_code from public.coupons where id = v_reward.coupon_id; end if;

  return jsonb_build_object(
    'spin_id', v_spin.id, 'reward_id', v_reward.id, 'segment_id', v_segment.id,
    'label', v_segment.label, 'reward_type', v_segment.reward_type, 'icon', v_segment.icon,
    'image_url', v_segment.image_url, 'product_id', v_segment.product_id,
    'coupon_code', v_coupon_code, 'discount_amount', v_reward.discount_amount,
    'minimum_cart_value', v_reward.minimum_cart_value, 'status', v_reward.status,
    'expires_at', v_reward.expires_at, 'next_eligible_at', v_spin.created_at + make_interval(hours => v_campaign.cooldown_hours)
  );
end;
$$;

create or replace function public.get_my_spin_rewards()
returns table (
  reward_id uuid,
  spin_id uuid,
  segment_id uuid,
  label text,
  reward_type text,
  icon text,
  image_url text,
  product_id uuid,
  coupon_code text,
  discount_amount numeric,
  minimum_cart_value numeric,
  status text,
  created_at timestamptz,
  expires_at timestamptz,
  used_at timestamptz
) language sql security definer set search_path = public as $$
  select
    r.id,
    r.spin_id,
    r.segment_id,
    s.label,
    r.reward_type,
    s.icon,
    coalesce(s.image_url, pimg.url),
    r.product_id,
    c.code,
    r.discount_amount,
    r.minimum_cart_value,
    case when r.status = 'available' and r.expires_at <= now() then 'expired' else r.status end,
    r.created_at,
    r.expires_at,
    r.used_at
  from public.spin_rewards r
  join public.spin_segments s on s.id = r.segment_id
  left join public.coupons c on c.id = r.coupon_id
  left join lateral (
    select url from public.product_images where product_id = r.product_id order by sort_order limit 1
  ) pimg on true
  where r.user_id = auth.uid()
  order by r.created_at desc;
$$;

create or replace function public.preview_spin_reward(p_spin_reward_id uuid, p_cart_items jsonb)
returns table (
  valid boolean,
  message text,
  reward_type text,
  label text,
  discount_amount numeric,
  coupon_code text,
  minimum_cart_value numeric
) language plpgsql security definer set search_path = public as $$
declare
  v_reward public.spin_rewards%rowtype;
  v_segment public.spin_segments%rowtype;
  v_subtotal numeric := 0;
  v_coupon_code text;
  v_coupon record;
begin
  if auth.uid() is null then
    return query select false, 'Sign in to use this reward', ''::text, 'Spin reward'::text, 0::numeric, null::text, 0::numeric;
    return;
  end if;

  select * into v_reward from public.spin_rewards where id = p_spin_reward_id and user_id = auth.uid();
  if v_reward.id is null then
    return query select false, 'Reward not found', ''::text, 'Spin reward'::text, 0::numeric, null::text, 0::numeric;
    return;
  end if;

  select * into v_segment from public.spin_segments where id = v_reward.segment_id;
  select coalesce(sum(nullif(item->>'subtotal', '')::numeric), 0) into v_subtotal from jsonb_array_elements(coalesce(p_cart_items, '[]'::jsonb)) item;

  if v_reward.status <> 'available' or v_reward.expires_at <= now() then
    return query select false, 'This reward is no longer available', v_reward.reward_type, coalesce(v_segment.label, 'Spin reward'), 0::numeric, null::text, v_reward.minimum_cart_value;
    return;
  end if;

  if v_reward.reward_type not in ('fixed_discount', 'coupon') then
    return query select false, 'This reward cannot be applied at checkout yet', v_reward.reward_type, coalesce(v_segment.label, 'Spin reward'), 0::numeric, null::text, v_reward.minimum_cart_value;
    return;
  end if;

  if v_subtotal < v_reward.minimum_cart_value then
    return query select false, 'This reward needs a higher cart value', v_reward.reward_type, coalesce(v_segment.label, 'Spin reward'), 0::numeric, null::text, v_reward.minimum_cart_value;
    return;
  end if;

  if v_reward.reward_type = 'fixed_discount' then
    return query select true, 'Reward applied', v_reward.reward_type, coalesce(v_segment.label, 'Spin reward'), least(coalesce(v_reward.discount_amount, 0), v_subtotal), null::text, v_reward.minimum_cart_value;
    return;
  end if;

  select code into v_coupon_code from public.coupons where id = v_reward.coupon_id;
  if v_coupon_code is null then
    return query select false, 'The reward coupon is no longer available', v_reward.reward_type, coalesce(v_segment.label, 'Spin reward'), 0::numeric, null::text, v_reward.minimum_cart_value;
    return;
  end if;

  select * into v_coupon from public.validate_coupon(v_coupon_code, p_cart_items, auth.uid());
  if not coalesce(v_coupon.valid, false) then
    return query select false, coalesce(v_coupon.message, 'Coupon cannot be applied'), v_reward.reward_type, coalesce(v_segment.label, 'Spin reward'), 0::numeric, v_coupon_code, v_reward.minimum_cart_value;
    return;
  end if;

  return query select true, 'Reward applied', v_reward.reward_type, coalesce(v_segment.label, 'Spin reward'), coalesce(v_coupon.discount_amount, 0), v_coupon_code, v_reward.minimum_cart_value;
end;
$$;

create or replace function public.place_order_with_spin_reward(
  p_customer_id uuid, p_guest_email text, p_guest_phone text, p_shipping jsonb, p_items jsonb,
  p_payment_method text, p_coupon_code text default null, p_razorpay_order_id text default null,
  p_express boolean default false, p_spin_reward_id uuid default null
)
returns public.orders language plpgsql security definer set search_path = public as $$
declare
  v_order public.orders%rowtype;
  v_reward public.spin_rewards%rowtype;
  v_coupon_code text;
  v_effective_coupon text;
  v_discount numeric := 0;
begin
  if p_spin_reward_id is null then
    return public.place_order(p_customer_id, p_guest_email, p_guest_phone, p_shipping, p_items, p_payment_method, p_coupon_code, p_razorpay_order_id, p_express);
  end if;
  if p_customer_id is null or (auth.uid() is not null and p_customer_id <> auth.uid()) then
    raise exception 'A signed-in owner is required to use a spin reward';
  end if;

  select * into v_reward from public.spin_rewards where id = p_spin_reward_id and user_id = p_customer_id for update;
  if v_reward.id is null then raise exception 'Reward not found'; end if;
  if v_reward.status <> 'available' or v_reward.expires_at <= now() then raise exception 'This reward is no longer available'; end if;
  if v_reward.reward_type not in ('fixed_discount', 'coupon') then raise exception 'This reward cannot be applied at checkout'; end if;

  if v_reward.reward_type = 'fixed_discount' then
    v_discount := coalesce(v_reward.discount_amount, 0);
    v_effective_coupon := p_coupon_code;
  else
    select code into v_coupon_code from public.coupons where id = v_reward.coupon_id;
    if v_coupon_code is null then raise exception 'The reward coupon is no longer available'; end if;
    v_effective_coupon := v_coupon_code;
  end if;

  v_order := public.place_order(p_customer_id, p_guest_email, p_guest_phone, p_shipping, p_items, p_payment_method, v_effective_coupon, p_razorpay_order_id, p_express);
  if v_order.subtotal < v_reward.minimum_cart_value then raise exception 'This reward requires a higher cart value'; end if;

  if v_reward.reward_type = 'fixed_discount' then
    v_discount := least(v_discount, v_order.subtotal + v_order.shipping_charge + v_order.cod_charge);
    update public.orders set discount_amount = discount_amount + v_discount, total = greatest(0, total - v_discount) where id = v_order.id returning * into v_order;
  end if;

  update public.spin_rewards set status = 'used', used_at = now() where id = v_reward.id and status = 'available';
  if not found then raise exception 'This reward was already used'; end if;
  return v_order;
end;
$$;

revoke all on function public.get_my_spin_rewards() from public;
grant execute on function public.get_my_spin_rewards() to authenticated;
revoke all on function public.preview_spin_reward(uuid, jsonb) from public;
grant execute on function public.preview_spin_reward(uuid, jsonb) to authenticated;
grant execute on function public.place_order_with_spin_reward(uuid, text, text, jsonb, jsonb, text, text, text, boolean, uuid) to service_role;
