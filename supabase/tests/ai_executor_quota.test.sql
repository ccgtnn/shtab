begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select no_plan();

select ok(not rolcanlogin and not rolinherit and not rolsuper and not rolbypassrls
  and not rolcreatedb and not rolcreaterole and not rolreplication,'executor role flags are minimal')
from pg_roles where rolname='shtab_ai_ro_executor';
select is((select count(*) from pg_auth_members where member='shtab_ai_ro_executor'::regrole),0::bigint,'executor is not a member of any role');
select is((select count(*) from pg_auth_members where roleid='shtab_ai_ro_executor'::regrole
  and (member<>'postgres'::regrole or inherit_option)),0::bigint,'only migration administrator has executor membership, without inheritance');
select ok(pg_has_role('postgres','shtab_ai_ro_executor','set'),'migration administrator can explicitly SET executor');
select ok(not pg_has_role(r,'shtab_ai_ro_executor','member')
  and not pg_has_role('shtab_ai_ro_executor',r,'member'),'no API membership in either direction: '||r)
from unnest(array['anon','authenticated','authenticator','service_role']) r;
select ok(not has_schema_privilege('shtab_ai_ro_executor',oid,'create'),'executor cannot CREATE in '||nspname)
from pg_namespace where nspname !~ '^pg_(temp|toast)' and nspname <> 'information_schema';
select ok(not has_schema_privilege(r,'private','usage') and not has_schema_privilege(r,'private','create'),r||' cannot access private')
from unnest(array['anon','authenticated','service_role','authenticator']) r;
select ok(not has_function_privilege(r,p.oid,'execute'),r||' cannot execute '||p.proname)
from pg_proc p cross join unnest(array['anon','authenticated','service_role']) r
where p.pronamespace='private'::regnamespace and p.proname in ('ai_quota_keys','ai_quota_admit','ai_audit_finish');
select is((select count(*) from pg_proc where pronamespace='private'::regnamespace
  and proname in ('ai_quota_keys','ai_quota_admit','ai_audit_finish') and not prosecdef
  and proconfig @> array['search_path=""']),3::bigint,'all three private helpers are invoker with empty search_path');
select is((select count(*) from pg_class where relnamespace='public'::regnamespace
  and relowner='shtab_ai_ro_executor'::regrole),0::bigint,'executor owns no public relations');
select ok(has_table_privilege('shtab_ai_ro_executor','public.'||t,'select')
  and not has_table_privilege('shtab_ai_ro_executor','public.'||t,'insert,update,delete,truncate,references,trigger'),t||' is SELECT only')
from unnest(array['settings','days','sleep','trackers','tracker_entries','actions','tasks']) t;
select ok(not has_any_column_privilege('shtab_ai_ro_executor','public.'||t,'select'),t||' cannot be read by executor')
from unnest(array['ai_connections','operation_receipts']) t;
select ok(not has_table_privilege('shtab_ai_ro_executor','public.ai_audit','select')
  and has_column_privilege('shtab_ai_ro_executor','public.ai_audit','quota_counted','select')
  and not has_column_privilege('shtab_ai_ro_executor','public.ai_audit','tool','select'),'audit read is column limited');
select ok(not has_function_privilege('shtab_ai_ro_executor',p.oid,'execute'),'executor cannot call write RPC '||p.proname)
from pg_proc p where p.pronamespace='public'::regnamespace
  and p.proname in ('today_write','tracker_write','import_history','ai_connection_create','ai_connection_revoke','ai_audit_log');
select is((select count(*) from pg_proc where pronamespace='public'::regnamespace
  and proname like 'ai_get_%'),0::bigint,'step 1 introduces no public AI entrypoint');
select ok(not p.prosecdef and position('current_user <> ''shtab_ai_ro_executor''' in p.prosrc)>0,
  p.proname||' keeps an invoker guard with the exact executor exception')
from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in
  ('shtab_clock','ratings_compare','today_snapshot','overview_days','overview_stats','tracker_grid','tracker_stats','discipline_score','weight_overview');
select ok(not p.prosecdef and position('public.shtab_clock()' in p.prosrc)>0,
  p.proname||' remains SQL invoker through clock')
from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('today_rings','trackers_due');
select ok(exists(select 1 from pg_index i where i.indexrelid='public.ai_audit_quota_window'::regclass
  and pg_get_expr(i.indpred,i.indrelid)='quota_counted'),'rolling count uses partial quota index');

insert into auth.users(id,email) values
 ('a3500000-0000-4000-8000-000000000001','executor-a@example.invalid'),
 ('a3500000-0000-4000-8000-000000000002','executor-b@example.invalid');
