-- GamingWorld Phase 2: read-only privacy and security audit
-- Run in Supabase Dashboard -> SQL Editor.
-- This script only reads database metadata; it does not change your project.

-- 1. Tables and whether Row Level Security (RLS) is enabled.
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
order by c.relname;

-- 2. Every policy on public tables and Supabase Storage objects.
select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual as using_expression,
  with_check
from pg_policies
where schemaname in ('public', 'storage')
order by schemaname, tablename, policyname;

-- 3. Storage buckets and whether uploaded files are publicly accessible.
select
  id,
  name,
  public as is_public,
  file_size_limit,
  allowed_mime_types
from storage.buckets
order by name;

-- 4. Grants to anonymous and signed-in users on public tables/views.
select
  table_schema,
  table_name,
  grantee,
  privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon', 'authenticated')
order by table_name, grantee, privilege_type;

-- 5. SECURITY DEFINER functions (review these carefully).
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments,
  p.prosecdef as security_definer,
  p.proconfig as function_settings
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public')
  and p.prosecdef = true
order by p.proname;

-- 6. Confirm the policy acceptance trigger is installed.
select
  trigger_name,
  event_object_schema,
  event_object_table,
  action_timing,
  event_manipulation,
  action_statement
from information_schema.triggers
where trigger_schema = 'auth'
  and event_object_table = 'users'
  and trigger_name = 'on_auth_user_created_record_gw_policy';
