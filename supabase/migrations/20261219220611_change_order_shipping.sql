-- Changing how an order travels after the customer asked for it (picked SEDEX, then asked for the
-- courier). Admin only, before the order leaves. The amounts stay as charged: the order keeps the
-- shipping the customer paid, so the payment is untouched (any difference is settled with the
-- customer directly). Without this, a courier order saved as carrier could not be marked shipped
-- (carriers require a tracking code).

create or replace function public.change_order_shipping(p_order_id uuid, p_option text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  ord public.orders;
  new_method public.shipping_method;
  new_service text;
begin
  if not private.is_admin() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  case p_option
    when 'moto' then new_method := 'local'; new_service := 'Entrega Flash (motoboy)';
    when 'car' then new_method := 'local'; new_service := 'Entrega Flash (carro)';
    when 'pickup' then new_method := 'pickup'; new_service := 'Retirada na loja';
    when 'pac' then new_method := 'standard'; new_service := 'Correios PAC';
    when 'sedex' then new_method := 'standard'; new_service := 'Correios SEDEX';
    else return 'invalid_option';
  end case;

  select * into ord from public.orders where id = p_order_id for update;
  if not found then return 'not_found'; end if;
  if ord.status not in ('pending_payment', 'paid', 'preparing') then return 'order_closed'; end if;
  if ord.shipping_method = new_method and ord.shipping_service is not distinct from new_service then
    return 'unchanged';
  end if;

  update public.orders
  set shipping_method = new_method,
      shipping_service = new_service,
      -- The carrier service and its delivery estimate belonged to the old choice.
      carrier_service_id = null,
      shipping_days = null
  where id = p_order_id;
  return 'ok';
end;
$$;
revoke all on function public.change_order_shipping(uuid, text) from public, anon;
grant execute on function public.change_order_shipping(uuid, text) to authenticated;
