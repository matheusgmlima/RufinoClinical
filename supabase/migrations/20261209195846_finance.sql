-- Profit report for the admin panel. Purchase costs and what the store paid for shipping are
-- admin-only: they live in their own tables (product_variants and orders are readable by
-- customers, and column grants cannot tell an admin from a customer).

-- Purchase cost of each variant (what the store pays the supplier).
create table public.variant_costs (
  variant_id uuid primary key references public.product_variants(id) on delete cascade,
  cost_cents integer not null check (cost_cents between 0 and 10000000),
  updated_at timestamptz not null default now()
);
alter table public.variant_costs enable row level security;
create policy "variant_costs: admin reads" on public.variant_costs
  for select to authenticated using ((select private.is_admin()));
create policy "variant_costs: admin inserts" on public.variant_costs
  for insert to authenticated with check ((select private.is_admin()));
create policy "variant_costs: admin updates" on public.variant_costs
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "variant_costs: admin deletes" on public.variant_costs
  for delete to authenticated using ((select private.is_admin()));
grant select, delete on public.variant_costs to authenticated;
grant insert (variant_id, cost_cents) on public.variant_costs to authenticated;
grant update (cost_cents) on public.variant_costs to authenticated;
create trigger set_updated_at before update on public.variant_costs
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.variant_costs
  for each row execute function private.audit_row();

-- Costs of each order: the goods at the cost of the day it was placed (snapshot, so a later cost
-- change does not rewrite past profit) and the shipping the store paid, typed in by the admin.
create table public.order_costs (
  order_id uuid primary key references public.orders(id) on delete cascade,
  goods_cost_cents integer not null default 0 check (goods_cost_cents >= 0),
  -- Items sold without a registered cost (their cost counts as 0 until the admin fixes it).
  uncosted_items integer not null default 0 check (uncosted_items >= 0),
  shipping_paid_cents integer check (shipping_paid_cents between 0 and 1000000),
  updated_at timestamptz not null default now()
);
alter table public.order_costs enable row level security;
create policy "order_costs: admin reads" on public.order_costs
  for select to authenticated using ((select private.is_admin()));
create policy "order_costs: admin updates" on public.order_costs
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
grant select on public.order_costs to authenticated;
grant update (goods_cost_cents, shipping_paid_cents) on public.order_costs to authenticated;
create trigger set_updated_at before update on public.order_costs
  for each row execute function private.set_updated_at();
create trigger audit after update on public.order_costs
  for each row execute function private.audit_row();

-- Every item sold adds its cost to the order's snapshot (create_order inserts the items).
create or replace function private.snapshot_item_cost()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  unit integer;
begin
  select c.cost_cents into unit from public.variant_costs c where c.variant_id = new.variant_id;
  insert into public.order_costs as oc (order_id, goods_cost_cents, uncosted_items)
  values (new.order_id, coalesce(unit, 0) * new.quantity, case when unit is null then new.quantity else 0 end)
  on conflict (order_id) do update
    set goods_cost_cents = oc.goods_cost_cents + excluded.goods_cost_cents,
        uncosted_items = oc.uncosted_items + excluded.uncosted_items;
  return new;
end;
$$;
revoke all on function private.snapshot_item_cost() from public;
create trigger snapshot_cost after insert on public.order_items
  for each row execute function private.snapshot_item_cost();

-- Gateway fees (Mercado Pago), editable in settings. Not secret: the same for every store.
alter table public.store_settings
  add column fee_card_percent numeric(4, 2) not null default 3.98 check (fee_card_percent between 0 and 20),
  add column fee_pix_percent numeric(4, 2) not null default 0.99 check (fee_pix_percent between 0 and 20),
  add column fee_boleto_cents integer not null default 349 check (fee_boleto_cents between 0 and 10000);
