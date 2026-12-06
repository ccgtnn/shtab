begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email) values
 ('33333333-aaaa-4aaa-8aaa-333333333333','overview-a@example.invalid'),
 ('44444444-bbbb-4bbb-8bbb-444444444444','overview-b@example.invalid');
insert into public.settings(user_id,timezone) values
 ('33333333-aaaa-4aaa-8aaa-333333333333','UTC'),('44444444-bbbb-4bbb-8bbb-444444444444','UTC');
insert into public.trackers(id,user_id,name,kind,grp,unit,starts_on) values
 ('91000000-0000-4000-8000-000000000001','33333333-aaaa-4aaa-8aaa-333333333333','Вес А','number','body','кг','2024-01-01'),
 ('91000000-0000-4000-8000-000000000002','44444444-bbbb-4bbb-8bbb-444444444444','Вес Б','number','body','кг','2024-01-01');
insert into public.days(user_id,date,mood,energy,wellbeing,efficiency,notes,wellbeing_note,deleted_at) values
 ('33333333-aaaa-4aaa-8aaa-333333333333','2025-01-07',4,5,6,7,'Заметка А',null,null),
 ('33333333-aaaa-4aaa-8aaa-333333333333','2025-01-08',null,null,null,null,null,'Комментарий Б',null),
 ('33333333-aaaa-4aaa-8aaa-333333333333','2025-01-09',10,10,10,10,'Удалённая запись',null,now()),
 ('33333333-aaaa-4aaa-8aaa-333333333333','2025-01-10',null,null,null,null,'  ','',null),
 ('44444444-bbbb-4bbb-8bbb-444444444444','2025-01-07',10,10,10,10,'Чужая запись',null,null);
insert into public.sleep(user_id,date,bed_at,wake_at,tz,is_main,deleted_at) values
 ('33333333-aaaa-4aaa-8aaa-333333333333','2025-01-07','2025-01-06 23:15Z','2025-01-07 07:15Z','UTC',true,null),
 ('33333333-aaaa-4aaa-8aaa-333333333333','2025-01-07','2025-01-07 13:00Z','2025-01-07 14:00Z','UTC',false,null),
 ('33333333-aaaa-4aaa-8aaa-333333333333','2025-01-08','2025-01-07 23:15Z','2025-01-08 07:15Z','UTC',true,now()),
 ('44444444-bbbb-4bbb-8bbb-444444444444','2025-01-07','2025-01-07 02:00Z','2025-01-07 10:00Z','UTC',true,null);
insert into public.tasks(user_id,date,title,list,is_main,done_at) values
 ('33333333-aaaa-4aaa-8aaa-333333333333','2025-01-07','Главное дело А','today',true,now()),
 ('33333333-aaaa-4aaa-8aaa-333333333333','2025-01-07','Дело Б','today',false,null);
insert into public.actions(user_id,date,text,kind,deleted_at) values
 ('33333333-aaaa-4aaa-8aaa-333333333333','2025-01-07','Действие А','good',null),
 ('33333333-aaaa-4aaa-8aaa-333333333333','2025-01-07','Действие Б','good',null),
 ('33333333-aaaa-4aaa-8aaa-333333333333','2025-01-07','Действие В','bad',null),
 ('33333333-aaaa-4aaa-8aaa-333333333333','2025-01-07','Удалённое','good',now()),
 ('44444444-bbbb-4bbb-8bbb-444444444444','2025-01-07','Чужое','good',null);
