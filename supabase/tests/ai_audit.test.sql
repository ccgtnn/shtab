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
select throws_ok($$select public.ai_audit_log('get_day','ok',1)$$,'42501','AI token required','site cannot create audit records');
select is((select count(*) from public.ai_audit),3::bigint,'site reads only its own audit history');
select throws_ok($$insert into public.ai_audit(client_id,tool,status,duration_ms) values('fictional-client','get_day','ok',1)$$,'42501',null,'direct insert forbidden');
select throws_ok($$update public.ai_audit set duration_ms=0$$,'42501',null,'direct update forbidden');
select throws_ok($$delete from public.ai_audit$$,'42501',null,'direct delete forbidden');
select set_config('request.jwt.claims',jsonb_set('{"sub":"a6000000-0000-4000-8000-000000000001","role":"authenticated","client_id":"fictional-client"}'::jsonb,'{iat}',to_jsonb(floor(extract(epoch from now()))))::text,true);
select lives_ok($$select public.ai_audit_log('get_overview','ok',12)$$,'active AI logs metadata');
select set_config('test.audit_claims',current_setting('request.jwt.claims'),true);
select set_config('request.jwt.claims',(current_setting('request.jwt.claims')::jsonb - 'client_id')::text,true);
select is((select count(*) from public.ai_audit),3::bigint,'insert and retention happen together');
select set_config('request.jwt.claims',current_setting('test.audit_claims'),true);
select set_config('test.audit_claims',current_setting('request.jwt.claims'),true);
select set_config('request.jwt.claims',(current_setting('request.jwt.claims')::jsonb - 'client_id')::text,true);
select is((select count(*) from public.ai_audit where created_at<now()-interval '30 days'),0::bigint,'own records older than 30 days purged');
select set_config('request.jwt.claims',current_setting('test.audit_claims'),true);
select set_config('test.audit_claims',current_setting('request.jwt.claims'),true);
select set_config('request.jwt.claims',(current_setting('request.jwt.claims')::jsonb - 'client_id')::text,true);
select is((select count(*) from public.ai_audit where created_at=now()-interval '30 days'),1::bigint,'exact 30-day boundary retained');
select set_config('request.jwt.claims',current_setting('test.audit_claims'),true);
select set_config('test.audit_claims',current_setting('request.jwt.claims'),true);
select set_config('request.jwt.claims',(current_setting('request.jwt.claims')::jsonb - 'client_id')::text,true);
select ok(exists(select 1 from public.ai_audit where user_id=auth.uid() and client_id='fictional-client' and tool='get_overview' and status='ok' and duration_ms=12),'identity comes from signed claims');
select set_config('request.jwt.claims',current_setting('test.audit_claims'),true);
select lives_ok(format('select public.ai_audit_log(%L,%L,2)','get_day',s),'valid status: '||s)
from unnest(array['ok','denied','error','too_large','invalid']) s;
select throws_ok($$select public.ai_audit_log('Fictional private text','ok',1)$$,'22023','Invalid audit metadata','arbitrary data cannot be stored as a tool label');
select throws_ok($$select public.ai_audit_log('get_day','unknown',1)$$,'22023','Invalid audit metadata','status bounded');
select throws_ok($$select public.ai_audit_log('get_day','ok',-1)$$,'22023','Invalid audit metadata','duration nonnegative');
select throws_ok($$select public.ai_audit_log(null,'ok',1)$$,'22023','Invalid audit metadata','null metadata forbidden');
select set_config('request.jwt.claims',jsonb_set('{"sub":"a6000000-0000-4000-8000-000000000002","role":"authenticated","client_id":"fictional-client"}'::jsonb,'{iat}',to_jsonb(floor(extract(epoch from now()))))::text,true);
select set_config('test.audit_claims',current_setting('request.jwt.claims'),true);
select set_config('request.jwt.claims',(current_setting('request.jwt.claims')::jsonb - 'client_id')::text,true);
select is((select count(*) from public.ai_audit),1::bigint,'same client_id cannot read another owner logs');
select set_config('request.jwt.claims',current_setting('test.audit_claims'),true);
select set_config('test.audit_claims',current_setting('request.jwt.claims'),true);
select set_config('request.jwt.claims',(current_setting('request.jwt.claims')::jsonb - 'client_id')::text,true);
select is((select count(*) from public.ai_audit where created_at<now()-interval '30 days'),1::bigint,'other owner old rows survive cleanup');
select set_config('request.jwt.claims',current_setting('test.audit_claims'),true);
select lives_ok($$select public.ai_audit_log('get_sleep','ok',3)$$,'second owner logs independently');
select set_config('test.audit_claims',current_setting('request.jwt.claims'),true);
select set_config('request.jwt.claims',(current_setting('request.jwt.claims')::jsonb - 'client_id')::text,true);
select is((select count(*) from public.ai_audit),1::bigint,'second owner cleanup is scoped too');
select set_config('request.jwt.claims',current_setting('test.audit_claims'),true);
select set_config('request.jwt.claims','{"sub":"a6000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select public.ai_connection_revoke('b6000000-0000-4000-8000-000000000001');
select set_config('request.jwt.claims',jsonb_set('{"sub":"a6000000-0000-4000-8000-000000000001","role":"authenticated","client_id":"fictional-client"}'::jsonb,'{iat}',to_jsonb(floor(extract(epoch from now()))))::text,true);
select lives_ok($$select public.ai_audit_log('get_day','denied',1)$$,'revoked client log is a silent no-op');
select is((select count(*) from public.ai_audit),0::bigint,'restrictive policy hides revoked history');
select set_config('request.jwt.claims',jsonb_set('{"sub":"a6000000-0000-4000-8000-000000000001","role":"authenticated","client_id":"fictional-unregistered"}'::jsonb,'{iat}',to_jsonb(floor(extract(epoch from now()))))::text,true);
select lives_ok($$select public.ai_audit_log('get_day','error',1)$$,'unknown client silently ignored');
reset role;
select is((select count(*) from public.ai_audit where user_id='a6000000-0000-4000-8000-000000000001'),8::bigint,'revoked/unknown attempts did not insert anything');
select ok(not has_function_privilege('anon','public.ai_audit_log(text,text,integer)','execute'),'anon cannot call audit RPC');
select ok(not has_function_privilege('service_role','public.ai_audit_log(text,text,integer)','execute'),'audit RPC grants only authenticated');
select * from finish();
rollback;
