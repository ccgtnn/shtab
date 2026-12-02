-- V3-6: metadata only. No arguments, results, notes, tokens or arbitrary labels.
create table public.ai_audit (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  client_id text not null,
  tool text not null check (tool in ('get_overview','get_day','get_trackers','get_sleep','get_weight','unknown')),
  status text not null check (status in ('ok','denied','error','too_large','invalid')),
  duration_ms integer not null check (duration_ms >= 0),
  created_at timestamptz not null default now()
);
create index ai_audit_recent on public.ai_audit(user_id, client_id, created_at desc, id desc);
alter table public.ai_audit enable row level security;
revoke all on public.ai_audit from public, anon, authenticated, service_role;
grant select on public.ai_audit to authenticated;
create policy select_own on public.ai_audit for select to authenticated
  using (user_id = (select auth.uid()));
create policy ai_read_active on public.ai_audit as restrictive for select to authenticated
  using ((select public.ai_access_active('ro')));

-- The sole AI-write exception: tightly bounded call metadata, scoped to auth.uid().
-- Retention DELETE is explicitly authorized for this new log, never business data.
create function public.ai_audit_log(p_tool text, p_status text, p_duration_ms integer)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if public.request_client_id() is null then
    raise exception 'AI token required' using errcode = '42501';
  end if;
  if not public.ai_access_active('ro') then return; end if;
  if p_tool is null or p_tool not in ('get_overview','get_day','get_trackers','get_sleep','get_weight','unknown')
    or p_status is null or p_status not in ('ok','denied','error','too_large','invalid')
    or p_duration_ms is null or p_duration_ms < 0 then
    raise exception 'Invalid audit metadata' using errcode = '22023';
  end if;
  insert into public.ai_audit(user_id, client_id, tool, status, duration_ms)
    values (auth.uid(), public.request_client_id(), p_tool, p_status, p_duration_ms);
  delete from public.ai_audit
    where user_id = auth.uid() and created_at < now() - interval '30 days';
end;
$$;
revoke all on function public.ai_audit_log(text,text,integer) from public, anon, authenticated, service_role;
grant execute on function public.ai_audit_log(text,text,integer) to authenticated;
