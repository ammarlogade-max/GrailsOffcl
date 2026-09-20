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
