-- Archiving unpaid orders: a canceled order (never paid, or expired) can be hidden from every list.
-- It stays in the database (stock ledger, audit) and can be brought back. Only the store owner
-- (private.admin_users.is_owner, set by SQL) may do it; other admins only see the result.

alter table private.admin_users add column is_owner boolean not null default false;

alter table public.orders add column archived_at timestamptz;
grant select (archived_at) on public.orders to authenticated;
-- No update grant: only archive_order changes it.

-- Admin with MFA who is also the owner.
create or replace function private.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin()
     and exists (select 1 from private.admin_users a where a.user_id = auth.uid() and a.is_owner);
$$;
revoke all on function private.is_owner() from public;

-- For the panel: show the archive buttons only to the owner.
create or replace function public.is_store_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_owner();
$$;
revoke all on function public.is_store_owner() from public, anon;
grant execute on function public.is_store_owner() to authenticated;

create or replace function public.archive_order(p_order_id uuid, p_archive boolean default true)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  -- Paid, shipped, delivered or refunded orders are sales records: never hidden.
  update public.orders
  set archived_at = case when p_archive then now() else null end
  where id = p_order_id and status = 'canceled';
  return found;
end;
$$;
revoke all on function public.archive_order(uuid, boolean) from public, anon;
grant execute on function public.archive_order(uuid, boolean) to authenticated;
