-- Run in Supabase SQL Editor after squad-setup.sql
create table if not exists public.squad_requests (
 id bigint generated always as identity primary key,
 squad_id bigint not null references public.squad_posts(id) on delete cascade,
 requester_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 status text not null default 'pending' check (status in ('pending','accepted','rejected')),
 created_at timestamptz not null default now(),
 unique(squad_id, requester_id)
);
alter table public.squad_requests enable row level security;
grant select, insert on public.squad_requests to authenticated;
grant update(status) on public.squad_requests to authenticated;
grant usage on sequence public.squad_requests_id_seq to authenticated;
create policy squad_request_read on public.squad_requests for select to authenticated using
 (requester_id = auth.uid() or exists (select 1 from public.squad_posts s where s.id = squad_id and s.user_id = auth.uid()));
create policy squad_request_insert on public.squad_requests for insert to authenticated with check
 (requester_id = auth.uid() and status = 'pending' and exists (select 1 from public.squad_posts s where s.id = squad_id and s.user_id <> auth.uid()));
create policy squad_request_update on public.squad_requests for update to authenticated using
 (exists (select 1 from public.squad_posts s where s.id = squad_id and s.user_id = auth.uid()))
 with check (status in ('accepted','rejected') and exists (select 1 from public.squad_posts s where s.id = squad_id and s.user_id = auth.uid()));
