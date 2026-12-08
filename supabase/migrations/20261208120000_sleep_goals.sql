begin;
-- Pure scoring policy. Local targets are anchored to the wake calendar night;
-- duration penalties use elapsed instants, including DST transitions.
create function public.sleep_score_with_goals(p_bed timestamptz,p_wake timestamptz,p_tz text,p_bed_goal time,p_wake_goal time)
returns numeric language plpgsql immutable strict security invoker set search_path='' as $$
declare
 c_min_sleep_hours constant numeric:=7;
 c_penalty_minutes constant numeric:=30;
 b timestamp; w timestamp; bed_goal timestamp; wake_goal timestamp;
 bed_points numeric; wake_points numeric; elapsed_minutes numeric;
begin
 if not isfinite(p_bed) or not isfinite(p_wake) or p_wake<=p_bed then return 0.0; end if;
 b:=p_bed at time zone p_tz; w:=p_wake at time zone p_tz;
 bed_goal:=w::date+p_bed_goal-case when p_bed_goal>=time '12:00' then interval '1 day' else interval '0' end;
 wake_goal:=w::date+p_wake_goal;
 elapsed_minutes:=extract(epoch from (p_wake-p_bed))/60;
 bed_points:=greatest(0,5-greatest(0,extract(epoch from (b-bed_goal))/60)/c_penalty_minutes);
 wake_points:=greatest(0,5-greatest(0,extract(epoch from (w-wake_goal))/60)/c_penalty_minutes
   -greatest(0,c_min_sleep_hours*60-elapsed_minutes)/c_penalty_minutes);
 return round(bed_points+wake_points,1);
end;
$$;
alter function public.sleep_score_with_goals(timestamptz,timestamptz,text,time,time) owner to postgres;
revoke all on function public.sleep_score_with_goals(timestamptz,timestamptz,text,time,time) from public,anon,service_role;
grant execute on function public.sleep_score_with_goals(timestamptz,timestamptz,text,time,time) to authenticated;
-- Preserve effective execution for a legacy service caller, if granted. The
-- helper is pure and cannot read settings or any other owner data.
do $$ begin
 if has_function_privilege('service_role','public.sleep_score(timestamptz,timestamptz,text)','EXECUTE') then
   grant execute on function public.sleep_score_with_goals(timestamptz,timestamptz,text,time,time) to service_role;
 end if;
end $$;

-- CREATE OR REPLACE retains the original signature, owner and ACL.
create or replace function public.sleep_score(p_bed timestamptz,p_wake timestamptz,p_tz text)
returns numeric language plpgsql stable strict security invoker set search_path='' as $$
declare bed_goal time; wake_goal time;
begin
 if public.request_client_id() is not null and current_user <> 'postgres' then
   raise exception 'AI connection is not active' using errcode='42501';
 end if;
 select s.target_bedtime,s.target_wake into bed_goal,wake_goal from public.settings s where s.user_id=auth.uid();
 return public.sleep_score_with_goals(p_bed,p_wake,p_tz,coalesce(bed_goal,time '23:00'),coalesce(wake_goal,time '09:00'));
end;
$$;

-- Preserve every accumulated invoker guard and grant in the live ring function.
do $migration$
declare fn regprocedure:='public.today_rings(date)'::regprocedure; src text; patched text; a integer; b integer;
begin
 select prosrc into strict src from pg_catalog.pg_proc where oid=fn;
 a:=position('s as (select greatest(0,least(1,1-extract(epoch' in src);
 b:=position('due as (select * from public.trackers_due(p_date))' in src);
 if a=0 or b<=a then raise exception 'Missing ring sleep anchors'; end if;
 patched:=substr(src,1,a-1)||$body$s as (select public.sleep_score(s.bed_at,s.wake_at,s.tz)/10 value
   from public.sleep s,c where s.user_id=c.user_id and s.date=p_date and s.is_main and s.deleted_at is null),
 $body$||substr(src,b);
 execute replace(pg_catalog.pg_get_functiondef(fn),src,patched);
end;
$migration$;

create or replace function public.overview_sleep(p_from date,p_to date)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare c record; s record; segments jsonb; b numeric; w numeric; goal numeric; duration numeric; wake_goal numeric; rows jsonb:='[]';
begin
  if public.request_client_id() is not null and current_user <> 'postgres' then
    raise exception 'AI connection is not active' using errcode = '42501';
  end if;
  select * into c from public.shtab_clock();
  if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to)
     or p_to < p_from or p_to - p_from > 399 then
    raise exception 'Sleep range must contain 1 to 400 dates' using errcode='22023';
  end if;
 for s in select sl.*,extract(epoch from ((sl.bed_at at time zone sl.tz)-(sl.date-1)::timestamp))/60 bed_minute,
   extract(epoch from ((sl.wake_at at time zone sl.tz)-(sl.date-1)::timestamp))/60 wake_minute
 from public.sleep sl where sl.user_id=c.user_id and sl.date between p_from and p_to and sl.is_main and sl.deleted_at is null order by sl.date
 loop
 segments:='[]'::jsonb; duration:=null;
 if s.bed_at is not null and s.wake_at is not null then
   b:=greatest(1260,least(2160,s.bed_minute)); w:=greatest(1260,least(2160,s.wake_minute));
   goal:=extract(epoch from c.target_bedtime)/60+case when c.target_bedtime<time '12:00' then 1440 else 0 end;
   wake_goal:=greatest(1260,least(2160,1440+extract(epoch from coalesce((select st.target_wake from public.settings st where st.user_id=c.user_id),time '09:00'))/60));
   duration:=extract(epoch from (s.wake_at-s.bed_at))/60;
   if s.bed_minute<=goal then
     segments:=segments||jsonb_build_array(jsonb_build_object('from',b,'to',greatest(b,least(w,wake_goal)),'tone','green'));
   else
     segments:=segments||jsonb_build_array(jsonb_build_object('from',greatest(1260,least(2160,goal)),'to',b,'tone','red'),
       jsonb_build_object('from',b,'to',greatest(b,least(w,wake_goal)),'tone','gray'));
   end if;
   segments:=segments||jsonb_build_array(jsonb_build_object('from',greatest(b,wake_goal),'to',greatest(greatest(b,wake_goal),w),'tone','blue'));
 end if;
 rows:=rows||jsonb_build_array(jsonb_build_object('date',s.date,'sleep',to_jsonb(s)||jsonb_build_object('duration_minutes',duration,'score',public.sleep_score(s.bed_at,s.wake_at,s.tz),'target_bedtime',c.target_bedtime,'target_wake',coalesce((select st.target_wake from public.settings st where st.user_id=c.user_id),time '09:00'),'segments',segments)));
 end loop;
 return rows;
end;
$$;
alter function public.overview_sleep(date,date) owner to postgres;
revoke all on function public.overview_sleep(date,date) from public,anon,service_role;
grant execute on function public.overview_sleep(date,date) to authenticated;


-- Today uses overview_sleep for the exact same score and ribbon segments.
do $migration$
declare fn regprocedure:='public.today_snapshot(date)'::regprocedure; src text; patched text;
 anchor text:=$a$'target_bedtime',c.target_bedtime$a$;
begin
 select prosrc into strict src from pg_catalog.pg_proc where oid=fn;
 if position(anchor in src)=0 then raise exception 'Missing Today settings anchor'; end if;
 patched:=replace(src,anchor,anchor||$a$,'target_wake',coalesce((select st.target_wake from public.settings st where st.user_id=c.user_id),time '09:00')$a$);
 execute replace(pg_catalog.pg_get_functiondef(fn),src,patched);
end;
$migration$;
commit;
