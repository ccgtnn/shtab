-- Training, step 1. Review only; production application requires approved backup workflow.
begin;
create table public.gym_exercises (
 user_id uuid not null references auth.users(id),
 id uuid not null,
 name text not null check(name=btrim(name) and char_length(name) between 1 and 80),
 kind text not null check(kind in ('weighted','bodyweight')),
 sort_order integer not null default 0,
 archived_at timestamptz,
 primary key(user_id,id), unique(user_id,id,kind)
);
create unique index gym_exercises_active_name on public.gym_exercises(user_id,lower(name)) where archived_at is null;
create table public.gym_workouts (
 user_id uuid not null references auth.users(id), date date not null check(isfinite(date)),
 version integer not null check(version>0),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
 primary key(user_id,date)
);
create table public.gym_workout_exercises (
 user_id uuid not null, date date not null, exercise_id uuid not null, kind text not null,
 -- Unconstrained numeric deliberately checks precision BEFORE any typmod rounding.
 weight_kg numeric,
 deleted_at timestamptz,
 primary key(user_id,date,exercise_id),
 foreign key(user_id,date) references public.gym_workouts(user_id,date),
 foreign key(user_id,exercise_id) references public.gym_exercises(user_id,id),
 foreign key(user_id,exercise_id,kind) references public.gym_exercises(user_id,id,kind),
 check((kind='weighted' and weight_kg is not null and weight_kg between 0.01 and 1000 and weight_kg=round(weight_kg,2))
    or (kind='bodyweight' and weight_kg is null))
);
create index gym_exercise_history on public.gym_workout_exercises(user_id,exercise_id,date desc) where deleted_at is null;
create table public.gym_sets (
 user_id uuid not null, date date not null, exercise_id uuid not null,
 position integer not null check(position between 1 and 50), reps integer not null check(reps between 1 and 999),
 deleted_at timestamptz,
 primary key(user_id,date,exercise_id,position),
 foreign key(user_id,date,exercise_id) references public.gym_workout_exercises(user_id,date,exercise_id)
);
create function private.gym_kind_fixed() returns trigger language plpgsql set search_path='' as $$
begin
 if new.kind is distinct from old.kind then raise exception 'Exercise kind is immutable' using errcode='22023'; end if;
 return new;
end;
$$;
revoke all on function private.gym_kind_fixed() from public,anon,authenticated,service_role;
create trigger gym_kind_fixed before update on public.gym_exercises for each row execute function private.gym_kind_fixed();
do $$
declare t text;
begin
 foreach t in array array['gym_exercises','gym_workouts','gym_workout_exercises','gym_sets'] loop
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
 end loop;
end;
$$;

