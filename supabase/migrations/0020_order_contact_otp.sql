-- ============================================================================
-- Grail's Official — 0020_order_contact_otp.sql
--
-- Adds a lightweight order-contact verification record so QR/COD checkout
-- can require a one-time email OTP before payment instructions or proof
-- upload are shown. The OTP itself is sent and verified through Supabase
-- Auth in Edge Functions; this table stores the successful verification.
-- ============================================================================

create table if not exists public.order_contact_verifications (
  order_id uuid primary key references public.orders(id) on delete cascade,
  contact_email text not null,
  verified_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.order_contact_verifications enable row level security;

create policy "staff_read_order_contact_verifications" on public.order_contact_verifications for select
  using (public.is_staff());

create or replace function public.get_order_confirmation(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_order public.orders%rowtype;
  v_latest_proof public.payment_proofs%rowtype;
  v_attempt_count int;
  v_verification public.order_contact_verifications%rowtype;
begin
  select * into v_order from public.orders where id = p_order_id;
  if v_order.id is null then
    return null;
  end if;

  select * into v_latest_proof from public.payment_proofs
    where order_id = p_order_id order by created_at desc limit 1;
  select count(*) into v_attempt_count from public.payment_proofs where order_id = p_order_id;
  select * into v_verification from public.order_contact_verifications where order_id = p_order_id;

  return jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'status', v_order.status,
    'payment_method', v_order.payment_method,
    'payment_status', v_order.payment_status,
    'payment_due_at', v_order.payment_due_at,
    'guest_email', v_order.guest_email,
    'total', v_order.total,
    'shipping_name', v_order.shipping_name,
    'shipping_line1', v_order.shipping_line1,
    'shipping_city', v_order.shipping_city,
    'shipping_state', v_order.shipping_state,
    'shipping_pincode', v_order.shipping_pincode,
    'created_at', v_order.created_at,
    'customer_id', v_order.customer_id,
    'attempt_count', v_attempt_count,
    'contact_verified_at', v_verification.verified_at,
    'contact_verified_email', v_verification.contact_email,
    'latest_proof', case when v_latest_proof.id is null then null else jsonb_build_object(
      'id', v_latest_proof.id,
      'status', v_latest_proof.status,
      'admin_note', v_latest_proof.admin_note,
      'created_at', v_latest_proof.created_at
    ) end
  );
end;
$$;