insert into public.settings(user_id,timezone) values
 ('a3500000-0000-4000-8000-000000000001','UTC'),('a3500000-0000-4000-8000-000000000002','UTC');
insert into public.days(user_id,date,mood) values
 ('a3500000-0000-4000-8000-000000000001','2025-01-08',7),
 ('a3500000-0000-4000-8000-000000000002','2025-01-08',3);
insert into public.ai_connections(user_id,client_id,agent) values
 ('a3500000-0000-4000-8000-000000000001','fictional-quota','other');
select set_config('request.jwt.claims',jsonb_build_object('sub','a3500000-0000-4000-8000-000000000001',
  'client_id','fictional-quota','role','authenticated','iat',extract(epoch from now())::bigint)::text,true);

set local role authenticated;
select is((select count(*) from public.days),1::bigint,'existing active MCP still reads only its owner');
select lives_ok($$select public.today_snapshot('2025-01-08')$$,'old MCP RPC still works');
select lives_ok($$select public.ai_audit_log('get_day','ok',1)$$,'old audit RPC still works');
select throws_ok($$select private.ai_quota_admit()$$,'42501',null,'API role cannot invoke quota helper');
reset role;
select is((select count(*) from public.ai_audit where quota_counted),0::bigint,'legacy audit never consumes new quota');

-- Test-only access to pgTAP assertions; production executor does not need extensions.
grant usage on schema extensions to shtab_ai_ro_executor;
set local role shtab_ai_ro_executor;
select is((select count(*) from public.days),1::bigint,'executor owner RLS filters foreign rows');
select lives_ok($$select public.today_snapshot('2025-01-08')$$,'executor nested invoker chain works');
select throws_ok($$insert into public.days(user_id,date) values(auth.uid(),'2025-01-09')$$,'42501',null,'executor cannot write business data');
select throws_ok($$select * from public.ai_audit$$,'42501',null,'executor cannot read audit metadata');
select throws_ok($$select * from public.ai_connections$$,'42501',null,'executor cannot read registry');
select ok((private.ai_quota_admit()->>'allowed')::boolean,'first request admitted');
select lives_ok($$select private.ai_audit_finish(gen_random_uuid(),'get_day','invalid',1,100,true,'range')$$,'admitted invalid request is audited');
reset role;
select is((select count(*) from public.ai_audit where quota_counted),1::bigint,'admitted validation failure consumes quota');
select ok((select created_at>=transaction_timestamp() from public.ai_audit where quota_counted),'audit uses server completion timestamp');
-- Fixtures exercise window boundaries, unrelated clients and refusal rows without sleeping.
insert into public.ai_audit(user_id,client_id,tool,status,duration_ms,created_at,quota_counted)
select 'a3500000-0000-4000-8000-000000000001','fictional-quota','get_day','ok',1,clock_timestamp(),true
from generate_series(1,58);
insert into public.ai_audit(user_id,client_id,tool,status,duration_ms,created_at,quota_counted) values
 ('a3500000-0000-4000-8000-000000000001','fictional-quota','get_day','ok',1,clock_timestamp()-interval '61 seconds',true),
 ('a3500000-0000-4000-8000-000000000001','fictional-other','get_day','ok',1,clock_timestamp(),true),
 ('a3500000-0000-4000-8000-000000000002','fictional-quota','get_day','ok',1,clock_timestamp(),true),
 ('a3500000-0000-4000-8000-000000000001','fictional-quota','get_day','rate_limited',1,clock_timestamp(),false);
set local role shtab_ai_ro_executor;
select ok((private.ai_quota_admit()->>'allowed')::boolean,'60th request allowed: expired, other pairs, refusals excluded');
select private.ai_audit_finish(gen_random_uuid(),'get_weight','ok',1,100,true);
select is(private.ai_quota_admit()->>'reason','minute','61st request refused across tools');
select ok((private.ai_quota_admit()->>'retry_after')::integer between 1 and 60,'minute retry is positive and bounded');
select private.ai_audit_finish(gen_random_uuid(),'get_day','rate_limited',1,100,false,'minute');
reset role;
select is((select count(*) from public.ai_audit where quota_counted and client_id='fictional-quota'
  and user_id='a3500000-0000-4000-8000-000000000001' and created_at>clock_timestamp()-interval '60 seconds'),60::bigint,'refusal does not increase quota');
