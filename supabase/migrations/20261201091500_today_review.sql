-- Claude review follow-ups: additive function replacements; existing privileges are preserved.
-- is_available uses the one-hour window for every timed tracker. Only pills forbid early entry.

create or replace function public.trackers_due(p_date date)
returns table(id uuid,name text,kind text,grp text,impact smallint,schedule_type text,schedule_days smallint[],
 time_of_day time,unit text,sort_order integer,starts_on date,entry_id uuid,marked boolean,value_bool boolean,value_num numeric,note text,is_available boolean)
language sql stable security invoker set search_path = '' as $$
 select t.id,t.name,t.kind,t.grp,t.impact,t.schedule_type,t.schedule_days,t.time_of_day,t.unit,t.sort_order,t.starts_on,
 e.id,e.id is not null,e.value_bool,e.value_num,e.note,
 p_date<c.today or (p_date=c.today and (c.local_now+interval '1 hour'>=p_date+coalesce(t.time_of_day,make_time(c.boundary,0,0))+
     case when coalesce(t.time_of_day,make_time(c.boundary,0,0))<make_time(c.boundary,0,0) then interval '1 day' else interval '0' end))
 from public.trackers t cross join public.shtab_clock() c
 left join public.tracker_entries e on e.tracker_id=t.id and e.user_id=c.user_id and e.date=p_date and e.deleted_at is null
 where t.user_id=c.user_id and t.archived_at is null and public.shtab_scheduled(t.schedule_type,t.schedule_days,t.starts_on,p_date)
 order by t.sort_order,t.created_at,t.id;
$$;

create or replace function public.today_rings(p_date date)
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
 r as (select coalesce(sum(case when (kind='check' and value_bool is true) or (kind<>'check' and value_num is not null) then impact else 0 end)::numeric/nullif(sum(impact),0),0) value from due where impact>0 and grp<>'pills' and is_available)
 select case when p_date<=c.today then t.value else 0 end,
   case when p_date<=c.today then coalesce((select value from s),0) else 0 end,
   case when p_date<=c.today then p.value else 0 end,case when p_date<=c.today then r.value else 0 end
 from c,t,p,r;
$$;

create or replace function public.today_write(p_date date,p_kind text,p_payload jsonb,p_idempotency_key uuid,p_event_at timestamptz)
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
   if tr.grp='pills' and not exists(select 1 from public.trackers_due(p_date) d where d.id=tr.id and d.is_available) then raise exception 'Tracker not available yet' using errcode='22023'; end if;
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
       if t.list is distinct from 'today' or t.date is distinct from p_date then
         raise exception 'Main task must belong to Today on the selected date' using errcode='22023';
       end if;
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
