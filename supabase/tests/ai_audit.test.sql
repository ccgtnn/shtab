begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
-- Fictional owners and client IDs; every fixture and log is rolled back.
insert into auth.users(id,email) values
 ('a6000000-0000-4000-8000-000000000001','audit-owner-a@example.invalid'),
 ('a6000000-0000-4000-8000-000000000002','audit-owner-b@example.invalid');
insert into public.ai_connections(id,user_id,client_id,agent) values
 ('b6000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001','fictional-client','claude'),
 ('b6000000-0000-4000-8000-000000000002','a6000000-0000-4000-8000-000000000002','fictional-client','other');
insert into public.ai_audit(user_id,client_id,tool,status,duration_ms,created_at) values
 ('a6000000-0000-4000-8000-000000000001','fictional-client','get_day','ok',4,now()-interval '31 days'),
 ('a6000000-0000-4000-8000-000000000001','fictional-client','get_day','ok',5,now()-interval '30 days'),
 ('a6000000-0000-4000-8000-000000000001','fictional-other-client','get_day','ok',6,now()-interval '29 days'),
 ('a6000000-0000-4000-8000-000000000002','fictional-client','get_day','ok',7,now()-interval '31 days');
select columns_are('public','ai_audit',array['id','user_id','client_id','tool','status','duration_ms','created_at','request_id','response_bytes','quota_counted','reason'],'audit has exactly the metadata columns');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a6000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select throws_ok($$select public.ai_audit_log('get_day','ok',1)$$,'42501',null,'site cannot create audit records');
select is((select count(*) from public.ai_audit),3::bigint,'site reads only its own audit history');
select throws_ok($$insert into public.ai_audit(client_id,tool,status,duration_ms) values('fictional-client','get_day','ok',1)$$,'42501',null,'direct insert forbidden');
select throws_ok($$update public.ai_audit set duration_ms=0$$,'42501',null,'direct update forbidden');
select throws_ok($$delete from public.ai_audit$$,'42501',null,'direct delete forbidden');
select set_config('request.jwt.claims',jsonb_set('{"sub":"a6000000-0000-4000-8000-000000000001","role":"authenticated","client_id":"fictional-client"}'::jsonb,'{iat}',to_jsonb(floor(extract(epoch from now()))))::text,true);
select throws_ok($$select public.ai_audit_log('get_overview','ok',12)$$,'42501',null,'active AI cannot forge audit metadata');
select is((select count(*) from public.ai_audit),0::bigint,'AI cannot read audit');
select set_config('request.jwt.claims','{"sub":"a6000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select is((select count(*) from public.ai_audit),1::bigint,'site second owner sees only own log');
reset role;
select is((select count(*) from public.ai_audit),4::bigint,'denied audit calls leave all existing history intact');
select ok(not has_function_privilege('authenticated','public.ai_audit_log(text,text,integer)','execute'),'legacy audit is not authenticated-callable');
select ok(not has_function_privilege('anon','public.ai_audit_log(text,text,integer)','execute'),'anon cannot call audit RPC');
select ok(not has_function_privilege('service_role','public.ai_audit_log(text,text,integer)','execute'),'service role cannot call legacy audit');
select * from finish();
rollback;
