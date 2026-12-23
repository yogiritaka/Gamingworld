-- Run this migration ONCE after weekly-challenges.sql has already been installed.
-- It adds automatic weekly selection, screenshot checks, points and leaderboards.

-- Safe to run after the original weekly-challenges.sql migration.
alter table public.weekly_challenges
 add column if not exists status text not null default 'pending'
   check (status in ('pending','active','completed')),
 add column if not exists selected_at timestamptz,
 add column if not exists completed_at timestamptz;
alter table public.challenge_entries
 add column if not exists status text not null default 'approved'
   check (status in ('pending','approved','rejected')),
 add column if not exists points_awarded integer not null default 0;
alter table public.challenge_votes
 add column if not exists created_at timestamptz not null default now();

create table if not exists public.challenge_points (
 user_id uuid primary key references auth.users(id) on delete cascade,
 points integer not null default 0,
 updated_at timestamptz not null default now()
);
alter table public.challenge_points enable row level security;
drop policy if exists challenge_points_read on public.challenge_points;
create policy challenge_points_read on public.challenge_points for select using (true);

-- Public Top 10 lifetime points leaderboard.
create or replace view public.challenge_leaderboard as
 select cp.user_id, coalesce(p.username,'Gamer') as username, cp.points,
 row_number() over(order by cp.points desc, cp.updated_at asc) as rank
 from public.challenge_points cp
 left join public.profiles p on p.id=cp.user_id;
grant select on public.challenge_leaderboard to anon, authenticated;

-- Harden submission: server timestamps the post and verifies the uploaded object
-- belongs to the caller in the dedicated bucket.
create or replace function public.submit_challenge(p_challenge uuid,p_screenshot text)
returns void language plpgsql security definer set search_path=public,storage as $$
declare v_path text; v_object storage.objects%rowtype;
begin
 if auth.uid() is null then raise exception 'Login required'; end if;
 if not exists(select 1 from public.weekly_challenges where id=p_challenge and status='active' and starts_at<=now() and ends_at>now()) then raise exception 'Challenge is not active'; end if;
 if p_screenshot not like '%/storage/v1/object/public/challenge-screenshots/%' then raise exception 'Invalid screenshot URL'; end if;
 v_path := split_part(p_screenshot,'/storage/v1/object/public/challenge-screenshots/',2);
 select * into v_object from storage.objects where bucket_id='challenge-screenshots' and name=v_path;
 if not found or (storage.foldername(v_path))[1] <> auth.uid()::text then raise exception 'Screenshot must be uploaded to your own account folder'; end if;
 if coalesce(v_object.metadata->>'mimetype','') not in ('image/png','image/jpeg','image/webp') then raise exception 'Only PNG, JPEG or WebP screenshots are accepted'; end if;
 if coalesce((v_object.metadata->>'size')::bigint,0)>5242880 then raise exception 'Screenshot exceeds 5 MB'; end if;
 insert into public.challenge_entries(challenge_id,user_id,screenshot,posted_at,status)
 values(p_challenge,auth.uid(),p_screenshot,now(),'approved');
end $$;
revoke all on function public.submit_challenge(uuid,text) from public;
grant execute on function public.submit_challenge(uuid,text) to authenticated;

-- One vote per account; voting cannot change after the first vote.
create or replace function public.vote_challenge(p_challenge uuid,p_entry uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'Login required'; end if;
 if not exists(select 1 from public.challenge_entries where id=p_entry and challenge_id=p_challenge and user_id<>auth.uid() and status='approved') then raise exception 'Invalid vote'; end if;
 insert into public.challenge_votes(challenge_id,voter_id,entry_id) values(p_challenge,auth.uid(),p_entry);
end $$;
revoke all on function public.vote_challenge(uuid,uuid) from public;
grant execute on function public.vote_challenge(uuid,uuid) to authenticated;

-- Close expired weekly challenges and award points based on fastest valid post.
-- Points: 1st=100, 2nd=75, 3rd=50, 4th-10th=10.
create or replace function public.finish_expired_weekly_challenges()
returns integer language plpgsql security definer set search_path=public as $$
declare c record; e record; n integer; awarded integer:=0; pts integer;
begin
 for c in select * from public.weekly_challenges where status='active' and ends_at<=now() loop
   n:=0;
   for e in select id,user_id from public.challenge_entries
     where challenge_id=c.id and status='approved'
     order by posted_at asc,id asc limit 10
   loop
     n:=n+1;
     pts:=case n when 1 then 100 when 2 then 75 when 3 then 50 else 10 end;
     insert into public.challenge_points as cp(user_id,points,updated_at)
       values(e.user_id,pts,now())
       on conflict(user_id) do update set points=cp.points+excluded.points,updated_at=now();
     update public.challenge_entries set points_awarded=pts where id=e.id;
     awarded:=awarded+1;
   end loop;
   update public.weekly_challenges set status='completed',completed_at=now() where id=c.id;
 end loop;
 return awarded;
end $$;
revoke all on function public.finish_expired_weekly_challenges() from public;

-- Each Monday UTC: finish last week's challenge, then randomly activate one
-- unselected proposal per game. Challenges last seven days.
create or replace function public.start_weekly_game_challenges()
returns integer language plpgsql security definer set search_path=public as $$
declare g record; chosen uuid; total integer:=0; begin
 perform public.finish_expired_weekly_challenges();
 for g in select distinct game from public.weekly_challenges where status='pending' loop
   select id into chosen from public.weekly_challenges
    where game=g.game and status='pending'
    order by random() limit 1;
   if chosen is not null then
     update public.weekly_challenges
      set status='active',starts_at=date_trunc('week',now()),
          ends_at=date_trunc('week',now())+interval '7 days',selected_at=now()
      where id=chosen;
     total:=total+1;
   end if;
   chosen:=null;
 end loop;
 return total;
end $$;
revoke all on function public.start_weekly_game_challenges() from public;

-- Supabase supports pg_cron. If unavailable, enable it in Database > Extensions
-- then run this schedule statement.
create extension if not exists pg_cron;
select cron.unschedule('gamingworld-weekly-challenges') where exists
 (select 1 from cron.job where jobname='gamingworld-weekly-challenges');
select cron.schedule('gamingworld-weekly-challenges','0 0 * * 1',
 $$select public.start_weekly_game_challenges();$$);

-- Prevent duplicate policy errors when this migration is rerun.
drop policy if exists challenge_screenshot_upload on storage.objects;
create policy challenge_screenshot_upload on storage.objects for insert to authenticated
 with check (bucket_id='challenge-screenshots'
 and (storage.foldername(name))[1]=auth.uid()::text
 and (metadata->>'mimetype') in ('image/png','image/jpeg','image/webp')
);


-- Required SQL privileges for the Supabase browser client.
-- RLS policies still control which rows users can read or write.
grant select on public.weekly_challenges to anon, authenticated;
grant insert on public.weekly_challenges to authenticated;
grant select on public.challenge_entries to anon, authenticated;
grant select on public.challenge_votes to anon, authenticated;
grant select on public.challenge_points to anon, authenticated;
