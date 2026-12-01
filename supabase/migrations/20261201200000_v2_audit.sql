-- Recreate only this function (no CASCADE/data changes): Postgres cannot append an OUT column via CREATE OR REPLACE.
drop function public.trackers_due(date);
create function public.trackers_due(p_date date)
returns table(id uuid,name text,kind text,grp text,impact smallint,schedule_type text,schedule_days smallint[],
 time_of_day time,unit text,sort_order integer,starts_on date,entry_id uuid,marked boolean,value_bool boolean,value_num numeric,note text,is_available boolean,unlock_at time)
language sql stable security invoker set search_path = '' as $$
 select t.id,t.name,t.kind,t.grp,t.impact,t.schedule_type,t.schedule_days,t.time_of_day,t.unit,t.sort_order,t.starts_on,
 e.id,e.id is not null,e.value_bool,e.value_num,e.note,
 p_date<c.today or (p_date=c.today and (c.local_now+interval '1 hour'>=p_date+coalesce(t.time_of_day,make_time(c.boundary,0,0))+
     case when coalesce(t.time_of_day,make_time(c.boundary,0,0))<make_time(c.boundary,0,0) then interval '1 day' else interval '0' end)),
 (coalesce(t.time_of_day,make_time(c.boundary,0,0))-interval '1 hour')::time
 from public.trackers t cross join public.shtab_clock() c
 left join public.tracker_entries e on e.tracker_id=t.id and e.user_id=c.user_id and e.date=p_date and e.deleted_at is null
 where t.user_id=c.user_id and t.archived_at is null and public.shtab_scheduled(t.schedule_type,t.schedule_days,t.starts_on,p_date)
 order by t.sort_order,t.created_at,t.id;
