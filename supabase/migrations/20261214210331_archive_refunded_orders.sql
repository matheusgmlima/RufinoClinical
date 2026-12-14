-- Refunded orders can be archived too (the money went back; they stay in the database).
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
  -- Orders with money kept (paid, preparing, shipped, delivered) are sales records: never hidden.
  update public.orders
  set archived_at = case when p_archive then now() else null end
  where id = p_order_id and status in ('canceled', 'refunded');
  return found;
end;
$$;
