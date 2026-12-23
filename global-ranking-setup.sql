-- GamingWorld global ranking score update
-- Run ONCE in Supabase SQL Editor after weekly-challenges.sql and weekly-challenges-automation.sql.
-- Completion points + placement points + achievement bonuses are added to challenge_points.
-- Existing points are preserved.

create table if not exists public.ranking_bonus_awards (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  challenge_id uuid not null references public.weekly_challenges(id) on delete cascade,
  bonus_type text not null,
  period_key text not null,
  points integer not null,
  awarded_at timestamptz not null default now(),
  unique(user_id, bonus_type, period_key)
);
alter table public.ranking_bonus_awards enable row level security;
drop policy if exists ranking_bonus_awards_read on public.ranking_bonus_awards;
create policy ranking_bonus_awards_read on public.ranking_bonus_awards for select using (true);
grant select on public.ranking_bonus_awards to anon, authenticated;

-- Placement: 1st 100, 2nd 75, 3rd 50, 4th-10th 15.
-- Every approved completion also earns 20 points.
-- Bonuses: 3 consecutive weekly challenge weeks +15; 4 completed challenges in a month +30;
-- new personal best completion time +10.
create or replace function public.finish_expired_weekly_challenges()
returns integer language plpgsql security definer set search_path=public as $$
declare
  c record;
  e record;
  n integer;
  awarded integer := 0;
  placement_pts integer;
  total_pts integer;
  elapsed_seconds bigint;
  previous_best bigint;
  month_count integer;
  streak_ok boolean;
  month_key text;
  week_key text;
begin
  for c in
    select * from public.weekly_challenges
    where status='active' and ends_at<=now()
    order by starts_at
  loop
    n := 0;
    for e in
      select id,user_id,posted_at
      from public.challenge_entries
      where challenge_id=c.id and status='approved'
      order by posted_at asc,id asc
    loop
      n := n + 1;
      placement_pts := case n when 1 then 100 when 2 then 75 when 3 then 50
                        when 4 then 15 when 5 then 15 when 6 then 15
                        when 7 then 15 when 8 then 15 when 9 then 15
                        when 10 then 15 else 0 end;
      total_pts := 20 + placement_pts;
      elapsed_seconds := greatest(0, floor(extract(epoch from (e.posted_at-c.starts_at)))::bigint);

      -- +15 for submissions in each of the last three consecutive weekly periods.
      streak_ok :=
        exists(select 1 from public.challenge_entries ce
          join public.weekly_challenges wc on wc.id=ce.challenge_id
          where ce.user_id=e.user_id and ce.status='approved'
            and wc.starts_at >= c.starts_at - interval '7 days'
            and wc.starts_at < c.starts_at)
        and exists(select 1 from public.challenge_entries ce
          join public.weekly_challenges wc on wc.id=ce.challenge_id
          where ce.user_id=e.user_id and ce.status='approved'
            and wc.starts_at >= c.starts_at - interval '14 days'
            and wc.starts_at < c.starts_at - interval '7 days');

      if streak_ok then
        week_key := to_char(c.starts_at at time zone 'UTC','IYYY-"W"IW');
        insert into public.ranking_bonus_awards(user_id,challenge_id,bonus_type,period_key,points)
        values(e.user_id,c.id,'three_week_streak',week_key,15)
        on conflict(user_id,bonus_type,period_key) do nothing;
        if found then total_pts := total_pts + 15; end if;
      end if;

      month_key := to_char(c.starts_at at time zone 'UTC','YYYY-MM');
      select count(distinct ce.challenge_id) into month_count
      from public.challenge_entries ce
      join public.weekly_challenges wc on wc.id=ce.challenge_id
      where ce.user_id=e.user_id and ce.status='approved'
        and wc.starts_at >= date_trunc('month',c.starts_at)
        and wc.starts_at < date_trunc('month',c.starts_at) + interval '1 month';
      if month_count >= 4 then
        insert into public.ranking_bonus_awards(user_id,challenge_id,bonus_type,period_key,points)
        values(e.user_id,c.id,'four_monthly_challenges',month_key,30)
        on conflict(user_id,bonus_type,period_key) do nothing;
        if found then total_pts := total_pts + 30; end if;
      end if;

      select min(floor(extract(epoch from (old_entry.posted_at-old_challenge.starts_at)))::bigint)
      into previous_best
      from public.challenge_entries old_entry
      join public.weekly_challenges old_challenge on old_challenge.id=old_entry.challenge_id
      where old_entry.user_id=e.user_id and old_entry.status='approved'
        and old_entry.challenge_id<>c.id
        and old_challenge.starts_at < c.starts_at and old_challenge.game=c.game;
      if previous_best is not null and elapsed_seconds < previous_best then
        insert into public.ranking_bonus_awards(user_id,challenge_id,bonus_type,period_key,points)
        values(e.user_id,c.id,'personal_best',c.id::text,10)
        on conflict(user_id,bonus_type,period_key) do nothing;
        if found then total_pts := total_pts + 10; end if;
      end if;

      insert into public.challenge_points as cp(user_id,points,updated_at)
      values(e.user_id,total_pts,now())
      on conflict(user_id) do update
        set points=cp.points+excluded.points,updated_at=now();

      update public.challenge_entries
      set points_awarded=total_pts
      where id=e.id;
      awarded := awarded + 1;
    end loop;
    update public.weekly_challenges
    set status='completed',completed_at=now()
    where id=c.id;
  end loop;
  return awarded;
end $$;
revoke all on function public.finish_expired_weekly_challenges() from public;

-- Refresh public global leaderboard view with lifetime points.
create or replace view public.challenge_leaderboard as
select cp.user_id, coalesce(p.username,'Gamer') as username, cp.points,
       row_number() over(order by cp.points desc, cp.updated_at asc) as rank
from public.challenge_points cp
left join public.profiles p on p.id=cp.user_id;
grant select on public.challenge_leaderboard to anon, authenticated;
