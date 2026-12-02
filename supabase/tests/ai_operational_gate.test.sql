begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select no_plan();
insert into auth.users(id,email) values
 ('a3550000-0000-4000-8000-000000000001','gate-a@example.invalid'),
 ('a3550000-0000-4000-8000-000000000002','gate-b@example.invalid');
insert into public.settings(user_id,timezone) values ('a3550000-0000-4000-8000-000000000001','UTC');
insert into public.days(user_id,date,mood) values ('a3550000-0000-4000-8000-000000000001','2025-01-08',7);
insert into public.ai_connections(user_id,client_id,agent) values
 ('a3550000-0000-4000-8000-000000000001','fictional-gate','other');
select set_config('request.jwt.claims',jsonb_build_object('sub','a3550000-0000-4000-8000-000000000001',
 'client_id','fictional-gate','role','authenticated','iat',extract(epoch from now())::bigint)::text,true);
-- Revoked JWT: five real wrappers, one shared refusal budget.
update public.ai_connections set revoked_at=now() where client_id='fictional-gate';
set local role authenticated;
create temp table refused(payload jsonb);
insert into refused select case n%5
 when 0 then public.ai_get_day('2025-01-08')
 when 1 then public.ai_get_overview('2025-01-01','2025-01-08')
 when 2 then public.ai_get_sleep('2025-01-01','2025-01-08')
 when 3 then public.ai_get_trackers('2025-01-01','2025-01-08')
 else public.ai_get_weight('2025-01-01','2025-01-08') end from generate_series(1,100) n;