create function public.gym_snapshot(p_date date default null) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare c record; d date; result jsonb;
begin
 if public.request_client_id() is not null and current_user <> 'postgres' then
  raise exception 'AI reads require audited wrappers' using errcode='42501';
 end if;
 select * into c from public.shtab_clock();
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 d:=coalesce(p_date,c.today);
 if not isfinite(d) then raise exception 'Invalid date' using errcode='22023'; end if;
 with defaults(id,name,kind,sort_order) as (values
 ('00000000-0000-4000-8000-000000000001'::uuid,'Жим стоя','weighted',1),
 ('00000000-0000-4000-8000-000000000002'::uuid,'Сгибания на бицепс','weighted',2),
 ('00000000-0000-4000-8000-000000000003'::uuid,'Становая тяга','weighted',3),
 ('00000000-0000-4000-8000-000000000004'::uuid,'Приседания','weighted',4),
 ('00000000-0000-4000-8000-000000000005'::uuid,'Отжимания','bodyweight',5)),
 catalog as (
  select e.id,e.name,e.kind,e.sort_order,e.archived_at from public.gym_exercises e where e.user_id=c.user_id
  union all select v.*,null::timestamptz from defaults v where not exists(
   select 1 from public.gym_exercises e where e.user_id=c.user_id and e.id=v.id)
 ), cards as (
  select e.exercise_id,e.kind,e.weight_kg,
   (select jsonb_agg(s.reps order by s.position) from public.gym_sets s
    where s.user_id=c.user_id and s.date=d and s.exercise_id=e.exercise_id and s.deleted_at is null) reps
  from public.gym_workout_exercises e join public.gym_workouts w using(user_id,date)
  where e.user_id=c.user_id and e.date=d and e.deleted_at is null and w.deleted_at is null
 )
 select jsonb_build_object('today',c.today,'date',d,
  'version',coalesce((select w.version from public.gym_workouts w where w.user_id=c.user_id and w.date=d),0),
  'exercises',coalesce((select jsonb_agg(to_jsonb(x) order by x.exercise_id) from cards x where x.reps is not null),'[]'::jsonb),
  'catalog',coalesce((select jsonb_agg(to_jsonb(x)||jsonb_build_object('previous',(
    select jsonb_build_object('date',h.date,'weight_kg',h.weight_kg,'reps',(
     select jsonb_agg(s.reps order by s.position) from public.gym_sets s where s.user_id=c.user_id and s.date=h.date and s.exercise_id=x.id and s.deleted_at is null))
    from public.gym_workout_exercises h join public.gym_workouts w using(user_id,date)
    where h.user_id=c.user_id and h.exercise_id=x.id and h.date<d and h.deleted_at is null and w.deleted_at is null
     and exists(select 1 from public.gym_sets s where s.user_id=c.user_id and s.date=h.date and s.exercise_id=x.id and s.deleted_at is null)
    order by h.date desc limit 1)) order by x.sort_order,x.id)
   from catalog x),'[]'::jsonb)) into result;
 return result;
end;
$$;

create function public.gym_progress(p_exercise_id uuid) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare c record; k text; result jsonb;
begin
 if public.request_client_id() is not null and current_user <> 'postgres' then
  raise exception 'AI reads require audited wrappers' using errcode='42501';
 end if;
 select * into c from public.shtab_clock();
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select x->>'kind' into k from jsonb_array_elements(public.gym_snapshot(c.today)->'catalog') x where (x->>'id')::uuid=p_exercise_id;
 if k is null then raise exception 'Unknown exercise' using errcode='22023'; end if;
 with points as (
  select e.date,case when e.kind='weighted' then e.weight_kg else max(s.reps)::numeric end value
  from public.gym_workout_exercises e join public.gym_workouts w using(user_id,date)
  join public.gym_sets s using(user_id,date,exercise_id)
  where e.user_id=c.user_id and e.exercise_id=p_exercise_id and e.date<=c.today
   and e.deleted_at is null and w.deleted_at is null and s.deleted_at is null
  group by e.date,e.kind,e.weight_kg
 ), records as (select p.*,max(value) over(order by date rows between unbounded preceding and 1 preceding) previous_max from points p),
 best as (select date,value from points order by value desc,date limit 1)
 select jsonb_build_object('exercise_id',p_exercise_id,'unit',case when k='weighted' then 'kg' else 'reps' end,
  'from',(c.today-interval '3 months')::date,'to',c.today,
  'points',coalesce((select jsonb_agg(jsonb_build_object('date',r.date,'value',r.value,'is_record',coalesce(r.value>r.previous_max,false),
   'is_personal_best',r.date=(select b.date from best b)) order by r.date) from records r where r.date>=(c.today-interval '3 months')::date),'[]'::jsonb),
  'personal_best',(select to_jsonb(b) from best b)) into result;
 return result;
end;
$$;

