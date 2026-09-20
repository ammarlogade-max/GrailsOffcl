insert into public.role_permissions (role_id, permission_id)
select 'marketing_manager', id from public.permissions where key = 'marketing.spin_win.manage'
on conflict (role_id, permission_id) do nothing;
