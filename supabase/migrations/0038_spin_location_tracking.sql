-- Consent-based precise location capture for anti-abuse review.
-- Locations expire and are deleted after 24 hours.

create table public.spin_locations (
  id uuid primary key default gen_random_uuid(),
  spin_id uuid not null unique references public.spin_records(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  latitude double precision not null
    check (latitude >= -90 and latitude <= 90),
  longitude double precision not null
    check (longitude >= -180 and longitude <= 180),
  accuracy_meters double precision not null
    check (accuracy_meters >= 0 and accuracy_meters <= 100000),
  consent_captured boolean not null default true,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);

create index spin_locations_expires_idx on public.spin_locations(expires_at);
create index spin_locations_user_created_idx on public.spin_locations(user_id, created_at desc);

alter table public.spin_locations enable row level security;

create policy spin_locations_staff_read
on public.spin_locations for select
using (public.has_permission('marketing.spin_win.manage'));

create or replace function public.record_spin_location(
  p_spin_id uuid,
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy_meters double precision
)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_spin public.spin_records%rowtype;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in';
  end if;
  if p_spin_id is null
    or p_latitude is null
    or p_longitude is null
    or p_accuracy_meters is null then
    raise exception 'Invalid location';
  end if;
  if p_latitude < -90 or p_latitude > 90
    or p_longitude < -180 or p_longitude > 180
    or p_accuracy_meters < 0 or p_accuracy_meters > 100000 then
    raise exception 'Invalid location';
  end if;

  select * into v_spin
  from public.spin_records
  where id = p_spin_id and user_id = auth.uid();

  if v_spin.id is null then
    raise exception 'Spin not found';
  end if;

  insert into public.spin_locations(
    spin_id,
    user_id,
    latitude,
    longitude,
    accuracy_meters,
    consent_captured,
    expires_at
  )
  values (
    v_spin.id,
    auth.uid(),
    p_latitude,
    p_longitude,
    p_accuracy_meters,
    true,
    now() + interval '24 hours'
  )
  on conflict (spin_id) do update set
    latitude = excluded.latitude,
    longitude = excluded.longitude,
    accuracy_meters = excluded.accuracy_meters,
    consent_captured = true,
    created_at = now(),
    expires_at = now() + interval '24 hours';
end;
$$;

revoke all on function public.record_spin_location(uuid, double precision, double precision, double precision) from public;
grant execute on function public.record_spin_location(uuid, double precision, double precision, double precision) to authenticated;

create or replace function public.purge_expired_spin_locations()
returns void language sql security definer set search_path = public as $$
  delete from public.spin_locations
  where expires_at <= now();
$$;

revoke all on function public.purge_expired_spin_locations() from public;
grant execute on function public.purge_expired_spin_locations() to service_role;

create extension if not exists pg_cron with schema extensions;

do $$
begin
  if not exists (
    select 1 from cron.job
    where jobname = 'purge-expired-spin-locations'
  ) then
    perform cron.schedule(
      'purge-expired-spin-locations',
      '*/30 * * * *',
      $command$select public.purge_expired_spin_locations();$command$
    );
  end if;
end;
$$;
