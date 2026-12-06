-- Cognitive Ship RPG: owner-only persistence and minimal Shtab feed.
begin;

create table public.game_saves (
 user_id uuid primary key references auth.users(id),
 schema_version integer not null check(schema_version>0),
 state jsonb not null check(jsonb_typeof(state)='object' and pg_column_size(state)<=524288),
 version bigint not null check(version>=0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.game_claims (
 user_id uuid not null references auth.users(id),
 key text not null check(key ~ '^[a-z0-9-]+:[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
 day date not null check(isfinite(day)),
 ratio numeric check(ratio between 0 and 1),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(user_id,key),
 check(right(key,10)=to_char(day,'YYYY-MM-DD')),
 check((split_part(key,':',1)='habits')=(ratio is not null))
);
create index game_claims_day on public.game_claims(user_id,day);
create table public.game_sessions (
 id uuid not null,
 user_id uuid not null references auth.users(id),
 day date not null check(isfinite(day)),
 game text not null check(game ~ '^[a-z0-9-]{1,80}$'),
 difficulty integer not null check(difficulty between 1 and 100),
 q numeric not null check(q between 0 and 1),
 duration_ms integer not null check(duration_ms>0),
 created_at timestamptz not null default now(),
 primary key(user_id,id)
);
create index game_sessions_day on public.game_sessions(user_id,day);

do $$
declare t text;
begin
 foreach t in array array['game_saves','game_claims','game_sessions'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy select_own on public.%I for select to authenticated using(user_id=(select auth.uid()))',t);
  execute format('create policy insert_own on public.%I for insert to authenticated with check(user_id=(select auth.uid()))',t);
  execute format('create policy update_own on public.%I for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()))',t);
  execute format('create policy ai_read_active on public.%I as restrictive for select to authenticated using((select public.ai_access_active(''ro'')))',t);
  execute format('create policy ai_site_only on public.%I as restrictive for select to authenticated using((select public.request_client_id()) is null)',t);
  execute format('create policy ai_no_insert on public.%I as restrictive for insert to authenticated with check((select public.request_client_id()) is null)',t);
  execute format('create policy ai_no_update on public.%I as restrictive for update to authenticated using((select public.request_client_id()) is null) with check((select public.request_client_id()) is null)',t);
  if t<>'game_sessions' then
   execute format('create trigger touch_updated_at before update on public.%I for each row execute function public.touch_updated_at()',t);
  end if;
 end loop;
end;
$$;

-- Private projection; no raw tracker names, health data or task text leave SQL.
create function private.game_day(p_day date,p_timezone text,p_boundary integer,p_target time)
returns jsonb language sql stable security invoker set search_path='' as $$
 with sleep_rows as (
  select s.bed_at,s.wake_at,s.tz from public.sleep s
  where s.user_id=auth.uid() and s.deleted_at is null and s.wake_at is not null
    and isfinite(s.wake_at) and public.logical_date(s.wake_at,p_timezone,p_boundary)=p_day
 ), night as (
  select s.bed_at,s.wake_at,s.tz from public.sleep s
  where s.user_id=auth.uid() and s.deleted_at is null and s.is_main and s.wake_at is not null
    and isfinite(s.wake_at) and public.logical_date(s.wake_at,p_timezone,p_boundary)=p_day
  order by s.wake_at desc,s.id limit 1
 ), day_exercises as (
  select e.exercise_id,e.weight_kg,max(s.reps) reps
  from public.gym_workout_exercises e join public.gym_workouts w using(user_id,date)
  join public.gym_sets s using(user_id,date,exercise_id)
  where e.user_id=auth.uid() and e.date=p_day and e.deleted_at is null and w.deleted_at is null and s.deleted_at is null
  group by e.exercise_id,e.weight_kg
 ), prior as (
  select e.exercise_id,e.weight_kg,max(s.reps) reps
  from public.gym_workout_exercises e join public.gym_workouts w using(user_id,date)
  join public.gym_sets s using(user_id,date,exercise_id)
  join day_exercises d on d.exercise_id=e.exercise_id
  where e.user_id=auth.uid() and e.date<p_day and e.deleted_at is null and w.deleted_at is null and s.deleted_at is null
  group by e.exercise_id,e.weight_kg
 ), best as (
  select distinct on (exercise_id) exercise_id,weight_kg,reps from prior
  order by exercise_id,weight_kg desc nulls last,reps desc
 ), habits as (
  select count(*) total,count(*) filter(where
   (t.kind='check' and e.value_bool is true) or (t.kind<>'check' and e.value_num is not null)) done
  from public.trackers t left join public.tracker_entries e
   on e.user_id=t.user_id and e.tracker_id=t.id and e.date=p_day and e.deleted_at is null
  where t.user_id=auth.uid() and t.grp='habits' and t.impact>0 and t.archived_at is null
    and public.shtab_tracker_due(t.id,p_day)
 )
 select jsonb_build_object(
  'day',p_day,'sleep_logged',exists(select 1 from sleep_rows),
  -- Anchor the target to the wake's calendar night, as today_rings does for sleep.date.
  'bed_before_target',coalesce((select isfinite(n.bed_at) and
    (n.bed_at at time zone n.tz)<=((n.wake_at at time zone n.tz)::date+p_target
     -case when p_target>=time '12:00' then interval '1 day' else interval '0' end)
    from night n),false),
  'workout_done',exists(select 1 from day_exercises),
  'workout_is_pr',exists(select 1 from day_exercises d join best b using(exercise_id)
    where d.weight_kg>b.weight_kg or (d.weight_kg is not distinct from b.weight_kg and d.reps>b.reps)),
  'habits_done',(select done from habits),'habits_total',(select total from habits),
  'main_task_done',exists(select 1 from public.tasks t where t.user_id=auth.uid() and t.date=p_day
    and t.list='today' and t.is_main and t.done_at is not null and t.deleted_at is null)
 );
$$;
revoke all on function private.game_day(date,text,integer,time) from public,anon,authenticated,service_role;

create function public.game_feed() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c record;
begin
 if public.request_client_id() is not null then
  raise exception 'AI connections are read-only' using errcode='42501';
 end if;
 select * into c from public.shtab_clock();
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 return jsonb_build_object('server_now_ms',floor(extract(epoch from now())*1000)::bigint,
  'today',private.game_day(c.today,c.timezone,c.boundary,c.target_bedtime),
  'yesterday',private.game_day(c.today-1,c.timezone,c.boundary,c.target_bedtime));
end;
$$;

create function public.game_load() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c record; s public.game_saves%rowtype;
begin
 if public.request_client_id() is not null then
  raise exception 'AI connections are read-only' using errcode='42501';
 end if;
 select * into c from public.shtab_clock();
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select * into s from public.game_saves where user_id=c.user_id;
 return jsonb_build_object('version',coalesce(s.version,0),'schema_version',s.schema_version,'state',s.state,
  'claims',coalesce((select jsonb_agg(jsonb_build_object('key',g.key,'ratio',g.ratio) order by g.key)
   from public.game_claims g where g.user_id=c.user_id and g.day in (c.today,c.today-1)),'[]'::jsonb));
end;
$$;

create function public.game_write(p_payload jsonb,p_idempotency_key uuid,p_event_at timestamptz)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c record; h text; saved_hash text; receipt uuid; expected bigint; current_version bigint; next_version bigint;
 schema_v integer; item jsonb; claim_key text; claim_day date; claim_ratio numeric; old_ratio numeric;
 feed jsonb; fact jsonb; total numeric; done numeric; session_day date;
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
  if split_part(claim_key,':',1)='habits' then
   if jsonb_typeof(item->'ratio') is distinct from 'number' then
    raise exception 'Habits ratio required' using errcode='22023';
   end if;
   claim_ratio:=(item->>'ratio')::numeric;
   select g.ratio into old_ratio from public.game_claims g where g.user_id=c.user_id and g.key=claim_key;
   if feed is null then feed:=public.game_feed(); end if;
   fact:=feed->(case when claim_day=c.today then 'today' else 'yesterday' end);
   total:=(fact->>'habits_total')::numeric; done:=(fact->>'habits_done')::numeric;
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
  session_day:=(item->>'day')::date;
  if not isfinite(session_day) or session_day>c.today then raise exception 'Invalid game session day' using errcode='22023'; end if;
  insert into public.game_sessions(id,user_id,day,game,difficulty,q,duration_ms)
   values((item->>'id')::uuid,c.user_id,session_day,item->>'game',(item->>'difficulty')::integer,
     (item->>'q')::numeric,(item->>'duration_ms')::integer);
 end loop;
 insert into public.game_saves(user_id,schema_version,state,version)
  values(c.user_id,schema_v,p_payload->'state',next_version)
  on conflict(user_id) do update set schema_version=excluded.schema_version,state=excluded.state,version=excluded.version;
 return jsonb_build_object('version',next_version);
end;
$$;

alter function public.game_feed() owner to postgres;
alter function public.game_load() owner to postgres;
alter function public.game_write(jsonb,uuid,timestamptz) owner to postgres;
revoke all on function public.game_feed(),public.game_load(),public.game_write(jsonb,uuid,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.game_feed(),public.game_load(),public.game_write(jsonb,uuid,timestamptz) to authenticated;
commit;