-- Rollback consumes neither audit nor locks. Use another pair with an empty budget.
select set_config('request.jwt.claims','{"sub":"a3500000-0000-4000-8000-000000000001","client_id":"fictional-rollback"}',true);
savepoint attempt;
set local role shtab_ai_ro_executor;
select ok((private.ai_quota_admit()->>'allowed')::boolean,'rollback attempt admitted');
select private.ai_audit_finish(gen_random_uuid(),'get_day','ok',1,100,true);
rollback to attempt;
select is((select count(*) from public.ai_audit where client_id='fictional-rollback'),0::bigint,'rolled-back attempt leaves no audit/quota');
set local role shtab_ai_ro_executor;
select ok((private.ai_quota_admit()->>'allowed')::boolean,'rollback budget remains available');
select throws_ok($$insert into public.ai_audit(user_id,client_id,tool,status,duration_ms)
  values('a3500000-0000-4000-8000-000000000002','fictional-rollback','get_day','ok',1)$$,
  '42501',null,'executor audit INSERT cannot spoof another owner');
select throws_ok($$insert into public.ai_audit(user_id,client_id,tool,status,duration_ms)
  values(auth.uid(),'fictional-other','get_day','ok',1)$$,
  '42501',null,'executor audit INSERT cannot spoof another client');
select throws_ok($$select private.ai_audit_finish(null,'get_day','ok',1,100,true)$$,
  '22023',null,'new server audit requires a request UUID');
select throws_ok($$select private.ai_audit_finish(gen_random_uuid(),'get_day','denied',1,100,true,'inactive')$$,
  '23514',null,'denied cannot be marked quota counted');
reset role;
-- A broken quota permission must abort, never silently admit a request.
savepoint broken_quota;
revoke select(user_id,client_id,created_at,quota_counted) on public.ai_audit from shtab_ai_ro_executor;
set local role shtab_ai_ro_executor;
select throws_ok($$select private.ai_quota_admit()$$,'42501',null,'count failure fails closed');
rollback to broken_quota;

-- A site JWT still follows the original read/write path.
select set_config('request.jwt.claims','{"sub":"a3500000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select lives_ok($$select public.today_write('2025-01-08','day','{"mood":8}',gen_random_uuid(),now())$$,'site saves unaffected');
select is((select mood::integer from public.days),8,'site reads saved value');
select lives_ok($$select public.overview_stats('2025-01-01','2025-01-08')$$,'site overview unaffected');
select lives_ok($$select public.today_rings('2025-01-08')$$,'site SQL rings unaffected');
reset role;

-- Real additional backends: one running transaction, one queued on quota,
-- and a third rejected before it can join the queue. Local Supabase only.
select extensions.dblink_connect('quota_waiter',format('host=127.0.0.1 port=%s dbname=%I user=postgres password=postgres',current_setting('port'),current_database()));
select extensions.dblink_connect('quota_third',format('host=127.0.0.1 port=%s dbname=%I user=postgres password=postgres',current_setting('port'),current_database()));
select extensions.dblink_exec('quota_waiter','begin; set local role shtab_ai_ro_executor');
select extensions.dblink_exec('quota_third','begin; set local role shtab_ai_ro_executor');
select * from extensions.dblink('quota_waiter',$$select set_config('request.jwt.claims','{"sub":"a3500000-0000-4000-8000-000000000001","client_id":"fictional-parallel"}',true)$$) as x(claims text);
select * from extensions.dblink('quota_third',$$select set_config('request.jwt.claims','{"sub":"a3500000-0000-4000-8000-000000000001","client_id":"fictional-parallel"}',true)$$) as x(claims text);
select set_config('request.jwt.claims','{"sub":"a3500000-0000-4000-8000-000000000001","client_id":"fictional-parallel"}',true);
savepoint parallel_attempt;
set local role shtab_ai_ro_executor;
select ok((private.ai_quota_admit()->>'allowed')::boolean,'parallel first request holds slot and quota');
reset role;
select extensions.dblink_send_query('quota_waiter','select private.ai_quota_admit()::text');
-- Barrier based on actual lock wait, not a fixed timing assumption.
do $$
declare i integer;
begin
  for i in 1..300 loop
    if exists(select 1 from pg_stat_activity where query='select private.ai_quota_admit()::text' and wait_event='advisory') then return; end if;
    perform pg_sleep(0.01);
  end loop;
  raise exception 'Second quota connection did not reach lock barrier';
end;
$$;
select is((select result::jsonb->>'reason' from extensions.dblink('quota_third','select private.ai_quota_admit()::text') as x(result text)),
  'concurrency','third real connection refused while second occupies waiting slot');
rollback to parallel_attempt;
select ok((select (result::jsonb->>'allowed')::boolean from extensions.dblink_get_result('quota_waiter') as x(result text)),
  'rollback releases first locks and queued second request proceeds');
select * from extensions.dblink_get_result('quota_waiter') as x(result text);
select extensions.dblink_exec('quota_waiter','rollback');
select extensions.dblink_exec('quota_third','rollback');
select extensions.dblink_disconnect('quota_waiter');
select extensions.dblink_disconnect('quota_third');
select * from finish();
rollback;
