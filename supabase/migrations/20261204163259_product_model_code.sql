-- The maker's code of a product (Rigel "165A"), shown as a tag on the product page instead of in
-- the name. Covered by the table-level grants and the products policies (public reads active,
-- admins write).
alter table public.products
  add column model_code text check (model_code ~ '^[A-Za-z0-9][A-Za-z0-9./ -]{0,19}$');
