-- Who hears about new orders: every admin (row in private.admin_users), with the e-mail of the
-- account and the phone of the profile (for SMS later). Server only: the service role calls it
-- after an order event; nobody in the browser can list the admins.
create or replace function public.admin_alert_contacts()
returns table (email text, phone text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.email::text, p.phone
  from private.admin_users a
  join auth.users u on u.id = a.user_id
  left join public.profiles p on p.id = a.user_id
  where u.email is not null;
$$;
revoke all on function public.admin_alert_contacts() from public, anon, authenticated;
grant execute on function public.admin_alert_contacts() to service_role;
