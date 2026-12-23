-- GamingWorld policy acceptance record
-- Run this entire script in Supabase Dashboard -> SQL Editor.
-- Policy version 1.0 corresponds to the initial Rules & Policies published on 2026-12-23.

create table if not exists public.user_policy_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  policy_version text not null,
  accepted_at timestamptz not null default now(),
  age_confirmed boolean not null check (age_confirmed = true),
  terms_accepted boolean not null check (terms_accepted = true),
  privacy_accepted boolean not null check (privacy_accepted = true),
  community_guidelines_accepted boolean not null check (community_guidelines_accepted = true),
  unique (user_id, policy_version)
);

alter table public.user_policy_acceptances enable row level security;

-- A signed-in player can read only their own acceptance record.
drop policy if exists "Players can read their own policy acceptances"
  on public.user_policy_acceptances;
create policy "Players can read their own policy acceptances"
  on public.user_policy_acceptances
  for select
  to authenticated
  using (auth.uid() = user_id);

grant select on public.user_policy_acceptances to authenticated;
revoke all on public.user_policy_acceptances from anon;

-- No client-side insert, update, or delete policies are created.
-- The trusted database trigger below writes the acceptance record at account creation.

create or replace function public.record_gamingworld_policy_acceptance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  signup_data jsonb := new.raw_user_meta_data;
  accepted_version text;
begin
  if coalesce(signup_data ->> 'gamingworld_age_confirmed', 'false') <> 'true'
     or coalesce(signup_data ->> 'gamingworld_terms_accepted', 'false') <> 'true'
     or coalesce(signup_data ->> 'gamingworld_privacy_accepted', 'false') <> 'true'
     or coalesce(signup_data ->> 'gamingworld_community_guidelines_accepted', 'false') <> 'true' then
    raise exception 'GamingWorld age confirmation and policy acceptance are required.';
  end if;

  accepted_version := signup_data ->> 'gamingworld_policy_version';
  if accepted_version is distinct from '1.0' then
    raise exception 'A valid GamingWorld policy version is required.';
  end if;

  insert into public.user_policy_acceptances (
    user_id,
    policy_version,
    age_confirmed,
    terms_accepted,
    privacy_accepted,
    community_guidelines_accepted
  ) values (
    new.id,
    accepted_version,
    true,
    true,
    true,
    true
  )
  on conflict (user_id, policy_version) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_record_gw_policy
  on auth.users;
create trigger on_auth_user_created_record_gw_policy
  after insert on auth.users
  for each row
  execute function public.record_gamingworld_policy_acceptance();

-- Keep the trigger function unavailable as a direct client-callable RPC.
revoke all on function public.record_gamingworld_policy_acceptance() from public, anon, authenticated;
