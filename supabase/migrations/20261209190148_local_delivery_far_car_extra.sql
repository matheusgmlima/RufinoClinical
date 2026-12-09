-- The far-delivery extra differs by vehicle: local_far_extra_cents for the motorcycle,
-- local_far_car_extra_cents for the car (a car across town costs much more).

alter table public.store_settings
  add column local_far_car_extra_cents integer not null default 1500 check (local_far_car_extra_cents between 0 and 100000);

create or replace function private.shipping_options(p_zip text, p_state text, p_goods_cents integer, p_services jsonb, p_items jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  settings public.store_settings;
  rate public.shipping_rates;
  svc jsonb;
  size jsonb;
  car boolean;
  free boolean;
  cheapest boolean := true;
  distance numeric;
  options jsonb := '[]'::jsonb;
begin
  select * into settings from public.store_settings;
  free := settings.free_shipping_threshold_cents is not null and p_goods_cents >= settings.free_shipping_threshold_cents;

  if jsonb_array_length(coalesce(p_services, '[]'::jsonb)) > 0 then
    for svc in select value from jsonb_array_elements(p_services) order by (value ->> 'price_cents')::integer loop
      options := options || jsonb_build_object('method', 'standard', 'service_id', (svc ->> 'id')::integer,
        'service', svc ->> 'service', 'price_cents', case when free and cheapest then 0 else (svc ->> 'price_cents')::integer end,
        'min_days', (svc ->> 'min_days')::integer, 'max_days', (svc ->> 'max_days')::integer);
      cheapest := false;
    end loop;
  else
    select * into rate from public.shipping_rates where region = private.uf_region(p_state);
    if found then
      options := options || jsonb_build_object('method', 'standard', 'price_cents', case when free then 0 else rate.price_cents end,
                                               'min_days', rate.min_days, 'max_days', rate.max_days);
    end if;
  end if;

  if settings.local_delivery_enabled then
    distance := private.cep_distance_km(settings.origin_zip, p_zip);
    if distance is not null and distance <= settings.local_delivery_radius_km then
      size := private.cart_size(p_items);
      car := (size ->> 'grams')::integer > settings.local_moto_max_grams
             or (size ->> 'liters')::numeric > settings.local_moto_max_liters;
      options := options || jsonb_build_object('method', 'local',
        'vehicle', case when car then 'car' else 'moto' end,
        'service', case when car then 'Entrega no mesmo dia (carro)' else 'Entrega no mesmo dia (motoboy)' end,
        'price_cents', case when free then 0
                            else (case when car then settings.local_car_price_cents else settings.local_delivery_price_cents end)
                                 + case when distance <= settings.local_far_km then 0
                                        when car then settings.local_far_car_extra_cents
                                        else settings.local_far_extra_cents end end,
        'distance_km', distance, 'cutoff', to_char(settings.local_delivery_cutoff, 'HH24:MI'));
    end if;
  end if;

  if settings.pickup_enabled
     and p_state = (select c.state from public.cep_locations c where c.cep = settings.origin_zip) then
    options := options || jsonb_build_object('method', 'pickup', 'price_cents', 0);
  end if;
  return options;
end;
$$;
