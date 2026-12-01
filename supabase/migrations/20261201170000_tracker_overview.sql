-- V2-D: additive read-only RPCs; no existing data, policies or signatures change.
create function public.overview_stats(p_from date, p_to date)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_today date;
  v_result jsonb;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to)
     or p_to < p_from or p_to - p_from > 399 then
    raise exception 'Stats range must contain 1 to 400 dates' using errcode = '22023';
  end if;
  select c.today into v_today from public.shtab_clock() c;
  with ratings as (
    select avg(d.mood) as mood, avg(d.energy) as energy,
      avg(d.wellbeing) as wellbeing, avg(d.efficiency) as efficiency,
      count(d.mood) as mood_count, count(d.energy) as energy_count,
      count(d.wellbeing) as wellbeing_count, count(d.efficiency) as efficiency_count
    from public.days d
    where d.user_id = v_uid and d.deleted_at is null
      and d.date between p_from and least(p_to, v_today)
  ), nights as (
    select public.sleep_score(s.bed_at, s.wake_at, s.tz) as score,
      extract(epoch from (s.wake_at - s.bed_at)) / 60 as minutes,
      extract(epoch from (s.bed_at at time zone s.tz)::time) / 60 as bed_minute
    from public.sleep s
    where s.user_id = v_uid and s.deleted_at is null and s.is_main
      and s.date between p_from and least(p_to, v_today)
  ), sleep_stats as (
    -- Same noon-anchored circular mean as ratings_compare: 23:30 + 00:30 -> 00:00.
    select avg(n.score) as score, avg(n.minutes) as minutes,
      mod(avg(mod(n.bed_minute - 720 + 1440, 1440) + 720), 1440) as bedtime,
      count(n.score) as score_count, count(n.minutes) as minutes_count,
      count(n.bed_minute) as bedtime_count
    from nights n
  )
  select jsonb_build_object(
    'mood', r.mood, 'energy', r.energy, 'wellbeing', r.wellbeing, 'efficiency', r.efficiency,
    'sleep_score', s.score, 'sleep_minutes', s.minutes, 'bedtime_minutes', s.bedtime,
    'counts', jsonb_build_object('mood', r.mood_count, 'energy', r.energy_count,
      'wellbeing', r.wellbeing_count, 'efficiency', r.efficiency_count,
      'sleep_score', s.score_count, 'sleep_minutes', s.minutes_count, 'bedtime_minutes', s.bedtime_count)
  ) into v_result from ratings r cross join sleep_stats s;
  return v_result;
end;
$$;

create function public.tracker_grid(p_tracker uuid, p_from date, p_to date)
returns table(date date, due boolean, state text, value_bool boolean, value_num numeric, note text)
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_today date;
  v_tracker public.trackers%rowtype;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to)
     or p_to < p_from or p_to - p_from > 399 then
    raise exception 'Grid range must contain 1 to 400 dates' using errcode = '22023';
  end if;
  select t.* into v_tracker from public.trackers t where t.id = p_tracker and t.user_id = v_uid;
  if not found then return; end if; -- Unknown/foreign IDs are indistinguishable.
  select c.today into v_today from public.shtab_clock() c;
  -- An owned archived tracker remains inspectable. Schedule history is not stored;
  -- the grid uses current schedule fields and starts_on, including for past dates.
  return query
  with calendar as (
    select g::date as day from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g
  ), scheduled as (
    select c.day, public.shtab_scheduled(v_tracker.schedule_type, v_tracker.schedule_days,
      v_tracker.starts_on, c.day) as is_due from calendar c
  )
  select c.day, c.is_due,
    case when c.day > v_today then 'future'
      when not c.is_due then 'not_due'
      when (v_tracker.kind = 'check' and e.value_bool is true)
        or (v_tracker.kind <> 'check' and e.value_num is not null) then 'done'
      when v_tracker.kind = 'check' and e.value_bool is false then 'missed'
      else 'unmarked' end,
    e.value_bool, e.value_num, e.note
  from scheduled c
  left join public.tracker_entries e on e.tracker_id = p_tracker and e.user_id = v_uid
    and e.date = c.day and e.deleted_at is null and c.day <= v_today
  order by c.day;
end;
$$;

create function public.tracker_stats(p_from date, p_to date)
returns table(id uuid, name text, grp text, kind text, impact smallint,
  due_days bigint, done_days bigint, missed_days bigint, unmarked_days bigint,
  current_streak bigint, best_streak bigint)
