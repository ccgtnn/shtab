-- Repetition rewards use cumulative ratios, independently per exercise and day.
begin;
-- Widen the existing ratio-kind check. Existing rows already satisfy the new check.
alter table public.game_claims drop constraint game_claims_check1;
alter table public.game_claims add constraint game_claims_ratio_kind
 check((split_part(key,':',1) in ('habits','pushups','squats'))=(ratio is not null));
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
  'today',jsonb_build_object('pushups',coalesce((select reps from public.gym_bodyweight where user_id=c.user_id and date=c.today and kind='pushups'),0),'squats',coalesce((select reps from public.gym_bodyweight where user_id=c.user_id and date=c.today and kind='squats'),0))||private.game_day(c.today,c.timezone,c.boundary,c.target_bedtime)||jsonb_build_object('sleep_streak',private.game_sleep_streak(c.today,c.timezone,c.boundary,c.target_bedtime),'sleep_week',private.game_sleep_week(c.today,c.timezone,c.boundary,c.target_bedtime)),
  'yesterday',jsonb_build_object('pushups',coalesce((select reps from public.gym_bodyweight where user_id=c.user_id and date=c.today-1 and kind='pushups'),0),'squats',coalesce((select reps from public.gym_bodyweight where user_id=c.user_id and date=c.today-1 and kind='squats'),0))||private.game_day(c.today-1,c.timezone,c.boundary,c.target_bedtime)||jsonb_build_object('sleep_streak',private.game_sleep_streak(c.today-1,c.timezone,c.boundary,c.target_bedtime),'sleep_week',private.game_sleep_week(c.today-1,c.timezone,c.boundary,c.target_bedtime)));
end;
$$;

