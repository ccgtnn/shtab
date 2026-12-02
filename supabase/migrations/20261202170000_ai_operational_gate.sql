-- V3-5 / 5: bounded refusal metadata and daily service-only retention.
-- Service DELETE >30 days is explicitly authorized; no business DELETE.
begin;
-- Only admitted invalid requests whose visible audit was suppressed live here.
-- Normal quota history remains in ai_audit; a request exists in exactly one place.
create table private.ai_quota_overflow (
  request_id uuid primary key,
  user_id uuid not null,
  client_id text not null,
  created_at timestamptz not null
);
alter table private.ai_quota_overflow enable row level security;
revoke all on private.ai_quota_overflow from public,anon,authenticated,service_role;
create index ai_quota_overflow_window on private.ai_quota_overflow(user_id,client_id,created_at);
create index ai_quota_overflow_retention on private.ai_quota_overflow(created_at);
create index ai_audit_retention on public.ai_audit(created_at);
create index ai_audit_refusal_window on public.ai_audit(user_id,client_id,created_at)
  where status in ('denied','invalid','rate_limited');

create or replace function private.ai_quota_admit()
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
  select count(*),min(created_at) into v_count,v_first from (
      select created_at from public.ai_audit
      where user_id=auth.uid() and client_id=public.request_client_id()
        and quota_counted and created_at>v_now-interval '60 seconds'
      union all
      select created_at from private.ai_quota_overflow
      where user_id=auth.uid() and client_id=public.request_client_id()
        and created_at>v_now-interval '60 seconds'
    ) q;
  if v_count>=60 then
    return jsonb_build_object('allowed',false,'reason','minute','retry_after',
      greatest(1,ceil(extract(epoch from v_first+interval '60 seconds'-v_now))::integer));
  end if;
  return jsonb_build_object('allowed',true);
end;
$$;

create or replace function private.ai_audit_finish(p_request_id uuid,p_tool text,p_status text,
  p_duration_ms integer,p_response_bytes integer,p_quota_counted boolean,p_reason text default null)
returns void language plpgsql volatile security invoker set search_path = '' as $$
declare v_key bigint; v_now timestamptz; v_suppress boolean := false;
begin
  if current_user <> 'postgres' or auth.uid() is null
    or nullif(btrim(public.request_client_id()),'') is null then
    raise exception 'AI definer context required' using errcode='42501';
  end if;
  if p_request_id is null or p_tool is null or p_tool='unknown'
    or p_quota_counted is null or p_response_bytes is null then
    raise exception 'Invalid server audit metadata' using errcode='22023';
  end if;
  -- Preserve the counted/status invariant even on the suppression path.
  if p_quota_counted and p_status in ('denied','rate_limited') then
    raise exception 'Refusal cannot consume quota' using errcode='23514';
  end if;
  if p_status in ('denied','invalid','rate_limited') then
    if current_setting('transaction_isolation') <> 'read committed' then
      raise exception 'AI audit requires READ COMMITTED' using errcode='25001';
    end if;
    v_key := pg_catalog.hashtextextended('shtab-ai-ro-refusal:'||auth.uid()::text||':'||public.request_client_id(),0);
    -- Never wait: a concurrency refusal must not queue behind a business read.
    -- A busy key may suppress earlier than 65; it cannot exceed the ceiling.
    if not pg_catalog.pg_try_advisory_xact_lock(v_key) then
      v_suppress := true;
    else
      v_now := clock_timestamp();
      select count(*) >= 65 into v_suppress from public.ai_audit
      where user_id=auth.uid() and client_id=public.request_client_id()
        and status in ('denied','invalid','rate_limited')
        and created_at>v_now-interval '60 seconds';
    end if;
    if v_suppress then
      -- invalid was admitted: retain its quota charge without a visible audit row.
      -- No business data is returned by these three statuses.
      if p_quota_counted then
        insert into private.ai_quota_overflow(request_id,user_id,client_id,created_at)
        values(p_request_id,auth.uid(),public.request_client_id(),clock_timestamp());
      end if;
      return;
    end if;
  end if;
  insert into public.ai_audit(user_id,client_id,tool,status,duration_ms,created_at,
    request_id,response_bytes,quota_counted,reason)
  values(auth.uid(),public.request_client_id(),p_tool,p_status,p_duration_ms,clock_timestamp(),
    p_request_id,p_response_bytes,p_quota_counted,p_reason);
end;
$$;

-- A scheduler identity has no login, table privileges or public RPC surface.
create role shtab_ai_maintenance nologin noinherit;
grant shtab_ai_maintenance to postgres;
grant usage on schema private to shtab_ai_maintenance;
create function private.ai_cleanup()
returns bigint language plpgsql volatile security definer set search_path='' as $$
declare v_cutoff timestamptz := clock_timestamp()-interval '30 days';
  v_batch bigint; v_total bigint := 0;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('shtab-ai-ro-cleanup',0));
  loop
    with expired as (
      select id from public.ai_audit where created_at<v_cutoff
      order by created_at,id limit 1000 for update
    ) delete from public.ai_audit a using expired e where a.id=e.id;
    get diagnostics v_batch = row_count;
    v_total := v_total+v_batch;
    exit when v_batch<1000;
  end loop;
  loop
    with expired as (
      select request_id from private.ai_quota_overflow where created_at<v_cutoff
      order by created_at,request_id limit 1000 for update
    ) delete from private.ai_quota_overflow q using expired e where q.request_id=e.request_id;
    get diagnostics v_batch = row_count;
    v_total := v_total+v_batch;
    exit when v_batch<1000;
  end loop;
  return v_total;
end;
$$;
alter function private.ai_cleanup() owner to postgres;
revoke all on function private.ai_cleanup() from public,anon,authenticated,service_role;
grant execute on function private.ai_cleanup() to shtab_ai_maintenance;
-- REPLACE preserves existing revokes; make them explicit for review.
revoke all on function private.ai_quota_admit(),
  private.ai_audit_finish(uuid,text,text,integer,integer,boolean,text)
  from public,anon,authenticated,service_role;

-- Resolve scheduler capability on the target, without probing production now.
-- Hosted pg_cron must be both available and preloaded to enable it safely.
do $job$
begin
  if not exists(select 1 from pg_extension where extname='pg_cron')
    and exists(select 1 from pg_available_extensions where name='pg_cron')
    and 'pg_cron'=any(string_to_array(replace(current_setting('shared_preload_libraries'),' ',''),',')) then
    create extension pg_cron;
  end if;
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.schedule('shtab-ai-retention','17 1 * * *','select private.ai_cleanup();');
  end if;
end;
$job$;
commit;
