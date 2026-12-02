-- V3-2: OAuth client_id identifies an AI connection; session_id is not an ACL key.
-- Verified 2026-12-02: https://supabase.com/docs/guides/auth/oauth-server/token-security
-- No audience hook: the MCP endpoint will require client_id + an active RO grant.
create table public.ai_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  client_id text not null check (btrim(client_id) <> ''),
  agent text not null check (agent in ('claude', 'chatgpt', 'other')),
  mode text not null default 'ro' check (mode in ('ro', 'rw')),
  note text,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index ai_connections_active_client
  on public.ai_connections(user_id, client_id) where revoked_at is null;
alter table public.ai_connections enable row level security;
revoke all on public.ai_connections from public, anon, authenticated, service_role;
grant select on public.ai_connections to authenticated;
create policy select_own on public.ai_connections for select to authenticated
  using (user_id = (select auth.uid()));

create function public.request_client_id()
returns text language sql stable security definer set search_path = '' as $$
  select auth.jwt() ->> 'client_id';
$$;

-- This is the RLS trust root: definer avoids recursive policy evaluation, and
-- its only table query explicitly scopes the registry to the current owner.
create function public.ai_access_active(p_mode text default 'ro')
returns boolean language sql stable security definer set search_path = '' as $$
  select public.request_client_id() is null or (
    p_mode in ('ro', 'rw') and exists (
      select 1 from public.ai_connections c
      where c.user_id = auth.uid() and c.client_id = public.request_client_id()
        and c.revoked_at is null and (c.mode = p_mode or (p_mode = 'ro' and c.mode = 'rw'))
    )
  );
$$;

create function public.ai_connection_create(
  p_client_id text, p_agent text, p_mode text default 'ro', p_note text default null
)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if public.request_client_id() is not null then
    raise exception 'AI connections are read-only' using errcode = '42501';
  end if;
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  insert into public.ai_connections(user_id, client_id, agent, mode, note)
    values (auth.uid(), p_client_id, p_agent, p_mode, p_note) returning id into v_id;
  return v_id;
end;
$$;

create function public.ai_connection_revoke(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if public.request_client_id() is not null then
    raise exception 'AI connections are read-only' using errcode = '42501';
  end if;
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  update public.ai_connections set revoked_at = now()
    where id = p_id and user_id = auth.uid() and revoked_at is null;
end;
$$;

revoke all on function public.request_client_id(), public.ai_access_active(text),
  public.ai_connection_create(text, text, text, text), public.ai_connection_revoke(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.request_client_id(), public.ai_access_active(text),
  public.ai_connection_create(text, text, text, text), public.ai_connection_revoke(uuid)
  to authenticated;

-- All current public user tables, including the registry. The helper bypasses
-- RLS only for its owner-scoped lookup, so the registry policy cannot recurse.
do $$
declare v_table text;
begin
  foreach v_table in array array['settings', 'days', 'sleep', 'trackers',
    'tracker_entries', 'actions', 'tasks', 'operation_receipts', 'ai_connections'] loop
    execute format('create policy ai_read_active on public.%I as restrictive for select to authenticated
      using ((select public.ai_access_active(''ro'')))', v_table);
  end loop;
end;
$$;
create policy ai_settings_insert on public.settings as restrictive for insert to authenticated
  with check ((select public.request_client_id()) is null);
-- Keep UPDATE visibility unchanged: WITH CHECK produces 42501 for an active AI,
-- rather than silently turning its attempted settings change into zero rows.
create policy ai_settings_update on public.settings as restrictive for update to authenticated
  with check ((select public.request_client_id()) is null);

-- Insert a guard at the first PL/pgSQL BEGIN on an explicit RPC allowlist.
-- pg_get_functiondef preserves signatures, defaults, security, volatility and
-- existing business SQL verbatim; CREATE OR REPLACE preserves ownership/grants.
-- Do not rename/wrap old RPCs: that would leave another callable write surface.
do $$
declare v_signature text; v_oid oid; v_source text; v_guarded text; v_guard text;
begin
  foreach v_signature in array array[
    'public.today_write(date,text,jsonb,uuid,timestamp with time zone)',
    'public.tracker_write(jsonb)', 'public.import_history(jsonb)',
    'public.ratings_compare(date,text)', 'public.today_snapshot(date)',
    'public.overview_days(date,date)', 'public.overview_stats(date,date)',
    'public.tracker_grid(uuid,date,date)', 'public.tracker_stats(date,date)',
    'public.discipline_score(integer)', 'public.weight_overview(date,date)'
  ] loop
    v_oid := v_signature::regprocedure;
    select p.prosrc into strict v_source from pg_catalog.pg_proc p
      join pg_catalog.pg_language l on l.oid = p.prolang
      where p.oid = v_oid and l.lanname = 'plpgsql';
    if v_signature in ('public.today_write(date,text,jsonb,uuid,timestamp with time zone)',
      'public.tracker_write(jsonb)', 'public.import_history(jsonb)') then
      v_guard := E'begin\n  if public.request_client_id() is not null then\n'
        || E'    raise exception ''AI connections are read-only'' using errcode = ''42501'';\n  end if;';
    else
      v_guard := E'begin\n  if not public.ai_access_active(''ro'') then\n'
        || E'    raise exception ''AI connection is not active'' using errcode = ''42501'';\n  end if;';
    end if;
    v_guarded := regexp_replace(v_source, '\mbegin\M', v_guard, 'i');
    if v_guarded = v_source then raise exception 'Cannot guard RPC %', v_signature; end if;
    execute replace(pg_catalog.pg_get_functiondef(v_oid), v_source, v_guarded);
  end loop;
end;
$$;

-- The clock synthesizes defaults even when RLS hides settings. Guard it too,
-- so SQL reads (today_rings / trackers_due) cannot imply an active connection.
create or replace function public.shtab_clock()
returns table(user_id uuid, timezone text, boundary integer, target_bedtime time, local_now timestamp, today date)
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not public.ai_access_active('ro') then
    raise exception 'AI connection is not active' using errcode = '42501';
  end if;
  return query
  select auth.uid(), coalesce(s.timezone,'Asia/Yekaterinburg'), coalesce(s.day_boundary_hour,4)::integer,
    coalesce(s.target_bedtime,'23:00'::time), now() at time zone coalesce(s.timezone,'Asia/Yekaterinburg'),
    public.logical_date(now(),coalesce(s.timezone,'Asia/Yekaterinburg'),coalesce(s.day_boundary_hour,4))
  from (select 1) x left join public.settings s on s.user_id=auth.uid();
end;
$$;