create or replace function public.game_write(p_payload jsonb,p_idempotency_key uuid,p_event_at timestamptz)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c record; h text; saved_hash text; receipt uuid; expected bigint; current_version bigint; next_version bigint;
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
  if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'key') is distinct from 'string'
    or jsonb_typeof(item->'day') is distinct from 'string' then
   raise exception 'Invalid game claim' using errcode='22023';
  end if;
  claim_key:=item->>'key'; claim_day:=(item->>'day')::date;
  if claim_day not in (c.today,c.today-1) or claim_key !~ '^[a-z0-9-]+:[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or right(claim_key,10)<>to_char(claim_day,'YYYY-MM-DD') then
   raise exception 'Invalid game claim day or key' using errcode='22023';
  end if;
  -- Weekly rewards are validated for every envelope, independently of legacy sleep_rules_version.
  week_prefix:=split_part(claim_key,':',1);
  if week_prefix like 'sleep-week-%' then
   if week_prefix not in ('sleep-week-3','sleep-week-5','sleep-week-7') then
    raise exception 'Invalid sleep week threshold' using errcode='22023';
   end if;
   week_threshold:=split_part(week_prefix,'-',3)::integer;
   week_start:=date_trunc('week',claim_day::timestamp)::date;
   if feed is null then feed:=public.game_feed(); end if;
   fact:=feed->(case when claim_day=c.today then 'today' else 'yesterday' end);
   if not coalesce((fact->>'sleep_logged')::boolean and (fact->>'bed_before_target')::boolean
     and (fact->>'wake_before_target')::boolean,false)
    or coalesce((fact->>'sleep_week')::integer,0)<week_threshold then
    raise exception 'Sleep week threshold not earned' using errcode='23514';
   end if;
   if exists(select 1 from public.game_claims g where g.user_id=c.user_id
     and g.day>=week_start and g.day<week_start+7 and split_part(g.key,':',1)=week_prefix) then
    raise exception 'Sleep week threshold already claimed' using errcode='23505';
   end if;
  end if;
  if split_part(claim_key,':',1) in ('chest-ideal-sleep','sleep-streak')
   and p_payload->>'sleep_rules_version'='2' then
   if feed is null then feed:=public.game_feed(); end if;
   fact:=feed->(case when claim_day=c.today then 'today' else 'yesterday' end);
   if not coalesce((fact->>'sleep_logged')::boolean and (fact->>'bed_before_target')::boolean
     and (fact->>'wake_before_target')::boolean,false)
    or (split_part(claim_key,':',1)='sleep-streak' and
      (coalesce((fact->>'sleep_streak')::integer,0)=0 or (fact->>'sleep_streak')::integer%3<>0)) then
    raise exception 'Ideal sleep requires bedtime and wake targets' using errcode='23514';
   end if;
  end if;
  if split_part(claim_key,':',1) in ('pushups','squats') then
   if jsonb_typeof(item->'ratio') is distinct from 'number' then
    raise exception 'Invalid repetitions claim ratio' using errcode='23514';
   end if;
   claim_ratio:=(item->>'ratio')::numeric;
   select g.ratio into old_ratio from public.game_claims g where g.user_id=c.user_id and g.key=claim_key;
   select b.reps into done from public.gym_bodyweight b where b.user_id=c.user_id and b.date=claim_day and b.kind=split_part(claim_key,':',1);
   if claim_ratio<=coalesce(old_ratio,0) or claim_ratio>1 or claim_ratio*200<>trunc(claim_ratio*200)
     or claim_ratio*200>coalesce(done,0) then
    raise exception 'Invalid repetitions claim ratio' using errcode='23514';
   end if;
   insert into public.game_claims(user_id,key,day,ratio) values(c.user_id,claim_key,claim_day,claim_ratio)
    on conflict(user_id,key) do update set ratio=excluded.ratio;
  elsif split_part(claim_key,':',1)='habits' then
   if jsonb_typeof(item->'ratio') is distinct from 'number' then
    raise exception 'Habits ratio required' using errcode='22023';
   end if;
   claim_ratio:=(item->>'ratio')::numeric;
   select g.ratio into old_ratio from public.game_claims g where g.user_id=c.user_id and g.key=claim_key;
   if feed is null then feed:=public.game_feed(); end if;
   fact:=feed->(case when claim_day=c.today then 'today' else 'yesterday' end);
   total:=(fact->>'habits_points_total')::numeric; done:=(fact->>'habits_points_done')::numeric;
   -- Compare by multiplication: no floating-point or rounded division in validation.
   if claim_ratio<=coalesce(old_ratio,0) or claim_ratio>1 or total=0 or claim_ratio*total>done then
    raise exception 'Invalid habits claim ratio' using errcode='23514';
   end if;
   insert into public.game_claims(user_id,key,day,ratio) values(c.user_id,claim_key,claim_day,claim_ratio)
    on conflict(user_id,key) do update set ratio=excluded.ratio;
  else
   if item->>'ratio' is not null then raise exception 'Ratio allowed only for habits' using errcode='22023'; end if;
   insert into public.game_claims(user_id,key,day) values(c.user_id,claim_key,claim_day)
    on conflict(user_id,key) do nothing;
   if not found then raise exception 'game_claim_already_used' using errcode='23505'; end if;
  end if;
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
declare c record; s jsonb; has_save boolean; unclaimed integer; afk numeric; settled numeric; full_at numeric; now_ms numeric;
begin
 if public.request_client_id() is not null then
  raise exception 'AI connections are read-only' using errcode='42501';
 end if;
 select * into c from public.shtab_clock();
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select status into s from public.game_saves where user_id=c.user_id;
 has_save:=found;
 with facts as (
  select d,private.game_day(d,c.timezone,c.boundary,c.target_bedtime) fact
  from (values(c.today),(c.today-1)) days(d)
 ), rewards as (
  select d,r.prefix,r.earned from facts
  cross join lateral (values ('sleep',(fact->>'sleep_logged')::boolean),
   ('bedtime',(fact->>'bed_before_target')::boolean),('barbell',(fact->>'workout_done')::boolean),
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
  select 1 from facts f cross join (values('pushups'),('squats')) kinds(kind)
   join public.gym_bodyweight b on b.user_id=c.user_id and b.date=f.d and b.kind=kinds.kind
   where least(b.reps,200)>coalesce((select g.ratio*200 from public.game_claims g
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

alter function public.game_feed() owner to postgres;
revoke all on function public.game_feed() from public,anon,authenticated,service_role;
grant execute on function public.game_feed() to authenticated;
alter function public.game_write(jsonb,uuid,timestamptz) owner to postgres;
revoke all on function public.game_write(jsonb,uuid,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.game_write(jsonb,uuid,timestamptz) to authenticated;
alter function public.game_status() owner to postgres;
revoke all on function public.game_status() from public,anon,authenticated,service_role;
grant execute on function public.game_status() to authenticated;
commit;
