-- Run after game-polls-setup.sql
alter table public.game_polls add column if not exists image_path text;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('poll-images','poll-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy poll_images_read on storage.objects for select using (bucket_id='poll-images');
create policy poll_images_upload on storage.objects for insert to authenticated
with check (bucket_id='poll-images' and (storage.foldername(name))[1]=auth.uid()::text);
create policy poll_images_delete on storage.objects for delete to authenticated
using (bucket_id='poll-images' and (storage.foldername(name))[1]=auth.uid()::text);
