-- Sign-ups go through the server action, which rate-limits by IP before calling this; the browser
-- cannot call it directly. The session's user id comes from the server.
drop function public.request_stock_alert(uuid, text);

create or replace function public.request_stock_alert(p_variant_id uuid, p_email text, p_user_id uuid default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  addr text := lower(trim(coalesce(p_email, '')));
  stock integer;
begin
  if addr !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(addr) > 254 then
    return 'invalid_email';
  end if;

  select v.stock_quantity into stock
  from public.product_variants v
  join public.products p on p.id = v.product_id
  where v.id = p_variant_id and v.is_active and p.is_active;
  if not found then return 'not_found'; end if;
  if stock > 0 then return 'in_stock'; end if;

  -- Caps: an address cannot sign up for everything, and the table cannot grow without bound.
  if (select count(*) from public.stock_alerts where email = addr) >= 10 then return 'too_many'; end if;
  if (select count(*) from public.stock_alerts) >= 20000 then return 'too_many'; end if;

  insert into public.stock_alerts (variant_id, email, user_id)
  values (p_variant_id, addr, p_user_id)
  on conflict (variant_id, email) do nothing;
  return 'ok';
end;
$$;
revoke all on function public.request_stock_alert(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.request_stock_alert(uuid, text, uuid) to service_role;
