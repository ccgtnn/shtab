-- Weighted ordinary tasks, incremental game claims and the day snapshot marker.
begin;
alter table public.tasks add column weight smallint not null default 1 check(weight between 1 and 3);
alter table public.game_claims drop constraint game_claims_ratio_kind;
alter table public.game_claims add constraint game_claims_ratio_kind
 check((split_part(key,':',1) in ('habits','pushups','squats','tasks-weight'))=(ratio is not null));
create or replace function private.today_write_tasks(p_date date,p_kind text,p_payload jsonb,v_id uuid,v_event timestamptz)
returns void language plpgsql volatile security invoker set search_path = '' as $$
declare t public.tasks%rowtype; v_min integer; v_ids uuid[]; v_item uuid; n integer:=0; v_weight smallint;
begin
 if public.request_client_id() is not null or auth.uid() is null or current_user <> 'postgres' then
   raise exception 'Site write context required' using errcode='42501';
 end if;
 if p_kind in ('task_create','task_inbox_create','task_update') and p_payload ? 'weight' then
   if jsonb_typeof(p_payload->'weight') is distinct from 'number' then
     raise exception 'Invalid task weight' using errcode='22023';
   end if;
   if (p_payload->>'weight')::numeric not between 1 and 3
     or trunc((p_payload->>'weight')::numeric)<>(p_payload->>'weight')::numeric then
     raise exception 'Invalid task weight' using errcode='22023';
   end if;
   v_weight:=((p_payload->>'weight')::numeric)::smallint;
 end if;
 if p_kind='reorder' then
   select array_agg(value::uuid) into v_ids from jsonb_array_elements_text(p_payload->'ids');
   foreach v_item in array coalesce(v_ids,'{}') loop
     update public.tasks set sort_order=n where id=v_item and user_id=auth.uid() and date=p_date and list='today' and not is_main and deleted_at is null; n:=n+1;
   end loop;
 elsif p_kind in ('task_create','task_inbox_create','task_update','task_today','task_inbox','task_main','task_delete','task_start','task_stop','task_done') then
   perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
   if p_kind in ('task_create','task_inbox_create') then
     if coalesce(trim(p_payload->>'title'),'')='' then raise exception 'Task title required' using errcode='22023'; end if;
     insert into public.tasks(id,user_id,date,list,title,sort_order,plan_min,weight) values(v_id,auth.uid(),case when p_kind='task_create' then p_date end,case when p_kind='task_create' then 'today' else 'inbox' end,trim(p_payload->>'title'),coalesce((select max(sort_order)+1 from public.tasks where user_id=auth.uid() and deleted_at is null and ((p_kind='task_create' and date=p_date and list='today') or (p_kind='task_inbox_create' and list='inbox'))),0),(p_payload->>'plan_min')::integer,coalesce(v_weight,1))
     on conflict(id) do nothing;
   else
     select * into t from public.tasks where id=v_id and user_id=auth.uid() and deleted_at is null and (list='inbox' or date=p_date) for update;
     if not found then raise exception 'Task not found' using errcode='22023'; end if;
     if p_kind='task_update' then
       if coalesce(trim(p_payload->>'title'),'')='' then raise exception 'Task title required' using errcode='22023'; end if;
       update public.tasks set title=trim(p_payload->>'title'),plan_min=(p_payload->>'plan_min')::integer,weight=coalesce(v_weight,t.weight) where id=v_id;
     elsif p_kind='task_today' then update public.tasks set list='today',date=p_date,is_main=false,sort_order=coalesce((select max(sort_order)+1 from public.tasks where user_id=auth.uid() and date=p_date),0) where id=v_id;
     elsif p_kind='task_inbox' then
       v_min:=case when t.timer_started_at is null then 0 else greatest(0,floor(extract(epoch from (v_event-t.timer_started_at))/60))::integer end;
       update public.tasks set fact_min=coalesce(fact_min,0)+v_min,timer_started_at=null,list='inbox',date=null,is_main=false where id=v_id;
     elsif p_kind='task_main' then
       if t.list is distinct from 'today' or t.date is distinct from p_date then
         raise exception 'Main task must belong to Today on the selected date' using errcode='22023';
       end if;
       update public.tasks set is_main=false where user_id=auth.uid() and date=p_date and list='today' and deleted_at is null;
       update public.tasks set is_main=true where id=v_id and list='today' and date=p_date;
     elsif p_kind='task_delete' then update public.tasks set deleted_at=v_event,timer_started_at=null where id=v_id;
     elsif p_kind='task_start' then
       if t.list is distinct from 'today' then raise exception 'Timer requires a Today task' using errcode='22023'; end if;
       if exists(select 1 from public.tasks where user_id=auth.uid() and id<>v_id and timer_started_at is not null and deleted_at is null) then
         raise exception 'уже идёт таймер другого дела' using errcode='22023';
       end if;
       update public.tasks set timer_started_at=coalesce(timer_started_at,v_event) where id=v_id and done_at is null;
     elsif p_kind in ('task_stop','task_done') then
       v_min:=case when t.timer_started_at is null then 0 else greatest(0,floor(extract(epoch from (v_event-t.timer_started_at))/60))::integer end;
       update public.tasks set fact_min=coalesce(fact_min,0)+v_min,timer_started_at=null,
         done_at=case when p_kind='task_done' then case when (p_payload->>'done')::boolean then coalesce(done_at,v_event) else null end else done_at end where id=v_id;
     end if;
   end if;
 else raise exception 'Invalid task operation' using errcode='22023'; end if;
