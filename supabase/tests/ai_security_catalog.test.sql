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
  and tablename in ('settings','days','sleep','trackers','tracker_entries','actions','tasks','operation_receipts','ai_connections','ai_audit','gym_exercises','gym_workouts','gym_workout_exercises','gym_sets','gym_bodyweight','money_accounts','money_categories','money_transactions','money_debts','money_valuations','game_saves','game_claims','game_sessions')),
  23::bigint,'all twenty-three current user tables audited');

select ok(p.prosecdef and p.proconfig @> array['search_path=""'],p.proname||' is a definer with empty search_path')
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('request_client_id','ai_access_active','ai_connection_create','ai_connection_revoke');
select ok(has_function_privilege('authenticated',p.oid,'execute')
  and not has_function_privilege('anon',p.oid,'execute')
  and not has_function_privilege('service_role',p.oid,'execute'),p.proname||' grants only authenticated')
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('request_client_id','ai_access_active','ai_connection_create','ai_connection_revoke');
select ok(has_table_privilege('authenticated','public.ai_connections','select')
  and not has_table_privilege('anon','public.ai_connections','select'),'registry select grants');
select ok(not has_any_column_privilege('authenticated','public.ai_connections',v), 'registry has no direct '||v||' grants')
from unnest(array['INSERT','UPDATE','REFERENCES']) v;
select ok(not has_table_privilege('authenticated','public.ai_connections','delete'),'registry has no delete grant');

-- Only the five audited AI wrappers can write AI read metadata.
select is((select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and has_function_privilege('authenticated',p.oid,'execute')
    and p.provolatile='v' and p.prorettype<>'trigger'::regtype
    and p.proname not in ('today_write','tracker_write','import_history','gym_write','gym_bodyweight_write','money_write','money_snapshot','game_write','ai_connection_create','ai_connection_revoke',
      'ai_get_overview','ai_get_day','ai_get_trackers','ai_get_sleep','ai_get_weight')),
  0::bigint,'no other callable volatile/write RPC escaped the audit');
select ok(position('public.request_client_id() is not null' in p.prosrc)>0
  and position('AI connections are read-only' in p.prosrc)>0,p.proname||' has an explicit OAuth write guard')
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('today_write','tracker_write','import_history','gym_write','gym_bodyweight_write','money_write','money_snapshot','game_write','ai_connection_create','ai_connection_revoke');
select is((select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.prosecdef and has_function_privilege('authenticated',p.oid,'execute')
    and p.proname not in ('today_write','tracker_write','import_history','gym_write','gym_bodyweight_write','money_write','money_snapshot','game_write','game_load','game_feed','game_status','game_profile',
      'request_client_id','ai_access_active','ai_connection_create','ai_connection_revoke',
      'ai_get_overview','ai_get_day','ai_get_trackers','ai_get_sleep','ai_get_weight')),
  0::bigint,'no unclassified data-returning definer bypasses the audited surface');
select ok(not has_function_privilege('authenticated','public.ai_audit_log(text,text,integer)','execute'),
 'legacy audit execute revoked from authenticated (including inherited/PUBLIC grants)');
select ok(not has_function_privilege('authenticated',v,'execute'),'trigger helper is not a callable RPC: '||v)
from unnest(array['public.touch_updated_at()','public.history_site_edit()','public.validate_settings_timezone()']) v;
select ok(not pg_has_role(r,'postgres','set'),r||' cannot SET the trusted postgres role')
from unnest(array['anon','authenticated','service_role','authenticator']) r;
-- V3-5 step 4: every data-reading invoker has its own first-statement guard.
select is((select count(*) from pg_proc where pronamespace='public'::regnamespace
  and proname in ('shtab_clock','trackers_due','today_rings','ratings_compare','today_snapshot',
    'overview_days','overview_stats','tracker_grid','tracker_stats','discipline_score','weight_overview','gym_snapshot','gym_progress','gym_summary','gym_overview_days','gym_volume','gym_bodyweight_day','gym_bodyweight_history','overview_sleep')),
  19::bigint,'exactly nineteen classified read dependencies');
select ok(not p.prosecdef and p.proowner='postgres'::regrole and p.provolatile='s'
  and p.proconfig @> array['search_path=""']
  and p.prosrc ~ $re$\mbegin\M\s+if public\.request_client_id\(\) is not null and current_user <> 'postgres' then$re$,
  p.proname||' is an invoker with a strict entry guard for postgres only')
