-- Run in Supabase SQL Editor
create table if not exists public.weekly_challenges (
 id uuid primary key default gen_random_uuid(),
 game text not null, title text not null, description text not null,
 proposed_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 starts_at timestamptz, ends_at timestamptz
);
create table if not exists public.challenge_entries (
 id uuid primary key default gen_random_uuid(),
 challenge_id uuid not null references public.weekly_challenges(id),
 user_id uuid not null references auth.users(id),
 screenshot text not null, posted_at timestamptz not null default now(),
 unique(challenge_id,user_id)
);
create table if not exists public.challenge_votes (
 challenge_id uuid not null references public.weekly_challenges(id),
 voter_id uuid not null references auth.users(id),
 entry_id uuid not null references public.challenge_entries(id),
 primary key(challenge_id,voter_id)
);
alter table public.weekly_challenges enable row level security;
alter table public.challenge_entries enable row level security;
alter table public.challenge_votes enable row level security;
create policy challenge_read on public.weekly_challenges for select using (true);
create policy challenge_propose on public.weekly_challenges for insert to authenticated
 with check (proposed_by=auth.uid() and starts_at is null and ends_at is null);
create policy entry_read on public.challenge_entries for select using (true);
create policy vote_read on public.challenge_votes for select using (true);
-- Entries are inserted only by this function; the server assigns the timestamp.
create or replace function public.submit_challenge(p_challenge uuid,p_screenshot text)
returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'Login required'; end if;
 if not exists(select 1 from weekly_challenges where id=p_challenge and starts_at<=now() and ends_at>now()) then raise exception 'Challenge is not active'; end if;
 if p_screenshot not like '%/storage/v1/object/public/challenge-screenshots/%' then raise exception 'Invalid screenshot'; end if;
 insert into challenge_entries(challenge_id,user_id,screenshot) values(p_challenge,auth.uid(),p_screenshot);
end $$;
revoke all on function public.submit_challenge(uuid,text) from public;
grant execute on function public.submit_challenge(uuid,text) to authenticated;
create or replace function public.vote_challenge(p_challenge uuid,p_entry uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'Login required'; end if;
 if not exists(select 1 from challenge_entries where id=p_entry and challenge_id=p_challenge and user_id<>auth.uid()) then raise exception 'Invalid vote'; end if;
 insert into challenge_votes values(p_challenge,auth.uid(),p_entry);
end $$;
revoke all on function public.vote_challenge(uuid,uuid) from public;
grant execute on function public.vote_challenge(uuid,uuid) to authenticated;
-- Administrator runs this once per week to randomly choose an unused proposal.
-- Choose the game and UTC start/end times before running.
-- update public.weekly_challenges set starts_at='2026-12-28 00:00:00+00',
-- ends_at='2027-01-04 00:00:00+00' where id=(select id from public.weekly_challenges
-- where starts_at is null and game='Minecraft' order by random() limit 1);

-- Public screenshots, uploads restricted to each signed-in user's folder.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('challenge-screenshots','challenge-screenshots',true,5242880,array['image/png','image/jpeg','image/webp'])
on conflict(id) do nothing;
create policy challenge_screenshot_upload on storage.objects for insert to authenticated
with check (bucket_id='challenge-screenshots' and (storage.foldername(name))[1]=auth.uid()::text);
