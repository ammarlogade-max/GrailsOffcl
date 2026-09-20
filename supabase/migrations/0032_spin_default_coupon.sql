do $$
declare
  v_coupon_id uuid;
begin
  select id into v_coupon_id from public.coupons where active and ends_at > now() order by created_at limit 1;
  if v_coupon_id is null then
    insert into public.coupons (code, description, type, value, min_order_amount, max_uses, uses_per_user, active, starts_at, ends_at, applies_to, category_ids, product_ids)
    values ('GRAILSPIN', 'Spin & Win coupon reward', 'fixed', 100, 0, null, 1, true, now(), now() + interval '365 days', 'all', '{}', '{}')
    on conflict (code) do update set active = true
    returning id into v_coupon_id;
    if v_coupon_id is null then select id into v_coupon_id from public.coupons where code = 'GRAILSPIN'; end if;
  end if;
  update public.spin_segments set coupon_id = v_coupon_id
  where reward_type = 'coupon' and coupon_id is null;
end $$;