from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in
  ('shtab_clock','trackers_due','today_rings','ratings_compare','today_snapshot','overview_days',
   'overview_stats','tracker_grid','tracker_stats','discipline_score','weight_overview','gym_snapshot','gym_progress','gym_summary','gym_overview_days','gym_volume','gym_bodyweight_day','gym_bodyweight_history','overview_sleep');
-- Closed-world classification uses full signatures, including non-callable
-- helpers and overloads; user_id presence and volatility are not classifiers.
create temp table classified_functions(signature text primary key,kind text not null);
insert into classified_functions values
 ('public.gym_bodyweight_write(date,text,jsonb,uuid,timestamp with time zone)','site-write'),
 ('public.gym_bodyweight_day(date)','guarded-read'),
 ('public.gym_bodyweight_history(text,text,date,date)','guarded-read'),
 ('public.game_feed()','site-read'),
 ('public.game_load()','site-read'),
 ('public.game_status()','site-read'),
 ('public.game_profile(integer)','site-read'),
 ('public.game_write(jsonb,uuid,timestamp with time zone)','site-write'),
 ('public.money_write(date,text,jsonb,uuid,timestamp with time zone)','site-write'),
 ('public.money_snapshot(date)','site-write'), -- first read seeds categories
 ('public.gym_write(date,text,jsonb,uuid,timestamp with time zone)','site-write'),
 ('public.gym_snapshot(date)','guarded-read'),
 ('public.gym_progress(uuid)','guarded-read'),
 ('public.gym_summary(date)','guarded-read'),
 ('public.gym_overview_days(date,date)','guarded-read'),
 ('public.gym_volume(date,date)','guarded-read'),
 ('public.logical_date(timestamp with time zone,text,integer)','pure'),
 ('public.sleep_score(timestamp with time zone,timestamp with time zone,text)','guarded-read'),
 ('public.sleep_score_with_goals(timestamp with time zone,timestamp with time zone,text,time without time zone,time without time zone)','pure'),
 ('public.shtab_scheduled(text,smallint[],date,date)','pure'),
 ('public.shtab_tracker_due(uuid,date)','guarded-read'),
 ('public.overview_sleep(date,date)','guarded-read'),
 ('public.touch_updated_at()','trigger'),
 ('public.history_site_edit()','trigger'),
 ('public.validate_settings_timezone()','trigger'),
 ('public.request_client_id()','claims'),
 ('public.ai_access_active(text)','acl'),
 ('public.ai_connection_create(text,text,text,text)','site-write'),
 ('public.ai_connection_revoke(uuid)','site-write'),
 ('public.today_write(date,text,jsonb,uuid,timestamp with time zone)','site-write'),
 ('public.tracker_write(jsonb)','site-write'),
 ('public.import_history(jsonb)','site-write'),
 ('public.ai_audit_log(text,text,integer)','retired'),
 ('public.shtab_clock()','guarded-read'),
 ('public.trackers_due(date)','guarded-read'),
 ('public.today_rings(date)','guarded-read'),
 ('public.ratings_compare(date,text)','guarded-read'),
 ('public.today_snapshot(date)','guarded-read'),
 ('public.overview_days(date,date)','guarded-read'),
 ('public.overview_stats(date,date)','guarded-read'),
 ('public.tracker_grid(uuid,date,date)','guarded-read'),
 ('public.tracker_stats(date,date)','guarded-read'),
 ('public.discipline_score(integer)','guarded-read'),
 ('public.weight_overview(date,date)','guarded-read'),
 ('public.ai_get_overview(date,date)','audited-read'),
 ('public.ai_get_day(date,boolean)','audited-read'),
 ('public.ai_get_sleep(date,date)','audited-read'),
 ('public.ai_get_trackers(date,date)','audited-read'),
 ('public.ai_get_weight(date,date)','audited-read');
select is((select count(*) from pg_proc p where p.pronamespace='public'::regnamespace
 and not exists(select 1 from classified_functions f where to_regprocedure(f.signature)=p.oid)),
 0::bigint,'no unclassified public function, including overloads and non-callable helpers');
select is((select count(*) from classified_functions where to_regprocedure(signature) is null),
 0::bigint,'every classified signature exists');