create function public.gym_summary(p_month date default null) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare c record; d date; stop date; result jsonb;
begin
 if public.request_client_id() is not null and current_user <> 'postgres' then
  raise exception 'AI reads require audited wrappers' using errcode='42501';
 end if;
 select * into c from public.shtab_clock();
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if not isfinite(coalesce(p_month,c.today)) then raise exception 'Invalid month' using errcode='22023'; end if;
 d:=date_trunc('month',coalesce(p_month,c.today))::date; stop:=(d+interval '1 month')::date;
 with points as (
  select e.exercise_id,e.date,case when e.kind='weighted' then e.weight_kg else max(s.reps)::numeric end value,count(*) sets
  from public.gym_workout_exercises e join public.gym_workouts w using(user_id,date)
  join public.gym_sets s using(user_id,date,exercise_id)
  where e.user_id=c.user_id and e.date<stop and e.deleted_at is null and w.deleted_at is null and s.deleted_at is null
  group by e.exercise_id,e.date,e.kind,e.weight_kg
 ), records as (select p.*,max(value) over(partition by exercise_id order by date rows between unbounded preceding and 1 preceding) previous_max from points p)
 select jsonb_build_object('from',d,'to',stop-1,'workouts',count(distinct date),'sets',coalesce(sum(sets),0),
  'records',count(*) filter(where value>previous_max)) into result from records where date>=d;
 return result;
end;
$$;

create function public.gym_overview_days(p_from date,p_to date)
returns table(date date,exercises bigint,sets bigint)
language plpgsql stable security invoker set search_path='' as $$
declare u uuid;
begin
 if public.request_client_id() is not null and current_user <> 'postgres' then
  raise exception 'AI reads require audited wrappers' using errcode='42501';
 end if;
 u:=auth.uid();
 if u is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to) or p_to<p_from
  or p_to-p_from>30 or date_trunc('month',p_from)<>date_trunc('month',p_to) then
  raise exception 'One calendar month required (up to 31 dates)' using errcode='22023';
 end if;
 return query select w.date,count(distinct e.exercise_id),count(*)
 from public.gym_workouts w join public.gym_workout_exercises e using(user_id,date)
 join public.gym_sets s using(user_id,date,exercise_id)
 where w.user_id=u and w.date between p_from and p_to and w.deleted_at is null and e.deleted_at is null and s.deleted_at is null
 group by w.date order by w.date;
end;
$$;

create function public.gym_write(p_date date,p_kind text,p_payload jsonb,p_idempotency_key uuid,p_event_at timestamptz)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c record; receipt uuid; h text; saved text; current_version integer; expected integer;
 item jsonb; r jsonb; e public.gym_exercises%rowtype; eid uuid; ids uuid[]:='{}'; pos integer;
 weight numeric; n numeric; result jsonb;
