-- Run once in Supabase SQL Editor.
create table if not exists public.squad_posts (
 id bigint generated always as identity primary key,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 game text not null check (char_length(game) between 1 and 100),
 username text not null check (char_length(username) between 1 and 80),
 rank text not null check (char_length(rank) between 1 and 60),
 language text not null check (char_length(language) between 1 and 60),
 availability text not null check (char_length(availability) between 1 and 120),
 slots integer not null check (slots between 1 and 5),
 note text not null default '' check (char_length(note) <= 500),
 created_at timestamptz not null default now()
);
alter table public.squad_posts enable row level security;
grant select on public.squad_posts to anon, authenticated;
grant insert, delete on public.squad_posts to authenticated;
grant usage on sequence public.squad_posts_id_seq to authenticated;
create policy squad_read on public.squad_posts for select using (true);
create policy squad_insert on public.squad_posts for insert to authenticated with check (auth.uid() = user_id);
create policy squad_delete on public.squad_posts for delete to authenticated using (auth.uid() = user_id);
create index if not exists squad_posts_game_created on public.squad_posts (game, created_at desc);
