-- V1a: invoker RPCs preserve RLS; no business formulas are implemented in TypeScript.
create function public.shtab_clock()
returns table(user_id uuid, timezone text, boundary integer, target_bedtime time, local_now timestamp, today date)
language sql stable security invoker set search_path = '' as $$
  select auth.uid(), coalesce(s.timezone,'Asia/Yekaterinburg'), coalesce(s.day_boundary_hour,4)::integer,
    coalesce(s.target_bedtime,'23:00'::time), now() at time zone coalesce(s.timezone,'Asia/Yekaterinburg'),
    public.logical_date(now(),coalesce(s.timezone,'Asia/Yekaterinburg'),coalesce(s.day_boundary_hour,4))
  from (select 1) x left join public.settings s on s.user_id=auth.uid();
$$;

create function public.shtab_scheduled(p_type text,p_days smallint[],p_starts date,p_date date)
returns boolean language sql immutable security invoker set search_path = '' as $$
 select p_starts<=p_date and case when p_type='daily' then true
   when p_type in ('weekdays','weekly') then extract(isodow from p_date)::smallint=any(coalesce(p_days,'{}'::smallint[]))
   else false end;
$$;

create function public.trackers_due(p_date date)
returns table(id uuid,name text,kind text,grp text,impact smallint,schedule_type text,schedule_days smallint[],
 time_of_day time,unit text,sort_order integer,starts_on date,entry_id uuid,marked boolean,value_bool boolean,value_num numeric,note text,is_available boolean)
language sql stable security invoker set search_path = '' as $$
 select t.id,t.name,t.kind,t.grp,t.impact,t.schedule_type,t.schedule_days,t.time_of_day,t.unit,t.sort_order,t.starts_on,
 e.id,e.id is not null,e.value_bool,e.value_num,e.note,
 p_date<c.today or (p_date=c.today and (t.grp<>'pills' or
   c.local_now+interval '1 hour'>=p_date+coalesce(t.time_of_day,make_time(c.boundary,0,0))+
     case when coalesce(t.time_of_day,make_time(c.boundary,0,0))<make_time(c.boundary,0,0) then interval '1 day' else interval '0' end))
 from public.trackers t cross join public.shtab_clock() c
 left join public.tracker_entries e on e.tracker_id=t.id and e.user_id=c.user_id and e.date=p_date and e.deleted_at is null
 where t.user_id=c.user_id and t.archived_at is null and public.shtab_scheduled(t.schedule_type,t.schedule_days,t.starts_on,p_date)
 order by t.sort_order,t.created_at,t.id;
$$;

create function public.today_rings(p_date date)
returns table(tasks numeric,sleep numeric,pills numeric,trackers numeric)
language sql stable security invoker set search_path = '' as $$
 with c as (select * from public.shtab_clock()),
 t as (select coalesce(sum(case when done_at is not null then case when is_main then 3 else 1 end else 0 end)::numeric/
   nullif(sum(case when is_main then 3 else 1 end),0),0) value from public.tasks,c
   where tasks.user_id=c.user_id and tasks.list='today' and tasks.date=p_date and deleted_at is null),
 s as (select greatest(0,least(1,1-extract(epoch from ((s.bed_at at time zone s.tz)-
   (p_date+c.target_bedtime-case when c.target_bedtime>=time '12:00' then interval '1 day' else interval '0' end)))/10800)) value
   from public.sleep s,c where s.user_id=c.user_id and s.date=p_date and s.is_main and s.deleted_at is null and s.bed_at is not null),
 due as (select * from public.trackers_due(p_date)),
 p as (select coalesce(count(*) filter(where value_bool is true)::numeric/nullif(count(*),0),0) value from due where grp='pills' and is_available),
 r as (select coalesce(sum(case when (kind='check' and value_bool is true) or (kind<>'check' and value_num is not null) then impact else 0 end)::numeric/nullif(sum(impact),0),0) value from due where impact>0)
 select case when p_date<=c.today then t.value else 0 end,
   case when p_date<=c.today then coalesce((select value from s),0) else 0 end,
   case when p_date<=c.today then p.value else 0 end,case when p_date<=c.today then r.value else 0 end
 from c,t,p,r;
