begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
-- Fictional fixtures only; all writes roll back.
insert into auth.users(id,email) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','audit-a@example.invalid'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','audit-b@example.invalid');
insert into public.settings(user_id,timezone) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','UTC'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','UTC');
insert into public.trackers(id,user_id,name,kind,grp,starts_on,time_of_day) values
 ('c0000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Число А','number','other','2025-01-01',null),
 ('c0000000-0000-4000-8000-000000000002','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Число Б','number','other','2025-01-01',null),
 ('c0000000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Таблетка В','check','pills','2025-01-01','00:30'),
 ('c0000000-0000-4000-8000-000000000004','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Таблетка Г','check','pills','2025-01-01','08:00');
insert into public.tracker_entries(id,user_id,tracker_id,date,value_num) values
 ('d0000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','c0000000-0000-4000-8000-000000000001','2025-01-08',3),
 ('d0000000-0000-4000-8000-000000000002','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','c0000000-0000-4000-8000-000000000002','2025-01-08',4);
insert into public.tasks(id,user_id,title,list,date) values
 ('e0000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Дело А','today','2025-01-08'),
 ('e0000000-0000-4000-8000-000000000002','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Дело Б','today','2025-01-08'),
 ('e0000000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Дело В','today','2025-01-07'),
 ('e0000000-0000-4000-8000-000000000004','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Дело Г','today','2025-01-08');
