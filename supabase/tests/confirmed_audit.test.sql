begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email) values ('aa000000-0000-4000-8000-000000000001','confirmed-audit@example.invalid');
insert into public.settings(user_id,timezone) values ('aa000000-0000-4000-8000-000000000001','UTC');
insert into public.ai_connections(id,user_id,client_id,agent) values
 ('ac000000-0000-4000-8000-000000000001','aa000000-0000-4000-8000-000000000001','fictional-audit','claude'),
 ('ac000000-0000-4000-8000-000000000002','aa000000-0000-4000-8000-000000000001','fictional-second','other');
insert into public.operation_receipts(user_id,idempotency_key,request_hash) values ('aa000000-0000-4000-8000-000000000001',gen_random_uuid(),'fictional');
insert into public.trackers(id,user_id,name,kind,grp,unit,starts_on) values
 ('ab000000-0000-4000-8000-000000000001','aa000000-0000-4000-8000-000000000001','Number','number','body','кг','2024-01-01'),
 ('ab000000-0000-4000-8000-000000000002','aa000000-0000-4000-8000-000000000001','Check','check','other',null,'2024-01-01');
insert into public.tasks(id,user_id,title,list,date,sort_order) values
 ('ad000000-0000-4000-8000-000000000001','aa000000-0000-4000-8000-000000000001','Inbox fixture','inbox',null,8),
 ('ad000000-0000-4000-8000-000000000002','aa000000-0000-4000-8000-000000000001','Today fixture','today','2025-01-08',30);
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub','aa000000-0000-4000-8000-000000000001','role','authenticated','client_id','fictional-audit','iat',floor(extract(epoch from now())))::text,true);
select ok(public.ai_access_active(),'fresh token active');
select is((select count(*) from public.ai_connections),0::bigint,'AI cannot select registry');
select is((select count(*) from public.ai_audit),0::bigint,'AI cannot select audit');
select is((select count(*) from public.operation_receipts),0::bigint,'AI cannot select receipts');
select throws_ok($$select public.today_snapshot('2025-01-08')$$,'42501',null,'direct AI read requires audited RPC');
select throws_ok($$select public.overview_days('2025-01-01','2025-01-08')$$,'42501',null,'direct AI read requires audited RPC');
select throws_ok($$select public.overview_stats('2025-01-01','2025-01-08')$$,'42501',null,'direct AI read requires audited RPC');
select throws_ok($$select public.tracker_stats('2025-01-01','2025-01-08')$$,'42501',null,'direct AI read requires audited RPC');
select throws_ok($$select public.weight_overview('2024-01-01','2025-02-03')$$,'42501',null,'direct AI read requires audited RPC');
select throws_ok($$select public.weight_overview('2024-01-01','2025-02-04')$$,'42501','AI connection is not active','direct guard precedes range validation');
-- Repeated calls in one transaction must still stop at 65; client scopes independent.
select public.ai_audit_log('get_day','ok',1) from generate_series(1,70);
select is((select count(*) from public.ai_audit),0::bigint,'even active logger cannot read its records');
select set_config('request.jwt.claims',jsonb_build_object('sub','aa000000-0000-4000-8000-000000000001','role','authenticated','client_id','fictional-second','iat',floor(extract(epoch from now())))::text,true);
select lives_ok($$select public.ai_audit_log('get_sleep','ok',1)$$,'second client can log independently');
select set_config('request.jwt.claims','{"sub":"aa000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select is((select count(*) from public.ai_audit where client_id='fictional-audit'),65::bigint,'rolling minute hard cap is 65');
select is((select count(*) from public.ai_audit where client_id='fictional-second'),1::bigint,'cap scoped to client');
select is((select count(*) from public.ai_connections),2::bigint,'site still reads registry');
select is((select count(*) from public.operation_receipts),1::bigint,'site still reads receipts');
select throws_ok($$select public.ai_audit_log('get_day','ok',1)$$,'42501','AI token required','site cannot execute audit work');
select lives_ok($$select public.weight_overview('2024-01-01','2025-02-04')$$,'site weight range remains unrestricted');
select throws_ok($$select public.weight_overview('-infinity','2025-01-08')$$,'22023','Invalid weight range','nonfinite weight date rejected');
select throws_ok($$select public.today_write('2025-01-08','action','{"id":"ae000000-0000-4000-8000-000000000001","text":"Fictional","kind":"good"}',gen_random_uuid(),now())$$,'22023','Action time required','missing action time rejected');
select throws_ok($$select public.today_write('2025-01-08','action','{"id":"ae000000-0000-4000-8000-000000000001","text":"Fictional","kind":"good","time":null}',gen_random_uuid(),now())$$,'22023','Action time required','null action time rejected');
select lives_ok($$select public.today_write('2025-01-08','action','{"id":"ae000000-0000-4000-8000-000000000001","text":"Fictional","kind":"good","time":"12:00"}',gen_random_uuid(),now())$$,'action with time accepted');
select throws_ok(format('select public.today_write(%L,%L,%L,gen_random_uuid(),now())','2025-01-08','entry',jsonb_build_object('tracker_id','ab000000-0000-4000-8000-000000000001','value_num',v)::text),'22023','Numeric value must be finite','entry rejects '||v)
from unnest(array['NaN','Infinity','-Infinity']) v;
select lives_ok($$select public.today_write('2025-01-08','entry','{"tracker_id":"ab000000-0000-4000-8000-000000000002","value_bool":true,"value_num":"not-a-number"}',gen_random_uuid(),now())$$,'check never casts irrelevant value_num');
select is((select value_num from public.tracker_entries where tracker_id='ab000000-0000-4000-8000-000000000002'),null::numeric,'check stores only boolean');
select lives_ok($$select public.today_write('2025-01-08','task_inbox_create','{"id":"ad000000-0000-4000-8000-000000000003","title":"New inbox"}',gen_random_uuid(),now())$$,'create inbox task');
select is((select sort_order from public.tasks where id='ad000000-0000-4000-8000-000000000003'),9,'inbox order comes from inbox, not today');
select throws_ok($$select public.today_write('2025-01-08','task_start','{"id":"ad000000-0000-4000-8000-000000000003"}',gen_random_uuid(),now())$$,'22023','Timer requires a Today task','inbox timer rejected');
select lives_ok($$select public.today_write('2025-01-08','task_start','{"id":"ad000000-0000-4000-8000-000000000002"}',gen_random_uuid(),now())$$,'today timer accepted');
select is((public.import_history(jsonb_build_object('source','notion','trackers',jsonb_build_array(jsonb_build_object('key','n','name','Imported finite','kind','number','grp','other','impact',0)),'days',jsonb_build_array(jsonb_build_object('date','2025-01-09','entries',jsonb_build_array(jsonb_build_object('tracker','n','value_num',v))))))->'errors'->0->>'message'),'Numeric value must be finite','import rejects '||v)
from unnest(array['NaN','Infinity','-Infinity']) v;
select is((select count(*) from public.days where date='2025-01-09'),0::bigint,'invalid import leaves no partial day');
-- Expired audit rows do not consume this minute's quota; discarded calls create no rows.
reset role;
update public.ai_audit set created_at=now()-interval '61 seconds' where user_id='aa000000-0000-4000-8000-000000000001' and client_id='fictional-audit';
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub','aa000000-0000-4000-8000-000000000001','role','authenticated','client_id','fictional-audit','iat',floor(extract(epoch from now())))::text,true);
select lives_ok($$select public.ai_audit_log('get_day','ok',1)$$,'quota available after rolling minute');
select set_config('request.jwt.claims','{"sub":"aa000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select is((select count(*) from public.ai_audit where client_id='fictional-audit' and created_at>now()-interval '1 minute'),1::bigint,'expired rows excluded from cap');
-- New registry row simulates a later re-add without waiting or changing the clock.
select public.ai_connection_revoke('ac000000-0000-4000-8000-000000000001');
select public.ai_connection_create('fictional-audit','claude');
reset role;
update public.ai_connections set created_at=now()+interval '10 seconds' where client_id='fictional-audit' and revoked_at is null and user_id='aa000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub','aa000000-0000-4000-8000-000000000001','role','authenticated','client_id','fictional-audit','iat',floor(extract(epoch from now())))::text,true);
select ok(not public.ai_access_active(),'old unexpired token cannot revive after re-add');
select throws_ok($$select public.today_snapshot('2025-01-08')$$,'42501','AI connection is not active','old token rejected by read RPC');
select set_config('request.jwt.claims',(current_setting('request.jwt.claims')::jsonb-'iat')::text,true);
select ok(not public.ai_access_active(),'missing iat fails closed');
select set_config('request.jwt.claims',jsonb_set(current_setting('request.jwt.claims')::jsonb,'{iat}','"invalid"')::text,true);
select ok(not public.ai_access_active(),'malformed iat fails closed');
select set_config('request.jwt.claims',jsonb_set(current_setting('request.jwt.claims')::jsonb,'{iat}',to_jsonb(floor(extract(epoch from now()+interval '9 seconds'))))::text,true);
select ok(public.ai_access_active(),'one-second precision tolerance accepted');
select throws_ok($$select public.today_snapshot('2025-01-08')$$,'42501',null,'direct AI read requires audited RPC');
reset role;
insert into public.tracker_entries(user_id,tracker_id,date,value_num) values ('aa000000-0000-4000-8000-000000000001','ab000000-0000-4000-8000-000000000001','2025-01-08','NaN'::numeric)
on conflict(tracker_id,date) where deleted_at is null do update set value_num=excluded.value_num;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aa000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select throws_ok($$select public.weight_overview('2025-01-01','2025-01-08')$$,'22023','Numeric value must be finite','weight inputs reject NaN');
reset role;
select throws_ok($$insert into public.tracker_entries(user_id,tracker_id,date,value_num) values ('aa000000-0000-4000-8000-000000000001','ab000000-0000-4000-8000-000000000001','2025-01-10','Infinity'::numeric)$$,'22003',null,'weight input storage rejects Infinity');
select throws_ok($$insert into public.tracker_entries(user_id,tracker_id,date,value_num) values ('aa000000-0000-4000-8000-000000000001','ab000000-0000-4000-8000-000000000001','2025-01-10','-Infinity'::numeric)$$,'22003',null,'weight input storage rejects -Infinity');
select * from finish();
rollback;