$$;

create function public.ratings_compare(p_date date,p_period text)
returns table(mood numeric,energy numeric,wellbeing numeric,efficiency numeric,bedtime_minutes numeric)
language plpgsql stable security invoker set search_path = '' as $$
declare v_start date;
begin
 if p_period not in ('day','week','month','all') or p_period is null then raise exception 'Invalid comparison period' using errcode='22023'; end if;
 v_start:=case p_period when 'day' then p_date-1 when 'week' then p_date-7 when 'month' then (p_date-interval '1 month')::date else '-infinity'::date end;
 return query with d as (
   select avg(d.mood) mood,avg(d.energy) energy,avg(d.wellbeing) wellbeing,avg(d.efficiency) efficiency
   from public.days d where d.user_id=auth.uid() and d.deleted_at is null and d.date>=v_start and d.date<p_date
 ), s as (
   select mod(avg(mod((extract(epoch from ((s.bed_at at time zone s.tz)::time))/60-720+1440)::numeric,1440)+720),1440) bedtime
   from public.sleep s where s.user_id=auth.uid() and s.is_main and s.deleted_at is null and s.date>=v_start and s.date<p_date
 ) select d.mood,d.energy,d.wellbeing,d.efficiency,s.bedtime from d,s;
end;
$$;

create function public.today_snapshot(p_date date default null)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare c record; s record; result jsonb; segments jsonb:='[]'; b numeric; w numeric; goal numeric; duration numeric;
begin
 select * into c from public.shtab_clock();
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 p_date:=coalesce(p_date,c.today);
 select sl.*,extract(epoch from ((sl.bed_at at time zone sl.tz)-(p_date-1)::timestamp))/60 bed_minute,
   extract(epoch from ((sl.wake_at at time zone sl.tz)-(p_date-1)::timestamp))/60 wake_minute
 into s from public.sleep sl where sl.user_id=c.user_id and sl.date=p_date and sl.is_main and sl.deleted_at is null;
 if found and s.bed_at is not null and s.wake_at is not null then
   b:=greatest(1260,least(2160,s.bed_minute)); w:=greatest(1260,least(2160,s.wake_minute));
   goal:=extract(epoch from c.target_bedtime)/60+case when c.target_bedtime<time '12:00' then 1440 else 0 end;
   duration:=extract(epoch from (s.wake_at-s.bed_at))/60;
   if s.bed_minute<=goal then
     segments:=segments||jsonb_build_array(jsonb_build_object('from',b,'to',greatest(b,least(w,1920)),'tone','green'));
   else
     segments:=segments||jsonb_build_array(jsonb_build_object('from',greatest(1260,least(2160,goal)),'to',b,'tone','red'),
       jsonb_build_object('from',b,'to',greatest(b,least(w,1920)),'tone','gray'));
   end if;
   segments:=segments||jsonb_build_array(jsonb_build_object('from',greatest(b,1920),'to',greatest(greatest(b,1920),w),'tone','blue'));
 end if;
 select jsonb_build_object(
   'date',p_date,'today',c.today,'server_now',now(),'local_time',c.local_now::time,
   'settings',jsonb_build_object('timezone',c.timezone,'day_boundary_hour',c.boundary,'target_bedtime',c.target_bedtime),
   'ratings_available',p_date<c.today or (p_date=c.today and c.local_now>=p_date+time '19:00'),
   'day',(select to_jsonb(d) from public.days d where d.user_id=c.user_id and d.date=p_date and d.deleted_at is null),
   'sleep',case when s.id is null then null else to_jsonb(s)||jsonb_build_object('duration_minutes',duration,'segments',segments) end,
   'rings',(select to_jsonb(r) from public.today_rings(p_date) r),
   'trackers',coalesce((select jsonb_agg(to_jsonb(t)) from public.trackers_due(p_date) t),'[]'),
   'tasks',coalesce((select jsonb_agg(to_jsonb(t) order by t.is_main desc,t.sort_order,t.created_at,t.id) from public.tasks t where t.user_id=c.user_id and t.date=p_date and t.list='today' and t.deleted_at is null),'[]'),
   'inbox',coalesce((select jsonb_agg(to_jsonb(t) order by t.sort_order,t.created_at,t.id) from public.tasks t where t.user_id=c.user_id and t.list='inbox' and t.deleted_at is null),'[]'),
   'action_axis_end',1440+c.boundary*60,
   'actions',coalesce((select jsonb_agg(to_jsonb(a)||jsonb_build_object('local_time',(a.at at time zone c.timezone)::time,
      'minute',greatest(480,extract(epoch from ((a.at at time zone c.timezone)-p_date::timestamp))/60)) order by a.at,a.created_at,a.id)
      from public.actions a where a.user_id=c.user_id and a.date=p_date and a.deleted_at is null),'[]')
 ) into result;
 return result;
