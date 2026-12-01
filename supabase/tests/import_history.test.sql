begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email) values
 ('11111111-aaaa-4aaa-8aaa-111111111111','history-a@example.invalid'),
 ('22222222-bbbb-4bbb-8bbb-222222222222','history-b@example.invalid');
insert into public.settings(user_id,timezone) values ('11111111-aaaa-4aaa-8aaa-111111111111','Asia/Yekaterinburg');
insert into public.trackers(id,user_id,name,kind,grp,impact,schedule_type,schedule_days,time_of_day,unit,starts_on,archived_at) values
 ('81000000-0000-4000-8000-000000000001','11111111-aaaa-4aaa-8aaa-111111111111','Привычка А','number','body',2,'weekly',array[1]::smallint[],'09:00','ед','2025-02-01',null),
 ('81000000-0000-4000-8000-000000000002','11111111-aaaa-4aaa-8aaa-111111111111','Таблетка А','check','pills',1,'daily',null,null,null,'2025-01-01',now()),
 ('81000000-0000-4000-8000-000000000003','22222222-bbbb-4bbb-8bbb-222222222222','Чужой трекер','number','other',1,'daily',null,null,null,'2025-01-01',null);
insert into public.tracker_entries(user_id,tracker_id,date,value_num) values
 ('22222222-bbbb-4bbb-8bbb-222222222222','81000000-0000-4000-8000-000000000003','2025-01-14',42);