end;
$$;
-- Patch the live definitions, retaining accumulated AI guards, owner filters and ACLs.
do $migration$
declare fn regprocedure:='public.today_rings(date)'::regprocedure; src text; anchor text:='case when is_main then 3 else 1 end';
begin
 select prosrc into strict src from pg_catalog.pg_proc where oid=fn;
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>2 then raise exception 'Missing task ring weight anchors'; end if;
 execute replace(pg_catalog.pg_get_functiondef(fn),src,replace(src,anchor,'case when is_main then 3 else weight end'));
end $migration$;
do $migration$
declare fn regprocedure:='public.today_snapshot(date)'::regprocedure; src text; anchor text:=$a$'rings',(select$a$;
begin
 select prosrc into strict src from pg_catalog.pg_proc where oid=fn;
 if position(anchor in src)=0 then raise exception 'Missing Today main-task snapshot anchor'; end if;
 execute replace(pg_catalog.pg_get_functiondef(fn),src,replace(src,anchor,
  $a$'main_task_done',p_date<=c.today and exists(select 1 from public.tasks mt where mt.user_id=c.user_id and mt.list='today' and mt.date=p_date and mt.deleted_at is null and mt.is_main and mt.done_at is not null),
   'rings',(select$a$));
end $migration$;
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
  'settings',jsonb_build_object('target_bedtime',c.target_bedtime,'target_wake',
    coalesce((select s.target_wake from public.settings s where s.user_id=c.user_id),time '09:00')),
  'today',jsonb_build_object('task_weight_done',coalesce((select sum(t.weight) from public.tasks t where t.user_id=c.user_id and t.list='today' and t.date=c.today and t.deleted_at is null and not t.is_main and t.done_at is not null),0),'pushups',coalesce((select reps from public.gym_bodyweight where user_id=c.user_id and date=c.today and kind='pushups'),0),'squats',coalesce((select reps from public.gym_bodyweight where user_id=c.user_id and date=c.today and kind='squats'),0))||private.game_day(c.today,c.timezone,c.boundary,c.target_bedtime)||jsonb_build_object('sleep_streak',private.game_sleep_streak(c.today,c.timezone,c.boundary,c.target_bedtime),'sleep_week',private.game_sleep_week(c.today,c.timezone,c.boundary,c.target_bedtime)),
  'yesterday',jsonb_build_object('task_weight_done',coalesce((select sum(t.weight) from public.tasks t where t.user_id=c.user_id and t.list='today' and t.date=c.today-1 and t.deleted_at is null and not t.is_main and t.done_at is not null),0),'pushups',coalesce((select reps from public.gym_bodyweight where user_id=c.user_id and date=c.today-1 and kind='pushups'),0),'squats',coalesce((select reps from public.gym_bodyweight where user_id=c.user_id and date=c.today-1 and kind='squats'),0))||private.game_day(c.today-1,c.timezone,c.boundary,c.target_bedtime)||jsonb_build_object('sleep_streak',private.game_sleep_streak(c.today-1,c.timezone,c.boundary,c.target_bedtime),'sleep_week',private.game_sleep_week(c.today-1,c.timezone,c.boundary,c.target_bedtime)));
end;
$$;

create or replace function public.game_write(p_payload jsonb,p_idempotency_key uuid,p_event_at timestamptz)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare tasks_daily_weight_cap constant integer := 12; reps_daily_limit constant integer := 200; c record; h text; saved_hash text; receipt uuid; expected bigint; current_version bigint; next_version bigint;
 schema_v integer; item jsonb; claim_key text; claim_day date; claim_ratio numeric; old_ratio numeric;
 feed jsonb; fact jsonb; total numeric; done numeric; session_day date; week_start date; week_prefix text; week_threshold integer;
begin
 if public.request_client_id() is not null then
  raise exception 'AI connections are read-only' using errcode='42501';
 end if;
 select * into c from public.shtab_clock();
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_idempotency_key is null or p_event_at is null or not isfinite(p_event_at)
  or jsonb_typeof(p_payload) is distinct from 'object'
  or jsonb_typeof(p_payload->'expected_version') is distinct from 'number'
  or jsonb_typeof(p_payload->'schema_version') is distinct from 'number'
  or jsonb_typeof(p_payload->'state') is distinct from 'object'
  or jsonb_typeof(p_payload->'claims') is distinct from 'array'
  or jsonb_typeof(p_payload->'sessions') is distinct from 'array' then
  raise exception 'Invalid game commit envelope' using errcode='22023';
 end if;
 expected:=(p_payload->>'expected_version')::bigint;
 schema_v:=(p_payload->>'schema_version')::integer;
 if expected<0 or expected=9223372036854775807 or schema_v<=0 then
  raise exception 'Invalid game version' using errcode='22023';
 end if;
 if pg_column_size(p_payload->'state')>524288 then
  raise exception 'Game state too large' using errcode='23514';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('game:'||c.user_id::text,0));
 h:=md5(jsonb_build_array('game',p_payload,p_event_at)::text);
 insert into public.operation_receipts(user_id,idempotency_key,request_hash)
 values(c.user_id,p_idempotency_key,h) on conflict(user_id,idempotency_key) do nothing returning id into receipt;
 if receipt is null then
  select r.request_hash into saved_hash from public.operation_receipts r
   where r.user_id=c.user_id and r.idempotency_key=p_idempotency_key;
  if saved_hash is distinct from h then raise exception 'Idempotency key reused for another operation' using errcode='22023'; end if;
  -- Return the original acknowledgement even if another commit has since advanced the save.
  return jsonb_build_object('version',expected+1);
 end if;
 select s.version into current_version from public.game_saves s where s.user_id=c.user_id;
 current_version:=coalesce(current_version,0);
 if expected<>current_version then raise exception 'game_version_conflict' using errcode='P0409'; end if;
 next_version:=current_version+1;
 for item in select value from jsonb_array_elements(p_payload->'claims') loop
  begin
  if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'key') is distinct from 'string'
    or jsonb_typeof(item->'day') is distinct from 'string' then
   raise exception 'claim_rejected:Invalid game claim' using errcode='P0422';
  end if;
  claim_key:=item->>'key'; claim_day:=(item->>'day')::date;
  if claim_day not in (c.today,c.today-1) or claim_key !~ '^[a-z0-9-]+:[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or right(claim_key,10)<>to_char(claim_day,'YYYY-MM-DD') then
   raise exception 'claim_rejected:Invalid game claim day or key' using errcode='P0422';
  end if;
  -- Weekly rewards are validated for every envelope, independently of legacy sleep_rules_version.
  week_prefix:=split_part(claim_key,':',1);
  -- Current shtabReward and training prefixes; sleep-streak is legacy only.
  if week_prefix not in ('sleep','bedtime','barbell','barbell-pr','main-task','habits',
   'chest-barbell','chest-main-task','chest-ideal-sleep','sleep-streak',
   'sleep-week-3','sleep-week-5','sleep-week-7','pushups','squats','tasks-weight',
   'training-morning','training-morning-2','training-day','training-day-2','training-evening','training-evening-2') then
   raise exception 'claim_rejected:Unknown game claim prefix' using errcode='P0422';
  end if;
  if week_prefix in ('sleep','bedtime','barbell','main-task','chest-barbell','chest-main-task','barbell-pr') then
   if feed is null then feed:=public.game_feed(); end if;
   fact:=feed->(case when claim_day=c.today then 'today' else 'yesterday' end);
   if not coalesce(case week_prefix
    when 'sleep' then (fact->>'sleep_logged')::boolean and (fact->>'wake_before_target')::boolean
    when 'bedtime' then (fact->>'sleep_logged')::boolean and (fact->>'bed_before_target')::boolean
    when 'barbell' then (fact->>'workout_done')::boolean
    when 'chest-barbell' then (fact->>'workout_done')::boolean
    when 'main-task' then (fact->>'main_task_done')::boolean
    when 'chest-main-task' then (fact->>'main_task_done')::boolean
    when 'barbell-pr' then case when fact ? 'workout_is_pr' then (fact->>'workout_is_pr')::boolean else true end
   end,false) then
    raise exception 'claim_rejected:Reward not earned for this day' using errcode='P0422';
   end if;
  end if;
  if week_prefix like 'sleep-week-%' then
   if week_prefix not in ('sleep-week-3','sleep-week-5','sleep-week-7') then
    raise exception 'claim_rejected:Invalid sleep week threshold' using errcode='P0422';
   end if;
   week_threshold:=split_part(week_prefix,'-',3)::integer;
   week_start:=date_trunc('week',claim_day::timestamp)::date;
   if feed is null then feed:=public.game_feed(); end if;
   fact:=feed->(case when claim_day=c.today then 'today' else 'yesterday' end);
   if not coalesce((fact->>'sleep_logged')::boolean and (fact->>'bed_before_target')::boolean
     and (fact->>'wake_before_target')::boolean,false)
    or coalesce((fact->>'sleep_week')::integer,0)<week_threshold then
    raise exception 'claim_rejected:Sleep week threshold not earned' using errcode='P0422';
   end if;
   if exists(select 1 from public.game_claims g where g.user_id=c.user_id
     and g.day>=week_start and g.day<week_start+7 and split_part(g.key,':',1)=week_prefix) then
    raise exception 'claim_rejected:Sleep week threshold already claimed' using errcode='P0422';
   end if;
  end if;
  if split_part(claim_key,':',1) in ('chest-ideal-sleep','sleep-streak') then
   if feed is null then feed:=public.game_feed(); end if;
   fact:=feed->(case when claim_day=c.today then 'today' else 'yesterday' end);
   if not coalesce((fact->>'sleep_logged')::boolean and (fact->>'bed_before_target')::boolean
     and (fact->>'wake_before_target')::boolean,false)
    or (split_part(claim_key,':',1)='sleep-streak' and
      (coalesce((fact->>'sleep_streak')::integer,0)=0 or (fact->>'sleep_streak')::integer%3<>0)) then
    raise exception 'claim_rejected:Ideal sleep requires bedtime and wake targets' using errcode='P0422';
   end if;
  end if;
  if week_prefix='tasks-weight' then
   if jsonb_typeof(item->'ratio') is distinct from 'number' then
    raise exception 'claim_rejected:Invalid tasks weight claim ratio' using errcode='P0422';
   end if;
   claim_ratio:=(item->>'ratio')::numeric;
   select g.ratio into old_ratio from public.game_claims g where g.user_id=c.user_id and g.key=claim_key;
   if feed is null then feed:=public.game_feed(); end if;
   fact:=feed->(case when claim_day=c.today then 'today' else 'yesterday' end);
   done:=coalesce((fact->>'task_weight_done')::numeric,0);
   -- JSON cannot encode thirds exactly: compare the canonical IEEE fraction generated by JS units/12.
   if round(claim_ratio*tasks_daily_weight_cap)<=round(coalesce(old_ratio,0)*tasks_daily_weight_cap) or claim_ratio>1
    or claim_ratio::double precision<>round(claim_ratio*tasks_daily_weight_cap)::double precision/tasks_daily_weight_cap
    or round(claim_ratio*tasks_daily_weight_cap)>done then
    raise exception 'claim_rejected:Invalid tasks weight claim ratio' using errcode='P0422';
   end if;
   insert into public.game_claims(user_id,key,day,ratio) values(c.user_id,claim_key,claim_day,claim_ratio)
    on conflict(user_id,key) do update set ratio=excluded.ratio;
  elsif split_part(claim_key,':',1) in ('pushups','squats') then
   if jsonb_typeof(item->'ratio') is distinct from 'number' then
    raise exception 'claim_rejected:Invalid repetitions claim ratio' using errcode='P0422';
   end if;
   claim_ratio:=(item->>'ratio')::numeric;
   select g.ratio into old_ratio from public.game_claims g where g.user_id=c.user_id and g.key=claim_key;
   select b.reps into done from public.gym_bodyweight b where b.user_id=c.user_id and b.date=claim_day and b.kind=split_part(claim_key,':',1);
   if claim_ratio<=coalesce(old_ratio,0) or claim_ratio>1 or claim_ratio*reps_daily_limit<>trunc(claim_ratio*reps_daily_limit)
     or claim_ratio*reps_daily_limit>coalesce(done,0) then
    raise exception 'claim_rejected:Invalid repetitions claim ratio' using errcode='P0422';
   end if;
   insert into public.game_claims(user_id,key,day,ratio) values(c.user_id,claim_key,claim_day,claim_ratio)
    on conflict(user_id,key) do update set ratio=excluded.ratio;
  elsif split_part(claim_key,':',1)='habits' then
   if jsonb_typeof(item->'ratio') is distinct from 'number' then
    raise exception 'claim_rejected:Habits ratio required' using errcode='P0422';
   end if;
   claim_ratio:=(item->>'ratio')::numeric;
   select g.ratio into old_ratio from public.game_claims g where g.user_id=c.user_id and g.key=claim_key;
   if feed is null then feed:=public.game_feed(); end if;
   fact:=feed->(case when claim_day=c.today then 'today' else 'yesterday' end);
   total:=(fact->>'habits_points_total')::numeric; done:=(fact->>'habits_points_done')::numeric;
   -- Compare by multiplication: no floating-point or rounded division in validation.
   if claim_ratio<=coalesce(old_ratio,0) or claim_ratio>1 or total=0 or claim_ratio*total>done then
    raise exception 'claim_rejected:Invalid habits claim ratio' using errcode='P0422';
   end if;
   insert into public.game_claims(user_id,key,day,ratio) values(c.user_id,claim_key,claim_day,claim_ratio)
    on conflict(user_id,key) do update set ratio=excluded.ratio;
  else
   if item->>'ratio' is not null then raise exception 'claim_rejected:Ratio allowed only for habits' using errcode='P0422'; end if;
   insert into public.game_claims(user_id,key,day) values(c.user_id,claim_key,claim_day)
    on conflict(user_id,key) do nothing;
   if not found then raise exception 'claim_rejected:game_claim_already_used' using errcode='P0422'; end if;
  end if;
  exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation or numeric_value_out_of_range or check_violation then
   raise exception 'claim_rejected:Invalid game claim value' using errcode='P0422';
  end;
 end loop;
 for item in select value from jsonb_array_elements(p_payload->'sessions') loop
  if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'id') is distinct from 'string'
    or jsonb_typeof(item->'day') is distinct from 'string' or jsonb_typeof(item->'game') is distinct from 'string'
    or jsonb_typeof(item->'difficulty') is distinct from 'number' or jsonb_typeof(item->'q') is distinct from 'number'
    or jsonb_typeof(item->'duration_ms') is distinct from 'number' then
   raise exception 'Invalid game session' using errcode='22023';
  end if;
  if item->>'rank' is not null then
   if jsonb_typeof(item->'rank') is distinct from 'number' then
    raise exception 'Invalid game session rank' using errcode='22023';
   end if;
   if (item->>'rank')::numeric not between 1 and 5
    or trunc((item->>'rank')::numeric)<>(item->>'rank')::numeric then
    raise exception 'Invalid game session rank' using errcode='22023';
   end if;
  end if;
  session_day:=(item->>'day')::date;
  if not isfinite(session_day) or session_day>c.today then raise exception 'Invalid game session day' using errcode='22023'; end if;
  insert into public.game_sessions(id,user_id,day,game,difficulty,q,duration_ms,rank)
   values((item->>'id')::uuid,c.user_id,session_day,item->>'game',(item->>'difficulty')::integer,
     (item->>'q')::numeric,(item->>'duration_ms')::integer,(item->>'rank')::smallint);
 end loop;
 insert into public.game_saves(user_id,schema_version,state,version,status)
  values(c.user_id,schema_v,p_payload->'state',next_version,p_payload->'status')
  on conflict(user_id) do update set schema_version=excluded.schema_version,state=excluded.state,version=excluded.version,
    status=case when p_payload ? 'status' then excluded.status else game_saves.status end;
 return jsonb_build_object('version',next_version);
