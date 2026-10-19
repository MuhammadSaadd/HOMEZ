-- Public-read bucket for approved product images. Writes only via the server (service_role bypasses RLS);
-- no storage.objects policies are granted to anon/authenticated for insert/update/delete.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-media', 'product-media', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];
