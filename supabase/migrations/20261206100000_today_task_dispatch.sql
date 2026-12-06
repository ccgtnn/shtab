-- Extract task operations without changing public RPC signature, receipts, or schedule checks.
begin;
-- Private invoker: only the existing public definer can dispatch here.
create function private.today_write_tasks(p_date date,p_kind text,p_payload jsonb,v_id uuid,v_event timestamptz)
returns void language plpgsql volatile security invoker set search_path = '' as $$
declare t public.tasks%rowtype; v_min integer; v_ids uuid[]; v_item uuid; n integer:=0;
begin
 if public.request_client_id() is not null or auth.uid() is null or current_user <> 'postgres' then
   raise exception 'Site write context required' using errcode='42501';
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
     insert into public.tasks(id,user_id,date,list,title,sort_order,plan_min) values(v_id,auth.uid(),case when p_kind='task_create' then p_date end,case when p_kind='task_create' then 'today' else 'inbox' end,trim(p_payload->>'title'),coalesce((select max(sort_order)+1 from public.tasks where user_id=auth.uid() and deleted_at is null and ((p_kind='task_create' and date=p_date and list='today') or (p_kind='task_inbox_create' and list='inbox'))),0),(p_payload->>'plan_min')::integer)
     on conflict(id) do nothing;
   else
     select * into t from public.tasks where id=v_id and user_id=auth.uid() and deleted_at is null and (list='inbox' or date=p_date) for update;
     if not found then raise exception 'Task not found' using errcode='22023'; end if;
     if p_kind='task_update' then
       if coalesce(trim(p_payload->>'title'),'')='' then raise exception 'Task title required' using errcode='22023'; end if;
       update public.tasks set title=trim(p_payload->>'title'),plan_min=(p_payload->>'plan_min')::integer where id=v_id;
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
alter function private.today_write_tasks(date,text,jsonb,uuid,timestamptz) owner to postgres;
revoke all on function private.today_write_tasks(date,text,jsonb,uuid,timestamptz) from public,anon,authenticated,service_role;

create or replace function public.today_write(p_date date,p_kind text,p_payload jsonb,p_idempotency_key uuid,p_event_at timestamptz)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare c record; receipt uuid; request_hash text; saved_hash text; tr public.trackers%rowtype;
 v_id uuid; v_event timestamptz; v_bed timestamptz; v_wake timestamptz;
begin
  if public.request_client_id() is not null then
    raise exception 'AI connections are read-only' using errcode = '42501';
  end if;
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
   if p_payload->>'bed_minute' is null or p_payload->>'wake_minute' is null or (p_payload->>'bed_minute')::integer not between 0 and 2879 or (p_payload->>'wake_minute')::integer not between 0 and 2879 then raise exception 'Invalid sleep time' using errcode='22023'; end if;
   v_bed:=((p_date-1)::timestamp+make_interval(mins=>(p_payload->>'bed_minute')::integer)) at time zone c.timezone;
   v_wake:=((p_date-1)::timestamp+make_interval(mins=>(p_payload->>'wake_minute')::integer)) at time zone c.timezone;
   if v_bed is null or v_wake is null or v_wake<=v_bed then raise exception 'Wake must follow bedtime' using errcode='22023'; end if;
   insert into public.sleep(user_id,date,bed_at,wake_at,tz) values(c.user_id,p_date,v_bed,v_wake,c.timezone)
   on conflict(user_id,date) where is_main and deleted_at is null do update set bed_at=excluded.bed_at,wake_at=excluded.wake_at,tz=excluded.tz;
 elsif p_kind='entry' then
   select * into tr from public.trackers where id=(p_payload->>'tracker_id')::uuid and user_id=c.user_id and archived_at is null for update;
   if not found or not public.shtab_tracker_due(tr.id,p_date) then raise exception 'Tracker is not scheduled' using errcode='22023'; end if;
   if tr.grp='pills' and not exists(select 1 from public.trackers_due(p_date) d where d.id=tr.id and d.is_available) then raise exception 'Tracker not available yet' using errcode='22023'; end if;
   if tr.kind='check' and (p_payload->>'value_bool') is null then raise exception 'Boolean value required' using errcode='22023'; end if;
   if tr.kind<>'check' and (p_payload->>'value_num') is null then raise exception 'Numeric value required' using errcode='22023'; end if;
   if tr.kind<>'check' then
     if (p_payload->>'value_num')::numeric in ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric) then raise exception 'Numeric value must be finite' using errcode='22023'; end if;
     if tr.kind='scale' and (p_payload->>'value_num')::numeric not between 1 and 10 then raise exception 'Scale value must be 1 to 10' using errcode='22023'; end if;
   end if;
   insert into public.tracker_entries(user_id,tracker_id,date,value_bool,value_num,note)
   values(c.user_id,tr.id,p_date,case when tr.kind='check' then (p_payload->>'value_bool')::boolean end,case when tr.kind<>'check' then (p_payload->>'value_num')::numeric end,p_payload->>'note')
   on conflict(tracker_id,date) where deleted_at is null do update set value_bool=excluded.value_bool,value_num=excluded.value_num,note=excluded.note;
 elsif p_kind='entry_clear' then
   update public.tracker_entries set deleted_at=v_event where id=v_id and user_id=c.user_id
     and tracker_id=(p_payload->>'tracker_id')::uuid and date=p_date and deleted_at is null;
 elsif p_kind='action' then
   if p_payload->>'time' is null then raise exception 'Action time required' using errcode='22023'; end if;
   if coalesce(trim(p_payload->>'text'),'')='' then raise exception 'Action text required' using errcode='22023'; end if;
   v_bed:=(p_date+(p_payload->>'time')::time+case when (p_payload->>'time')::time<make_time(c.boundary,0,0) then interval '1 day' else interval '0' end) at time zone c.timezone;
   insert into public.actions(id,user_id,date,at,text,kind) values(v_id,c.user_id,p_date,v_bed,trim(p_payload->>'text'),p_payload->>'kind')
   on conflict(id) do update set at=excluded.at,text=excluded.text,kind=excluded.kind where actions.user_id=c.user_id and actions.date=p_date and actions.deleted_at is null;
 elsif p_kind='action_delete' then
   update public.actions set deleted_at=v_event where id=v_id and user_id=c.user_id and date=p_date and deleted_at is null;
 elsif p_kind in ('reorder','task_create','task_inbox_create','task_update','task_today','task_inbox','task_main','task_delete','task_start','task_stop','task_done') then
   perform private.today_write_tasks(p_date,p_kind,p_payload,v_id,v_event);
 else raise exception 'Invalid operation' using errcode='22023'; end if;
 return public.today_snapshot(p_date);
end;
$$;
commit;
