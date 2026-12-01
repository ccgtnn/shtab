-- V2-A is additive. Reuse settings.target_weight (numeric(5,1), default 80).
alter table public.settings add column weight_tracker_id uuid;
alter table public.settings add constraint settings_weight_tracker_owner_fk
 foreign key (weight_tracker_id,user_id) references public.trackers(id,user_id);

create function public.sleep_score(p_bed timestamptz,p_wake timestamptz,p_tz text)
returns numeric language plpgsql immutable strict security invoker set search_path = '' as $$
declare
 c_ideal_min_hours constant numeric:=7.5;
 c_ideal_max_hours constant numeric:=9;
 c_zero_min_hours constant numeric:=4;
 c_zero_max_hours constant numeric:=12;
 c_target_midpoint constant time:=time '03:15';
 c_midpoint_grace_minutes constant numeric:=30;
 c_minutes_per_penalty_point constant numeric:=30;
 c_max_penalty constant numeric:=4;
 c_max_score constant numeric:=10;
 c_day_minutes constant numeric:=1440;
 v_hours numeric; v_multiplier numeric; v_midpoint numeric; v_target numeric; v_deviation numeric; v_penalty numeric;
begin
 if not isfinite(p_bed) or not isfinite(p_wake) or p_wake<=p_bed then return 0.0; end if;
 v_hours:=extract(epoch from (p_wake-p_bed))/3600;
 v_multiplier:=case
  when v_hours<=c_zero_min_hours or v_hours>=c_zero_max_hours then 0
  when v_hours<c_ideal_min_hours then (v_hours-c_zero_min_hours)/(c_ideal_min_hours-c_zero_min_hours)
  when v_hours<=c_ideal_max_hours then 1
  else (c_zero_max_hours-v_hours)/(c_zero_max_hours-c_ideal_max_hours) end;
 -- The midpoint is halfway through elapsed sleep, converted to the supplied local clock.
 v_midpoint:=extract(epoch from ((p_bed+(p_wake-p_bed)/2) at time zone p_tz)::time)/60;
 v_target:=extract(epoch from c_target_midpoint)/60;
 v_deviation:=abs(v_midpoint-v_target);
 v_deviation:=least(v_deviation,c_day_minutes-v_deviation);
 v_penalty:=least(c_max_penalty,greatest(0,(v_deviation-c_midpoint_grace_minutes)/c_minutes_per_penalty_point));
 return round(greatest(0,least(c_max_score,c_max_score*v_multiplier-v_penalty)),1);
end;
$$;

create function public.overview_days(p_from date,p_to date)
returns table(date date,mood smallint,energy smallint,wellbeing smallint,efficiency smallint,has_notes boolean,
 bed_local time,wake_local time,sleep_minutes numeric,sleep_score numeric,
 ring_tasks numeric,ring_sleep numeric,ring_pills numeric,ring_trackers numeric,actions_good bigint,actions_bad bigint)
language plpgsql stable security invoker set search_path = '' as $$
declare v_uid uuid:=auth.uid(); v_today date;
begin
 if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to) or p_to<p_from or p_to-p_from>399 then
  raise exception 'Overview range must contain 1 to 400 dates' using errcode='22023';
 end if;
 select c.today into v_today from public.shtab_clock() c;
 return query with calendar as (
  select g::date as day from generate_series(p_from::timestamp,p_to::timestamp,interval '1 day') g
 ), action_counts as (
  select a.date as day,count(*) filter(where a.kind='good') as good,count(*) filter(where a.kind='bad') as bad
  from public.actions a where a.user_id=v_uid and a.deleted_at is null and a.date between p_from and p_to and a.date<=v_today group by a.date
 ) select c.day,d.mood,d.energy,d.wellbeing,d.efficiency,
  case when c.day<=v_today then coalesce(nullif(btrim(d.notes),'') is not null or nullif(btrim(d.wellbeing_note),'') is not null,false) end,
  (s.bed_at at time zone s.tz)::time,(s.wake_at at time zone s.tz)::time,
  extract(epoch from (s.wake_at-s.bed_at))/60,public.sleep_score(s.bed_at,s.wake_at,s.tz),
  r.tasks,r.sleep,r.pills,r.trackers,
  case when c.day<=v_today then coalesce(a.good,0) end,case when c.day<=v_today then coalesce(a.bad,0) end
 from calendar c
 left join public.days d on d.user_id=v_uid and d.date=c.day and d.deleted_at is null and c.day<=v_today
 left join public.sleep s on s.user_id=v_uid and s.date=c.day and s.is_main and s.deleted_at is null and c.day<=v_today
 left join lateral public.today_rings(c.day) r on c.day<=v_today
 left join action_counts a on a.day=c.day
 order by c.day;