select is((select count(*) from refused where payload#>>'{error,code}'='denied' and not payload ? 'data'),100::bigint,
 'all five wrappers keep denied/no-data after suppression');
reset role;
select is((select count(*) from public.ai_audit where client_id='fictional-gate'),65::bigint,'revoked JWT capped at 65 refusal rows');
select is((select count(*) from private.ai_quota_overflow),0::bigint,'denied never creates quota overflow');
-- All three statuses share the same ceiling; a counted invalid cannot lose quota.
update public.ai_connections set revoked_at=null where client_id='fictional-gate';
set local role authenticated;
select is(public.ai_get_day(null)#>>'{error,code}','invalid','suppressed invalid wrapper keeps its response');
reset role;
select private.ai_audit_finish(gen_random_uuid(),'get_day','rate_limited',1,100,false,'minute');
select is((select count(*) from public.ai_audit where client_id='fictional-gate'),65::bigint,'invalid and rate_limited share ceiling');
select is((select count(*) from private.ai_quota_overflow),1::bigint,'suppressed admitted invalid retains its quota charge');
insert into private.ai_quota_overflow(request_id,user_id,client_id,created_at)
 select gen_random_uuid(),auth.uid(),public.request_client_id(),clock_timestamp() from generate_series(1,59);
select is(private.ai_quota_admit()->>'reason','minute','60 suppressed invalid charges block admission');
-- Quota rows expire after 60 seconds, independently of the refusal audit window.
update private.ai_quota_overflow set created_at=clock_timestamp()-interval '61 seconds';
select ok((private.ai_quota_admit()->>'allowed')::boolean,'expired overflow does not consume quota');
-- Success must always audit even when the refusal ceiling is full.
select private.ai_audit_finish(gen_random_uuid(),'get_day','ok',1,100,true);
select is((select count(*) from public.ai_audit where client_id='fictional-gate' and status='ok'),1::bigint,'successful data audit never suppressed');
select is((private.ai_quota_admit()->>'allowed')::boolean,true,'normal counted audit still used');
-- Expire refusal rows without sleeping: new refusal becomes visible.
update public.ai_audit set created_at=clock_timestamp()-interval '61 seconds' where status='denied';
select private.ai_audit_finish(gen_random_uuid(),'get_day','denied',1,100,false,'inactive');
select is((select count(*) from public.ai_audit where client_id='fictional-gate' and status='denied'),66::bigint,'rolling window reopens after expiry');
select set_config('request.jwt.claims','{"sub":"a3550000-0000-4000-8000-000000000001","client_id":"fictional-other"}',true);
select private.ai_audit_finish(gen_random_uuid(),'get_day','denied',1,100,false,'inactive');
select is((select count(*) from public.ai_audit where client_id='fictional-other'),1::bigint,'other client independent');
select set_config('request.jwt.claims','{"sub":"a3550000-0000-4000-8000-000000000002","client_id":"fictional-gate"}',true);
select private.ai_audit_finish(gen_random_uuid(),'get_day','denied',1,100,false,'inactive');
select is((select count(*) from public.ai_audit where user_id=auth.uid()),1::bigint,'other user independent');
-- A real second backend owns the refusal lock: no blocking and no lost quota.
select extensions.dblink_connect('refusal_holder',format('host=%s port=%s dbname=%I user=postgres password=postgres',inet_server_addr(),current_setting('port'),current_database()));
select extensions.dblink_exec('refusal_holder','begin');
select * from extensions.dblink('refusal_holder',format('select pg_advisory_xact_lock(%s)::text',
 hashtextextended('shtab-ai-ro-refusal:'||auth.uid()::text||':fictional-busy',0))) as x(result text);
select set_config('request.jwt.claims','{"sub":"a3550000-0000-4000-8000-000000000002","client_id":"fictional-busy"}',true);
savepoint suppressed_attempt;
select private.ai_audit_finish(gen_random_uuid(),'get_day','invalid',1,100,true,'range');
select is((select count(*) from public.ai_audit where client_id='fictional-busy'),0::bigint,'busy refusal lock suppresses audit without waiting');
select is((select count(*) from private.ai_quota_overflow where client_id='fictional-busy'),1::bigint,'busy lock preserves admitted invalid quota');
rollback to suppressed_attempt;
select is((select count(*) from private.ai_quota_overflow where client_id='fictional-busy'),0::bigint,'rollback removes suppressed quota charge');
select extensions.dblink_exec('refusal_holder','rollback');
select extensions.dblink_disconnect('refusal_holder');
-- Only the scheduler can call retention; no API role can acquire its identity.
select ok(not has_function_privilege(r,'private.ai_cleanup()','execute')
 and not pg_has_role(r,'shtab_ai_maintenance','set'),r||' cannot run maintenance')
 from unnest(array['anon','authenticated','service_role','authenticator']) r;
select ok(not has_table_privilege('shtab_ai_maintenance','public.days','delete')
 and not has_table_privilege('shtab_ai_maintenance','public.ai_audit','delete'),'scheduler has no direct deletes');
select ok(not has_table_privilege(r,'private.ai_quota_overflow','select'),r||' cannot read overflow')
 from unnest(array['anon','authenticated','service_role','shtab_ai_maintenance']) r;
select ok(exists(select 1 from pg_indexes where schemaname='public' and indexname='ai_audit_retention'), 'audit retention index');
select ok(exists(select 1 from pg_indexes where schemaname='private' and indexname='ai_quota_overflow_retention'), 'quota retention index');
-- >1000 rows verifies batch looping; preserve recent rows, active quota and business state.
insert into public.ai_audit(user_id,client_id,tool,status,duration_ms,created_at)
 select auth.uid(),'fictional-old','get_day','denied',1,clock_timestamp()-interval '31 days' from generate_series(1,1001);
insert into private.ai_quota_overflow(request_id,user_id,client_id,created_at)
 select gen_random_uuid(),auth.uid(),'fictional-old',clock_timestamp()-interval '31 days' from generate_series(1,1001);
create temp table before_cleanup as select
 (select count(*) from public.ai_audit where created_at>=clock_timestamp()-interval '30 days') audit_rows,
 (select count(*) from private.ai_quota_overflow where created_at>=clock_timestamp()-interval '30 days') quota_rows,
 (select jsonb_agg(to_jsonb(d)) from public.days d) business,
 (select jsonb_agg(to_jsonb(c)) from public.ai_connections c) registry;
create temp table cleanup_results(attempt integer,n bigint);
grant insert on cleanup_results to shtab_ai_maintenance;
set local role shtab_ai_maintenance;
insert into cleanup_results values (1,private.ai_cleanup());
insert into cleanup_results values (2,private.ai_cleanup());
reset role;
select is((select n from cleanup_results where attempt=1),2002::bigint,'cleanup deletes exactly expired service rows across batches');
select is((select n from cleanup_results where attempt=2),0::bigint,'cleanup repeat is harmless');
select is((select count(*) from public.ai_audit),(select audit_rows from before_cleanup),'recent audit remains');
select is((select count(*) from private.ai_quota_overflow),(select quota_rows from before_cleanup),'recent quota remains');
select is((select jsonb_agg(to_jsonb(d)) from public.days d),(select business from before_cleanup),'business data untouched');
select is((select jsonb_agg(to_jsonb(c)) from public.ai_connections c),(select registry from before_cleanup),'registry untouched');
select ok(not exists(select 1 from pg_proc where oid='private.ai_cleanup()'::regprocedure and prosrc like '%public.days%'), 'cleanup has no business SQL');
select * from finish();
rollback;