insert into public.tracker_entries(user_id,tracker_id,date,value_num,deleted_at) values
 ('33333333-aaaa-4aaa-8aaa-333333333333','91000000-0000-4000-8000-000000000001','2024-11-25',200,null),
 ('33333333-aaaa-4aaa-8aaa-333333333333','91000000-0000-4000-8000-000000000001','2025-01-06',90,null),
 ('33333333-aaaa-4aaa-8aaa-333333333333','91000000-0000-4000-8000-000000000001','2025-01-13',89,null),
 ('33333333-aaaa-4aaa-8aaa-333333333333','91000000-0000-4000-8000-000000000001','2025-01-20',88,null),
 ('33333333-aaaa-4aaa-8aaa-333333333333','91000000-0000-4000-8000-000000000001','2025-01-19',1000,now()),
 ('33333333-aaaa-4aaa-8aaa-333333333333','91000000-0000-4000-8000-000000000001','2025-01-18',null,null),
 ('44444444-bbbb-4bbb-8bbb-444444444444','91000000-0000-4000-8000-000000000002','2025-01-20',999,null);
select ok(not has_function_privilege('anon','public.sleep_score(timestamptz,timestamptz,text)','EXECUTE'),'anon cannot score sleep');
select ok(not has_function_privilege('anon','public.overview_days(date,date)','EXECUTE'),'anon cannot read overview');
select ok(not has_function_privilege('anon','public.weight_overview(date,date)','EXECUTE'),'anon cannot read weight');
select ok(has_function_privilege('authenticated','public.overview_days(date,date)','EXECUTE'),'authenticated can read overview');
select is((select provolatile::text from pg_proc where oid='public.sleep_score(timestamptz,timestamptz,text)'::regprocedure),'s','sleep score is stable');
select ok((select bool_and(not prosecdef and proconfig @> array['search_path=""']::text[]) from pg_proc where oid in ('public.sleep_score(timestamptz,timestamptz,text)'::regprocedure,'public.overview_days(date,date)'::regprocedure,'public.weight_overview(date,date)'::regprocedure)),'new RPCs are invoker with empty search_path');
set local role authenticated;
select set_config('request.jwt.claim.sub','33333333-aaaa-4aaa-8aaa-333333333333',true);
select set_config('request.jwt.claims','{"sub":"33333333-aaaa-4aaa-8aaa-333333333333","role":"authenticated"}',true);
select is(jsonb_array_length(public.overview_sleep('2025-01-07','2025-01-08')),1,'batch includes only active main sleep of the owner');
select is(public.overview_sleep('2025-01-07','2025-01-08')#>>'{0,date}','2025-01-07','batch sleep date');
select is((public.overview_sleep('2025-01-07','2025-01-08')#>>'{0,sleep,duration_minutes}')::numeric,480::numeric,'batch retains duration');
select is((public.overview_sleep('2025-01-07','2025-01-08')#>>'{0,sleep,bed_minute}')::numeric,1395::numeric,'batch retains local bedtime');
select is(public.overview_sleep('2025-01-07','2025-01-08')#>'{0,sleep}',public.today_snapshot('2025-01-07')->'sleep','Today and batch share the same sleep shape and segments');
select is(public.overview_sleep('2025-01-08','2025-01-08'),'[]'::jsonb,'deleted sleep is absent');
select throws_ok($$select public.overview_sleep('2024-01-01','2025-03-01')$$,'22023','Sleep range must contain 1 to 400 dates','batch rejects unbounded range');
select ok(not has_function_privilege('anon','public.overview_sleep(date,date)','EXECUTE'),'anon cannot read sleep batch');
select ok(not has_function_privilege('service_role','public.overview_sleep(date,date)','EXECUTE'),'service role cannot directly read sleep batch');
select set_config('request.jwt.claims','{"sub":"33333333-aaaa-4aaa-8aaa-333333333333","role":"authenticated","client_id":"fictional-overview-client"}',true);
select throws_ok($$select public.overview_sleep('2025-01-07','2025-01-07')$$,'42501','AI connection is not active','OAuth cannot call sleep batch directly');
select set_config('request.jwt.claims','{"sub":"33333333-aaaa-4aaa-8aaa-333333333333","role":"authenticated"}',true);
select is(public.sleep_score('2025-01-06 23:15Z','2025-01-07 07:15Z','UTC'),10.0::numeric,'eight hours around 03:15 gives ten');
select is(public.sleep_score('2025-01-07 00:15Z','2025-01-07 06:15Z','UTC'),5.7::numeric,'six hours is reduced linearly');
select is(public.sleep_score('2025-01-07 02:00Z','2025-01-07 10:00Z','UTC'),6.0::numeric,'late midpoint receives capped shift penalty');
select is(public.sleep_score('2025-01-06 18:15Z','2025-01-07 02:15Z','Asia/Yekaterinburg'),10.0::numeric,'midnight and the explicit timezone are handled together');
select is(public.sleep_score('2025-01-07 01:45Z','2025-01-07 04:45Z','UTC'),0.0::numeric,'three hours gives zero');
select is(public.sleep_score('2025-01-06 23:30Z','2025-01-07 07:00Z','UTC'),10.0::numeric,'7.5 hours is inside ideal duration');
select is(public.sleep_score('2025-01-06 22:45Z','2025-01-07 07:45Z','UTC'),10.0::numeric,'9 hours is inside ideal duration');
select is(public.sleep_score('2025-01-07 01:15Z','2025-01-07 05:15Z','UTC'),0.0::numeric,'four-hour boundary gives zero');
select is(public.sleep_score('2025-01-06 21:15Z','2025-01-07 09:15Z','UTC'),0.0::numeric,'twelve-hour boundary gives zero');
select is(public.sleep_score('2025-01-06 22:00Z','2025-01-07 08:30Z','UTC'),5.0::numeric,'long duration falls linearly');
select is(public.sleep_score('2025-01-06 23:45Z','2025-01-07 07:45Z','UTC'),10.0::numeric,'thirty-minute midpoint tolerance is inclusive');
select is(public.sleep_score('2025-01-07 00:00Z','2025-01-07 08:00Z','UTC'),9.5::numeric,'penalty scales proportionally beyond the tolerance');
select is(public.sleep_score(null,'2025-01-07 08:00Z','UTC'),null::numeric,'missing sleep stays null');
select is(public.sleep_score('2025-01-07 08:00Z','2025-01-07 02:00Z','UTC'),0.0::numeric,'reversed interval does not produce a positive score');
select is((select count(*) from public.overview_days('2025-01-07','2025-01-09')),3::bigint,'inclusive date spine contains empty days');
select is((select mood from public.overview_days('2025-01-07','2025-01-07')),4::smallint,'overview contains only own ratings');
select ok((select has_notes from public.overview_days('2025-01-07','2025-01-07')),'general notes are flagged');
select ok((select has_notes from public.overview_days('2025-01-08','2025-01-08')),'wellbeing notes are flagged independently');
select ok(not (select has_notes from public.overview_days('2025-01-10','2025-01-10')),'empty or whitespace-only notes are not flagged');
select is((select mood from public.overview_days('2025-01-09','2025-01-09')),null::smallint,'deleted rating is an empty calendar row');
select is((select bed_local from public.overview_days('2025-01-07','2025-01-07')),time '23:15','bedtime is local time');
select is((select wake_local from public.overview_days('2025-01-07','2025-01-07')),time '07:15','wake time is local time');
select is((select sleep_minutes from public.overview_days('2025-01-07','2025-01-07')),480::numeric,'only active main sleep contributes minutes');
select is((select sleep_score from public.overview_days('2025-01-07','2025-01-07')),10.0::numeric,'overview exposes the new sleep metric');
select is((select sleep_score from public.overview_days('2025-01-08','2025-01-08')),null::numeric,'deleted sleep does not contribute');
select is((select ring_tasks from public.overview_days('2025-01-07','2025-01-07')),0.75::numeric,'overview uses the existing weighted task ring');
select is((select ring_sleep from public.overview_days('2025-01-07','2025-01-07')),(select sleep from public.today_rings('2025-01-07')),'sleep ring is unchanged and remains a separate metric');
select is((select actions_good from public.overview_days('2025-01-07','2025-01-07')),2::bigint,'good count ignores deleted and foreign actions');
select is((select actions_bad from public.overview_days('2025-01-07','2025-01-07')),1::bigint,'bad actions are counted separately');
select is((select actions_good from public.overview_days('2025-01-09','2025-01-09')),0::bigint,'empty past dates have zero actions');
select is((select count(*) from public.overview_days('2024-01-01','2025-02-03')),400::bigint,'400 dates including leap year are allowed');
select throws_ok($$select * from public.overview_days('2024-01-01','2025-02-04')$$,'22023',null,'401 dates are rejected');
select throws_ok($$select * from public.overview_days('2025-01-08','2025-01-07')$$,'22023',null,'reversed date range is rejected');
select throws_ok($$select * from public.overview_days(null,'2025-01-07')$$,'22023',null,'null date range is rejected');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.days(date,mood,notes) select c.today+1,9,'Будущая запись' from public.shtab_clock() c;
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.sleep(date,bed_at,wake_at,tz) select c.today+1,(c.today+time '23:15') at time zone 'UTC',(c.today+1+time '07:15') at time zone 'UTC','UTC' from public.shtab_clock() c;
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.actions(date,text,kind) select c.today+1,'Будущее действие','good' from public.shtab_clock() c;
set local role authenticated;
select ok((select o.mood is null and o.has_notes is null and o.bed_local is null and o.sleep_score is null and o.ring_tasks is null and o.ring_sleep is null and o.ring_pills is null and o.ring_trackers is null and o.actions_good is null and o.actions_bad is null from public.overview_days((select today+1 from public.shtab_clock()),(select today+1 from public.shtab_clock())) o),'future dates hide even already stored records and ring/count values');
select is((public.weight_overview('2025-01-06','2025-01-20')->>'target_weight')::numeric,80::numeric,'existing target_weight and its default are reused');
update public.settings set target_weight=85;
select is(public.weight_overview('2024-11-25','2025-01-20')->>'tracker_id','91000000-0000-4000-8000-000000000001','a unique owned active body/kg tracker is selected automatically');
select is(jsonb_array_length(public.weight_overview('2024-11-25','2025-01-20')->'points'),4,'points respect range, deletion, ownership and null values');
select is(public.weight_overview('2025-01-06','2025-01-20')->'points'->0,'{"date":"2025-01-06","value":90}'::jsonb,'weight points are chronological');
select is((public.weight_overview('2024-11-25','2025-01-20')->>'trend_kg_per_week')::numeric,-1::numeric,'regression is kg per week and excludes a point exactly 56 dates earlier');
select is(public.weight_overview('2024-11-25','2025-01-20')->>'forecast_date','2025-02-10','regression forecasts the goal date');
select is(jsonb_array_length(public.weight_overview('2025-01-20','2025-01-20')->'points'),1,'visible range can be shorter than the trend window');
select is((public.weight_overview('2025-01-20','2025-01-20')->>'trend_kg_per_week')::numeric,-1::numeric,'trend still uses the preceding eight weeks outside the visible beginning');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.tracker_entries set deleted_at=now() where tracker_id='91000000-0000-4000-8000-000000000001' and date='2024-11-25';
set local role authenticated;
select is(public.weight_overview('2025-01-06','2025-01-13')->>'forecast_date',null::text,'two trend points do not produce a forecast');
select is((public.weight_overview('2025-01-06','2025-01-13')->>'trend_kg_per_week')::numeric,-1::numeric,'two points can still produce a trend');
select is(public.weight_overview('2025-01-06','2025-01-06')->>'trend_kg_per_week',null::text,'one point has no regression slope');
select is(public.weight_overview('2025-01-06','2025-01-06')->>'forecast_date',null::text,'one point has no forecast');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.trackers(id,name,kind,grp,unit,starts_on) values ('91000000-0000-4000-8000-000000000003','Вес В','number','body','кг','2024-01-01');
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_num) values
 ('91000000-0000-4000-8000-000000000003','2025-01-06',90),('91000000-0000-4000-8000-000000000003','2025-01-13',90),('91000000-0000-4000-8000-000000000003','2025-01-20',90);
set local role authenticated;
select is(public.weight_overview('2025-01-06','2025-01-20')->'points','[]'::jsonb,'ambiguous automatic selection is empty');
select is(public.weight_overview('2025-01-06','2025-01-20')->>'tracker_id',null::text,'ambiguous automatic selection has no tracker id');
update public.settings set weight_tracker_id='91000000-0000-4000-8000-000000000001';
select is(jsonb_array_length(public.weight_overview('2025-01-06','2025-01-20')->'points'),3,'explicit selection overrides ambiguity');
select throws_ok($$update public.settings set weight_tracker_id='91000000-0000-4000-8000-000000000002'$$,'23503',null,'composite FK rejects another user tracker');
update public.settings set weight_tracker_id='91000000-0000-4000-8000-000000000003';
select is((public.weight_overview('2025-01-06','2025-01-20')->>'trend_kg_per_week')::numeric,0::numeric,'flat measurements produce a zero trend');
select is(public.weight_overview('2025-01-06','2025-01-20')->>'forecast_date',null::text,'flat trend has no goal forecast');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.tracker_entries set value_num=90+(date-date '2025-01-06')/7 where tracker_id='91000000-0000-4000-8000-000000000003';
set local role authenticated;
select is(public.weight_overview('2025-01-06','2025-01-20')->>'forecast_date',null::text,'trend away from target has no forecast');
update public.settings set target_weight=95;
select is(public.weight_overview('2025-01-06','2025-01-20')->>'forecast_date','2025-02-10','upward trend can forecast a higher goal');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.trackers set archived_at=now() where id='91000000-0000-4000-8000-000000000003';
set local role authenticated;
select is(jsonb_array_length(public.weight_overview('2025-01-06','2025-01-20')->'points'),3,'explicitly selected archived tracker retains its history');
update public.settings set weight_tracker_id=null;
select is(public.weight_overview('2025-01-06','2025-01-20')->>'tracker_id','91000000-0000-4000-8000-000000000001','archived trackers are ignored for automatic selection');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_num) select '91000000-0000-4000-8000-000000000001',c.today+1,777 from public.shtab_clock() c;
set local role authenticated;
select is(jsonb_array_length(public.weight_overview('2025-01-06',(select today+1 from public.shtab_clock()))->'points'),3,'future weight points are not exposed');
select is(public.weight_overview((select today+1 from public.shtab_clock()),(select today+2 from public.shtab_clock()))->'points','[]'::jsonb,'wholly future ranges are empty');
select throws_ok($$select public.weight_overview('2025-01-20','2025-01-06')$$,'22023',null,'invalid weight range is rejected');
select set_config('request.jwt.claim.sub','44444444-bbbb-4bbb-8bbb-444444444444',true);
select set_config('request.jwt.claims','{"sub":"44444444-bbbb-4bbb-8bbb-444444444444","role":"authenticated"}',true);
select is((select mood from public.overview_days('2025-01-07','2025-01-07')),10::smallint,'another user sees their own day');
select ok(not (select has_notes from public.overview_days('2025-01-08','2025-01-08')),'another user cannot see note presence');
select is(jsonb_array_length(public.weight_overview('2025-01-06','2025-01-20')->'points'),1,'another user sees only their weight points');
select is((public.weight_overview('2025-01-06','2025-01-20')->'points'->0->>'value')::numeric,999::numeric,'another user weight comes from the owned tracker');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.trackers set archived_at=now() where user_id=auth.uid();
set local role authenticated;
select is(public.weight_overview('2025-01-06','2025-01-20')->'points','[]'::jsonb,'missing configured tracker and no active candidate returns empty points');
select * from finish();
rollback;
