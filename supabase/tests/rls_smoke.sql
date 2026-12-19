-- Security smoke test. Runs inside a transaction and ROLLS BACK, so it leaves no data behind.
-- Run in the Supabase SQL editor (or MCP execute_sql) after any schema or policy change.
-- Every row in the result has an `expect` column; `ok` must be true for all rows.
begin;

-- Order numbers come from a sequence, which a rollback does not undo: remember where it was and
-- put it back at the end, so running this test never skips real order numbers.
create temp table seq_before as select last_value, is_called from public.orders_number_seq;

-- Fixtures -------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cliente@teste.local', '{}', '{"full_name":"Cliente Teste"}', now(), now()),
  ('33333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'outro@teste.local', '{}', '{}', now(), now()),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@teste.local', '{}', '{}', now(), now()),
  ('44444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'sair@teste.local', '{}', '{}', now(), now());
insert into private.admin_users (user_id, note) values ('22222222-2222-2222-2222-222222222222', 'smoke test');

insert into public.categories (id, slug, name) values ('00000000-0000-0000-0000-00000000c001', 'teste', 'Teste');
insert into public.products (id, slug, name, is_active, category_id) values
  ('00000000-0000-0000-0000-00000000a001', 'ativo', 'Produto ativo', true, '00000000-0000-0000-0000-00000000c001'),
  ('00000000-0000-0000-0000-00000000a002', 'rascunho', 'Produto rascunho', false, null);
insert into public.product_variants (id, product_id, sku, name, price_cents, stock_quantity, weight_grams, length_cm, width_cm, height_cm) values
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000a001', 'TST-1', 'Único', 1000, 5, 100, 10, 10, 5),
  ('00000000-0000-0000-0000-00000000b002', '00000000-0000-0000-0000-00000000a002', 'TST-2', 'Único', 1000, 5, 100, 10, 10, 5);
insert into public.coupons (code, discount_type, discount_value) values ('SEGREDO10', 'percent', 10);
insert into public.orders (id, user_id, customer_name, customer_email, shipping_address, subtotal_cents, total_cents) values
  ('00000000-0000-0000-0000-0000000000d1', '11111111-1111-1111-1111-111111111111', 'Cliente Teste', 'cliente@teste.local', '{}', 1000, 1000),
  ('00000000-0000-0000-0000-0000000000d2', '11111111-1111-1111-1111-111111111111', 'Cliente Teste', 'cliente@teste.local', '{}', 1000, 1000);
insert into public.orders (id, user_id, customer_name, customer_email, shipping_address, subtotal_cents, total_cents, shipping_method, status) values
  ('00000000-0000-0000-0000-0000000000d3', null, 'Outro', 'outro@teste.local', '{}', 1000, 1000, 'local', 'preparing');
-- CEP cache: Sé and Av. Paulista (about 2.6 km apart) in São Paulo, and downtown Rio.
insert into public.cep_locations (cep, city, state, latitude, longitude) values
  ('01001000', 'São Paulo', 'SP', -23.550520, -46.633309),
  ('01310100', 'São Paulo', 'SP', -23.561770, -46.655330),
  ('20040020', 'Rio de Janeiro', 'RJ', -22.903540, -43.175640)
on conflict (cep) do update set city = excluded.city, state = excluded.state, latitude = excluded.latitude, longitude = excluded.longitude;
update public.store_settings set local_delivery_enabled = false, pickup_enabled = false;
insert into public.stock_movements (variant_id, delta, reason) values ('00000000-0000-0000-0000-00000000b001', -1, 'admin_adjustment');

create temp table results (n serial, test text, expect text, outcome text);
grant all on results to anon, authenticated, service_role;
grant all on sequence results_n_seq to anon, authenticated, service_role;

-- try(label, expected 'allowed'|'blocked'|'rows=N', statement)
create or replace function pg_temp.try(label text, expect text, stmt text) returns void language plpgsql as $$
declare c bigint;
begin
  execute stmt;
  get diagnostics c = row_count;
  insert into results(test, expect, outcome) values (label, expect, 'allowed rows=' || c);
exception when others then
  insert into results(test, expect, outcome) values (label, expect, 'blocked: ' || sqlerrm);
end $$;
grant execute on function pg_temp.try(text, text, text) to anon, authenticated, service_role;

create or replace function pg_temp.val(label text, expect text, q text) returns void language plpgsql as $$
declare v text;
begin
  execute q into v;
  insert into results(test, expect, outcome) values (label, expect, coalesce(v, 'null'));
end $$;
grant execute on function pg_temp.val(text, text, text) to anon, authenticated, service_role;

-- Signup trigger ----------------------------------------------------------------
select pg_temp.val('signup creates profile with name', 'Cliente Teste',
  $q$select full_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'$q$);

-- Anonymous visitor ---------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select pg_temp.val('anon: visible products', 'ativo', $q$select string_agg(slug, ',') from public.products where slug in ('ativo', 'rascunho')$q$);
select pg_temp.val('anon: visible variants', '1', $q$select count(*)::text from public.product_variants where sku like 'TST-%'$q$);
select pg_temp.try('anon: read coupons', 'blocked', 'select * from public.coupons');
select pg_temp.try('anon: read orders', 'blocked', 'select * from public.orders');
select pg_temp.try('anon: read profiles', 'blocked', 'select * from public.profiles');
select pg_temp.try('anon: read webhooks', 'blocked', 'select * from public.webhook_events');
select pg_temp.try('anon: insert product', 'blocked', $q$insert into public.products (slug, name) values ('hack', 'Hack')$q$);
select pg_temp.try('anon: update settings', 'blocked', 'update public.store_settings set pix_discount_percent = 30');
select pg_temp.try('anon: call is_admin', 'allowed rows=1', 'select private.is_admin()');
select pg_temp.try('anon: read shipping rates', 'allowed rows=5', 'select * from public.shipping_rates');
select pg_temp.try('anon: quote order', 'blocked', $q$select public.quote_order('[]', null, 'pix')$q$);
select pg_temp.try('anon: create order', 'blocked', $q$select public.create_order('[]', null, 'pix')$q$);
select pg_temp.try('anon: read CEP cache', 'blocked', 'select * from public.cep_locations');
select pg_temp.val('anon: estimate shipping', 'São Paulo/standard', $q$select concat(e ->> 'city', '/', (select string_agg(o ->> 'method', ',') from jsonb_array_elements(e -> 'options') o)) from public.estimate_shipping('01001000') e$q$);
select pg_temp.val('anon: estimate unknown CEP', '0', $q$select jsonb_array_length(public.estimate_shipping('00000001') -> 'options')::text$q$);
select pg_temp.try('anon: estimate malformed CEP', 'blocked', $q$select public.estimate_shipping('0100100')$q$);
select pg_temp.try('anon: distance function', 'blocked', $q$select private.cep_distance_km('01001000', '01310100')$q$);
select pg_temp.try('anon: read carrier quotes', 'blocked', 'select * from public.shipping_quotes');
select pg_temp.try('anon: consume rate limit', 'blocked', $q$select public.consume_rate_limit('lookup:x', 1000, 60)$q$);
select pg_temp.try('anon: admin status', 'blocked', 'select public.admin_status()');
select pg_temp.try('anon: delete account', 'blocked', 'select public.delete_my_account()');
select pg_temp.try('anon: read stock alerts', 'blocked', 'select * from public.stock_alerts');
select pg_temp.try('anon: sign up for stock alert directly', 'blocked', $q$select public.request_stock_alert('00000000-0000-0000-0000-00000000b001', 'a@b.co')$q$);
select pg_temp.try('anon: list admin contacts', 'blocked', 'select * from public.admin_alert_contacts()');
select pg_temp.try('anon: read purchase costs', 'blocked', 'select * from public.variant_costs');
select pg_temp.try('anon: read order costs', 'blocked', 'select * from public.order_costs');
select pg_temp.try('anon: archive an order', 'blocked', $q$select public.archive_order('00000000-0000-0000-0000-0000000000d1')$q$);
select pg_temp.try('anon: swap an order item', 'blocked', $q$select public.swap_order_item('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000b001')$q$);
select pg_temp.try('anon: change order shipping', 'blocked', $q$select public.change_order_shipping('00000000-0000-0000-0000-0000000000d1', 'moto')$q$);
select pg_temp.try('anon: take stock alerts', 'blocked', 'select * from public.take_stock_alerts()');
reset role;

-- Customer ------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal2","app_metadata":{}}';
select pg_temp.try('customer: update own profile name', 'allowed rows=1', $q$update public.profiles set full_name = 'Novo Nome' where id = auth.uid()$q$);
select pg_temp.try('customer: update own profile created_at', 'blocked', $q$update public.profiles set created_at = now() - interval '1 year'$q$);
select pg_temp.try('customer: update other profile', 'allowed rows=0', $q$update public.profiles set full_name = 'Hack' where id = '33333333-3333-3333-3333-333333333333'$q$);
select pg_temp.try('customer: add own address', 'allowed rows=1', $q$insert into public.addresses (recipient_name, zip_code, street, number, district, city, state) values ('Cliente', '01001000', 'Rua A', '1', 'Centro', 'São Paulo', 'SP')$q$);
select pg_temp.try('customer: address with foreign user_id', 'blocked', $q$insert into public.addresses (user_id, recipient_name, zip_code, street, number, district, city, state) values ('33333333-3333-3333-3333-333333333333', 'Fulano', '01001000', 'Rua A', '1', 'Centro', 'São Paulo', 'SP')$q$);
select pg_temp.try('customer: move address to other user', 'blocked', $q$update public.addresses set user_id = '33333333-3333-3333-3333-333333333333'$q$);
select pg_temp.val('customer: sees own orders', '2', 'select count(*)::text from public.orders');
select pg_temp.try('customer: update own order (RLS filters all rows)', 'allowed rows=0', $q$update public.orders set status = 'paid'$q$);
select pg_temp.try('customer: insert order', 'blocked', $q$insert into public.orders (customer_name, customer_email, shipping_address, subtotal_cents, total_cents) values ('Ab', 'a@b.c', '{}', 1, 1)$q$);
select pg_temp.try('customer: update product', 'allowed rows=0', $q$update public.products set name = 'Hack'$q$);
select pg_temp.try('customer: update shipping rate', 'allowed rows=0', $q$update public.shipping_rates set price_cents = 0$q$);
select pg_temp.try('customer: insert category', 'blocked', $q$insert into public.categories (slug, name) values ('x', 'Xx')$q$);
select pg_temp.try('customer: read coupons', 'allowed rows=0', 'select * from public.coupons');
select pg_temp.try('customer: read audit log', 'allowed rows=0', 'select * from public.audit_log');
select pg_temp.try('customer: update settings', 'allowed rows=0', 'update public.store_settings set pix_discount_percent = 30');
select pg_temp.try('customer: cheaper local delivery', 'allowed rows=0', 'update public.store_settings set local_delivery_price_cents = 0');
select pg_temp.try('customer: write CEP cache', 'blocked', $q$insert into public.cep_locations (cep, state) values ('99999998', 'SP')$q$);
select pg_temp.try('customer: move CEP closer', 'blocked', $q$update public.cep_locations set latitude = -23.56, longitude = -46.65$q$);
select pg_temp.try('customer: write carrier quote', 'blocked', $q$insert into public.shipping_quotes (zip, origin_zip, items, services, expires_at) values ('01001000', '01310100', '[]', '[]', now() + interval '1 day')$q$);
select pg_temp.try('customer: reset rate limit', 'blocked', $q$select public.consume_rate_limit('lookup:all', 100000, 1)$q$);
select pg_temp.val('customer: admin status', 'none', 'select public.admin_status()');
select pg_temp.try('customer: adjust stock', 'blocked', $q$select public.adjust_stock('00000000-0000-0000-0000-00000000b001', 5)$q$);
select pg_temp.try('customer: delete account with open orders', 'blocked', 'select public.delete_my_account()');
select pg_temp.try('customer: read stock alerts', 'blocked', 'select * from public.stock_alerts');
select pg_temp.try('customer: write stock alert', 'blocked', $q$insert into public.stock_alerts (variant_id, email) values ('00000000-0000-0000-0000-00000000b001', 'x@y.co')$q$);
select pg_temp.try('customer: sign up for stock alert directly', 'blocked', $q$select public.request_stock_alert('00000000-0000-0000-0000-00000000b001', 'a@b.co')$q$);
select pg_temp.try('customer: take stock alerts', 'blocked', 'select * from public.take_stock_alerts()');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","aal":"aal1","app_metadata":{}}';
select pg_temp.val('other customer: sees orders of customer 1', '0', 'select count(*)::text from public.orders');
select pg_temp.val('other customer: sees addresses of customer 1', '0', 'select count(*)::text from public.addresses');
reset role;

-- Forged admin claim (not in allow-list) -------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","aal":"aal2","app_metadata":{"role":"admin"}}';
select pg_temp.try('forged admin claim: insert category', 'blocked', $q$insert into public.categories (slug, name) values ('forjado', 'Forjado')$q$);
reset role;

-- Real admin without MFA --------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","aal":"aal1","app_metadata":{}}';
select pg_temp.try('admin aal1: insert category', 'blocked', $q$insert into public.categories (slug, name) values ('sem-mfa', 'Sem MFA')$q$);
select pg_temp.val('admin aal1: sees customer orders', '0', 'select count(*)::text from public.orders');
select pg_temp.val('admin aal1: status asks for MFA', 'mfa_required', 'select public.admin_status()');
select pg_temp.try('admin aal1: adjust stock', 'blocked', $q$select public.adjust_stock('00000000-0000-0000-0000-00000000b001', 1)$q$);
reset role;

-- Real admin with MFA ---------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","aal":"aal2","app_metadata":{}}';
select pg_temp.try('admin: insert category', 'allowed rows=1', $q$insert into public.categories (slug, name) values ('com-mfa', 'Com MFA')$q$);
select pg_temp.val('admin: visible products', '2', $q$select count(*)::text from public.products where slug in ('ativo', 'rascunho')$q$);
select pg_temp.try('admin: read coupons', 'allowed rows=1', 'select * from public.coupons');
select pg_temp.try('admin: update shipping rate', 'allowed rows=1', $q$update public.shipping_rates set min_days = 3 where region = 'SE'$q$);
select pg_temp.try('admin: change order total', 'blocked', $q$update public.orders set total_cents = 1$q$);
select pg_temp.try('admin: mark order paid', 'blocked', $q$update public.orders set status = 'paid' where id = '00000000-0000-0000-0000-0000000000d1'$q$);
select pg_temp.try('admin: cancel pending order', 'allowed rows=1', $q$update public.orders set status = 'canceled' where id = '00000000-0000-0000-0000-0000000000d2'$q$);
select pg_temp.val('admin: cancel sets canceled_at', 'true', $q$select (canceled_at is not null)::text from public.orders where id = '00000000-0000-0000-0000-0000000000d2'$q$);
select pg_temp.try('admin: reopen canceled order', 'blocked', $q$update public.orders set status = 'pending_payment' where id = '00000000-0000-0000-0000-0000000000d2'$q$);
select pg_temp.try('admin: delete audit log', 'blocked', 'delete from public.audit_log');
select pg_temp.val('admin: status ok', 'ok', 'select public.admin_status()');
select pg_temp.try('admin: set stock directly', 'blocked', $q$update public.product_variants set stock_quantity = 99 where sku = 'TST-1'$q$);
select pg_temp.try('admin: edit variant price', 'allowed rows=1', $q$update public.product_variants set price_cents = 1000 where sku = 'TST-1'$q$);
select pg_temp.val('admin: stock in', '8', $q$select public.adjust_stock('00000000-0000-0000-0000-00000000b001', 3)::text$q$);
select pg_temp.val('admin: stock out', '5', $q$select public.adjust_stock('00000000-0000-0000-0000-00000000b001', -3)::text$q$);
select pg_temp.try('admin: stock below zero', 'blocked', $q$select public.adjust_stock('00000000-0000-0000-0000-00000000b001', -6)$q$);
select pg_temp.val('admin: adjustments reach the ledger', '2', $q$select count(*)::text from public.stock_movements where actor_id = auth.uid()$q$);
select pg_temp.try('admin: edit coupon usage count', 'blocked', 'update public.coupons set redemptions_count = 0');
select pg_temp.try('admin: edit product', 'allowed rows=1', $q$update public.products set name = 'Produto editado' where slug = 'rascunho'$q$);
select pg_temp.try('admin: change product id', 'blocked', $q$update public.products set id = gen_random_uuid() where slug = 'rascunho'$q$);
select pg_temp.try('admin: backdate product', 'blocked', $q$update public.products set created_at = now() - interval '1 year'$q$);
select pg_temp.try('admin: add image', 'allowed rows=1', $q$insert into public.product_images (product_id, variant_id, storage_path, alt) values ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-00000000b001', 'products/a001/foto.jpg', 'Foto')$q$);
select pg_temp.try('admin: image with variant of another product', 'blocked', $q$insert into public.product_images (product_id, variant_id, storage_path, alt) values ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-00000000b002', 'products/a001/outra.jpg', 'Outra')$q$);
select pg_temp.try('admin: repoint image file', 'blocked', $q$update public.product_images set storage_path = 'products/x.jpg'$q$);
select pg_temp.try('admin: edit image alt', 'allowed rows=1', $q$update public.product_images set alt = 'Foto nova', position = 1 where product_id = '00000000-0000-0000-0000-00000000a001'$q$);
select pg_temp.try('admin: edit settings', 'allowed rows=1', 'update public.store_settings set pix_discount_percent = 7');
select pg_temp.try('admin: change settings row key', 'blocked', 'update public.store_settings set id = false');
select pg_temp.try('admin: backdate settings', 'blocked', $q$update public.store_settings set updated_at = now() - interval '1 year'$q$);
select pg_temp.try('admin: edit delivery settings', 'allowed rows=1', $q$update public.store_settings set origin_zip = '01310100', local_delivery_radius_km = 20, local_delivery_cutoff = '15:30'$q$);
select pg_temp.try('admin: write CEP cache', 'blocked', $q$insert into public.cep_locations (cep, state) values ('99999998', 'SP')$q$);
select pg_temp.try('admin: create coupon', 'allowed rows=1', $q$insert into public.coupons (code, discount_type, discount_value, ends_at) values ('PAINEL5', 'fixed', 500, now() + interval '1 day')$q$);
select pg_temp.try('admin: coupon with preset usage', 'blocked', $q$insert into public.coupons (code, discount_type, discount_value, redemptions_count) values ('PAINEL6', 'fixed', 500, 3)$q$);
select pg_temp.try('admin: delete own account', 'blocked', 'select public.delete_my_account()');
select pg_temp.try('admin: add internal note', 'allowed rows=1', $q$insert into public.order_notes (order_id, notes) values ('00000000-0000-0000-0000-0000000000d1', 'Nota interna')$q$);
reset role;

-- Stock alerts ("avise-me"): the server signs up, an admin restock hands them over once ---------
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","aal":"aal2","app_metadata":{}}';
select pg_temp.val('admin: sell out TST-1', '0', $q$select public.adjust_stock('00000000-0000-0000-0000-00000000b001', -5)::text$q$);
reset role;
set local role service_role;
select pg_temp.val('server: alert for sold-out variant', 'ok', $q$select public.request_stock_alert('00000000-0000-0000-0000-00000000b001', ' Ana@Example.com ')$q$);
select pg_temp.val('server: same alert again', 'ok', $q$select public.request_stock_alert('00000000-0000-0000-0000-00000000b001', 'ana@example.com')$q$);
select pg_temp.val('server: alerts stored once, lowercased', '1', $q$select count(*)::text from public.stock_alerts where email = 'ana@example.com'$q$);
select pg_temp.val('server: alert with bad e-mail', 'invalid_email', $q$select public.request_stock_alert('00000000-0000-0000-0000-00000000b001', 'nao-e-email')$q$);
select pg_temp.val('server: alert for a draft product', 'not_found', $q$select public.request_stock_alert('00000000-0000-0000-0000-00000000b002', 'ana@example.com')$q$);
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","aal":"aal2","app_metadata":{}}';
select pg_temp.val('admin: nothing to send while sold out', '0', 'select count(*)::text from public.take_stock_alerts()');
select pg_temp.val('admin: restock TST-1', '5', $q$select public.adjust_stock('00000000-0000-0000-0000-00000000b001', 5)::text$q$);
select pg_temp.val('admin: takes the alert once', '1', 'select count(*)::text from public.take_stock_alerts()');
select pg_temp.val('admin: taken alerts are gone', '0', 'select count(*)::text from public.take_stock_alerts()');
reset role;
set local role service_role;
select pg_temp.val('server: alert for in-stock variant', 'in_stock', $q$select public.request_stock_alert('00000000-0000-0000-0000-00000000b001', 'ana@example.com')$q$);
reset role;

-- Payment integration (service role) ---------------------------------------------------
set local role service_role;
select pg_temp.try('server: mark order paid', 'allowed rows=1', $q$update public.orders set status = 'paid' where id = '00000000-0000-0000-0000-0000000000d1'$q$);
select pg_temp.try('server: skip to delivered', 'blocked', $q$update public.orders set status = 'delivered' where id = '00000000-0000-0000-0000-0000000000d1'$q$);
select pg_temp.try('server: edit audit log', 'blocked', $q$update public.audit_log set action = 'X'$q$);
select pg_temp.try('server: delete audit log', 'blocked', 'delete from public.audit_log');
select pg_temp.try('server: delete stock movement', 'blocked', 'delete from public.stock_movements');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","aal":"aal2","app_metadata":{}}';
select pg_temp.try('admin: paid -> preparing', 'allowed rows=1', $q$update public.orders set status = 'preparing' where id = '00000000-0000-0000-0000-0000000000d1'$q$);
select pg_temp.try('admin: cancel paid order (needs refund via gateway)', 'blocked', $q$update public.orders set status = 'canceled' where id = '00000000-0000-0000-0000-0000000000d1'$q$);
select pg_temp.try('admin: ship without tracking', 'blocked', $q$update public.orders set status = 'shipped' where id = '00000000-0000-0000-0000-0000000000d1'$q$);
select pg_temp.try('admin: ship with tracking', 'allowed rows=1', $q$update public.orders set status = 'shipped', shipping_tracking_code = 'BR123456789BR' where id = '00000000-0000-0000-0000-0000000000d1'$q$);
select pg_temp.try('admin: cancel shipped order', 'blocked', $q$update public.orders set status = 'canceled' where id = '00000000-0000-0000-0000-0000000000d1'$q$);
select pg_temp.try('admin: local delivery leaves without tracking', 'allowed rows=1', $q$update public.orders set status = 'shipped' where id = '00000000-0000-0000-0000-0000000000d3'$q$);
select pg_temp.try('admin: turn local order into carrier', 'blocked', $q$update public.orders set shipping_method = 'standard' where id = '00000000-0000-0000-0000-0000000000d3'$q$);
reset role;

-- Account deletion (LGPD): the user and personal data go, nothing else ---------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}';
select pg_temp.try('customer without orders: delete account', 'allowed rows=1', 'select public.delete_my_account()');
reset role;
select pg_temp.val('deleted account leaves no user or profile', '0', $q$select (select count(*) from auth.users where id = '44444444-4444-4444-4444-444444444444') + (select count(*) from public.profiles where id = '44444444-4444-4444-4444-444444444444') || ''$q$);

-- Access revoked immediately when removed from the allow-list -------------------------------
delete from private.admin_users where user_id = '22222222-2222-2222-2222-222222222222';
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","aal":"aal2","app_metadata":{}}';
select pg_temp.try('revoked admin: insert category', 'blocked', $q$insert into public.categories (slug, name) values ('revogado', 'Revogado')$q$);
reset role;

-- Ledger integrity -------------------------------------------------------------------------
select pg_temp.try('delete variant with stock history', 'blocked', $q$delete from public.product_variants where id = '00000000-0000-0000-0000-00000000b001'$q$);
select pg_temp.val('audit rows for admin category insert', '1', $q$select count(*)::text from public.audit_log where table_name = 'categories' and actor_id = '22222222-2222-2222-2222-222222222222'$q$);

-- Checkout: prices, stock and payments come only from the database -------------------------
update public.store_settings set pix_discount_percent = 5, free_shipping_threshold_cents = null, max_installments = 6, min_installment_cents = 3000;
select pg_temp.try('settings: more interest-free installments than the maximum', 'blocked', 'update public.store_settings set interest_free_installments = 7');
update public.shipping_rates set price_cents = 1990 where region = 'SE';
update public.store_settings set origin_zip = '01310100', local_delivery_enabled = true, local_delivery_radius_km = 25,
  local_delivery_price_cents = 1500, pickup_enabled = true, pickup_address = 'Av. Paulista, 1000';
select pg_temp.try('settings: local delivery without stock CEP', 'blocked', 'update public.store_settings set origin_zip = null');
select pg_temp.try('settings: pickup without address', 'blocked', 'update public.store_settings set pickup_address = null');
insert into public.addresses (id, user_id, recipient_name, zip_code, street, number, district, city, state) values
  ('00000000-0000-0000-0000-0000000000e3', '33333333-3333-3333-3333-333333333333', 'Outro', '01001000', 'Rua B', '2', 'Centro', 'São Paulo', 'SP');
create function pg_temp.cart(qty int, variant text default 'b001') returns jsonb language sql as
  $$ select jsonb_build_array(jsonb_build_object('variant_id', '00000000-0000-0000-0000-00000000' || variant, 'quantity', qty)) $$;
grant execute on function pg_temp.cart(int, text) to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select pg_temp.val('quote: pix, no address', '1900', $q$select public.quote_order(pg_temp.cart(2), null, 'pix') ->> 'total_cents'$q$);
select pg_temp.val('quote: coupon + pix + SE shipping', '3700', $q$select public.quote_order(pg_temp.cart(2), (select id from public.addresses limit 1), 'pix', ' segredo10 ') ->> 'total_cents'$q$);
select pg_temp.val('quote: unknown coupon', 'coupon_invalid', $q$select public.quote_order(pg_temp.cart(1), null, 'credit_card', 'NAOEXISTE') #>> '{problems,0,problem}'$q$);
select pg_temp.val('quote: draft product', 'unavailable', $q$select public.quote_order(pg_temp.cart(1, 'b002'), null, 'pix') #>> '{problems,0,problem}'$q$);
select pg_temp.val('quote: more than stock', 'insufficient_stock', $q$select public.quote_order(pg_temp.cart(6), null, 'pix') #>> '{problems,0,problem}'$q$);
select pg_temp.val('quote: someone else''s address', 'address_not_found', $q$select public.quote_order(pg_temp.cart(1), '00000000-0000-0000-0000-0000000000e3', 'pix') #>> '{problems,0,problem}'$q$);
select pg_temp.try('quote: duplicated variant', 'blocked', $q$select public.quote_order(pg_temp.cart(1) || pg_temp.cart(1), null, 'pix')$q$);
select pg_temp.try('quote: zero quantity', 'blocked', $q$select public.quote_order(pg_temp.cart(0), null, 'pix')$q$);
select pg_temp.try('customer: call private.price_order', 'blocked', $q$select private.price_order(auth.uid(), pg_temp.cart(1), null, 'pix', null, 'standard', null)$q$);
select pg_temp.try('customer: call private.shipping_options', 'blocked', $q$select private.shipping_options('01001000', 'SP', 0, null, null)$q$);
select pg_temp.val('quote: options near the stock', 'standard,local,pickup', $q$select string_agg(o ->> 'method', ',') from jsonb_array_elements(public.quote_order(pg_temp.cart(1), (select id from public.addresses limit 1), 'pix') -> 'shipping_options') o$q$);
select pg_temp.val('quote: local delivery', '3210', $q$select public.quote_order(pg_temp.cart(2), (select id from public.addresses limit 1), 'pix', 'SEGREDO10', 'local') ->> 'total_cents'$q$);
select pg_temp.val('quote: pickup is free', '1710', $q$select public.quote_order(pg_temp.cart(2), (select id from public.addresses limit 1), 'pix', 'SEGREDO10', 'pickup') ->> 'total_cents'$q$);
select pg_temp.val('estimate: another state gets carrier only', 'standard', $q$select string_agg(o ->> 'method', ',') from jsonb_array_elements(public.estimate_shipping('20040020') -> 'options') o$q$);
reset role;
-- Same-day delivery: motorcycle up to the size limits, car above them.
update public.store_settings set local_moto_max_grams = 50000, local_moto_max_liters = 500, local_car_price_cents = 3000;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select pg_temp.val('quote: small order by motorcycle', '1500/moto', $q$select concat(q ->> 'shipping_cents', '/', q #>> '{shipping_choice,vehicle}') from public.quote_order(pg_temp.cart(2), (select id from public.addresses limit 1), 'pix', null, 'local') q$q$);
reset role;
update public.store_settings set local_moto_max_grams = 1;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select pg_temp.val('quote: heavy order by car', '3000/car', $q$select concat(q ->> 'shipping_cents', '/', q #>> '{shipping_choice,vehicle}') from public.quote_order(pg_temp.cart(2), (select id from public.addresses limit 1), 'pix', null, 'local') q$q$);
reset role;
update public.store_settings set local_moto_max_grams = 50000, local_moto_max_liters = 0.1;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select pg_temp.val('quote: bulky order by car', 'Entrega Flash (carro)', $q$select public.quote_order(pg_temp.cart(2), (select id from public.addresses limit 1), 'pix', null, 'local') #>> '{shipping_choice,service}'$q$);
select pg_temp.try('customer: cheaper car delivery', 'allowed rows=0', 'update public.store_settings set local_car_price_cents = 0');
reset role;
update public.store_settings set local_moto_max_grams = 2000, local_moto_max_liters = 12;
-- Carrier quote (Melhor Envio) cached by the server for cart(2) to customer 1's CEP.
insert into public.shipping_quotes (zip, origin_zip, items, services, expires_at) values ('01001000', '01310100', private.cart_key(pg_temp.cart(2)),
  '[{"id":2,"service":"Correios SEDEX","price_cents":4230,"min_days":1,"max_days":2},{"id":1,"service":"Correios PAC","price_cents":2490,"min_days":5,"max_days":7}]', now() + interval '1 hour');
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select pg_temp.try('customer: read carrier quotes', 'blocked', 'select * from public.shipping_quotes');
select pg_temp.val('quote: carrier services, cheapest first', 'Correios PAC,Correios SEDEX', $q$select string_agg(o ->> 'service', ',') from jsonb_array_elements(public.quote_order(pg_temp.cart(2), (select id from public.addresses limit 1), 'pix') -> 'shipping_options') o where o ->> 'method' = 'standard'$q$);
select pg_temp.val('quote: cheapest carrier by default', '2490/true', $q$select concat(q ->> 'shipping_cents', '/', q ->> 'carrier_quoted') from public.quote_order(pg_temp.cart(2), (select id from public.addresses limit 1), 'pix') q$q$);
select pg_temp.val('quote: chosen carrier service', '4230', $q$select public.quote_order(pg_temp.cart(2), (select id from public.addresses limit 1), 'pix', null, 'standard', 2) ->> 'shipping_cents'$q$);
select pg_temp.val('quote: unknown carrier service', 'shipping_unavailable', $q$select public.quote_order(pg_temp.cart(2), (select id from public.addresses limit 1), 'pix', null, 'standard', 99) #>> '{problems,0,problem}'$q$);
select pg_temp.val('quote: another cart keeps the flat rate', '1990/false', $q$select concat(q ->> 'shipping_cents', '/', q ->> 'carrier_quoted') from public.quote_order(pg_temp.cart(1), (select id from public.addresses limit 1), 'pix') q$q$);
select pg_temp.val('estimate: carrier quote for the item', 'Correios PAC', $q$select public.estimate_shipping('01001000', 2000, pg_temp.cart(2)) #>> '{options,0,service}'$q$);
reset role;
update public.store_settings set free_shipping_threshold_cents = 1000;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select pg_temp.val('quote: free shipping covers the cheapest carrier only', '0,4230', $q$select string_agg(o ->> 'price_cents', ',') from jsonb_array_elements(public.quote_order(pg_temp.cart(2), (select id from public.addresses limit 1), 'pix') -> 'shipping_options') o where o ->> 'method' = 'standard'$q$);
reset role;
update public.store_settings set free_shipping_threshold_cents = null;
update public.shipping_quotes set expires_at = now() - interval '1 minute' where zip = '01001000';
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select pg_temp.val('quote: expired carrier quote falls back to the flat rate', '1990/false', $q$select concat(q ->> 'shipping_cents', '/', q ->> 'carrier_quoted') from public.quote_order(pg_temp.cart(2), (select id from public.addresses limit 1), 'pix') q$q$);
reset role;
update public.store_settings set local_delivery_radius_km = 1;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select pg_temp.val('quote: local delivery out of range', 'shipping_unavailable', $q$select public.quote_order(pg_temp.cart(1), (select id from public.addresses limit 1), 'pix', null, 'local') #>> '{problems,0,problem}'$q$);
select pg_temp.try('order without CPF', 'blocked', $q$select public.create_order(pg_temp.cart(2), (select id from public.addresses limit 1), 'pix', 'SEGREDO10')$q$);
select pg_temp.try('customer: save CPF', 'allowed rows=1', $q$update public.profiles set document = '52998224725' where id = auth.uid()$q$);
select pg_temp.try('order over stock', 'blocked', $q$select public.create_order(pg_temp.cart(6), (select id from public.addresses limit 1), 'pix')$q$);
select pg_temp.try('order with someone else''s address', 'blocked', $q$select public.create_order(pg_temp.cart(1), '00000000-0000-0000-0000-0000000000e3', 'pix')$q$);
select pg_temp.try('order: local delivery out of range', 'blocked', $q$select public.create_order(pg_temp.cart(1), (select id from public.addresses limit 1), 'pix', null, 'local')$q$);
select pg_temp.try('create order (pix + coupon)', 'allowed rows=1', $q$select public.create_order(pg_temp.cart(2), (select id from public.addresses limit 1), 'pix', 'SEGREDO10')$q$);
select pg_temp.val('order amounts', '2000/200/90/1990/3700', $q$select concat_ws('/', subtotal_cents, discount_cents, payment_discount_cents, shipping_cents, total_cents) from public.orders where status = 'pending_payment'$q$);
select pg_temp.try('customer: record payment', 'blocked', $q$select public.record_payment(id, 'x', 'approved', null, 'pix', 1, total_cents, '{}') from public.orders$q$);
select pg_temp.try('customer: release orders', 'blocked', 'select private.release_expired_orders()');
select pg_temp.try('second pending order (card)', 'allowed rows=1', $q$select public.create_order(pg_temp.cart(1), (select id from public.addresses limit 1), 'credit_card')$q$);
select pg_temp.try('third pending order (card)', 'allowed rows=1', $q$select public.create_order(pg_temp.cart(1), (select id from public.addresses limit 1), 'credit_card')$q$);
select pg_temp.try('fourth pending order', 'blocked', $q$select public.create_order(pg_temp.cart(1), (select id from public.addresses limit 1), 'credit_card')$q$);
reset role;
select pg_temp.val('stock reserved', '1', $q$select stock_quantity::text from public.product_variants where sku = 'TST-1'$q$);
select pg_temp.val('coupon redeemed', '1', $q$select redemptions_count::text from public.coupons where code = 'SEGREDO10'$q$);
create temp table placed as select id, payment_method from public.orders where status = 'pending_payment' and user_id = '11111111-1111-1111-1111-111111111111';
grant select on placed to authenticated, service_role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select pg_temp.val('other customer: cancel order of customer 1', 'false', $q$select public.cancel_order((select id from placed where payment_method = 'pix'))::text$q$);
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select pg_temp.val('customer: cancel own pending order', 'true', $q$select public.cancel_order((select id from placed where payment_method = 'credit_card' limit 1))::text$q$);
reset role;

set local role service_role;
select pg_temp.val('payment: pending Pix', 'recorded', $q$select public.record_payment(id, 'mp-0', 'pending', null, 'pix', 1, 3700, '{}', now() + interval '2 hours') from placed where payment_method = 'pix'$q$);
select pg_temp.val('pending Pix keeps stock until its deadline', 'true', $q$select (expires_at > now() + interval '90 minutes')::text from public.orders where id = (select id from placed where payment_method = 'pix')$q$);
select pg_temp.val('payment: wrong amount', 'mismatch', $q$select public.record_payment(id, 'mp-1', 'approved', null, 'pix', 1, 100, '{}') from placed where payment_method = 'pix'$q$);
select pg_temp.val('payment: approved', 'paid', $q$select public.record_payment(id, 'mp-2', 'approved', null, 'pix', 1, 3700, '{}') from placed where payment_method = 'pix'$q$);
select pg_temp.val('payment: repeated notification', 'already_paid', $q$select public.record_payment(id, 'mp-2', 'approved', null, 'pix', 1, 3700, '{}') from placed where payment_method = 'pix'$q$);
select pg_temp.try('payment: stale pending after approval', 'allowed rows=1', $q$select public.record_payment(id, 'mp-2', 'pending', null, 'pix', 1, 3700, '{}') from placed where payment_method = 'pix'$q$);
select pg_temp.val('settled payment never reopens', 'approved', $q$select status from public.payments where provider_payment_id = 'mp-2'$q$);
select pg_temp.val('payment: second approved payment', 'needs_refund', $q$select public.record_payment(id, 'mp-3', 'approved', null, 'pix', 1, 3700, '{}') from placed where payment_method = 'pix'$q$);
select pg_temp.val('payment: refund of the duplicate', 'recorded', $q$select public.record_payment(id, 'mp-3', 'refunded', null, 'pix', 1, 3700, '{}') from placed where payment_method = 'pix'$q$);
select pg_temp.val('payment: refund of the settling payment', 'refunded', $q$select public.record_payment(id, 'mp-2', 'refunded', null, 'pix', 1, 3700, '{}') from placed where payment_method = 'pix'$q$);
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select pg_temp.val('customer: reads own payments', '4', 'select count(*)::text from public.payments');
select pg_temp.try('customer: edit own payment', 'blocked', $q$update public.payments set status = 'approved'$q$);
select pg_temp.val('customer: reads internal notes of own order', '0', 'select count(*)::text from public.order_notes');
select pg_temp.try('customer: add note to own order', 'blocked', $q$insert into public.order_notes (order_id, notes) values ('00000000-0000-0000-0000-0000000000d1', 'x')$q$);
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select pg_temp.val('other customer: reads payments of customer 1', '0', 'select count(*)::text from public.payments');
reset role;
update public.orders set expires_at = now() - interval '1 hour' where id in (select id from placed) and status = 'pending_payment';
select pg_temp.val('expired orders released', '1', 'select private.release_expired_orders()::text');
select pg_temp.val('stock fully restored', '5', $q$select stock_quantity::text from public.product_variants where sku = 'TST-1'$q$);
select pg_temp.val('stock ledger balances', '0', $q$select sum(delta)::text from public.stock_movements where order_id in (select id from placed)$q$);

-- Back to the order number it was at (see the top of the file).
select setval('public.orders_number_seq', last_value, is_called) from seq_before;

select n, test, expect, outcome,
  case
    when expect = 'blocked' then outcome like 'blocked%'
    when expect like 'allowed%' then outcome = expect
    else outcome = expect
  end as ok
from results order by n;
rollback;
