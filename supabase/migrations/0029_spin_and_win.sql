-- Spin & Win: server-owned weekly rewards and reward-backed checkout.
-- Existing place_order() remains unchanged; reward orders use the additive RPC below.

create table public.spin_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  active boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  cooldown_hours int not null default 168 check (cooldown_hours = 168),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.spin_segments (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.spin_campaigns(id) on delete cascade,
  label text not null,
  reward_type text not null check (reward_type in ('fixed_discount','coupon','no_reward','free_product')),
  probability_basis_points int not null default 0 check (probability_basis_points between 0 and 10000),
  active boolean not null default true,
  sort_order int not null default 0,
  icon text,
  image_url text,
  coupon_id uuid references public.coupons(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  discount_amount numeric(10,2),
  minimum_cart_value numeric(10,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.spin_records (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.spin_campaigns(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  segment_id uuid not null references public.spin_segments(id),
  request_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, request_id)
);
create index spin_records_user_created_idx on public.spin_records(user_id, created_at desc);

create table public.spin_rewards (
  id uuid primary key default gen_random_uuid(),
  spin_id uuid not null unique references public.spin_records(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  segment_id uuid not null references public.spin_segments(id),
  reward_type text not null,
  coupon_id uuid references public.coupons(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  discount_amount numeric(10,2),
  minimum_cart_value numeric(10,2) not null default 0,
  status text not null default 'available' check (status in ('available','used','expired','claimed')),
  expires_at timestamptz not null,
  claimed_at timestamptz,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index spin_rewards_user_idx on public.spin_rewards(user_id, created_at desc);

alter table public.spin_campaigns enable row level security;
alter table public.spin_segments enable row level security;
alter table public.spin_records enable row level security;
alter table public.spin_rewards enable row level security;

create policy spin_campaigns_public_read on public.spin_campaigns for select using (active = true);
create policy spin_segments_public_read on public.spin_segments for select using (
  active = true and exists (select 1 from public.spin_campaigns c where c.id = campaign_id and c.active = true)
);
create policy spin_rewards_owner_read on public.spin_rewards for select using (user_id = auth.uid());
create policy spin_records_owner_read on public.spin_records for select using (user_id = auth.uid());
create policy spin_campaigns_staff_manage on public.spin_campaigns for all using (public.has_permission('marketing.spin_win.manage')) with check (public.has_permission('marketing.spin_win.manage'));
create policy spin_segments_staff_manage on public.spin_segments for all using (public.has_permission('marketing.spin_win.manage')) with check (public.has_permission('marketing.spin_win.manage'));
create policy spin_records_staff_read on public.spin_records for select using (public.has_permission('marketing.spin_win.manage'));
create policy spin_rewards_staff_read on public.spin_rewards for select using (public.has_permission('marketing.spin_win.manage'));

insert into public.permissions (key, display_name, group_name)
values ('marketing.spin_win.manage', 'Manage Spin & Win', 'Marketing')
on conflict (key) do nothing;

insert into public.spin_campaigns (name, active, cooldown_hours)
select 'Grail''s Spin & Win', true, 168
where not exists (select 1 from public.spin_campaigns);

insert into public.spin_segments (campaign_id, label, reward_type, probability_basis_points, sort_order, icon, discount_amount, minimum_cart_value)
select c.id, s.label, s.reward_type, s.probability_basis_points, s.sort_order, s.icon, s.discount_amount, s.minimum_cart_value
from public.spin_campaigns c
cross join (values
  ('₹100 OFF', 'fixed_discount', 3333, 1, '🎟️', 100::numeric, 2999::numeric),
  ('COUPON CODE', 'coupon', 3333, 2, '%', null::numeric, 0::numeric),
  ('BETTER LUCK NEXT TIME', 'no_reward', 3334, 3, '☹', null::numeric, 0::numeric),
  ('₹500 OFF', 'fixed_discount', 0, 4, '🎁', 500::numeric, 0::numeric),
  ('FREE SNEAKER', 'free_product', 0, 5, '👟', null::numeric, 0::numeric)
) s(label, reward_type, probability_basis_points, sort_order, icon, discount_amount, minimum_cart_value)
where not exists (select 1 from public.spin_segments);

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
  v_email text;
  v_candidate record;
  v_bytes bytea;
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

  -- 32 bits from the database cryptographic RNG, mapped to 0..9999.
  v_bytes := gen_random_bytes(4);
  v_random := (get_byte(v_bytes, 0) * 16777216 + get_byte(v_bytes, 1) * 65536 + get_byte(v_bytes, 2) * 256 + get_byte(v_bytes, 3)) % 10000;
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

  return jsonb_build_object(
    'spin_id', v_spin.id, 'reward_id', v_reward.id, 'segment_id', v_segment.id,
    'label', v_segment.label, 'reward_type', v_segment.reward_type, 'icon', v_segment.icon,
    'image_url', v_segment.image_url, 'product_id', v_segment.product_id,
    'expires_at', v_reward.expires_at, 'next_eligible_at', v_spin.created_at + make_interval(hours => v_campaign.cooldown_hours)
  );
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
  if p_customer_id is null or p_customer_id <> auth.uid() then raise exception 'A signed-in owner is required to use a spin reward'; end if;
  select * into v_reward from public.spin_rewards where id = p_spin_reward_id and user_id = p_customer_id for update;
  if v_reward.id is null then raise exception 'Reward not found'; end if;
  if v_reward.status <> 'available' or v_reward.expires_at <= now() then raise exception 'This reward is no longer available'; end if;
  if v_reward.reward_type not in ('fixed_discount', 'coupon') then raise exception 'This reward cannot be applied at checkout'; end if;
  if v_reward.reward_type = 'fixed_discount' then v_discount := coalesce(v_reward.discount_amount, 0); end if;
  if v_reward.reward_type = 'coupon' then
    select code into v_coupon_code from public.coupons where id = v_reward.coupon_id;
    if v_coupon_code is null then raise exception 'The reward coupon is no longer available'; end if;
    v_effective_coupon := v_coupon_code;
  else
    v_effective_coupon := p_coupon_code;
  end if;
  v_order := public.place_order(p_customer_id, p_guest_email, p_guest_phone, p_shipping, p_items, p_payment_method, v_effective_coupon, p_razorpay_order_id, p_express);
  if v_order.subtotal < v_reward.minimum_cart_value then raise exception 'This reward requires a higher cart value'; end if;
  v_discount := least(v_discount, v_order.subtotal + v_order.shipping_charge + v_order.cod_charge);
  update public.orders set discount_amount = discount_amount + v_discount, total = greatest(0, total - v_discount) where id = v_order.id returning * into v_order;
  update public.spin_rewards set status = 'used', used_at = now() where id = v_reward.id and status = 'available';
  if not found then raise exception 'This reward was already used'; end if;
  return v_order;
end;
$$;

revoke all on function public.spin_and_win(uuid) from public;
grant execute on function public.spin_and_win(uuid) to authenticated;
revoke all on function public.place_order_with_spin_reward(uuid, text, text, jsonb, jsonb, text, text, text, boolean, uuid) from public;
grant execute on function public.place_order_with_spin_reward(uuid, text, text, jsonb, jsonb, text, text, text, boolean, uuid) to authenticated;