end;
$$;

-- Durable idempotency keeps retries and offline timer stops from double-counting.
create table public.operation_receipts (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id),
 idempotency_key uuid not null, request_hash text not null, source text not null default 'site',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(user_id,idempotency_key)
);
alter table public.operation_receipts enable row level security;
revoke all on public.operation_receipts from public,anon,authenticated;
grant select,insert on public.operation_receipts to authenticated;
create policy select_own on public.operation_receipts for select to authenticated using(user_id=(select auth.uid()));
create policy insert_own on public.operation_receipts for insert to authenticated with check(user_id=(select auth.uid()));
create trigger set_updated_at before update on public.operation_receipts for each row execute function public.touch_updated_at();

create function public.today_write(p_date date,p_kind text,p_payload jsonb,p_idempotency_key uuid,p_event_at timestamptz)
returns jsonb language plpgsql volatile security invoker set search_path = '' as $$
declare c record; receipt uuid; request_hash text; saved_hash text; t public.tasks%rowtype; tr public.trackers%rowtype;
 v_id uuid; v_event timestamptz; v_bed timestamptz; v_wake timestamptz; v_min integer; v_ids uuid[]; v_item uuid; n integer:=0;
begin
 select * into c from public.shtab_clock();
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_date is null or p_date>c.today then raise exception 'Future dates are not writable' using errcode='22023'; end if;
 if p_idempotency_key is null or p_payload is null or p_event_at is null then raise exception 'Operation metadata required' using errcode='22023'; end if;
 request_hash:=md5(jsonb_build_array(p_date,p_kind,p_payload,p_event_at)::text);
 insert into public.operation_receipts(user_id,idempotency_key,request_hash) values(c.user_id,p_idempotency_key,request_hash)
 on conflict(user_id,idempotency_key) do nothing returning id into receipt;
 if receipt is null then
   select r.request_hash into saved_hash from public.operation_receipts r where r.user_id=c.user_id and r.idempotency_key=p_idempotency_key;
   if saved_hash is distinct from request_hash then raise exception 'Idempotency key reused for another operation' using errcode='22023'; end if;
   return public.today_snapshot(p_date);
 end if;
 v_event:=least(p_event_at,now());
 v_id:=(p_payload->>'id')::uuid;
 if p_kind='day' then
   if not (p_date<c.today or c.local_now>=p_date+time '19:00') then raise exception 'Ratings open at 19:00' using errcode='22023'; end if;
   insert into public.days(user_id,date,mood,energy,wellbeing,efficiency,wellbeing_note)
   values(c.user_id,p_date,(p_payload->>'mood')::smallint,(p_payload->>'energy')::smallint,(p_payload->>'wellbeing')::smallint,(p_payload->>'efficiency')::smallint,p_payload->>'wellbeing_note')
   on conflict(user_id,date) where deleted_at is null do update set mood=excluded.mood,energy=excluded.energy,wellbeing=excluded.wellbeing,efficiency=excluded.efficiency,wellbeing_note=excluded.wellbeing_note;
 elsif p_kind='sleep' then
   if (p_payload->>'bed_minute')::integer not between 0 and 2879 or (p_payload->>'wake_minute')::integer not between 0 and 2879 then raise exception 'Invalid sleep time' using errcode='22023'; end if;
   v_bed:=((p_date-1)::timestamp+make_interval(mins=>(p_payload->>'bed_minute')::integer)) at time zone c.timezone;
   v_wake:=((p_date-1)::timestamp+make_interval(mins=>(p_payload->>'wake_minute')::integer)) at time zone c.timezone;
   if v_bed is null or v_wake is null or v_wake<=v_bed then raise exception 'Wake must follow bedtime' using errcode='22023'; end if;
   insert into public.sleep(user_id,date,bed_at,wake_at,tz) values(c.user_id,p_date,v_bed,v_wake,c.timezone)
   on conflict(user_id,date) where is_main and deleted_at is null do update set bed_at=excluded.bed_at,wake_at=excluded.wake_at,tz=excluded.tz;
 elsif p_kind='entry' then
   select * into tr from public.trackers where id=(p_payload->>'tracker_id')::uuid and user_id=c.user_id and archived_at is null;
   if not found or not public.shtab_scheduled(tr.schedule_type,tr.schedule_days,tr.starts_on,p_date) then raise exception 'Tracker is not scheduled' using errcode='22023'; end if;
   if not exists(select 1 from public.trackers_due(p_date) d where d.id=tr.id and d.is_available) then raise exception 'Tracker not available yet' using errcode='22023'; end if;
   if tr.kind='check' and (p_payload->>'value_bool') is null then raise exception 'Boolean value required' using errcode='22023'; end if;
   if tr.kind<>'check' and (p_payload->>'value_num') is null then raise exception 'Numeric value required' using errcode='22023'; end if;
   if tr.kind='scale' and (p_payload->>'value_num')::numeric not between 1 and 10 then raise exception 'Scale value must be 1 to 10' using errcode='22023'; end if;
   insert into public.tracker_entries(user_id,tracker_id,date,value_bool,value_num,note)
   values(c.user_id,tr.id,p_date,case when tr.kind='check' then (p_payload->>'value_bool')::boolean end,case when tr.kind<>'check' then (p_payload->>'value_num')::numeric end,p_payload->>'note')
   on conflict(tracker_id,date) where deleted_at is null do update set value_bool=excluded.value_bool,value_num=excluded.value_num,note=excluded.note;
 elsif p_kind='action' then
   if coalesce(trim(p_payload->>'text'),'')='' then raise exception 'Action text required' using errcode='22023'; end if;
   v_bed:=(p_date+(p_payload->>'time')::time+case when (p_payload->>'time')::time<make_time(c.boundary,0,0) then interval '1 day' else interval '0' end) at time zone c.timezone;
   insert into public.actions(id,user_id,date,at,text,kind) values(v_id,c.user_id,p_date,v_bed,trim(p_payload->>'text'),p_payload->>'kind')
   on conflict(id) do update set at=excluded.at,text=excluded.text,kind=excluded.kind where actions.user_id=c.user_id and actions.date=p_date and actions.deleted_at is null;
 elsif p_kind='action_delete' then
   update public.actions set deleted_at=v_event where id=v_id and user_id=c.user_id and date=p_date and deleted_at is null;
 elsif p_kind='reorder' then
   select array_agg(value::uuid) into v_ids from jsonb_array_elements_text(p_payload->'ids');
   foreach v_item in array coalesce(v_ids,'{}') loop
     update public.tasks set sort_order=n where id=v_item and user_id=c.user_id and date=p_date and list='today' and not is_main and deleted_at is null; n:=n+1;
   end loop;
 elsif p_kind in ('task_create','task_update','task_today','task_inbox','task_main','task_delete','task_start','task_stop','task_done') then
   perform pg_advisory_xact_lock(hashtextextended(c.user_id::text||p_date::text,0));
   if p_kind='task_create' then
     if coalesce(trim(p_payload->>'title'),'')='' then raise exception 'Task title required' using errcode='22023'; end if;
     insert into public.tasks(id,user_id,date,list,title,sort_order,plan_min) values(v_id,c.user_id,p_date,'today',trim(p_payload->>'title'),coalesce((select max(sort_order)+1 from public.tasks where user_id=c.user_id and date=p_date and list='today'),0),(p_payload->>'plan_min')::integer)
     on conflict(id) do nothing;
   else
     select * into t from public.tasks where id=v_id and user_id=c.user_id and deleted_at is null and (list='inbox' or date=p_date) for update;
     if not found then raise exception 'Task not found' using errcode='22023'; end if;
     if p_kind='task_update' then
       if coalesce(trim(p_payload->>'title'),'')='' then raise exception 'Task title required' using errcode='22023'; end if;
       update public.tasks set title=trim(p_payload->>'title'),plan_min=(p_payload->>'plan_min')::integer where id=v_id;
     elsif p_kind='task_today' then update public.tasks set list='today',date=p_date,is_main=false,sort_order=coalesce((select max(sort_order)+1 from public.tasks where user_id=c.user_id and date=p_date),0) where id=v_id;
     elsif p_kind='task_inbox' then update public.tasks set list='inbox',date=null,is_main=false where id=v_id;
     elsif p_kind='task_main' then
       update public.tasks set is_main=false where user_id=c.user_id and date=p_date and list='today' and deleted_at is null;
       update public.tasks set is_main=true where id=v_id and list='today' and date=p_date;
     elsif p_kind='task_delete' then update public.tasks set deleted_at=v_event,timer_started_at=null where id=v_id;
     elsif p_kind='task_start' then update public.tasks set timer_started_at=coalesce(timer_started_at,v_event) where id=v_id and done_at is null;
     elsif p_kind in ('task_stop','task_done') then
       v_min:=case when t.timer_started_at is null then 0 else greatest(0,floor(extract(epoch from (v_event-t.timer_started_at))/60))::integer end;
       update public.tasks set fact_min=coalesce(fact_min,0)+v_min,timer_started_at=null,
         done_at=case when p_kind='task_done' then case when (p_payload->>'done')::boolean then coalesce(done_at,v_event) else null end else done_at end where id=v_id;
     end if;
   end if;
 else raise exception 'Invalid operation' using errcode='22023'; end if;
 return public.today_snapshot(p_date);
