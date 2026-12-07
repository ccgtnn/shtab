begin;
-- Latest main sleep by logical wake day, using the same target as private.game_day.
create function private.game_sleep_streak(p_day date,p_timezone text,p_boundary integer,p_target time)
returns integer language sql stable security invoker set search_path='' as $$
 with nights as (
  select distinct on (public.logical_date(s.wake_at,p_timezone,p_boundary))
   public.logical_date(s.wake_at,p_timezone,p_boundary) as day,s.bed_at,s.wake_at,s.tz
  from public.sleep s
  where s.user_id=auth.uid() and s.deleted_at is null and s.is_main and s.wake_at is not null
   and isfinite(s.wake_at) and public.logical_date(s.wake_at,p_timezone,p_boundary)<=p_day
  order by public.logical_date(s.wake_at,p_timezone,p_boundary),s.wake_at desc,s.id
 ), ideal as (
  select day,row_number() over(order by day desc) as rn
  from nights
  where isfinite(bed_at) and (bed_at at time zone tz)<=((wake_at at time zone tz)::date+p_target
    -case when p_target>=time '12:00' then interval '1 day' else interval '0' end)
 )
 select count(*)::integer from ideal where p_day-day=rn-1;
$$;
revoke all on function private.game_sleep_streak(date,text,integer,time) from public,anon,authenticated,service_role;

-- Same public signature, ACL and AI guard.
create or replace function public.game_feed() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c record;
begin
 if public.request_client_id() is not null then
  raise exception 'AI connections are read-only' using errcode='42501';
 end if;
 select * into c from public.shtab_clock();
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 return jsonb_build_object('server_now_ms',floor(extract(epoch from now())*1000)::bigint,
  'today',private.game_day(c.today,c.timezone,c.boundary,c.target_bedtime)||jsonb_build_object('sleep_streak',private.game_sleep_streak(c.today,c.timezone,c.boundary,c.target_bedtime)),
  'yesterday',private.game_day(c.today-1,c.timezone,c.boundary,c.target_bedtime)||jsonb_build_object('sleep_streak',private.game_sleep_streak(c.today-1,c.timezone,c.boundary,c.target_bedtime)));
end;
$$;
commit;
