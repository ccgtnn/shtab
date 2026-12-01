-- A site edit of an imported row must win over all later imports.
-- import_history rotates import_batch_id; ordinary site writes preserve it.
create function public.history_site_edit()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
 if old.source='notion' and new.source='notion' and new.import_batch_id is not distinct from old.import_batch_id then
   new.source:='site';
 end if;
 return new;
end;
$$;
revoke all on function public.history_site_edit() from public,anon,authenticated;
create trigger history_site_edit before update on public.days for each row execute function public.history_site_edit();
create trigger history_site_edit before update on public.sleep for each row execute function public.history_site_edit();
create trigger history_site_edit before update on public.tracker_entries for each row execute function public.history_site_edit();

create function public.import_history(p_payload jsonb)
returns jsonb language plpgsql volatile security invoker set search_path = '' as $$
declare
 v_uid uuid:=auth.uid(); v_tz text; v_batch uuid:=gen_random_uuid();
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

 -- Validate each whole day before creating its records. Bad rows stay in errors.
 for v_raw,v_index in select value,ordinality from jsonb_array_elements(p_payload->'days') with ordinality loop
  begin
   if jsonb_typeof(v_raw) is distinct from 'object' or jsonb_typeof(v_raw->'date') is distinct from 'string'
     or v_raw->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
     raise exception 'Некорректная дата' using errcode='22023';
   end if;
   v_date:=(v_raw->>'date')::date;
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
     else r_skipped:=r_skipped+1; end if;
    else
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
revoke all on function public.import_history(jsonb) from public,anon;
grant execute on function public.import_history(jsonb) to authenticated;
