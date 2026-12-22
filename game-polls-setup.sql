create table public.game_polls (
 id bigint generated always as identity primary key,
 game text not null check (char_length(game) between 1 and 150),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 question text not null check (char_length(question) between 1 and 200),
 options text[] not null check (array_length(options,1) between 2 and 4),
 created_at timestamptz not null default now()
);
create table public.game_poll_votes (
 poll_id bigint not null references public.game_polls(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 choice integer not null check (choice between 1 and 4),
 primary key (poll_id,user_id)
);
alter table public.game_polls enable row level security;
alter table public.game_poll_votes enable row level security;
grant select on public.game_polls,public.game_poll_votes to anon,authenticated;
grant insert on public.game_polls,public.game_poll_votes to authenticated;
grant delete on public.game_polls to authenticated;
grant usage on sequence public.game_polls_id_seq to authenticated;
create policy polls_read on public.game_polls for select using (true);
create policy polls_create on public.game_polls for insert to authenticated with check (user_id=auth.uid());
create policy polls_delete on public.game_polls for delete to authenticated using (user_id=auth.uid());
create policy votes_read on public.game_poll_votes for select using (true);
create policy votes_create on public.game_poll_votes for insert to authenticated with check (user_id=auth.uid() and exists (select 1 from public.game_polls p where p.id=poll_id and choice<=array_length(p.options,1)));

-- Optional image for a poll (also run this on existing installations)
alter table public.game_polls add column if not exists image_url text;