end;
$$;

create or replace function public.game_status() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare tasks_daily_weight_cap constant integer := 12; reps_daily_limit constant integer := 200; c record; s jsonb; has_save boolean; unclaimed integer; afk numeric; settled numeric; full_at numeric; now_ms numeric;
begin
 if public.request_client_id() is not null then
  raise exception 'AI connections are read-only' using errcode='42501';
 end if;
 select * into c from public.shtab_clock();
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select status into s from public.game_saves where user_id=c.user_id;
 has_save:=found;
 with feed as materialized (select public.game_feed() value), facts as (
  select d,feed.value->(case when d=c.today then 'today' else 'yesterday' end) fact
  from (values(c.today),(c.today-1)) days(d) cross join feed
 ), rewards as (
  select d,r.prefix,r.earned from facts
  cross join lateral (values ('sleep',(fact->>'sleep_logged')::boolean and (fact->>'wake_before_target')::boolean),
   ('bedtime',(fact->>'sleep_logged')::boolean and (fact->>'bed_before_target')::boolean),('barbell',(fact->>'workout_done')::boolean),
   ('barbell-pr',(fact->>'workout_is_pr')::boolean),('main-task',(fact->>'main_task_done')::boolean),
   ('chest-barbell',(fact->>'workout_done')::boolean),
   ('chest-main-task',(fact->>'main_task_done')::boolean),
   ('chest-ideal-sleep',(fact->>'sleep_logged')::boolean and (fact->>'bed_before_target')::boolean and (fact->>'wake_before_target')::boolean)) r(prefix,earned)
 ), weekly as (
  select distinct date_trunc('week',f.d::timestamp)::date week_start,'sleep-week-'||b.n::text prefix
  from facts f cross join (values (3),(5),(7)) b(n)
  where coalesce((f.fact->>'sleep_logged')::boolean and (f.fact->>'bed_before_target')::boolean
    and (f.fact->>'wake_before_target')::boolean,false)
   and private.game_sleep_week(f.d,c.timezone,c.boundary,c.target_bedtime)>=b.n
 ), outstanding as (
  select 1 from rewards r where r.earned and not exists(select 1 from public.game_claims g
   where g.user_id=c.user_id and g.key=r.prefix||':'||to_char(r.d,'YYYY-MM-DD'))
  union all
  select 1 from weekly w where not exists(select 1 from public.game_claims g
   where g.user_id=c.user_id and g.day>=w.week_start and g.day<w.week_start+7 and split_part(g.key,':',1)=w.prefix)
  union all
  select 1 from facts f where (f.fact->>'habits_points_total')::numeric>0
   and floor((f.fact->>'habits_points_done')::numeric*10000/nullif((f.fact->>'habits_points_total')::numeric,0))/10000
    >coalesce((select g.ratio from public.game_claims g where g.user_id=c.user_id
      and g.key='habits:'||to_char(f.d,'YYYY-MM-DD')),0)
  union all
  select 1 from facts f where least(coalesce((f.fact->>'task_weight_done')::numeric,0),tasks_daily_weight_cap)
   >coalesce((select round(g.ratio*tasks_daily_weight_cap) from public.game_claims g where g.user_id=c.user_id
    and g.key='tasks-weight:'||to_char(f.d,'YYYY-MM-DD')),0)
  union all
  select 1 from facts f cross join (values('pushups'),('squats')) kinds(kind)
   join public.gym_bodyweight b on b.user_id=c.user_id and b.date=f.d and b.kind=kinds.kind
   where least(b.reps,reps_daily_limit)>coalesce((select g.ratio*reps_daily_limit from public.game_claims g
     where g.user_id=c.user_id and g.key=kinds.kind||':'||to_char(f.d,'YYYY-MM-DD')),0)
 )
 select count(*)::integer into unclaimed from outstanding;
 if s is not null then
  settled:=(s->>'afk_settled_at_ms')::numeric; full_at:=(s->>'afk_full_at_ms')::numeric;
  now_ms:=floor(extract(epoch from now())*1000);
  afk:=case when full_at=settled then case when now_ms>=settled then 100 else 0 end
    else greatest(0,least(100,(now_ms-settled)*100/(full_at-settled))) end;
 end if;
 return jsonb_build_object('has_save',has_save,'zones',private.game_zones(c.today,now()),
  'unclaimed_count',unclaimed,'afk_percent',afk);
end;
$$;


commit;