set local role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',true);
select throws_ok(format('insert into public.%I default values',t),'42501',null,format('direct insert to %s forbidden',t))
from unnest(array['days','sleep','trackers','tracker_entries','actions','tasks']) t;
select throws_ok(format('update public.%I set source=%L',t,'site'),'42501',null,format('direct update to %s forbidden',t))
from unnest(array['days','sleep','trackers','tracker_entries','actions','tasks']) t;
select throws_ok($$insert into public.operation_receipts(idempotency_key,request_hash) values(gen_random_uuid(),'spoof')$$,'42501',null,'receipts cannot be forged outside the RPC');
select lives_ok($$update public.settings set timezone='Asia/Yekaterinburg'$$,'valid settings remain directly writable');
select throws_ok($$update public.settings set timezone='Invalid/Zone'$$,'22023','Invalid timezone','invalid timezone update rejected');
select throws_ok($$select public.today_write('2025-01-08','sleep','{"bed_minute":null,"wake_minute":1800}',gen_random_uuid(),now())$$,'22023','Invalid sleep time','null bedtime rejected explicitly');
select throws_ok($$select public.today_write('2025-01-08','sleep','{"bed_minute":1380,"wake_minute":null}',gen_random_uuid(),now())$$,'22023','Invalid sleep time','null wake rejected explicitly');
select throws_ok($$select public.today_write('2025-01-08','sleep','{}',gen_random_uuid(),now())$$,'22023','Invalid sleep time','missing sleep times rejected');
select throws_ok($$select public.today_write('2025-01-08','entry','{"tracker_id":"c0000000-0000-4000-8000-000000000001","value_num":"NaN"}',gen_random_uuid(),now())$$,'22023','Numeric value must be finite','NaN entry rejected');
select is((select value_num from public.tracker_entries where id='d0000000-0000-4000-8000-000000000001'),3::numeric,'invalid entry preserves saved number');
select lives_ok($$select public.today_write('2025-01-08','entry_clear','{"id":"d0000000-0000-4000-8000-000000000001","tracker_id":"c0000000-0000-4000-8000-000000000001"}','f0000000-0000-4000-8000-000000000001',now()+interval '1 day')$$,'entry_clear RPC succeeds');
select is((select deleted_at from public.tracker_entries where id='d0000000-0000-4000-8000-000000000001'),now(),'entry_clear clamps future event timestamp');
select lives_ok($$select public.today_write('2025-01-08','entry_clear','{"id":"d0000000-0000-4000-8000-000000000001","tracker_id":"c0000000-0000-4000-8000-000000000001"}','f0000000-0000-4000-8000-000000000001',now()+interval '1 day')$$,'entry_clear replay is idempotent');
select throws_ok($$select public.today_write('2025-01-08','entry_clear','{}','f0000000-0000-4000-8000-000000000001',now())$$,'22023','Idempotency key reused for another operation','clear receipt checks full request');
select lives_ok($$select public.today_write('2025-01-08','entry_clear','{"id":"d0000000-0000-4000-8000-000000000002","tracker_id":"c0000000-0000-4000-8000-000000000002"}',gen_random_uuid(),now())$$,'foreign clear affects no rows');
select lives_ok($$select public.today_write('2025-01-08','task_inbox_create','{"id":"e0000000-0000-4000-8000-000000000005","title":"Куча Д","plan_min":25}','f0000000-0000-4000-8000-000000000002',now())$$,'inbox create succeeds through RPC');
select lives_ok($$select public.today_write('2025-01-08','task_inbox_create','{"id":"e0000000-0000-4000-8000-000000000005","title":"Куча Д","plan_min":25}','f0000000-0000-4000-8000-000000000002',now())$$,'inbox create replay is idempotent');
select ok((select list='inbox' and date is null and plan_min=25 from public.tasks where id='e0000000-0000-4000-8000-000000000005'),'inbox record keeps null date and plan');
select throws_ok($$select public.today_write('2025-01-08','task_inbox_create','{"id":"e0000000-0000-4000-8000-000000000006","title":" "}',gen_random_uuid(),now())$$,'22023','Task title required','inbox title required');
select throws_ok(format('select public.today_write(%L,%L,%L,gen_random_uuid(),now())',(select today+1 from public.shtab_clock()),k,'{}'),'22023','Future dates are not writable',format('%s rejects future date',k))
from unnest(array['entry_clear','task_inbox_create']) k;
select lives_ok($$select public.today_write('2025-01-08','task_start','{"id":"e0000000-0000-4000-8000-000000000001"}',gen_random_uuid(),now()-interval '17 minutes')$$,'first timer starts');
select throws_ok($$select public.today_write('2025-01-08','task_start','{"id":"e0000000-0000-4000-8000-000000000002"}',gen_random_uuid(),now())$$,'22023','уже идёт таймер другого дела','second timer on same date rejected');
select throws_ok($$select public.today_write('2025-01-07','task_start','{"id":"e0000000-0000-4000-8000-000000000003"}',gen_random_uuid(),now())$$,'22023','уже идёт таймер другого дела','second timer on another date rejected');
select lives_ok($$select public.today_write('2025-01-08','task_inbox','{"id":"e0000000-0000-4000-8000-000000000001"}','f0000000-0000-4000-8000-000000000003',now()-interval '2 minutes')$$,'moving running task to inbox succeeds');
select ok((select list='inbox' and date is null and timer_started_at is null and fact_min=15 from public.tasks where id='e0000000-0000-4000-8000-000000000001'),'inbox move stops timer and adds SQL minutes');
select lives_ok($$select public.today_write('2025-01-08','task_inbox','{"id":"e0000000-0000-4000-8000-000000000001"}','f0000000-0000-4000-8000-000000000003',now()-interval '2 minutes')$$,'moving to inbox can retry');
select is((select fact_min from public.tasks where id='e0000000-0000-4000-8000-000000000001'),15,'inbox retry does not double count');
select lives_ok($$select public.today_write('2025-01-07','task_start','{"id":"e0000000-0000-4000-8000-000000000003"}',gen_random_uuid(),now())$$,'timer slot released after inbox move');
select throws_ok($$select public.today_write('2025-01-08','task_start','{"id":"e0000000-0000-4000-8000-000000000004"}',gen_random_uuid(),now())$$,'22023','Task not found','definer cannot start foreign task');
select is((select unlock_at from public.trackers_due('2025-01-08') where id='c0000000-0000-4000-8000-000000000003'),time '23:30','unlock wraps midnight');
select is((select unlock_at from public.trackers_due('2025-01-08') where id='c0000000-0000-4000-8000-000000000004'),time '07:00','pill opens one hour before schedule');
select is((select unlock_at from public.trackers_due('2025-01-08') where id='c0000000-0000-4000-8000-000000000001'),time '03:00','untimed tracker uses boundary window');
select ok(exists(select 1 from jsonb_array_elements(public.today_snapshot('2025-01-08')->'trackers') t where t->>'unlock_at'='23:30:00'),'snapshot includes SQL unlock_at');
create temporary table audit_import(result jsonb);
insert into audit_import select public.import_history(jsonb_build_object('source','notion','trackers','[]'::jsonb,'days',jsonb_build_array(jsonb_build_object('date',(select today+1 from public.shtab_clock()),'mood',3),jsonb_build_object('date','2025-01-09','mood',4))));
select is((select jsonb_array_length(result->'errors') from audit_import),1,'future import date becomes row error');
select is((select (result->>'days_added')::int from audit_import),1,'valid import row still saved');
select ok(not exists(select 1 from public.days where date>(select today from public.shtab_clock())),'future day never written');
insert into audit_import select public.import_history('{"source":"notion","trackers":[{"key":"n","name":"Число Н","kind":"number","grp":"other","impact":0}],"days":[{"date":"2025-01-10","entries":[{"tracker":"n","value_num":"NaN"}]}]}');
select ok(exists(select 1 from audit_import where result->'errors'->0->>'message'='Numeric value must be finite'),'NaN import is a row error');
select ok(not exists(select 1 from public.days where date='2025-01-10'),'NaN import writes no partial day');
reset role;
select is((select deleted_at from public.tracker_entries where id='d0000000-0000-4000-8000-000000000002'),null::timestamptz,'foreign entry survives definer clear');
select throws_ok($$insert into public.settings(user_id,timezone) values(gen_random_uuid(),'Invalid/Zone')$$,'22023','Invalid timezone','invalid timezone insert rejected before FK');
select throws_ok($$update public.tasks set timer_started_at=now() where id='e0000000-0000-4000-8000-000000000002'$$,'23505',null,'partial index blocks privileged second timer too');
select lives_ok($$update public.tasks set timer_started_at=now() where id='e0000000-0000-4000-8000-000000000004'$$,'different users have independent timer slots');
select lives_ok($$insert into public.tasks(user_id,title,timer_started_at,deleted_at) values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Удалённое',now(),now())$$,'soft-deleted timers do not occupy slot');
select * from finish();
rollback;
