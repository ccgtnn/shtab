begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
-- Catalog checks also fail if a future public user table or RPC bypasses the gate.
select ok(c.relrowsecurity and exists (
  select 1 from pg_policy p where p.polrelid=c.oid and p.polname='ai_read_active'
    and not p.polpermissive and p.polcmd='r'
    and pg_get_expr(p.polqual,p.polrelid) like '%ai_access_active%'
),format('%s has an active-connection RESTRICTIVE SELECT gate',c.relname))
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind in ('r','p')
  and exists(select 1 from pg_attribute a where a.attrelid=c.oid and a.attname='user_id' and not a.attisdropped);
select is((select count(*) from pg_tables where schemaname='public'
  and tablename in ('settings','days','sleep','trackers','tracker_entries','actions','tasks','operation_receipts','ai_connections','ai_audit')),
  10::bigint,'all ten current user tables audited');

select ok(p.prosecdef and p.proconfig @> array['search_path=""'],p.proname||' is a definer with empty search_path')
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('request_client_id','ai_access_active','ai_connection_create','ai_connection_revoke','ai_audit_log');
select ok(has_function_privilege('authenticated',p.oid,'execute')
  and not has_function_privilege('anon',p.oid,'execute')
  and not has_function_privilege('service_role',p.oid,'execute'),p.proname||' grants only authenticated')
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('request_client_id','ai_access_active','ai_connection_create','ai_connection_revoke','ai_audit_log');
select ok(has_table_privilege('authenticated','public.ai_connections','select')
  and not has_table_privilege('anon','public.ai_connections','select'),'registry select grants');
select ok(not has_any_column_privilege('authenticated','public.ai_connections',v), 'registry has no direct '||v||' grants')
from unnest(array['INSERT','UPDATE','REFERENCES']) v;
select ok(not has_table_privilege('authenticated','public.ai_connections','delete'),'registry has no delete grant');

-- ai_audit_log is the ONLY AI-write exception: bounded call metadata, never business records.
select is((select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and has_function_privilege('authenticated',p.oid,'execute')
    and p.provolatile='v' and p.prorettype<>'trigger'::regtype
    and p.proname not in ('today_write','tracker_write','import_history','ai_connection_create','ai_connection_revoke','ai_audit_log',
      'ai_get_overview','ai_get_day','ai_get_trackers','ai_get_sleep','ai_get_weight')),
  0::bigint,'no other callable volatile/write RPC escaped the audit');
select ok(position('public.request_client_id() is not null' in p.prosrc)>0
  and position('AI connections are read-only' in p.prosrc)>0,p.proname||' has an explicit OAuth write guard')
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('today_write','tracker_write','import_history','ai_connection_create','ai_connection_revoke');
select is((select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.prosecdef and has_function_privilege('authenticated',p.oid,'execute')
    and p.proname not in ('today_write','tracker_write','import_history',
      'request_client_id','ai_access_active','ai_connection_create','ai_connection_revoke','ai_audit_log',
      'ai_get_overview','ai_get_day','ai_get_trackers','ai_get_sleep','ai_get_weight')),
  0::bigint,'no unclassified data-returning definer bypasses the audited surface');
select ok(position('public.request_client_id() is null' in prosrc)>0
  and position('public.ai_access_active(''ro'')' in prosrc)>0, 'audit exception requires AI token and an active registry grant')
from pg_proc where oid='public.ai_audit_log(text,text,integer)'::regprocedure;
select ok(not has_function_privilege('authenticated',v,'execute'),'trigger helper is not a callable RPC: '||v)
from unnest(array['public.touch_updated_at()','public.history_site_edit()','public.validate_settings_timezone()']) v;
select ok(not pg_has_role(r,'postgres','set'),r||' cannot SET the trusted postgres role')
from unnest(array['anon','authenticated','service_role','authenticator']) r;
-- V3-5 step 1: every data-reading invoker has its own first-statement guard.
select is((select count(*) from pg_proc where pronamespace='public'::regnamespace
  and proname in ('shtab_clock','trackers_due','today_rings','ratings_compare','today_snapshot',
    'overview_days','overview_stats','tracker_grid','tracker_stats','discipline_score','weight_overview')),
  11::bigint,'exactly eleven classified read dependencies');
select ok(not p.prosecdef and p.proowner='postgres'::regrole and p.provolatile='s'
  and p.proconfig @> array['search_path=""']
  and p.prosrc ~ $re$\mbegin\M\s+if public\.request_client_id\(\) is not null and current_user <> 'postgres' and not public\.ai_access_active\('ro'\) then$re$,
  p.proname||' is an invoker with a compatible entry guard for active AI or postgres')
from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in
  ('shtab_clock','trackers_due','today_rings','ratings_compare','today_snapshot','overview_days',
   'overview_stats','tracker_grid','tracker_stats','discipline_score','weight_overview');
select * from finish();
rollback;
