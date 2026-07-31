-- ============================================================================
-- Grail's Official — 0018_review_purchase_verification.sql
--
-- Confirmed in the audit: ProductDetail.tsx let any signed-in customer post
-- a review on any product with zero check against their order history.
-- reviews.order_id already existed as a column, just never populated or
-- required by anything.
--
-- Per the standing rule: searched the whole migrations directory first (see
-- the prior phase's report) — there is no existing function touching
-- reviews other than refresh_product_rating/trg_reviews_refresh_rating
-- (rating aggregation, unrelated), so this is a new trigger, not a rebuild
-- of an existing one.
--
-- A BEFORE INSERT trigger (not just an extended RLS check) so a rejection
-- can carry a clear, specific reason ("you can review once delivered" vs.
-- "you've already reviewed this" vs a generic RLS denial) — matching the
-- pattern already used for order cancellation and the order state machine.
-- Same rule applies from every angle: this fires for the client's insert
-- through the reviews_customer_insert RLS policy exactly the same as it
-- would for any other insert path, so there's no way around it from the
-- app layer.
-- ============================================================================

create or replace function public.enforce_review_requires_purchase()
returns trigger language plpgsql as $$
declare
  v_order_id uuid;
begin
  if new.customer_id is null then
    raise exception 'A review must be linked to a signed-in customer';
  end if;

  if exists (
    select 1 from public.reviews
    where product_id = new.product_id and customer_id = new.customer_id
  ) then
    raise exception 'You''ve already reviewed this product';
  end if;

  -- Real verified-purchase check: a delivered order, placed by this
  -- customer, that actually contained this product. Never trust whatever
  -- order_id the client might send — always derive and overwrite it here.
  select o.id into v_order_id
    from public.orders o
    join public.order_items oi on oi.order_id = o.id
    where o.customer_id = new.customer_id
      and oi.product_id = new.product_id
      and o.status = 'delivered'
    order by o.created_at desc
    limit 1;

  if v_order_id is null then
    raise exception 'You can review this product once your order has been delivered';
  end if;

  new.order_id := v_order_id;
  return new;
end;
$$;

create trigger trg_reviews_require_purchase
  before insert on public.reviews
  for each row execute function public.enforce_review_requires_purchase();
