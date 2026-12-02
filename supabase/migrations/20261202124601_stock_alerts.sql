-- "Avise-me quando chegar": an e-mail waiting for a sold-out variant. Nobody reads the table
-- directly; visitors add rows through request_stock_alert and admins take them (and delete them)
-- through take_stock_alerts when stock comes back, so an address is kept only until it is used.

create table public.stock_alerts (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  email text not null check (char_length(email) between 5 and 254 and email = lower(email)),
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (variant_id, email)
);
create index stock_alerts_email_idx on public.stock_alerts (email);
alter table public.stock_alerts enable row level security;
-- No policies and no grants: only the two functions below touch it.

-- Visitors (signed in or not) ask to be told. Returns 'ok' or why not.
-- (Replaced by a server-only version in 20261202124631_stock_alerts_server_only.)
create or replace function public.request_stock_alert(p_variant_id uuid, p_email text)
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
  values (p_variant_id, addr, auth.uid())
  on conflict (variant_id, email) do nothing;
  return 'ok';
end;
$$;
revoke all on function public.request_stock_alert(uuid, text) from public;
grant execute on function public.request_stock_alert(uuid, text) to anon, authenticated;

-- Admins only (row in admin_users + MFA): returns the alerts of variants that are back in stock
-- and deletes them in the same step, so each address is e-mailed once.
create or replace function public.take_stock_alerts()
returns table (email text, product_name text, product_slug text, variant_name text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  return query
  with ready as (
    delete from public.stock_alerts a
    using public.product_variants v, public.products p
    where v.id = a.variant_id and p.id = v.product_id
      and v.stock_quantity > 0 and v.is_active and p.is_active
    returning a.email, a.variant_id
  )
  select r.email, p.name, p.slug, v.name
  from ready r
  join public.product_variants v on v.id = r.variant_id
  join public.products p on p.id = v.product_id;
end;
$$;
revoke all on function public.take_stock_alerts() from public;
grant execute on function public.take_stock_alerts() to authenticated;

-- Forgotten alerts (a product that never came back) do not stay forever.
select cron.schedule('purge-stock-alerts', '41 4 * * *', $$delete from public.stock_alerts where created_at < now() - interval '180 days'$$);
