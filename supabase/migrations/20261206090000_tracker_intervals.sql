-- Interval schedules, preserving the existing RPC return shapes and guards.
begin;
alter table public.trackers add column interval_days integer;
alter table public.trackers drop constraint trackers_schedule_type_check;
alter table public.trackers add constraint trackers_schedule_type_check
  check (schedule_type in ('daily','weekdays','weekly','interval','after_done'));
alter table public.trackers add constraint trackers_interval_days_check
  check (case when schedule_type in ('interval','after_done')
    then interval_days is not null and interval_days between 1 and 3650
    else interval_days is null end);

-- Read only the current owner's tracker and entries. Same strict OAuth guard
-- as existing read dependencies. The last successful mark must precede the
-- requested date, so today's completion never removes today's tracker.
create function public.shtab_tracker_due(p_tracker uuid,p_date date)
returns boolean language plpgsql stable security invoker set search_path = '' as $$
declare t public.trackers%rowtype; v_last date;
begin
  if public.request_client_id() is not null and current_user <> 'postgres' then
    raise exception 'AI connection is not active' using errcode='42501';
  end if;
  select * into t from public.trackers where id=p_tracker and user_id=auth.uid();
  if not found or p_date is null or p_date<t.starts_on then return false; end if;
  if t.schedule_type='interval' then
    return (p_date-t.starts_on)%t.interval_days=0;
  elsif t.schedule_type='after_done' then
    select max(e.date) into v_last from public.tracker_entries e
    where e.user_id=auth.uid() and e.tracker_id=t.id and e.deleted_at is null
      and e.date>=t.starts_on and e.date<p_date
      and ((t.kind='check' and e.value_bool is true)
        or (t.kind<>'check' and e.value_num is not null));
    return v_last is null or p_date-v_last>=t.interval_days;
  end if;
  return public.shtab_scheduled(t.schedule_type,t.schedule_days,t.starts_on,p_date);
end;
$$;
revoke all on function public.shtab_tracker_due(uuid,date) from public,anon,service_role;
grant execute on function public.shtab_tracker_due(uuid,date) to authenticated;

-- Transform existing definitions, retaining grants, security, signatures,
-- and all unrelated logic. Fail the migration if a required anchor changes.
do $$
declare sig text; old_src text; new_src text; old_call text; new_call text; oid_ oid;
begin
  foreach sig in array array['public.trackers_due(date)',
    'public.today_write(date,text,jsonb,uuid,timestamp with time zone)',
    'public.tracker_grid(uuid,date,date)','public.tracker_write(jsonb)'] loop
    oid_:=sig::regprocedure;
    select prosrc into strict old_src from pg_catalog.pg_proc where oid=oid_;
    if sig='public.trackers_due(date)' then
      old_call:='public.shtab_scheduled(t.schedule_type,t.schedule_days,t.starts_on,p_date)';
      new_call:='public.shtab_tracker_due(t.id,p_date)';
    elsif sig like 'public.today_write%' then
      old_call:='public.shtab_scheduled(tr.schedule_type,tr.schedule_days,tr.starts_on,p_date)';
      new_call:='public.shtab_tracker_due(tr.id,p_date)';
    elsif sig like 'public.tracker_grid%' then
      old_call:=E'public.shtab_scheduled(v_tracker.schedule_type, v_tracker.schedule_days,\n      v_tracker.starts_on, c.day)';
      new_call:='public.shtab_tracker_due(v_tracker.id,c.day)';
    else
      old_call:='p_payload->>''schedule_type''<>''daily''';
      new_call:='p_payload->>''schedule_type'' in (''weekdays'',''weekly'')';
    end if;
    if position(old_call in old_src)=0 then raise exception 'Missing interval anchor: %',sig; end if;
    new_src:=replace(old_src,old_call,new_call);
    if sig='public.tracker_write(jsonb)' then
      if position('schedule_type,schedule_days,time_of_day' in new_src)=0
        or position('schedule_days=excluded.schedule_days,time_of_day' in new_src)=0
        or position('(p_payload->>''time_of_day'')::time' in new_src)=0 then
        raise exception 'Missing tracker write interval fields';
      end if;
      new_src:=replace(new_src,'schedule_type,schedule_days,time_of_day','schedule_type,schedule_days,interval_days,time_of_day');
      new_src:=replace(new_src,'(p_payload->>''time_of_day'')::time',
        'case when p_payload->>''schedule_type'' in (''interval'',''after_done'') then (p_payload->>''interval_days'')::integer end,(p_payload->>''time_of_day'')::time');
      new_src:=replace(new_src,'schedule_days=excluded.schedule_days,time_of_day',
        'schedule_days=excluded.schedule_days,interval_days=excluded.interval_days,time_of_day');
    elsif sig like 'public.today_write%' then
      -- Serialize marks for an interval tracker, including historical changes.
      new_src:=replace(new_src,'and archived_at is null;'||chr(10)||'   if not found or not public.shtab_tracker_due',
        'and archived_at is null for update;'||chr(10)||'   if not found or not public.shtab_tracker_due');
    end if;
    execute replace(pg_catalog.pg_get_functiondef(oid_),old_src,new_src);
  end loop;
end;
$$;
commit;