select is((select count(*) from pg_class c where c.relnamespace='public'::regnamespace
 and c.relkind in ('r','p','f') and c.relname not in
 ('settings','days','sleep','trackers','tracker_entries','actions','tasks','operation_receipts','ai_connections','ai_audit','gym_exercises','gym_workouts','gym_workout_exercises','gym_sets','gym_bodyweight','money_accounts','money_categories','money_transactions','money_debts','money_valuations','game_saves','game_claims','game_sessions')),
 0::bigint,'no unclassified public table, including tables without user_id');
select is((select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname in ('public','graphql_public') and c.relkind in ('v','m','f')),
 0::bigint,'no view/materialized view/foreign table alternative in either exposed schema');
select is((select count(*) from pg_class c where c.relnamespace='graphql_public'::regnamespace
 and c.relkind in ('r','p')),0::bigint,'GraphQL schema has no alternative tables');
select is((select count(*) from pg_proc p where p.pronamespace='graphql_public'::regnamespace
 and p.oid <> 'graphql_public.graphql(text,text,jsonb,jsonb)'::regprocedure),
 0::bigint,'only the classified GraphQL entry exists in graphql_public');
select ok(not prosecdef,'GraphQL entry runs with caller privileges') from pg_proc
 where oid='graphql_public.graphql(text,text,jsonb,jsonb)'::regprocedure;
select ok(c.relrowsecurity and exists(select 1 from pg_policy p
 where p.polrelid=c.oid and p.polname='ai_site_only' and not p.polpermissive and p.polcmd='r'
 and p.polroles=array['authenticated'::regrole::oid]
 and pg_get_expr(p.polqual,p.polrelid) like '%request_client_id()%IS NULL%'),
 c.relname||' has an additional restrictive site-only SELECT gate')
from pg_class c where c.relnamespace='public'::regnamespace and c.relname in
 ('settings','days','sleep','trackers','tracker_entries','actions','tasks','gym_exercises','gym_workouts','gym_workout_exercises','gym_sets','gym_bodyweight','money_accounts','money_categories','money_transactions','money_debts','money_valuations','game_saves','game_claims','game_sessions');
-- The extracted write helper must not become another callable RPC.
select ok(not has_function_privilege('authenticated','private.today_write_tasks(date,text,jsonb,uuid,timestamptz)','EXECUTE'), 'task helper not executable by authenticated');
select ok(not has_function_privilege('anon','private.today_write_tasks(date,text,jsonb,uuid,timestamptz)','EXECUTE'), 'task helper not executable by anon');
select ok(not has_function_privilege('service_role','private.today_write_tasks(date,text,jsonb,uuid,timestamptz)','EXECUTE'), 'task helper not executable by service role');
select ok((select not prosecdef and proowner='postgres'::regrole and proconfig @> array['search_path=""'] from pg_proc where oid='private.today_write_tasks(date,text,jsonb,uuid,timestamptz)'::regprocedure), 'task helper stays postgres-owned invoker with empty search path');
select ok(not has_function_privilege(r,v,'execute'),r||' cannot call '||v)
from unnest(array['authenticated','anon','service_role']) r cross join
 unnest(array['private.money_defaults(uuid)','private.money_balances(uuid,date)']) v;
select ok(p.prosecdef and p.proowner='postgres'::regrole and p.proconfig @> array['search_path=""']
 and p.provolatile='v' and has_function_privilege('authenticated',p.oid,'execute')
 and not has_function_privilege('anon',p.oid,'execute') and not has_function_privilege('service_role',p.oid,'execute'),p.proname||' is site-only money definer')
from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('money_snapshot','money_write');
select ok(not has_function_privilege(r,'private.game_day(date,text,integer,time without time zone)','execute'),r||' cannot call private game projection')
from unnest(array['authenticated','anon','service_role']) r;
select ok(p.prosecdef and p.proowner='postgres'::regrole and p.proconfig @> array['search_path=""']
 and p.provolatile=case when p.proname='game_write' then 'v'::"char" else 's'::"char" end
 and has_function_privilege('authenticated',p.oid,'execute')
 and not has_function_privilege('anon',p.oid,'execute') and not has_function_privilege('service_role',p.oid,'execute')
 and position('public.request_client_id() is not null' in p.prosrc)>0,p.proname||' is site-only game definer')
from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('game_feed','game_load','game_write','game_status','game_profile');
select ok(not has_function_privilege(r,'private.game_zones(date,timestamp with time zone)','execute'),r||' cannot call private game zones')
from unnest(array['authenticated','anon','service_role']) r;
select * from finish();
rollback;
