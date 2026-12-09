-- Kits that share stock with the pieces sold on their own. A kit variant lists its components; the
-- kit's stock is always the number of complete kits the pieces make (min of stock / quantity):
-- - selling, canceling or adjusting a kit moves its pieces by the same number of kits;
-- - selling or adjusting a piece recomputes every kit that uses it.
-- Every change the sync makes goes to the stock ledger with the reason 'bundle'.

create table public.variant_components (
  bundle_variant_id uuid not null references public.product_variants(id) on delete cascade,
  component_variant_id uuid not null references public.product_variants(id) on delete restrict,
  quantity integer not null default 1 check (quantity between 1 and 20),
  primary key (bundle_variant_id, component_variant_id),
  check (bundle_variant_id <> component_variant_id)
);
create index variant_components_component_idx on public.variant_components (component_variant_id);
alter table public.variant_components enable row level security;
create policy "variant_components: admin reads" on public.variant_components
  for select to authenticated using ((select private.is_admin()));
grant select on public.variant_components to authenticated;
-- Changed only by migrations or the SQL editor: a wrong link would move real stock.

alter table public.stock_movements drop constraint stock_movements_reason_check;
alter table public.stock_movements add constraint stock_movements_reason_check
  check (reason in ('order_reserved', 'order_released', 'admin_adjustment', 'return', 'bundle'));

create or replace function private.sync_bundle_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  delta integer := new.stock_quantity - old.stock_quantity;
  part record;
  kit record;
begin
  -- The sync's own updates fire this trigger again: they are already accounted for.
  if coalesce(current_setting('rufino.bundle_sync', true), '') = 'on' then
    return null;
  end if;
  perform set_config('rufino.bundle_sync', 'on', true);

  -- A kit moved (sold, canceled, adjusted): its pieces move by the same number of kits. Below
  -- zero, the check constraint on stock_quantity aborts the whole transaction (no oversell).
  for part in
    select c.component_variant_id as id, c.quantity
    from public.variant_components c
    where c.bundle_variant_id = new.id
    order by c.component_variant_id
  loop
    update public.product_variants set stock_quantity = stock_quantity + delta * part.quantity where id = part.id;
    insert into public.stock_movements (variant_id, delta, reason, actor_id)
    values (part.id, delta * part.quantity, 'bundle', auth.uid());
  end loop;

  -- Every kit that uses this variant or one of its pieces shows the complete kits left.
  for kit in
    select k.bundle_variant_id as id, v.stock_quantity as stock,
           (select min(p.stock_quantity / c.quantity)
            from public.variant_components c
            join public.product_variants p on p.id = c.component_variant_id
            where c.bundle_variant_id = k.bundle_variant_id) as complete
    from (
      select distinct c.bundle_variant_id
      from public.variant_components c
      where c.bundle_variant_id <> new.id
        and (c.component_variant_id = new.id
             or c.component_variant_id in (select x.component_variant_id from public.variant_components x
                                           where x.bundle_variant_id = new.id))
    ) k
    join public.product_variants v on v.id = k.bundle_variant_id
    order by k.bundle_variant_id
  loop
    if kit.complete is distinct from kit.stock then
      update public.product_variants set stock_quantity = kit.complete where id = kit.id;
      insert into public.stock_movements (variant_id, delta, reason, actor_id)
      values (kit.id, kit.complete - kit.stock, 'bundle', auth.uid());
    end if;
  end loop;

  perform set_config('rufino.bundle_sync', 'off', true);
  return null;
end;
$$;
revoke all on function private.sync_bundle_stock() from public;

create trigger sync_bundle_stock after update of stock_quantity on public.product_variants
  for each row when (old.stock_quantity is distinct from new.stock_quantity)
  execute function private.sync_bundle_stock();
