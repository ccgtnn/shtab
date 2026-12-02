-- V3-5 / 1, revised after Claude review: postgres-owned private helpers.
-- No executor role or auth grants. New public ai_get_* functions belong to step 2.
begin;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated, service_role;

-- Preserve signatures, grants, ownership, volatility and business SQL verbatim.
-- Guards live in each invoker, including formerly SQL-language rings/due: the
-- planner must not skip the guard for an empty table or a future date.
-- Step 1 preserves active OAuth direct reads; postgres also passes for future
-- audited wrappers. Only step 4 removes the active-client compatibility path.
do $$
declare v_signature text; v_oid oid; v_source text; v_new text; v_definition text; v_language text;
  v_guard text := E'if public.request_client_id() is not null and current_user <> ''postgres'' and not public.ai_access_active(''ro'') then\n'
    || E'    raise exception ''AI connection is not active'' using errcode = ''42501'';\n  end if;';
begin
  foreach v_signature in array array[
    'public.shtab_clock()', 'public.trackers_due(date)', 'public.today_rings(date)',
    'public.ratings_compare(date,text)', 'public.today_snapshot(date)',
    'public.overview_days(date,date)', 'public.overview_stats(date,date)',
    'public.tracker_grid(uuid,date,date)', 'public.tracker_stats(date,date)',
    'public.discipline_score(integer)', 'public.weight_overview(date,date)'
  ] loop
    v_oid := v_signature::regprocedure;
    select p.prosrc,l.lanname into strict v_source,v_language
      from pg_catalog.pg_proc p join pg_catalog.pg_language l on l.oid=p.prolang
      where p.oid=v_oid and not p.prosecdef;
    v_definition := pg_catalog.pg_get_functiondef(v_oid);
    if v_language='plpgsql' then
      v_new := replace(v_source, E'if not public.ai_access_active(''ro'') then\n'
        || E'    raise exception ''AI connection is not active'' using errcode = ''42501'';\n  end if;', v_guard);
      if v_new=v_source then raise exception 'Missing invoker guard: %',v_signature; end if;
    elsif v_language='sql' and v_signature in ('public.trackers_due(date)','public.today_rings(date)') then
      v_new := E'#variable_conflict use_column\nbegin\n  '||v_guard||E'\n  return query\n'
        ||v_source||E'\nend;\n';
      v_definition := regexp_replace(v_definition, 'LANGUAGE sql', 'LANGUAGE plpgsql', 'i');
    else
      raise exception 'Unexpected invoker language: %',v_signature;
    end if;
    execute replace(v_definition,v_source,v_new);
  end loop;
end;
$$;

alter table public.ai_audit add column request_id uuid,
  add column response_bytes integer check (response_bytes >= 0),
  add column quota_counted boolean not null default false,
  add column reason text check (reason in ('inactive','minute','concurrency','range','size','internal'));
alter table public.ai_audit drop constraint ai_audit_status_check;
alter table public.ai_audit add constraint ai_audit_status_check
  check (status in ('ok','denied','error','too_large','invalid','rate_limited'));
alter table public.ai_audit add constraint ai_audit_quota_status_check
  check (not quota_counted or status in ('ok','invalid','too_large','error'));
create unique index ai_audit_request_id on public.ai_audit(request_id) where request_id is not null;
create index ai_audit_quota_window on public.ai_audit(user_id,client_id,created_at) where quota_counted;

-- Keys are derived only from signed claims, never caller-supplied pair identifiers.
create function private.ai_quota_keys()
returns bigint[] language sql stable security invoker set search_path = '' as $$
  select array[
    pg_catalog.hashtextextended('shtab-ai-ro-slot:'||auth.uid()::text||':'||public.request_client_id()||':1',0),
    pg_catalog.hashtextextended('shtab-ai-ro-slot:'||auth.uid()::text||':'||public.request_client_id()||':2',0),
    pg_catalog.hashtextextended('shtab-ai-ro-quota:'||auth.uid()::text||':'||public.request_client_id(),0)
  ];
$$;
create function private.ai_quota_admit()
returns jsonb language plpgsql volatile security invoker set search_path = '' as $$
declare v_keys bigint[]; v_now timestamptz; v_count bigint; v_first timestamptz;
begin
  if current_user <> 'postgres' or auth.uid() is null
    or nullif(btrim(public.request_client_id()),'') is null then
    raise exception 'AI definer context required' using errcode='42501';
  end if;
  -- A fresh statement snapshot after waiting is required for committed counting.
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'AI quota requires READ COMMITTED' using errcode='25001';
  end if;
  v_keys := private.ai_quota_keys();
  if v_keys[1]=v_keys[2] or v_keys[1]=v_keys[3] or v_keys[2]=v_keys[3] then
    raise exception 'AI quota key collision' using errcode='55000';
  end if;
  if not pg_catalog.pg_try_advisory_xact_lock(v_keys[1]) then
    if not pg_catalog.pg_try_advisory_xact_lock(v_keys[2]) then
      return jsonb_build_object('allowed',false,'reason','concurrency','retry_after',1);
    end if;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(v_keys[3]);
  v_now := clock_timestamp();
  -- Separate statement after lock acquisition; VOLATILE uses a fresh snapshot.
  select count(*),min(created_at) into v_count,v_first from public.ai_audit
    where user_id=auth.uid() and client_id=public.request_client_id()
      and quota_counted and created_at>v_now-interval '60 seconds';
  if v_count>=60 then
    return jsonb_build_object('allowed',false,'reason','minute','retry_after',
      greatest(1,ceil(extract(epoch from v_first+interval '60 seconds'-v_now))::integer));
  end if;
  return jsonb_build_object('allowed',true);
end;
$$;

-- The future five wrappers supply constant tool/status/reason and their own UUID;
-- no public callable arbitrary audit surface is introduced by this helper.
create function private.ai_audit_finish(p_request_id uuid,p_tool text,p_status text,
  p_duration_ms integer,p_response_bytes integer,p_quota_counted boolean,p_reason text default null)
returns void language plpgsql volatile security invoker set search_path = '' as $$
begin
  if current_user <> 'postgres' or auth.uid() is null
    or nullif(btrim(public.request_client_id()),'') is null then
    raise exception 'AI definer context required' using errcode='42501';
  end if;
  if p_request_id is null or p_tool is null or p_tool='unknown'
    or p_quota_counted is null or p_response_bytes is null then
    raise exception 'Invalid server audit metadata' using errcode='22023';
  end if;
  insert into public.ai_audit(user_id,client_id,tool,status,duration_ms,created_at,
    request_id,response_bytes,quota_counted,reason)
  values(auth.uid(),public.request_client_id(),p_tool,p_status,p_duration_ms,clock_timestamp(),
    p_request_id,p_response_bytes,p_quota_counted,p_reason);
end;
$$;
revoke all on function private.ai_quota_keys(),private.ai_quota_admit(),
  private.ai_audit_finish(uuid,text,text,integer,integer,boolean,text)
  from public, anon, authenticated, service_role;
commit;