create temporary table history_case(payload jsonb,result jsonb);
insert into history_case(payload) values ('{
 "source":"notion",
 "trackers":[
  {"key":"existing","name":"ПРИВЫЧКА А","grp":"other","kind":"check","impact":-2,"time_of_day":"21:00","unit":null},
  {"key":"new","name":"Таблетка А","grp":"pills","kind":"check","impact":1,"time_of_day":"08:00","unit":null}
 ],
 "days":[
  {"date":"2025-01-08","bed":"23:30","wake":"08:15","mood":6,"energy":4,"wellbeing":5,"efficiency":7,"note":"Запись А","entries":[{"tracker":"existing","value_num":12.5},{"tracker":"new","value_bool":true}]},
  {"date":"2025-01-07","bed":"00:30","wake":"07:00","mood":5,"entries":[{"tracker":"existing","value_num":11}]}
 ]
}');
grant select,update on history_case to authenticated;
select ok(not has_function_privilege('anon','public.import_history(jsonb)','EXECUTE'),'anon cannot import');
select ok(has_function_privilege('authenticated','public.import_history(jsonb)','EXECUTE'),'authenticated can import');
select ok((select prosecdef from pg_proc where oid='public.import_history(jsonb)'::regprocedure),'import is an owner-scoped security definer');
select ok((select proconfig @> array['search_path=""']::text[] from pg_proc where oid='public.import_history(jsonb)'::regprocedure),'import search_path is empty');
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-aaaa-4aaa-8aaa-111111111111',true);
select set_config('request.jwt.claims','{"sub":"11111111-aaaa-4aaa-8aaa-111111111111","role":"authenticated"}',true);
update pg_temp.history_case set result=public.import_history(payload);
select is((select result from pg_temp.history_case),'{"days_added":2,"days_updated":0,"sleep_added":2,"entries_added":3,"trackers_created":1,"skipped":0,"errors":[]}'::jsonb,'first import returns exact counters');
select is((select count(*) from public.trackers where lower(name)=lower('Привычка А')),1::bigint,'case-insensitive name match reuses an existing tracker');
select ok((select name='Привычка А' and kind='number' and grp='body' and impact=2 and schedule_type='weekly' and schedule_days=array[1]::smallint[] and time_of_day=time '09:00' and unit='ед' and source='site' from public.trackers where id='81000000-0000-4000-8000-000000000001'),'matching tracker retains every configured field');
select is((select starts_on from public.trackers where id='81000000-0000-4000-8000-000000000001'),'2025-01-07'::date,'matching tracker start moves to its earliest imported entry');
select is((select count(*) from public.trackers where name='Таблетка А' and archived_at is null),1::bigint,'archived tracker does not prevent creation of an active one');
select ok((select starts_on=date '2025-01-07' and schedule_type='daily' and time_of_day=time '08:00' from public.trackers where name='Таблетка А' and archived_at is null),'new tracker starts at the earliest import date even without an entry that day');
select is((select notes from public.days where date='2025-01-08'),'Запись А','diary note maps to days.notes');
select is((select external_id from public.days where date='2025-01-08'),'notion:2025-01-08','day external id is stable');
select is((select external_id from public.sleep where date='2025-01-08'),'notion:2025-01-08','sleep external id is stable');
select is((select bed_at from public.sleep where date='2025-01-08'),'2025-01-07 18:30Z'::timestamptz,'evening bedtime belongs to the previous date in settings timezone');
select is((select wake_at from public.sleep where date='2025-01-08'),'2025-01-08 03:15Z'::timestamptz,'wake time belongs to the selected morning');
select is((select bed_at from public.sleep where date='2025-01-07'),'2025-01-06 19:30Z'::timestamptz,'after-midnight bedtime belongs to the selected local date');
select is((select tz from public.sleep where date='2025-01-07'),'Asia/Yekaterinburg','sleep keeps recording timezone');
select is((select external_id from public.tracker_entries where date='2025-01-08' and tracker_id='81000000-0000-4000-8000-000000000001'),'notion:2025-01-08:81000000-0000-4000-8000-000000000001','entry external id uses canonical tracker id, not a file-local alias');
update pg_temp.history_case set payload=jsonb_set(jsonb_set(jsonb_set(payload,'{days,0,mood}','7'),'{days,0,wake}','"08:45"'),'{days,0,entries,0,value_num}','13');
update pg_temp.history_case set result=public.import_history(payload);
select is((select result from pg_temp.history_case),'{"days_added":0,"days_updated":2,"sleep_added":0,"entries_added":0,"trackers_created":0,"skipped":0,"errors":[]}'::jsonb,'repeat imports update managed rows without duplicate counters');
select is((select count(*) from public.days),2::bigint,'repeat import does not duplicate days');
select is((select count(*) from public.sleep),2::bigint,'repeat import does not duplicate sleep');
select is((select count(*) from public.tracker_entries),3::bigint,'repeat import does not duplicate entries');
select is((select mood from public.days where date='2025-01-08'),7::smallint,'repeat import updates its day');
select is((select wake_at from public.sleep where date='2025-01-08'),'2025-01-08 03:45Z'::timestamptz,'repeat import updates its sleep');
select is((select value_num from public.tracker_entries where date='2025-01-08' and tracker_id='81000000-0000-4000-8000-000000000001'),13::numeric,'repeat import updates its entry');
select ok((select bool_and(source='notion') from public.days),'rotating batch metadata keeps importer ownership on replay');
select lives_ok($$select public.today_write('2025-01-08','day','{"mood":2,"wellbeing_note":"Комментарий А"}',gen_random_uuid(),now())$$,'site can edit an imported day');
select lives_ok($$select public.today_write('2025-01-08','sleep','{"bed_minute":1380,"wake_minute":1920}',gen_random_uuid(),now())$$,'site can edit imported sleep');
select lives_ok($$select public.today_write('2025-01-08','entry',jsonb_build_object('tracker_id',(select id from public.trackers where name='Таблетка А' and archived_at is null),'value_bool',false),gen_random_uuid(),now())$$,'site can edit an imported entry');
select is((select source from public.days where date='2025-01-08'),'site','site edit takes precedence over future imports');
update pg_temp.history_case set result=public.import_history(payload);
select is((select (result->>'skipped')::int from pg_temp.history_case),3,'replay skips all three site-edited records');
select is((select mood from public.days where date='2025-01-08'),2::smallint,'site day edit survives replay');
select is((select wake_at from public.sleep where date='2025-01-08'),'2025-01-08 03:00Z'::timestamptz,'site sleep edit survives replay');
select is((select value_bool from public.tracker_entries where date='2025-01-08' and tracker_id=(select id from public.trackers where name='Таблетка А' and archived_at is null)),false,'site entry edit survives replay');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.days(date,mood) values ('2025-01-06',9);
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.sleep(date,bed_at,wake_at,tz) values ('2025-01-06','2025-01-05 18:00Z','2025-01-06 03:00Z','Asia/Yekaterinburg');
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_num) values ('81000000-0000-4000-8000-000000000001','2025-01-06',99);
set local role authenticated;
update pg_temp.history_case set result=public.import_history(jsonb_set(payload,'{days}','[{"date":"2025-01-06","mood":1,"bed":"00:00","wake":"07:00","entries":[{"tracker":"existing","value_num":1}]}]'));
select is((select (result->>'skipped')::int from pg_temp.history_case),3,'pre-existing site records also win independently');
select is((select mood from public.days where date='2025-01-06'),9::smallint,'pre-existing site day unchanged');
select is((select value_num from public.tracker_entries where date='2025-01-06' and tracker_id='81000000-0000-4000-8000-000000000001'),99::numeric,'pre-existing site entry unchanged');
update pg_temp.history_case set result=public.import_history(jsonb_set(payload,'{days}','[{"date":"2025-02-30","mood":3},{"date":"2025-01-09","mood":11},{"date":"2025-01-10","bed":"02:00","wake":"01:00","mood":4,"entries":[{"tracker":"existing","value_num":15}]}]'));
select is((select jsonb_array_length(result->'errors') from pg_temp.history_case),2,'invalid date and rating become row errors');
select is((select (result->>'days_added')::int from pg_temp.history_case),1,'valid rows import despite earlier errors');
select is((select (result->>'skipped')::int from pg_temp.history_case),1,'invalid sleep order is skipped without losing the day');
select is((select count(*) from public.sleep where date='2025-01-10'),0::bigint,'wake before bed is not stored');
update pg_temp.history_case set result=public.import_history(jsonb_set(payload,'{days}','[{"date":"2025-01-11","bed":"23:00","wake":"08:00","entries":[{"tracker":"existing","value_num":1000000000}]},{"date":"2025-01-12","mood":3}]'));
select is((select jsonb_array_length(result->'errors') from pg_temp.history_case),1,'database precision error is attached to its row');
select is((select (result->>'days_added')::int from pg_temp.history_case),1,'counters exclude every write rolled back with a bad row');
select is((select count(*) from public.days where date='2025-01-11'),0::bigint,'bad entry rolls back its day');
select is((select count(*) from public.sleep where date='2025-01-11'),0::bigint,'bad entry rolls back its sleep');
select ok(exists(select 1 from public.days where date='2025-01-12'),'following valid row still imports');
update pg_temp.history_case set result=public.import_history('{"source":"notion","trackers":[],"days":[{"date":"2025-01-13","entries":[{"tracker":"81000000-0000-4000-8000-000000000003","value_num":8}]}]}');
select is((select jsonb_array_length(result->'errors') from pg_temp.history_case),1,'foreign UUID cannot be used as an undeclared tracker reference');
select is((select count(*) from public.days where date='2025-01-13'),0::bigint,'unauthorized reference writes no partial day');
update pg_temp.history_case set result=public.import_history('{"source":"notion","trackers":[{"key":"foreign","id":"81000000-0000-4000-8000-000000000003","user_id":"22222222-bbbb-4bbb-8bbb-222222222222","name":"Чужой трекер","kind":"number","grp":"other","impact":1}],"days":[{"date":"2025-01-14","entries":[{"tracker":"foreign","value_num":8}]}]}');
select is((select (result->>'trackers_created')::int from pg_temp.history_case),1,'same-named foreign tracker is not reused');
select is((select count(*) from public.tracker_entries where date='2025-01-14' and tracker_id<>'81000000-0000-4000-8000-000000000003'),1::bigint,'spoofed id and user_id are ignored; entry links an owned tracker');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.days set deleted_at=now() where date='2025-01-12';
set local role authenticated;
update pg_temp.history_case set result=public.import_history('{"source":"notion","trackers":[],"days":[{"date":"2025-01-12","mood":7}]}');
select is((select (result->>'skipped')::int from pg_temp.history_case),1,'soft-deleted external id is skipped rather than resurrected');
select is((select count(*) from public.days where date='2025-01-12' and deleted_at is null),0::bigint,'soft delete survives replay');
update pg_temp.history_case set result=public.import_history(jsonb_set(payload,'{days}','[{"date":"2025-01-15","entries":[{"tracker":"existing","value_num":null,"note":"Отметка А"},{"tracker":"new","value_bool":null}]}]'));
select is((select jsonb_array_length(result->'errors') from pg_temp.history_case),0,'nullable values from the documented format are accepted');
select is((select (result->>'entries_added')::int from pg_temp.history_case),2,'nullable entries are imported, not silently discarded');
select is((select note from public.tracker_entries where tracker_id='81000000-0000-4000-8000-000000000001' and date='2025-01-15'),'Отметка А','note survives an empty numeric value');
select throws_ok($$select public.import_history('{"source":"other","trackers":[],"days":[]}')$$,'22023',null,'invalid envelope is rejected before writes');
select is(public.import_history('{"source":"notion","trackers":[],"days":[]}'),'{"days_added":0,"days_updated":0,"sleep_added":0,"entries_added":0,"trackers_created":0,"skipped":0,"errors":[]}'::jsonb,'empty import is a no-op');
reset role;
select is((select value_num from public.tracker_entries where user_id='22222222-bbbb-4bbb-8bbb-222222222222' and date='2025-01-14'),42::numeric,'foreign entry remains untouched');
select is((select count(*) from public.days where user_id='22222222-bbbb-4bbb-8bbb-222222222222'),0::bigint,'no foreign day is written');
select * from finish();
rollback;
