-- Approved MVP rules: COD only, flat 90 EGP shipping per order, no tax line.
insert into public.store_settings (key, value)
values ('delivery', '{"flat_fee_piastres":9000}'::jsonb)
on conflict (key) do nothing;
