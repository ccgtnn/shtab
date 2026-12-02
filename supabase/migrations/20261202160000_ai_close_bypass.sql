-- V3-5 / 4: atomically close direct OAuth reads after the thin Edge rollout.
-- No business SQL/signature/owner/grant changes in the eleven read dependencies.
begin;
do $$
declare v_table text;
begin
  foreach v_table in array array['settings','days','sleep','trackers',
    'tracker_entries','actions','tasks'] loop
    execute format('create policy ai_site_only on public.%I as restrictive for select to authenticated
      using ((select public.request_client_id()) is null)',v_table);
  end loop;
end;
$$;

do $$
declare v_signature text; v_oid oid; v_source text; v_new text; v_definition text; v_language text;
  v_old text := 'if public.request_client_id() is not null and current_user <> ''postgres'' and not public.ai_access_active(''ro'') then';
  v_guard text := 'if public.request_client_id() is not null and current_user <> ''postgres'' then';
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
    if v_language <> 'plpgsql' or position(v_old in v_source)=0 then
      raise exception 'Missing compatible invoker guard: %',v_signature;
    end if;
    v_new := replace(v_source,v_old,v_guard);
    execute replace(v_definition,v_source,v_new);
  end loop;
end;
$$;

-- The old caller-supplied audit surface is no longer an API capability.
revoke execute on function public.ai_audit_log(text,text,integer) from authenticated;
commit;