language plpgsql stable security invoker set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_today date;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to)
     or p_to < p_from or p_to - p_from > 399 then
    raise exception 'Tracker stats range must contain 1 to 400 dates' using errcode = '22023';
  end if;
  select c.today into v_today from public.shtab_clock() c;
  return query
  with active as materialized (
    select t.* from public.trackers t where t.user_id = v_uid and t.archived_at is null
  ), grid as materialized (
    select t.id as tracker_id, t.impact as tracker_impact, g.date as day, g.state
    from active t cross join lateral public.tracker_grid(t.id, p_from, p_to) g
    where g.due and g.date <= v_today
  ), totals as (
    select g.tracker_id, count(*) as due_count,
      count(*) filter (where g.state = 'done') as done_count,
      count(*) filter (where g.state = 'missed') as missed_count,
      count(*) filter (where g.state = 'unmarked') as unmarked_count
    from grid g group by g.tracker_id
  ), eligible as (
    select g.*, case when g.tracker_impact > 0 then g.state = 'done'
      else g.state <> 'done' end as success
    from grid g where g.tracker_impact <> 0
      and not (g.tracker_impact > 0 and g.day = v_today and g.state = 'unmarked')
  ), sequenced as (
    select e.*, sum(case when e.success then 0 else 1 end)
      over (partition by e.tracker_id order by e.day rows unbounded preceding) as block
    from eligible e
  ), runs as (
    select s.tracker_id, s.block, count(*) filter (where s.success) as length
    from sequenced s group by s.tracker_id, s.block
  ), streaks as (
    select r.tracker_id, (array_agg(r.length order by r.block desc))[1] as current_length,
      max(r.length) as best_length from runs r group by r.tracker_id
  )
  select t.id, t.name, t.grp, t.kind, t.impact,
    coalesce(n.due_count, 0), coalesce(n.done_count, 0),
    coalesce(n.missed_count, 0), coalesce(n.unmarked_count, 0),
    case when t.impact <> 0 then coalesce(s.current_length, 0) end,
    case when t.impact <> 0 then coalesce(s.best_length, 0) end
  from active t left join totals n on n.tracker_id = t.id
    left join streaks s on s.tracker_id = t.id
  order by t.sort_order, t.created_at, t.id;
end;
$$;

create function public.discipline_score(p_days integer)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_today date; v_h numeric; v_b numeric;
  v_trackers bigint; v_score numeric;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_days is null or p_days not in (7, 30) then
    raise exception 'Discipline window must be 7 or 30 days' using errcode = '22023';
  end if;
  select c.today into v_today from public.shtab_clock() c;
  with active as materialized (
    select t.id, t.impact from public.trackers t where t.user_id = v_uid and t.archived_at is null
  ), grid as (
    select t.impact, g.date as day, g.state
    from active t cross join lateral public.tracker_grid(t.id, v_today - (p_days - 1), v_today) g
    where g.due
  )
  select (select count(*) from active),
    coalesce(coalesce(sum(g.impact) filter (where g.impact > 0 and g.state = 'done'), 0)::numeric /
      nullif(sum(g.impact) filter (where g.impact > 0
        and (g.day < v_today or g.state <> 'unmarked')), 0), 1),
    coalesce(sum(abs(g.impact)) filter (where g.impact < 0 and g.state = 'done')::numeric /
      nullif(sum(abs(g.impact)) filter (where g.impact < 0), 0), 0)
  into v_trackers, v_h, v_b from grid g;
  if v_trackers > 0 then v_score := greatest(0, least(100, round(100 * v_h * (1 - 0.5 * v_b)))); end if;
  return jsonb_build_object('score', v_score, 'helpful_ratio', v_h, 'harmful_ratio', v_b, 'days', p_days);
end;
$$;

-- Preserve all existing weight_overview response keys, behavior and signature;
-- only add the SQL regression endpoints below.
create or replace function public.weight_overview(p_from date,p_to date)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
 c_lookback_days constant integer:=56;
 c_days_per_week constant double precision:=7;
 c_projection_precision constant integer:=8; -- Remove floating-point noise at a calendar-day boundary.
 v_uid uuid:=auth.uid(); v_tracker uuid; v_target numeric; v_today date; v_end date;
 v_points jsonb:='[]'; v_count bigint; v_slope double precision; v_intercept double precision; v_projection numeric; v_forecast date; v_first date; v_trend_line jsonb;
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
  select min(e.date),count(*),regr_slope(e.value_num::double precision,(e.date-v_end)::double precision/c_days_per_week),
   regr_intercept(e.value_num::double precision,(e.date-v_end)::double precision/c_days_per_week)
  into v_first,v_count,v_slope,v_intercept from public.tracker_entries e
  where e.user_id=v_uid and e.tracker_id=v_tracker and e.deleted_at is null
   and e.value_num is not null and e.value_num<>'NaN'::numeric and e.date>v_end-c_lookback_days and e.date<=v_end;
  if v_count>=2 and v_slope is not null and v_intercept is not null then
   v_trend_line:=jsonb_build_object(
    'from',jsonb_build_object('date',v_first,'value',v_intercept+v_slope*(v_first-v_end)::double precision/c_days_per_week),
    'to',jsonb_build_object('date',v_end,'value',v_intercept));
  end if;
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
  'trend_kg_per_week',v_slope,'forecast_date',v_forecast,'trend_line',v_trend_line);
end;
$$;

revoke all on function public.overview_stats(date, date) from public, anon;
revoke all on function public.weight_overview(date, date) from public, anon;
revoke all on function public.tracker_grid(uuid, date, date) from public, anon;
revoke all on function public.tracker_stats(date, date) from public, anon;
revoke all on function public.discipline_score(integer) from public, anon;
grant execute on function public.overview_stats(date, date) to authenticated;
grant execute on function public.weight_overview(date, date) to authenticated;
grant execute on function public.tracker_grid(uuid, date, date) to authenticated;
grant execute on function public.tracker_stats(date, date) to authenticated;
grant execute on function public.discipline_score(integer) to authenticated;