$$;
create or replace function public.today_write(p_date date,p_kind text,p_payload jsonb,p_idempotency_key uuid,p_event_at timestamptz)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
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
   if p_payload->>'bed_minute' is null or p_payload->>'wake_minute' is null or (p_payload->>'bed_minute')::integer not between 0 and 2879 or (p_payload->>'wake_minute')::integer not between 0 and 2879 then raise exception 'Invalid sleep time' using errcode='22023'; end if;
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
   if (p_payload->>'value_num')::numeric='NaN'::numeric then raise exception 'Numeric value must be finite' using errcode='22023'; end if;
   if tr.kind='scale' and (p_payload->>'value_num')::numeric not between 1 and 10 then raise exception 'Scale value must be 1 to 10' using errcode='22023'; end if;
   insert into public.tracker_entries(user_id,tracker_id,date,value_bool,value_num,note)
   values(c.user_id,tr.id,p_date,case when tr.kind='check' then (p_payload->>'value_bool')::boolean end,case when tr.kind<>'check' then (p_payload->>'value_num')::numeric end,p_payload->>'note')
   on conflict(tracker_id,date) where deleted_at is null do update set value_bool=excluded.value_bool,value_num=excluded.value_num,note=excluded.note;
 elsif p_kind='entry_clear' then
   update public.tracker_entries set deleted_at=v_event where id=v_id and user_id=c.user_id
     and tracker_id=(p_payload->>'tracker_id')::uuid and date=p_date and deleted_at is null;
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
 elsif p_kind in ('task_create','task_inbox_create','task_update','task_today','task_inbox','task_main','task_delete','task_start','task_stop','task_done') then
   perform pg_advisory_xact_lock(hashtextextended(c.user_id::text,0));
   if p_kind in ('task_create','task_inbox_create') then
     if coalesce(trim(p_payload->>'title'),'')='' then raise exception 'Task title required' using errcode='22023'; end if;
     insert into public.tasks(id,user_id,date,list,title,sort_order,plan_min) values(v_id,c.user_id,case when p_kind='task_create' then p_date end,case when p_kind='task_create' then 'today' else 'inbox' end,trim(p_payload->>'title'),coalesce((select max(sort_order)+1 from public.tasks where user_id=c.user_id and date=p_date and list='today'),0),(p_payload->>'plan_min')::integer)
     on conflict(id) do nothing;
   else
     select * into t from public.tasks where id=v_id and user_id=c.user_id and deleted_at is null and (list='inbox' or date=p_date) for update;
     if not found then raise exception 'Task not found' using errcode='22023'; end if;
     if p_kind='task_update' then
       if coalesce(trim(p_payload->>'title'),'')='' then raise exception 'Task title required' using errcode='22023'; end if;
       update public.tasks set title=trim(p_payload->>'title'),plan_min=(p_payload->>'plan_min')::integer where id=v_id;
     elsif p_kind='task_today' then update public.tasks set list='today',date=p_date,is_main=false,sort_order=coalesce((select max(sort_order)+1 from public.tasks where user_id=c.user_id and date=p_date),0) where id=v_id;
     elsif p_kind='task_inbox' then
       v_min:=case when t.timer_started_at is null then 0 else greatest(0,floor(extract(epoch from (v_event-t.timer_started_at))/60))::integer end;
       update public.tasks set fact_min=coalesce(fact_min,0)+v_min,timer_started_at=null,list='inbox',date=null,is_main=false where id=v_id;
     elsif p_kind='task_main' then
       if t.list is distinct from 'today' or t.date is distinct from p_date then
         raise exception 'Main task must belong to Today on the selected date' using errcode='22023';
       end if;
       update public.tasks set is_main=false where user_id=c.user_id and date=p_date and list='today' and deleted_at is null;
       update public.tasks set is_main=true where id=v_id and list='today' and date=p_date;
     elsif p_kind='task_delete' then update public.tasks set deleted_at=v_event,timer_started_at=null where id=v_id;
     elsif p_kind='task_start' then
       if exists(select 1 from public.tasks where user_id=c.user_id and id<>v_id and timer_started_at is not null and deleted_at is null) then
         raise exception 'уже идёт таймер другого дела' using errcode='22023';
       end if;
       update public.tasks set timer_started_at=coalesce(timer_started_at,v_event) where id=v_id and done_at is null;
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
create or replace function public.import_history(p_payload jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid:=auth.uid(); v_tz text; v_batch uuid:=gen_random_uuid();
 v_valid jsonb:='[]'; v_map jsonb:='{}'; v_seen_dates date[]:='{}'; v_seen_entries uuid[];
 v_errors jsonb:='[]'; v_min date; v_date date; v_index bigint; v_field text; v_number numeric;
 v_raw jsonb; v_item jsonb; v_entry jsonb; v_key text; v_tid uuid; v_new uuid; v_ext text;
 v_tr public.trackers%rowtype; v_day public.days%rowtype; v_sleep public.sleep%rowtype; v_saved public.tracker_entries%rowtype;
 v_bed timestamptz; v_wake timestamptz; v_created boolean;
 n_days_added integer:=0; n_days_updated integer:=0; n_sleep_added integer:=0;
 n_entries_added integer:=0; n_trackers_created integer:=0; n_skipped integer:=0;
 r_days_added integer; r_days_updated integer; r_sleep_added integer; r_entries_added integer; r_skipped integer;
begin
 if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if jsonb_typeof(p_payload) is distinct from 'object' or p_payload->>'source' is distinct from 'notion'
   or jsonb_typeof(p_payload->'days') is distinct from 'array' or jsonb_typeof(p_payload->'trackers') is distinct from 'array' then
   raise exception 'Invalid history envelope' using errcode='22023';
 end if;
 select coalesce(s.timezone,'Asia/Yekaterinburg') into v_tz from (select 1) x
 left join public.settings s on s.user_id=v_uid;
 perform pg_advisory_xact_lock(hashtextextended('history:'||v_uid::text,0));
 for v_raw,v_index in select value,ordinality from jsonb_array_elements(p_payload->'days') with ordinality loop
  begin
   if jsonb_typeof(v_raw) is distinct from 'object' or jsonb_typeof(v_raw->'date') is distinct from 'string'
     or v_raw->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
     raise exception 'Некорректная дата' using errcode='22023';
   end if;
   v_date:=(v_raw->>'date')::date;
   if v_date>(select today from public.shtab_clock()) then raise exception 'Future dates are not writable' using errcode='22023'; end if;
   if v_date=any(v_seen_dates) then raise exception 'Дата повторяется в файле' using errcode='22023'; end if;
   foreach v_field in array array['mood','energy','wellbeing','efficiency'] loop
    if v_raw ? v_field and v_raw->v_field<>'null'::jsonb then
     if jsonb_typeof(v_raw->v_field)<>'number' then raise exception 'Оценка должна быть числом 1–10' using errcode='22023'; end if;
     v_number:=(v_raw->>v_field)::numeric;
     if v_number<1 or v_number>10 or v_number<>trunc(v_number) then raise exception 'Оценка должна быть целым числом 1–10' using errcode='22023'; end if;
    end if;
   end loop;
   if v_raw ? 'note' and jsonb_typeof(v_raw->'note') not in ('string','null') then raise exception 'Некорректный комментарий' using errcode='22023'; end if;
   foreach v_field in array array['bed','wake'] loop
    if v_raw ? v_field and v_raw->v_field<>'null'::jsonb and
      (jsonb_typeof(v_raw->v_field)<>'string' or v_raw->>v_field !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') then
      raise exception 'Время должно быть в формате ЧЧ:ММ' using errcode='22023';
    end if;
   end loop;
   if jsonb_typeof(coalesce(v_raw->'entries','[]'))<>'array' then raise exception 'Некорректный список отметок' using errcode='22023'; end if;
   for v_entry in select value from jsonb_array_elements(coalesce(v_raw->'entries','[]')) loop
    if jsonb_typeof(v_entry) is distinct from 'object' or jsonb_typeof(v_entry->'tracker') is distinct from 'string' or coalesce(trim(v_entry->>'tracker'),'')='' then
      raise exception 'Некорректный ключ трекера' using errcode='22023';
    end if;
    if v_entry->>'value_num'='NaN' then raise exception 'Numeric value must be finite' using errcode='22023'; end if;
    if (v_entry ? 'value_bool' and jsonb_typeof(v_entry->'value_bool') not in ('boolean','null'))
      or (v_entry ? 'value_num' and jsonb_typeof(v_entry->'value_num') not in ('number','null'))
      or (v_entry ? 'note' and jsonb_typeof(v_entry->'note') not in ('string','null')) then
      raise exception 'Некорректное значение отметки' using errcode='22023';
    end if;
   end loop;
   v_valid:=v_valid||jsonb_build_array(jsonb_build_object('index',v_index,'date',v_date,'data',v_raw));
   v_seen_dates:=array_append(v_seen_dates,v_date);
   v_min:=least(v_min,v_date);
  exception when data_exception then
   v_errors:=v_errors||jsonb_build_array(jsonb_build_object('section','days','index',v_index,'message',case when sqlstate='22023' then sqlerrm else 'Некорректная дата или значение строки' end));
  end;
 end loop;
 if v_min is not null then
  for v_raw,v_index in select value,ordinality from jsonb_array_elements(p_payload->'trackers') with ordinality loop
   begin
    if jsonb_typeof(v_raw) is distinct from 'object' or jsonb_typeof(v_raw->'key') is distinct from 'string' or coalesce(trim(v_raw->>'key'),'')=''
      or jsonb_typeof(v_raw->'name') is distinct from 'string' or coalesce(trim(v_raw->>'name'),'')='' then
      raise exception 'У трекера должны быть ключ и название' using errcode='22023';
    end if;
    v_key:=v_raw->>'key';
    if v_map ? v_key then raise exception 'Ключ трекера повторяется' using errcode='22023'; end if;
    if coalesce(v_raw->>'grp','') not in ('pills','habits','body','symptoms','other') or coalesce(v_raw->>'kind','') not in ('check','number','scale')
      or jsonb_typeof(v_raw->'impact') is distinct from 'number' then raise exception 'Некорректный тип, группа или влияние трекера' using errcode='22023'; end if;
    v_number:=(v_raw->>'impact')::numeric;
    if v_number < -3 or v_number > 3 or v_number<>trunc(v_number) then raise exception 'Влияние должно быть целым числом −3…+3' using errcode='22023'; end if;
    if (v_raw ? 'unit' and jsonb_typeof(v_raw->'unit') not in ('string','null')) or
      (v_raw ? 'time_of_day' and v_raw->'time_of_day'<>'null'::jsonb and (jsonb_typeof(v_raw->'time_of_day')<>'string' or v_raw->>'time_of_day' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')) then
      raise exception 'Некорректные время или единица трекера' using errcode='22023';
    end if;
    select * into v_tr from public.trackers where user_id=v_uid and archived_at is null and lower(name)=lower(trim(v_raw->>'name')) order by created_at,id limit 1 for update;
    v_created:=not found;
    if v_created then
      insert into public.trackers(user_id,source,name,grp,kind,impact,schedule_type,starts_on,time_of_day,unit)
      values(v_uid,'notion',trim(v_raw->>'name'),v_raw->>'grp',v_raw->>'kind',v_number::smallint,'daily',v_min,(v_raw->>'time_of_day')::time,v_raw->>'unit') returning * into v_tr;
    end if;
    v_map:=v_map||jsonb_build_object(v_key,v_tr.id);
    if v_created then n_trackers_created:=n_trackers_created+1; end if;
   exception when data_exception or check_violation or not_null_violation then
    v_errors:=v_errors||jsonb_build_array(jsonb_build_object('section','trackers','index',v_index,'message',case when sqlstate='22023' then sqlerrm else 'Некорректные поля трекера' end));
   end;
  end loop;
  for v_item in select value from jsonb_array_elements(v_valid) loop
   v_raw:=v_item->'data'; v_date:=(v_item->>'date')::date; v_index:=(v_item->>'index')::bigint;
   r_days_added:=0; r_days_updated:=0; r_sleep_added:=0; r_entries_added:=0; r_skipped:=0;
   begin
    v_seen_entries:='{}';
    for v_entry in select value from jsonb_array_elements(coalesce(v_raw->'entries','[]')) loop
     v_tid:=(v_map->>(v_entry->>'tracker'))::uuid;
     if v_tid is null then raise exception 'Отметка ссылается на неизвестный трекер' using errcode='22023'; end if;
     select * into v_tr from public.trackers where id=v_tid and user_id=v_uid and archived_at is null for update;
     if not found then raise exception 'Трекер недоступен' using errcode='22023'; end if;
     if v_tid=any(v_seen_entries) then raise exception 'Отметка трекера повторяется в строке' using errcode='22023'; end if;
     v_seen_entries:=array_append(v_seen_entries,v_tid);
     if v_tr.kind='check' then
       if coalesce(jsonb_typeof(v_entry->'value_bool'),'null') not in ('boolean','null') or coalesce(v_entry->'value_num','null')<>'null'::jsonb then raise exception 'Нужна логическая отметка трекера' using errcode='22023'; end if;
     else
       if coalesce(jsonb_typeof(v_entry->'value_num'),'null') not in ('number','null') or coalesce(v_entry->'value_bool','null')<>'null'::jsonb then raise exception 'Нужно числовое значение трекера' using errcode='22023'; end if;
       v_number:=(v_entry->>'value_num')::numeric;
       if v_tr.kind='scale' and (v_number<1 or v_number>10) then raise exception 'Значение шкалы должно быть 1–10' using errcode='22023'; end if;
     end if;
    end loop;
    v_ext:='notion:'||v_date::text;
    select * into v_day from public.days where user_id=v_uid and date=v_date and deleted_at is null for update;
    if found then
     if v_day.source='notion' and v_day.external_id=v_ext and v_day.import_batch_id is not null then
      update public.days set mood=(v_raw->>'mood')::numeric::smallint,energy=(v_raw->>'energy')::numeric::smallint,
       wellbeing=(v_raw->>'wellbeing')::numeric::smallint,efficiency=(v_raw->>'efficiency')::numeric::smallint,notes=v_raw->>'note',import_batch_id=v_batch where id=v_day.id;
      r_days_updated:=1;
     else r_skipped:=r_skipped+1; end if; else
     insert into public.days(user_id,source,date,mood,energy,wellbeing,efficiency,notes,external_id,import_batch_id)
     values(v_uid,'notion',v_date,(v_raw->>'mood')::numeric::smallint,(v_raw->>'energy')::numeric::smallint,
       (v_raw->>'wellbeing')::numeric::smallint,(v_raw->>'efficiency')::numeric::smallint,v_raw->>'note',v_ext,v_batch)
     on conflict do nothing returning id into v_new;
     if v_new is not null then r_days_added:=1; else r_skipped:=r_skipped+1; end if;
    end if;
    if v_raw->>'bed' is not null or v_raw->>'wake' is not null then
     if v_raw->>'bed' is null or v_raw->>'wake' is null then r_skipped:=r_skipped+1;
     else
      v_bed:=(v_date+(v_raw->>'bed')::time-case when (v_raw->>'bed')::time>=time '12:00' then interval '1 day' else interval '0' end) at time zone v_tz;
      v_wake:=(v_date+(v_raw->>'wake')::time) at time zone v_tz;
      if v_wake<=v_bed then r_skipped:=r_skipped+1;
      else
       select * into v_sleep from public.sleep where user_id=v_uid and date=v_date and is_main and deleted_at is null for update;
       if found then
        if v_sleep.source='notion' and v_sleep.external_id=v_ext and v_sleep.import_batch_id is not null then
         update public.sleep set bed_at=v_bed,wake_at=v_wake,tz=v_tz,import_batch_id=v_batch where id=v_sleep.id;
        else r_skipped:=r_skipped+1; end if;
       else
        insert into public.sleep(user_id,source,date,bed_at,wake_at,tz,external_id,import_batch_id)
        values(v_uid,'notion',v_date,v_bed,v_wake,v_tz,v_ext,v_batch) on conflict do nothing returning id into v_new;
        if v_new is not null then r_sleep_added:=1; else r_skipped:=r_skipped+1; end if;
       end if;
      end if;
     end if;
    end if;
    for v_entry in select value from jsonb_array_elements(coalesce(v_raw->'entries','[]')) loop
     v_tid:=(v_map->>(v_entry->>'tracker'))::uuid;
     update public.trackers set starts_on=v_date where id=v_tid and user_id=v_uid and starts_on>v_date;
     v_ext:='notion:'||v_date::text||':'||v_tid::text;
     select * into v_saved from public.tracker_entries where user_id=v_uid and tracker_id=v_tid and date=v_date and deleted_at is null for update;
     if found then
      if v_saved.source='notion' and v_saved.external_id=v_ext and v_saved.import_batch_id is not null then
       update public.tracker_entries set value_bool=(v_entry->>'value_bool')::boolean,value_num=(v_entry->>'value_num')::numeric,note=v_entry->>'note',import_batch_id=v_batch where id=v_saved.id;
      else r_skipped:=r_skipped+1; end if;
     else
      insert into public.tracker_entries(user_id,source,tracker_id,date,value_bool,value_num,note,external_id,import_batch_id)
      values(v_uid,'notion',v_tid,v_date,(v_entry->>'value_bool')::boolean,(v_entry->>'value_num')::numeric,v_entry->>'note',v_ext,v_batch)
      on conflict do nothing returning id into v_new;
      if v_new is not null then r_entries_added:=r_entries_added+1; else r_skipped:=r_skipped+1; end if;
     end if;
    end loop;
    n_days_added:=n_days_added+r_days_added; n_days_updated:=n_days_updated+r_days_updated;
    n_sleep_added:=n_sleep_added+r_sleep_added; n_entries_added:=n_entries_added+r_entries_added; n_skipped:=n_skipped+r_skipped;
   exception when data_exception or check_violation or not_null_violation then
    v_errors:=v_errors||jsonb_build_array(jsonb_build_object('section','days','index',v_index,'message',case when sqlstate='22023' then sqlerrm else 'Некорректные значения строки' end));
   end;
  end loop;
 elsif jsonb_array_length(p_payload->'days')=0 and jsonb_array_length(p_payload->'trackers')>0 then
  v_errors:=v_errors||jsonb_build_array(jsonb_build_object('section','payload','index',0,'message','Нет дат для импорта'));
 end if;
 return jsonb_build_object('days_added',n_days_added,'days_updated',n_days_updated,'sleep_added',n_sleep_added,
   'entries_added',n_entries_added,'trackers_created',n_trackers_created,'skipped',n_skipped,'errors',v_errors);
end;
$$;
-- Every write path explicitly filters user_id=auth.uid(); callers retain SELECT under RLS.
alter function public.tracker_write(jsonb) security definer;
revoke insert,update on public.days,public.sleep,public.trackers,public.tracker_entries,public.actions,public.tasks from authenticated;
revoke insert on public.operation_receipts from authenticated;
revoke all on function public.trackers_due(date) from public,anon;
grant execute on function public.trackers_due(date) to authenticated;
create unique index tasks_one_active_timer on public.tasks(user_id) where timer_started_at is not null and deleted_at is null;
create function public.validate_settings_timezone()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin if not exists(select 1 from pg_catalog.pg_timezone_names where name=new.timezone) then
   raise exception 'Invalid timezone' using errcode='22023';
 end if; return new; end;
$$;
revoke all on function public.validate_settings_timezone() from public,anon,authenticated;
create trigger validate_timezone before insert or update on public.settings for each row execute function public.validate_settings_timezone();
