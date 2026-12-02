begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select no_plan();
select is((select count(*) from pg_roles where rolname='shtab_ai_ro_executor'),0::bigint,'no executor role is created');
select ok(not has_schema_privilege(r,'private','usage') and not has_schema_privilege(r,'private','create'),r||' cannot access private')
from unnest(array['anon','authenticated','service_role','authenticator']) r;
select ok(not has_function_privilege(r,p.oid,'execute'),r||' cannot execute '||p.proname)
from pg_proc p cross join unnest(array['anon','authenticated','service_role','authenticator']) r
where p.pronamespace='private'::regnamespace and p.proname in ('ai_quota_keys','ai_quota_admit','ai_audit_finish');
select is((select count(*) from pg_proc where pronamespace='private'::regnamespace
  and proname in ('ai_quota_keys','ai_quota_admit','ai_audit_finish') and not prosecdef
  and proowner='postgres'::regrole and proconfig @> array['search_path=""']),3::bigint,
  'all private helpers are postgres-owned invokers with empty search_path');
select is((select count(*) from pg_proc where pronamespace='public'::regnamespace
  and proname like 'ai_get_%'),5::bigint,'exactly five public wrappers implemented in step 2');
select ok(exists(select 1 from pg_index i where i.indexrelid='public.ai_audit_quota_window'::regclass
  and pg_get_expr(i.indpred,i.indrelid)='quota_counted'),'rolling count has partial quota index');
select ok(exists(select 1 from pg_index i where i.indexrelid='public.ai_audit_request_id'::regclass
  and i.indisunique),'server request UUID is unique');
insert into auth.users(id,email) values
 ('a3500000-0000-4000-8000-000000000001','quota-a@example.invalid'),
 ('a3500000-0000-4000-8000-000000000002','quota-b@example.invalid');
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
select is((public.today_snapshot('2025-01-08')->'day'->>'mood')::integer,7,'old direct MCP RPC still returns owned data');
select lives_ok($$select public.ai_audit_log('get_day','ok',1)$$,'old audit RPC still works');
select throws_ok($$select private.ai_quota_admit()$$,'42501',null,'API role cannot invoke quota helper');
reset role;
select is((select count(*) from public.ai_audit where quota_counted),0::bigint,'legacy audit never consumes new quota');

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
select ok((private.ai_quota_admit()->>'allowed')::boolean,'rollback attempt admitted');
select private.ai_audit_finish(gen_random_uuid(),'get_day','ok',1,100,true);
rollback to attempt;
select is((select count(*) from public.ai_audit where client_id='fictional-rollback'),0::bigint,'rolled-back attempt leaves no audit/quota');
select ok((private.ai_quota_admit()->>'allowed')::boolean,'rollback budget remains available');
select throws_ok($$select private.ai_audit_finish(null,'get_day','ok',1,100,true)$$,
  '22023',null,'new server audit requires a request UUID');
select throws_ok($$select private.ai_audit_finish(gen_random_uuid(),'get_day','denied',1,100,true,'inactive')$$,
  '23514',null,'denied cannot be marked quota counted');
reset role;
-- Schema/count failures must abort instead of silently admitting.
savepoint broken_quota;
alter table public.ai_audit rename column quota_counted to quota_unavailable;
select throws_ok($$select private.ai_quota_admit()$$,'42703',null,'count failure fails closed');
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
-- The container loopback HBA uses trust, which dblink correctly rejects for
-- non-superusers. Connect to this SAME local test DB on its network interface
-- (the interface used by pg_prove), where the development password is checked.
select extensions.dblink_connect('quota_waiter',format('host=%s port=%s dbname=%I user=postgres password=postgres',inet_server_addr(),current_setting('port'),current_database()));
select extensions.dblink_connect('quota_third',format('host=%s port=%s dbname=%I user=postgres password=postgres',inet_server_addr(),current_setting('port'),current_database()));
select extensions.dblink_exec('quota_waiter','begin');
select extensions.dblink_exec('quota_third','begin');
select * from extensions.dblink('quota_waiter',$$select set_config('request.jwt.claims','{"sub":"a3500000-0000-4000-8000-000000000001","client_id":"fictional-parallel"}',true)$$) as x(claims text);
select * from extensions.dblink('quota_third',$$select set_config('request.jwt.claims','{"sub":"a3500000-0000-4000-8000-000000000001","client_id":"fictional-parallel"}',true)$$) as x(claims text);
select set_config('request.jwt.claims','{"sub":"a3500000-0000-4000-8000-000000000001","client_id":"fictional-parallel"}',true);
savepoint parallel_attempt;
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