end;
$$;

create function public.tracker_write(p_payload jsonb)
returns jsonb language plpgsql volatile security invoker set search_path = '' as $$
declare c record; v_id uuid;
begin
 select * into c from public.shtab_clock(); v_id:=(p_payload->>'id')::uuid;
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_payload->>'command'='archive' then
   update public.trackers set archived_at=now() where id=v_id and user_id=c.user_id;
 else
   if coalesce(trim(p_payload->>'name'),'')='' then raise exception 'Tracker name required' using errcode='22023'; end if;
   if p_payload->>'schedule_type'<>'daily' and coalesce(jsonb_array_length(p_payload->'schedule_days'),0)=0 then raise exception 'Select schedule weekdays' using errcode='22023'; end if;
   insert into public.trackers(id,user_id,name,kind,grp,impact,schedule_type,schedule_days,time_of_day,unit,starts_on)
   values(v_id,c.user_id,trim(p_payload->>'name'),p_payload->>'kind',p_payload->>'grp',(p_payload->>'impact')::smallint,
     p_payload->>'schedule_type',array(select value::smallint from jsonb_array_elements_text(p_payload->'schedule_days')),
     (p_payload->>'time_of_day')::time,nullif(trim(p_payload->>'unit'),''),coalesce((p_payload->>'starts_on')::date,c.today))
   on conflict(id) do update set name=excluded.name,kind=excluded.kind,grp=excluded.grp,impact=excluded.impact,schedule_type=excluded.schedule_type,
     schedule_days=excluded.schedule_days,time_of_day=excluded.time_of_day,unit=excluded.unit,starts_on=excluded.starts_on where trackers.user_id=c.user_id and trackers.archived_at is null;
 end if;
 return coalesce((select jsonb_agg(to_jsonb(t) order by t.sort_order,t.created_at,t.id) from public.trackers t where t.user_id=c.user_id and t.archived_at is null),'[]');
end;
$$;

do $$ declare f record; begin
 for f in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in ('shtab_clock','shtab_scheduled','trackers_due','today_rings','ratings_compare','today_snapshot','today_write','tracker_write') loop
   execute format('revoke all on function %s from public,anon',f.signature);
   execute format('grant execute on function %s to authenticated',f.signature);
 end loop;
end $$;
