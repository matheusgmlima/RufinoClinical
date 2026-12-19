-- Swapping an item of an order for another variant at the same price (a customer picked the wrong
-- legging). Admin only, before the order leaves (pending, paid or preparing). The total does not
-- change, so the payment stays as it is; stock goes back for the old variant and is reserved for
-- the new one, both in the ledger with the order, and the order's frozen cost follows the swap.

create trigger audit after update on public.order_items
  for each row execute function private.audit_row();

create or replace function public.swap_order_item(p_item_id uuid, p_variant_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.order_items;
  ord public.orders;
  target record;
  old_cost integer;
  new_cost integer;
begin
  if not private.is_admin() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;

  select * into item from public.order_items where id = p_item_id;
  if not found then return 'not_found'; end if;
  select * into ord from public.orders where id = item.order_id for update;
  if ord.status not in ('pending_payment', 'paid', 'preparing') then return 'order_closed'; end if;
  if item.variant_id is not distinct from p_variant_id then return 'same_variant'; end if;
  if exists (select 1 from public.order_items i where i.order_id = item.order_id and i.variant_id = p_variant_id) then
    return 'already_in_order';
  end if;

  -- Same lock order as create_order and restock_order (by variant id).
  perform 1 from public.product_variants where id in (item.variant_id, p_variant_id) order by id for update;

  select v.id, v.name as variant_name, v.sku, v.price_cents, v.stock_quantity, p.name as product_name,
         coalesce(v.is_active and p.is_active, false) as available
  into target
  from public.product_variants v join public.products p on p.id = v.product_id
  where v.id = p_variant_id;
  if not found or not target.available then return 'unavailable'; end if;
  if target.price_cents <> item.unit_price_cents then return 'price_differs'; end if;
  if target.stock_quantity < item.quantity then return 'insufficient_stock'; end if;

  if item.variant_id is not null then
    update public.product_variants set stock_quantity = stock_quantity + item.quantity where id = item.variant_id;
    insert into public.stock_movements (variant_id, delta, reason, order_id, actor_id)
    values (item.variant_id, item.quantity, 'order_released', item.order_id, auth.uid());
  end if;
  update public.product_variants set stock_quantity = stock_quantity - item.quantity where id = p_variant_id;
  insert into public.stock_movements (variant_id, delta, reason, order_id, actor_id)
  values (p_variant_id, -item.quantity, 'order_reserved', item.order_id, auth.uid());

  select c.cost_cents into old_cost from public.variant_costs c where c.variant_id = item.variant_id;
  select c.cost_cents into new_cost from public.variant_costs c where c.variant_id = p_variant_id;
  update public.order_costs
  set goods_cost_cents = greatest(0, goods_cost_cents + (coalesce(new_cost, 0) - coalesce(old_cost, 0)) * item.quantity),
      uncosted_items = greatest(0, uncosted_items
        + case when new_cost is null then item.quantity else 0 end
        - case when old_cost is null then item.quantity else 0 end)
  where order_id = item.order_id;

  update public.order_items
  set variant_id = p_variant_id, product_name = target.product_name, variant_name = target.variant_name, sku = target.sku
  where id = p_item_id;
  return 'ok';
end;
$$;
revoke all on function public.swap_order_item(uuid, uuid) from public, anon;
grant execute on function public.swap_order_item(uuid, uuid) to authenticated;
