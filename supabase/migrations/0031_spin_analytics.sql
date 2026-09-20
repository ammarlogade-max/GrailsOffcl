create table public.spin_events (
  id uuid primary key default gen_random_uuid(),
  event_name text not null,
  user_id uuid references auth.users(id) on delete set null,
  visitor_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index spin_events_name_created_idx on public.spin_events(event_name, created_at desc);
create index spin_events_user_idx on public.spin_events(user_id, created_at desc);
alter table public.spin_events enable row level security;
create policy spin_events_staff_read on public.spin_events for select using (public.has_permission('analytics.view'));

create or replace function public.record_spin_event(p_event_name text, p_visitor_id text default null, p_metadata jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_event_name is null or length(trim(p_event_name)) = 0 or length(p_event_name) > 80 then
    raise exception 'Invalid spin event';
  end if;
  insert into public.spin_events(event_name, user_id, visitor_id, metadata)
  values (trim(p_event_name), auth.uid(), nullif(left(coalesce(p_visitor_id, ''), 100), ''), coalesce(p_metadata, '{}'::jsonb));
end;
$$;
revoke all on function public.record_spin_event(text, text, jsonb) from public;
grant execute on function public.record_spin_event(text, text, jsonb) to anon, authenticated;