begin
 if public.request_client_id() is not null then
  raise exception 'AI connections are read-only' using errcode='42501';
 end if;
 select * into c from public.shtab_clock();
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_kind is null or p_kind not in ('save_workout','clear_workout','add_exercise','rename_exercise','set_exercise_archived')
  or p_payload is null or jsonb_typeof(p_payload)<>'object' or p_idempotency_key is null
  or p_event_at is null or not isfinite(p_event_at) then
  raise exception 'Invalid operation envelope' using errcode='22023';
 end if;
 if p_kind in ('save_workout','clear_workout') then
  if p_date is null or not isfinite(p_date) or p_date>c.today then raise exception 'Invalid workout date' using errcode='22023'; end if;
 elsif p_date is not null then raise exception 'Catalog operation requires null date' using errcode='22023'; end if;
 h:=md5(jsonb_build_array('gym',p_date,p_kind,p_payload,p_event_at)::text);
 insert into public.operation_receipts(user_id,idempotency_key,request_hash) values(c.user_id,p_idempotency_key,h)
 on conflict(user_id,idempotency_key) do nothing returning id into receipt;
 if receipt is null then
  select x.request_hash into saved from public.operation_receipts x where x.user_id=c.user_id and x.idempotency_key=p_idempotency_key;
  if saved is distinct from h then raise exception 'Idempotency key reused for another operation' using errcode='22023'; end if;
  -- A replay returns current state even after a later edit; never rechecks the old version.
  return public.gym_snapshot(p_date);
 end if;
 perform pg_advisory_xact_lock(hashtextextended('gym:'||c.user_id::text,0));
 -- Defaults are virtual on reads. Materialize under the same owner lock; retain edits.
 insert into public.gym_exercises(user_id,id,name,kind,sort_order)
 select c.user_id,(x->>'id')::uuid,x->>'name',x->>'kind',(x->>'sort_order')::integer
 from jsonb_array_elements(public.gym_snapshot(c.today)->'catalog') x
 where (x->>'id')::uuid in ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000005')
 on conflict(user_id,id) do nothing;
 if p_kind in ('save_workout','clear_workout') then
  if jsonb_typeof(p_payload->'expected_version') is distinct from 'number'
   or (p_payload->>'expected_version')::numeric<0
   or (p_payload->>'expected_version')::numeric<>trunc((p_payload->>'expected_version')::numeric)
   or exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('expected_version','exercises')) then
   raise exception 'Invalid expected version or payload' using errcode='22023';
  end if;
  expected:=(p_payload->>'expected_version')::integer;
  select w.version into current_version from public.gym_workouts w where w.user_id=c.user_id and w.date=p_date;
  current_version:=coalesce(current_version,0);
  if expected<>current_version then raise exception 'Gym version conflict' using errcode='23514',detail='gym_version_conflict'; end if;
  if p_kind='save_workout' then
   if jsonb_typeof(p_payload->'exercises') is distinct from 'array' then raise exception 'Exercises required' using errcode='22023'; end if;
   if jsonb_array_length(p_payload->'exercises') not between 1 and 50 then raise exception 'Expected 1 to 50 exercises' using errcode='22023'; end if;
   -- Validate the whole snapshot before soft-removing anything (including archive eligibility).
   for item in select value from jsonb_array_elements(p_payload->'exercises') loop
    if jsonb_typeof(item)<>'object' or jsonb_typeof(item->'exercise_id') is distinct from 'string'
     or exists(select 1 from jsonb_object_keys(item) k where k not in ('exercise_id','weight_kg','reps')) then
     raise exception 'Invalid exercise payload' using errcode='22023';
    end if;
    eid:=(item->>'exercise_id')::uuid;
    if eid=any(ids) then raise exception 'Duplicate exercise' using errcode='22023'; end if;
    ids:=array_append(ids,eid);
    select * into e from public.gym_exercises x where x.user_id=c.user_id and x.id=eid;
    if not found then raise exception 'Unknown exercise' using errcode='22023'; end if;
    if e.archived_at is not null and not exists(select 1 from public.gym_workout_exercises x join public.gym_workouts w using(user_id,date)
      where x.user_id=c.user_id and x.date=p_date and x.exercise_id=eid and x.deleted_at is null and w.deleted_at is null) then
     raise exception 'Exercise is archived' using errcode='22023';
    end if;
    if e.kind='weighted' then
     if jsonb_typeof(item->'weight_kg') is distinct from 'number' then raise exception 'Numeric weight required' using errcode='22023'; end if;
     weight:=(item->>'weight_kg')::numeric;
     if weight not between 0.01 and 1000 or weight<>round(weight,2) then raise exception 'Invalid weight precision or range' using errcode='22023'; end if;
    elsif item->>'weight_kg' is not null then raise exception 'Bodyweight exercise has no weight' using errcode='22023'; end if;
    if jsonb_typeof(item->'reps') is distinct from 'array' then raise exception 'Reps array required' using errcode='22023'; end if;
    if jsonb_array_length(item->'reps') not between 1 and 50 then raise exception 'Expected 1 to 50 sets' using errcode='22023'; end if;
    for r in select value from jsonb_array_elements(item->'reps') loop
     if jsonb_typeof(r)<>'number' then raise exception 'Integer reps required' using errcode='22023'; end if;
     n:=r::text::numeric;
     if n not between 1 and 999 or n<>trunc(n) then raise exception 'Invalid reps' using errcode='22023'; end if;
    end loop;
   end loop;
  elsif p_payload ? 'exercises' then raise exception 'Clear accepts only expected_version' using errcode='22023';
  end if;
  insert into public.gym_workouts(user_id,date,version,deleted_at)
   values(c.user_id,p_date,current_version+1,case when p_kind='clear_workout' then now() end)
  on conflict(user_id,date) do update set version=excluded.version,updated_at=now(),deleted_at=excluded.deleted_at;
  update public.gym_sets set deleted_at=now() where user_id=c.user_id and date=p_date and deleted_at is null;
  update public.gym_workout_exercises set deleted_at=now() where user_id=c.user_id and date=p_date and deleted_at is null;
  if p_kind='save_workout' then
   for item in select value from jsonb_array_elements(p_payload->'exercises') loop
    eid:=(item->>'exercise_id')::uuid;
    select * into e from public.gym_exercises x where x.user_id=c.user_id and x.id=eid;
    insert into public.gym_workout_exercises(user_id,date,exercise_id,kind,weight_kg)
     values(c.user_id,p_date,eid,e.kind,(item->>'weight_kg')::numeric)
    on conflict(user_id,date,exercise_id) do update set weight_kg=excluded.weight_kg,deleted_at=null;
    pos:=0;
    for r in select value from jsonb_array_elements(item->'reps') loop
     pos:=pos+1;
     insert into public.gym_sets(user_id,date,exercise_id,position,reps) values(c.user_id,p_date,eid,pos,((r::text)::numeric)::integer)
     on conflict(user_id,date,exercise_id,position) do update set reps=excluded.reps,deleted_at=null;
    end loop;
   end loop;
  end if;
 else
  if jsonb_typeof(p_payload->'id') is distinct from 'string' then raise exception 'Exercise ID required' using errcode='22023'; end if;
  eid:=(p_payload->>'id')::uuid;
  if p_kind='add_exercise' then
   if eid in ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003',
    '00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000005') then raise exception 'Reserved exercise ID' using errcode='22023'; end if;
   if jsonb_typeof(p_payload->'name') is distinct from 'string' or jsonb_typeof(p_payload->'kind') is distinct from 'string'
    or exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('id','name','kind')) then raise exception 'Invalid exercise' using errcode='22023'; end if;
   insert into public.gym_exercises(user_id,id,name,kind,sort_order)
   values(c.user_id,eid,btrim(p_payload->>'name'),p_payload->>'kind',
    (select coalesce(max(x.sort_order),0)+1 from public.gym_exercises x where x.user_id=c.user_id));
  elsif p_kind='rename_exercise' then
   if jsonb_typeof(p_payload->'name') is distinct from 'string'
    or exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('id','name')) then raise exception 'Invalid exercise name' using errcode='22023'; end if;
   update public.gym_exercises set name=btrim(p_payload->>'name') where user_id=c.user_id and id=eid;
   if not found then raise exception 'Unknown exercise' using errcode='22023'; end if;
  else
   if jsonb_typeof(p_payload->'archived') is distinct from 'boolean'
    or exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('id','archived')) then raise exception 'Invalid archived flag' using errcode='22023'; end if;
   update public.gym_exercises set archived_at=case when (p_payload->>'archived')::boolean then coalesce(archived_at,now()) end where user_id=c.user_id and id=eid;
   if not found then raise exception 'Unknown exercise' using errcode='22023'; end if;
  end if;
 end if;
 result:=public.gym_snapshot(p_date);
 return result;
end;
$$;
-- Explicit ownership and capability grants; no direct client DML.
alter function public.gym_write(date,text,jsonb,uuid,timestamptz) owner to postgres;
alter function public.gym_snapshot(date) owner to postgres;
alter function public.gym_progress(uuid) owner to postgres;
alter function public.gym_summary(date) owner to postgres;
alter function public.gym_overview_days(date,date) owner to postgres;
revoke all on function public.gym_write(date,text,jsonb,uuid,timestamptz),public.gym_snapshot(date),public.gym_progress(uuid),public.gym_summary(date),public.gym_overview_days(date,date) from public,anon,authenticated,service_role;
grant execute on function public.gym_write(date,text,jsonb,uuid,timestamptz),public.gym_snapshot(date),public.gym_progress(uuid),public.gym_summary(date),public.gym_overview_days(date,date) to authenticated;
commit;
