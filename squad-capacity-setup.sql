-- Run once after squad-requests-setup.sql
create or replace function public.squad_slots_remaining(target bigint)
returns integer language sql stable security definer set search_path = '' as $$
 select greatest(0, s.slots - (select count(*)::integer from public.squad_requests r where r.squad_id=s.id and r.status='accepted'))
 from public.squad_posts s where s.id=target;
$$;
revoke all on function public.squad_slots_remaining(bigint) from public;
grant execute on function public.squad_slots_remaining(bigint) to anon, authenticated;
create or replace function public.guard_squad_capacity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare capacity integer; used integer;
begin
 select s.slots into capacity from public.squad_posts s where s.id=NEW.squad_id for update;
 if not found then raise exception 'Squad not found'; end if;
 if TG_OP='UPDATE' then
   if OLD.status <> 'pending' then raise exception 'Request already decided'; end if;
 end if;
 if TG_OP='INSERT' or NEW.status='accepted' then
   select count(*) into used from public.squad_requests r where r.squad_id=NEW.squad_id and r.status='accepted';
   if used >= capacity then raise exception 'Squad is full'; end if;
 end if;
 return NEW;
end;
$$;
revoke all on function public.guard_squad_capacity() from public;
drop trigger if exists squad_capacity_guard on public.squad_requests;
create trigger squad_capacity_guard before insert or update on public.squad_requests
 for each row execute function public.guard_squad_capacity();