end;
$$;

create function public.weight_overview(p_from date,p_to date)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
 c_lookback_days constant integer:=56;
 c_days_per_week constant double precision:=7;
 c_projection_precision constant integer:=8; -- Remove floating-point noise at a calendar-day boundary.
 v_uid uuid:=auth.uid(); v_tracker uuid; v_target numeric; v_today date; v_end date;
 v_points jsonb:='[]'; v_count bigint; v_slope double precision; v_intercept double precision; v_projection numeric; v_forecast date;
begin
 if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to) or p_to<p_from then
  raise exception 'Invalid weight range' using errcode='22023';
 end if;
 select s.weight_tracker_id,coalesce(s.target_weight,80) into v_tracker,v_target
 from (select 1) x left join public.settings s on s.user_id=v_uid;
 select c.today into v_today from public.shtab_clock() c;
 v_end:=least(p_to,v_today);
 if v_tracker is null then
  select case when count(*)=1 then (array_agg(t.id))[1] end into v_tracker
  from public.trackers t where t.user_id=v_uid and t.archived_at is null and t.grp='body' and t.unit='кг';
 elsif not exists(select 1 from public.trackers t where t.user_id=v_uid and t.id=v_tracker) then
  v_tracker:=null;
 end if;
 if v_tracker is not null and p_from<=v_end then
  select coalesce(jsonb_agg(jsonb_build_object('date',e.date,'value',e.value_num) order by e.date),'[]') into v_points
  from public.tracker_entries e where e.user_id=v_uid and e.tracker_id=v_tracker and e.deleted_at is null
   and e.value_num is not null and e.value_num<>'NaN'::numeric and e.date between p_from and v_end;
  -- Fit the latest 56 calendar dates ending at the requested end (never a future date).
  -- The fit window is independent of the visible point range's beginning.
  select count(*),regr_slope(e.value_num::double precision,(e.date-v_end)::double precision/c_days_per_week),
   regr_intercept(e.value_num::double precision,(e.date-v_end)::double precision/c_days_per_week)
  into v_count,v_slope,v_intercept from public.tracker_entries e
  where e.user_id=v_uid and e.tracker_id=v_tracker and e.deleted_at is null
   and e.value_num is not null and e.value_num<>'NaN'::numeric and e.date>v_end-c_lookback_days and e.date<=v_end;
  if v_count>=3 and v_slope is not null and v_slope<>0 and (v_target::double precision-v_intercept)*v_slope>=0 then
   v_projection:=round(((v_target::double precision-v_intercept)/v_slope*c_days_per_week)::numeric,c_projection_precision);
   begin
    v_forecast:=v_end+ceil(v_projection)::integer;
   exception when datetime_field_overflow or numeric_value_out_of_range then
    v_forecast:=null;
   end;
  end if;
 end if;
 return jsonb_build_object('tracker_id',v_tracker,'target_weight',v_target,'points',v_points,
  'trend_kg_per_week',v_slope,'forecast_date',v_forecast);
end;
$$;

revoke all on function public.sleep_score(timestamptz,timestamptz,text) from public,anon;
revoke all on function public.overview_days(date,date) from public,anon;
revoke all on function public.weight_overview(date,date) from public,anon;
grant execute on function public.sleep_score(timestamptz,timestamptz,text) to authenticated;
grant execute on function public.overview_days(date,date) to authenticated;
grant execute on function public.weight_overview(date,date) to authenticated;
