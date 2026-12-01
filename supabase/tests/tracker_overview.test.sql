begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users(id,email) values
 ('55555555-aaaa-4aaa-8aaa-555555555555','tracker-stats-a@example.invalid'),
 ('66666666-bbbb-4bbb-8bbb-666666666666','tracker-stats-b@example.invalid');
insert into public.settings(user_id,timezone) values
 ('55555555-aaaa-4aaa-8aaa-555555555555','UTC'),('66666666-bbbb-4bbb-8bbb-666666666666','UTC');
insert into public.days(user_id,date,mood,energy,wellbeing,efficiency,deleted_at) values
 ('55555555-aaaa-4aaa-8aaa-555555555555','2025-01-06',4,6,null,8,null),
 ('55555555-aaaa-4aaa-8aaa-555555555555','2025-01-07',8,null,10,4,null),
 ('55555555-aaaa-4aaa-8aaa-555555555555','2025-01-08',10,10,10,10,now()),
 ('66666666-bbbb-4bbb-8bbb-666666666666','2025-01-06',1,1,1,1,null);
insert into public.sleep(user_id,date,bed_at,wake_at,tz,is_main,deleted_at) values
 ('55555555-aaaa-4aaa-8aaa-555555555555','2025-01-06','2025-01-05 23:30Z','2025-01-06 07:30Z','UTC',true,null),
 ('55555555-aaaa-4aaa-8aaa-555555555555','2025-01-07','2025-01-07 00:30Z','2025-01-07 06:30Z','UTC',true,null),
 ('55555555-aaaa-4aaa-8aaa-555555555555','2025-01-07','2025-01-07 13:00Z','2025-01-07 14:00Z','UTC',false,null),
 ('55555555-aaaa-4aaa-8aaa-555555555555','2025-01-08','2025-01-07 23:00Z','2025-01-08 08:00Z','UTC',true,now()),
 ('66666666-bbbb-4bbb-8bbb-666666666666','2025-01-06','2025-01-06 02:00Z','2025-01-06 10:00Z','UTC',true,null);
insert into public.trackers(id,user_id,name,kind,grp,impact,schedule_type,schedule_days,starts_on,archived_at,unit) values
 ('a2000000-0000-4000-8000-000000000001','55555555-aaaa-4aaa-8aaa-555555555555','Привычка А','check','habits',3,'daily',null,'2024-01-01',null,null),
 ('a2000000-0000-4000-8000-000000000002','55555555-aaaa-4aaa-8aaa-555555555555','Привычка Б','check','other',-2,'daily',null,'2024-01-01',null,null),
 ('a2000000-0000-4000-8000-000000000003','55555555-aaaa-4aaa-8aaa-555555555555','Привычка В','check','other',0,'daily',null,'2024-01-01',null,null),
 ('a2000000-0000-4000-8000-000000000004','55555555-aaaa-4aaa-8aaa-555555555555','Показатель Г','number','body',1,'daily',null,'2024-01-01',null,null),
 ('a2000000-0000-4000-8000-000000000005','55555555-aaaa-4aaa-8aaa-555555555555','Привычка Д','check','habits',2,'weekdays',array[1,3,5]::smallint[],'2025-01-01',null,null),
 ('a2000000-0000-4000-8000-000000000006','55555555-aaaa-4aaa-8aaa-555555555555','Привычка Е','check','other',1,'daily',null,'2025-01-05',null,null),
 ('a2000000-0000-4000-8000-000000000007','55555555-aaaa-4aaa-8aaa-555555555555','Архивная Ж','check','other',1,'daily',null,'2024-01-01',now(),null),
 ('a2000000-0000-4000-8000-000000000008','55555555-aaaa-4aaa-8aaa-555555555555','Вес З','number','body',0,'daily',null,'2024-01-01',null,'кг'),
 ('a2000000-0000-4000-8000-000000000101','66666666-bbbb-4bbb-8bbb-666666666666','Чужая И','check','other',3,'daily',null,'2024-01-01',null,null);
insert into public.tracker_entries(user_id,tracker_id,date,value_bool,value_num,note,deleted_at) values
 ('55555555-aaaa-4aaa-8aaa-555555555555','a2000000-0000-4000-8000-000000000001','2025-01-01',true,null,'Заметка А',null),
 ('55555555-aaaa-4aaa-8aaa-555555555555','a2000000-0000-4000-8000-000000000001','2025-01-02',false,null,null,null),
 ('55555555-aaaa-4aaa-8aaa-555555555555','a2000000-0000-4000-8000-000000000001','2025-01-04',true,null,null,now()),
 ('55555555-aaaa-4aaa-8aaa-555555555555','a2000000-0000-4000-8000-000000000001','2025-01-05',true,null,null,null),
 ('55555555-aaaa-4aaa-8aaa-555555555555','a2000000-0000-4000-8000-000000000004','2025-01-01',null,0,'Число ноль',null),
 ('55555555-aaaa-4aaa-8aaa-555555555555','a2000000-0000-4000-8000-000000000004','2025-01-02',null,null,'Только заметка',null),
 ('55555555-aaaa-4aaa-8aaa-555555555555','a2000000-0000-4000-8000-000000000005','2025-01-01',true,null,null,null),
 ('55555555-aaaa-4aaa-8aaa-555555555555','a2000000-0000-4000-8000-000000000005','2025-01-02',true,null,'Вне расписания',null),
 ('55555555-aaaa-4aaa-8aaa-555555555555','a2000000-0000-4000-8000-000000000005','2025-01-03',false,null,null,null),
 ('55555555-aaaa-4aaa-8aaa-555555555555','a2000000-0000-4000-8000-000000000007','2025-01-01',true,null,null,null),
 ('55555555-aaaa-4aaa-8aaa-555555555555','a2000000-0000-4000-8000-000000000008','2025-01-06',null,90,null,null),
 ('55555555-aaaa-4aaa-8aaa-555555555555','a2000000-0000-4000-8000-000000000008','2025-01-13',null,89,null,null),
 ('55555555-aaaa-4aaa-8aaa-555555555555','a2000000-0000-4000-8000-000000000008','2025-01-20',null,88,null,null),
 ('66666666-bbbb-4bbb-8bbb-666666666666','a2000000-0000-4000-8000-000000000101','2025-01-01',true,null,'Чужая отметка',null);

select ok((select bool_and(not has_function_privilege('anon',p.oid,'EXECUTE')) from pg_proc p where p.oid in
 ('public.overview_stats(date,date)'::regprocedure,'public.weight_overview(date,date)'::regprocedure,'public.tracker_grid(uuid,date,date)'::regprocedure,'public.tracker_stats(date,date)'::regprocedure,'public.discipline_score(integer)'::regprocedure)),'anon and PUBLIC cannot execute V2-D RPCs');
select ok((select bool_and(has_function_privilege('authenticated',p.oid,'EXECUTE') and not p.prosecdef and p.provolatile='s' and p.proconfig @> array['search_path=""']::text[]) from pg_proc p where p.oid in
 ('public.overview_stats(date,date)'::regprocedure,'public.weight_overview(date,date)'::regprocedure,'public.tracker_grid(uuid,date,date)'::regprocedure,'public.tracker_stats(date,date)'::regprocedure,'public.discipline_score(integer)'::regprocedure)),'RPCs are authenticated, stable invokers with empty search_path');
set local role authenticated;
select set_config('request.jwt.claim.sub','55555555-aaaa-4aaa-8aaa-555555555555',true);
select set_config('request.jwt.claims','{"sub":"55555555-aaaa-4aaa-8aaa-555555555555","role":"authenticated"}',true);

select is((public.overview_stats('2025-01-06','2025-01-08')->>'mood')::numeric,6::numeric,'mood average ignores deleted/foreign rows and gaps');
select is((public.overview_stats('2025-01-06','2025-01-08')->>'energy')::numeric,6::numeric,'energy null does not enter the denominator');
select is((public.overview_stats('2025-01-06','2025-01-08')->>'wellbeing')::numeric,10::numeric,'wellbeing has its own denominator');
select is((public.overview_stats('2025-01-06','2025-01-08')->>'efficiency')::numeric,6::numeric,'efficiency average is independent');
select is(public.overview_stats('2025-01-06','2025-01-08')->'counts','{"mood":2,"energy":1,"wellbeing":1,"efficiency":2,"sleep_score":2,"sleep_minutes":2,"bedtime_minutes":2}'::jsonb,'counts are per indicator and main sleep only');
select is((public.overview_stats('2025-01-06','2025-01-08')->>'sleep_score')::numeric,7.85::numeric,'sleep scores are averaged using sleep_score');
select is((public.overview_stats('2025-01-06','2025-01-08')->>'sleep_minutes')::numeric,420::numeric,'sleep duration average excludes naps/deleted/foreign sleep');
select is((public.overview_stats('2025-01-06','2025-01-08')->>'bedtime_minutes')::numeric,0::numeric,'23:30 and 00:30 average to midnight, not noon');
select is((public.overview_stats('2025-01-06','2025-01-07')->>'bedtime_minutes')::numeric,(select bedtime_minutes from public.ratings_compare('2025-01-08','week')),'bedtime mean agrees with the existing circular convention');
select is(public.overview_stats('2024-01-01','2024-01-02')->>'mood',null::text,'empty average is null');
select is(public.overview_stats('2024-01-01','2024-01-02')->'counts','{"mood":0,"energy":0,"wellbeing":0,"efficiency":0,"sleep_score":0,"sleep_minutes":0,"bedtime_minutes":0}'::jsonb,'empty counts are zero');
select lives_ok($$select public.overview_stats('2024-01-01','2025-02-03')$$,'400 inclusive dates are allowed');
select throws_ok($$select public.overview_stats('2024-01-01','2025-02-04')$$,'22023',null,'401 stats dates are rejected');
select throws_ok($$select public.overview_stats('2025-01-08','2025-01-07')$$,'22023',null,'reversed stats range is rejected');
select throws_ok($$select public.overview_stats(null,'2025-01-07')$$,'22023',null,'null stats range is rejected');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.sleep(date,bed_at,wake_at,tz) values ('2025-01-09','2025-01-08 23:00Z',null,'UTC');
set local role authenticated;
select is(public.overview_stats('2025-01-09','2025-01-09')->'counts','{"mood":0,"energy":0,"wellbeing":0,"efficiency":0,"sleep_score":0,"sleep_minutes":0,"bedtime_minutes":1}'::jsonb,'incomplete sleep contributes bedtime only');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.days(date,mood) select c.today+1,10 from public.shtab_clock() c;
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.sleep(date,bed_at,wake_at,tz) select c.today+1,(c.today+time '23:30') at time zone 'UTC',(c.today+1+time '07:30') at time zone 'UTC','UTC' from public.shtab_clock() c;
set local role authenticated;
select is(public.overview_stats((select today+1 from public.shtab_clock()),(select today+2 from public.shtab_clock()))->'counts','{"mood":0,"energy":0,"wellbeing":0,"efficiency":0,"sleep_score":0,"sleep_minutes":0,"bedtime_minutes":0}'::jsonb,'future stored data do not contribute');

select is(public.weight_overview('2025-01-20','2025-01-20')->'trend_line','{"from":{"date":"2025-01-06","value":90},"to":{"date":"2025-01-20","value":88}}'::jsonb,'regression line starts at the earliest fit point, not the visible start');
select is(public.weight_overview('2025-01-06','2025-01-13')->'trend_line','{"from":{"date":"2025-01-06","value":90},"to":{"date":"2025-01-13","value":89}}'::jsonb,'two points are enough for a trend line');
select is(public.weight_overview('2025-01-06','2025-01-13')->>'forecast_date',null::text,'two points still do not produce a goal forecast');
select is(public.weight_overview('2025-01-06','2025-01-06')->'trend_line','null'::jsonb,'one point has no regression line');
select is((public.weight_overview('2025-01-06','2025-01-20')->>'trend_kg_per_week')::numeric,-1::numeric,'existing slope is unchanged');
select is(public.weight_overview('2025-01-06','2025-01-20')->>'forecast_date','2025-03-17','existing forecast and target 80 are unchanged');
select cmp_ok(abs((public.weight_overview('2025-01-06','2025-01-25')->'trend_line'->'to'->>'value')::numeric-(88::numeric-5::numeric/7)),'<',0.000000001::numeric,'trend line extrapolates to the requested end rather than the last measurement');

select is((select state from public.tracker_grid('a2000000-0000-4000-8000-000000000005','2025-01-01','2025-01-01')),'done','true is done');
select is((select state from public.tracker_grid('a2000000-0000-4000-8000-000000000005','2025-01-03','2025-01-03')),'missed','explicit false is missed');
select is((select state from public.tracker_grid('a2000000-0000-4000-8000-000000000005','2025-01-06','2025-01-06')),'unmarked','missing mark is unmarked');
select is((select state from public.tracker_grid('a2000000-0000-4000-8000-000000000005','2025-01-02','2025-01-02')),'not_due','off-schedule entry does not change the due state');
select ok(not (select due from public.tracker_grid('a2000000-0000-4000-8000-000000000005','2025-01-02','2025-01-02')),'off-schedule due is false');
select is((select note from public.tracker_grid('a2000000-0000-4000-8000-000000000005','2025-01-02','2025-01-02')),'Вне расписания','off-schedule stored notes remain inspectable');
select is((select state from public.tracker_grid('a2000000-0000-4000-8000-000000000006','2025-01-04','2025-01-04')),'not_due','starts_on gates due dates');
select is((select state from public.tracker_grid('a2000000-0000-4000-8000-000000000004','2025-01-01','2025-01-01')),'done','numeric zero is a present value');
select is((select state from public.tracker_grid('a2000000-0000-4000-8000-000000000004','2025-01-02','2025-01-02')),'unmarked','numeric note without a value is unmarked');
select is((select value_num from public.tracker_grid('a2000000-0000-4000-8000-000000000004','2025-01-01','2025-01-01')),0::numeric,'numeric value is returned');
select is((select note from public.tracker_grid('a2000000-0000-4000-8000-000000000001','2025-01-01','2025-01-01')),'Заметка А','entry note is returned');
select is((select state from public.tracker_grid('a2000000-0000-4000-8000-000000000001','2025-01-04','2025-01-04')),'unmarked','soft-deleted mark is absent');
select is((select state from public.tracker_grid('a2000000-0000-4000-8000-000000000007','2025-01-01','2025-01-01')),'done','owned archived history remains inspectable');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_bool,note) select 'a2000000-0000-4000-8000-000000000001',c.today+1,true,'Будущая отметка' from public.shtab_clock() c;
set local role authenticated;
select is((select state from public.tracker_grid('a2000000-0000-4000-8000-000000000001',(select today+1 from public.shtab_clock()),(select today+1 from public.shtab_clock()))),'future','future state takes precedence');
select ok((select value_bool is null and value_num is null and note is null from public.tracker_grid('a2000000-0000-4000-8000-000000000001',(select today+1 from public.shtab_clock()),(select today+1 from public.shtab_clock()))),'future values are hidden');
select is((select count(*) from public.tracker_grid('a2000000-0000-4000-8000-000000000101','2025-01-01','2025-01-03')),0::bigint,'foreign tracker grid is empty');
select is((select count(*) from public.tracker_grid('a2000000-0000-4000-8000-000000000999','2025-01-01','2025-01-03')),0::bigint,'unknown tracker grid is equally empty');
select is((select count(*) from public.tracker_grid('a2000000-0000-4000-8000-000000000001','2024-01-01','2025-02-03')),400::bigint,'grid includes exactly 400 calendar dates');
select throws_ok($$select * from public.tracker_grid('a2000000-0000-4000-8000-000000000001','2024-01-01','2025-02-04')$$,'22023',null,'grid rejects 401 dates');
select throws_ok($$select * from public.tracker_stats('2024-01-01','2025-02-04')$$,'22023',null,'tracker stats rejects 401 dates');
select is((select to_jsonb(s)-array['id','name','grp','kind','impact','current_streak','best_streak'] from public.tracker_stats('2025-01-01','2025-01-05') s where s.id='a2000000-0000-4000-8000-000000000001'),'{"due_days":5,"done_days":2,"missed_days":1,"unmarked_days":2}'::jsonb,'tracker counters distinguish false, absent and completed days');
select is((select count(*) from public.tracker_stats('2025-01-01','2025-01-05') s where s.id in ('a2000000-0000-4000-8000-000000000007','a2000000-0000-4000-8000-000000000101')),0::bigint,'stats excludes archived and foreign trackers');
select ok((select current_streak is null and best_streak is null from public.tracker_stats('2025-01-01','2025-01-05') s where s.id='a2000000-0000-4000-8000-000000000003'),'neutral streaks are null');
select ok((select bool_and(s.due_days=0 and s.done_days=0 and s.missed_days=0 and s.unmarked_days=0) from public.tracker_stats((select today+1 from public.shtab_clock()),(select today+2 from public.shtab_clock())) s),'future dates do not inflate counters');

-- Dynamic dates use the same stable logical clock as production, so midnight does not make tests flaky.
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.trackers(id,name,kind,grp,impact,starts_on) select 'a2000000-0000-4000-8000-000000000009','Серия К','check','habits',2,c.today-6 from public.shtab_clock() c;
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.trackers(id,name,kind,grp,impact,starts_on) select 'a2000000-0000-4000-8000-000000000010','Серия Л','check','other',-3,c.today-6 from public.shtab_clock() c;
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_bool)
 select 'a2000000-0000-4000-8000-000000000009',c.today+i,i<>-4 from public.shtab_clock() c cross join generate_series(-6,-1) i;
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_bool)
 select 'a2000000-0000-4000-8000-000000000010',c.today+i,i=-4 from public.shtab_clock() c cross join unnest(array[-5,-4,-2]) i;
set local role authenticated;
select is((select current_streak from public.tracker_stats((select today-6 from public.shtab_clock()),(select today from public.shtab_clock())) s where s.id='a2000000-0000-4000-8000-000000000009'),3::bigint,'today unmarked does not break the useful current streak');
select is((select best_streak from public.tracker_stats((select today-6 from public.shtab_clock()),(select today from public.shtab_clock())) s where s.id='a2000000-0000-4000-8000-000000000009'),3::bigint,'best useful streak respects an explicit false break');
select is((select current_streak from public.tracker_stats((select today-2 from public.shtab_clock()),(select today from public.shtab_clock())) s where s.id='a2000000-0000-4000-8000-000000000009'),2::bigint,'streaks are bounded by the selected range');
select is((select current_streak from public.tracker_stats((select today-6 from public.shtab_clock()),(select today from public.shtab_clock())) s where s.id='a2000000-0000-4000-8000-000000000010'),4::bigint,'harmful days without include today and explicit false');
select is((select best_streak from public.tracker_stats((select today-6 from public.shtab_clock()),(select today from public.shtab_clock())) s where s.id='a2000000-0000-4000-8000-000000000010'),4::bigint,'best harmful abstinence streak includes today');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_bool) select 'a2000000-0000-4000-8000-000000000009',today,false from public.shtab_clock();
set local role authenticated;
select is((select current_streak from public.tracker_stats((select today-6 from public.shtab_clock()),(select today from public.shtab_clock())) s where s.id='a2000000-0000-4000-8000-000000000009'),0::bigint,'today explicit false breaks useful streak');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.tracker_entries set value_bool=true where tracker_id='a2000000-0000-4000-8000-000000000009' and date>=(select today-4 from public.shtab_clock());
set local role authenticated;
select is((select current_streak from public.tracker_stats((select today-6 from public.shtab_clock()),(select today from public.shtab_clock())) s where s.id='a2000000-0000-4000-8000-000000000009'),7::bigint,'today done extends the useful streak');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_bool) select 'a2000000-0000-4000-8000-000000000010',today,true from public.shtab_clock();
set local role authenticated;
select is((select current_streak from public.tracker_stats((select today-6 from public.shtab_clock()),(select today from public.shtab_clock())) s where s.id='a2000000-0000-4000-8000-000000000010'),0::bigint,'today harmful true breaks abstinence');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.tracker_entries set deleted_at=now() where tracker_id='a2000000-0000-4000-8000-000000000010' and date=(select today from public.shtab_clock());
set local role authenticated;
select is((select current_streak from public.tracker_stats((select today-6 from public.shtab_clock()),(select today from public.shtab_clock())) s where s.id='a2000000-0000-4000-8000-000000000010'),4::bigint,'deleted harmful mark does not break abstinence');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.trackers(id,name,kind,grp,impact,schedule_type,schedule_days,starts_on) values ('a2000000-0000-4000-8000-000000000011','Серия М','check','habits',1,'weekly',array[1,3,5]::smallint[],'2025-01-01');
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_bool) values
 ('a2000000-0000-4000-8000-000000000011','2025-01-01',true),('a2000000-0000-4000-8000-000000000011','2025-01-03',true),('a2000000-0000-4000-8000-000000000011','2025-01-06',true);
set local role authenticated;
select is((select current_streak from public.tracker_stats('2025-01-01','2025-01-07') s where s.id='a2000000-0000-4000-8000-000000000011'),3::bigint,'non-due days do not interrupt a weekly streak');

-- Isolate discipline cases using archival, never DELETE; RLS leaves the other user untouched.
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.trackers set archived_at=now() where user_id=auth.uid();
set local role authenticated;
select is(public.discipline_score(7)->>'score',null::text,'no active trackers returns a null score despite foreign trackers');
select is(public.discipline_score(30)->>'score',null::text,'empty 30-day window also returns null');
select throws_ok($$select public.discipline_score(8)$$,'22023',null,'unsupported discipline period is rejected');
select throws_ok($$select public.discipline_score(null)$$,'22023',null,'null discipline period is rejected');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.trackers(id,name,kind,grp,impact,starts_on) select 'a2000000-0000-4000-8000-000000000020','Нейтральная Н','check','other',0,today-6 from public.shtab_clock();
set local role authenticated;
select is((public.discipline_score(7)->>'score')::numeric,100::numeric,'neutral-only trackers have H=1 B=0 and score 100');
select is((public.discipline_score(7)->>'helpful_ratio')::numeric,1::numeric,'neutral trackers do not enter helpful denominator');
select is((public.discipline_score(7)->>'harmful_ratio')::numeric,0::numeric,'neutral trackers do not enter harmful denominator');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.trackers set archived_at=now() where user_id=auth.uid();
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.trackers(id,name,kind,grp,impact,starts_on) select 'a2000000-0000-4000-8000-000000000021','Вредная О','check','other',-3,today-6 from public.shtab_clock();
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_bool) select 'a2000000-0000-4000-8000-000000000021',today-6,true from public.shtab_clock();
set local role authenticated;
select is((public.discipline_score(7)->>'score')::numeric,93::numeric,'harmful-only score has a nonzero base and a weighted occurrence penalty');
select is((public.discipline_score(7)->>'helpful_ratio')::numeric,1::numeric,'no useful due gives helpful ratio one');
select cmp_ok(abs((public.discipline_score(7)->>'harmful_ratio')::numeric-1::numeric/7),'<',0.000000001::numeric,'harmful denominator includes unmarked today');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_bool) select 'a2000000-0000-4000-8000-000000000021',today+i,true from public.shtab_clock() cross join generate_series(-5,0) i;
set local role authenticated;
select is((public.discipline_score(7)->>'score')::numeric,50::numeric,'harmful on every due day halves the base score');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.trackers set archived_at=now() where user_id=auth.uid();
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.trackers(id,name,kind,grp,impact,starts_on) select 'a2000000-0000-4000-8000-000000000022','Вредная П','check','other',-1,today-6 from public.shtab_clock();
set local role authenticated;
select is((public.discipline_score(7)->>'score')::numeric,100::numeric,'unmarked harmful tracker has no occurrence penalty');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.trackers set archived_at=now() where user_id=auth.uid();
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.trackers(id,name,kind,grp,impact,starts_on) select 'a2000000-0000-4000-8000-000000000023','Показатель Р','number','other',-1,today-6 from public.shtab_clock();
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_num) select 'a2000000-0000-4000-8000-000000000023',today,0 from public.shtab_clock();
set local role authenticated;
select is((public.discipline_score(7)->>'score')::numeric,93::numeric,'numeric non-null done is consistently an occurrence, including zero');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.trackers set archived_at=now() where user_id=auth.uid();
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.trackers(id,name,kind,grp,impact,starts_on) select 'a2000000-0000-4000-8000-000000000024','Полезная С','check','habits',3,today-6 from public.shtab_clock();
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_bool) select 'a2000000-0000-4000-8000-000000000024',today+i,true from public.shtab_clock() cross join generate_series(-6,-1) i;
set local role authenticated;
select is((public.discipline_score(7)->>'score')::numeric,100::numeric,'unmarked useful today is excluded and does not penalize six completed days');
select is((public.discipline_score(7)->>'helpful_ratio')::numeric,1::numeric,'today unmarked is excluded from useful denominator');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_bool) select 'a2000000-0000-4000-8000-000000000024',today,false from public.shtab_clock();
set local role authenticated;
select is((public.discipline_score(7)->>'score')::numeric,86::numeric,'today explicit false is an included failure');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.tracker_entries set value_bool=true where tracker_id='a2000000-0000-4000-8000-000000000024' and date=(select today from public.shtab_clock());
set local role authenticated;
select is((public.discipline_score(7)->>'score')::numeric,100::numeric,'today true is included as done');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.tracker_entries set value_bool=false where tracker_id='a2000000-0000-4000-8000-000000000024' and date=(select today-1 from public.shtab_clock());
set local role authenticated;
select is((public.discipline_score(7)->>'score')::numeric,86::numeric,'a past failed useful day is penalized');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.tracker_entries set deleted_at=now() where tracker_id='a2000000-0000-4000-8000-000000000024' and date=(select today-1 from public.shtab_clock());
set local role authenticated;
select is((public.discipline_score(7)->>'score')::numeric,86::numeric,'past unmarked due is still a failure after soft delete');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.trackers(id,name,kind,grp,impact,starts_on) select 'a2000000-0000-4000-8000-000000000025','Вредная Т','check','other',-1,today-6 from public.shtab_clock();
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_bool) select 'a2000000-0000-4000-8000-000000000025',today+i,true from public.shtab_clock() cross join generate_series(-6,0) i;
set local role authenticated;
select is((public.discipline_score(7)->>'score')::numeric,43::numeric,'helpful fraction is multiplied by the harmful penalty before rounding');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.trackers(id,name,kind,grp,impact,starts_on) select 'a2000000-0000-4000-8000-000000000026','Полезная У','check','habits',1,today-6 from public.shtab_clock();
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_bool) select 'a2000000-0000-4000-8000-000000000026',today+i,false from public.shtab_clock() cross join generate_series(-6,0) i;
set local role authenticated;
select cmp_ok(abs((public.discipline_score(7)->>'helpful_ratio')::numeric-18::numeric/28),'<',0.000000001::numeric,'impact weights are used across useful trackers');
select is((public.discipline_score(7)->>'score')::numeric,32::numeric,'weighted useful ratio gives the expected discipline score');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.trackers set archived_at=now() where user_id=auth.uid();
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.trackers(id,name,kind,grp,impact,starts_on) select 'a2000000-0000-4000-8000-000000000027','Полезная Ф','check','habits',1,today from public.shtab_clock();
set local role authenticated;
select is((public.discipline_score(7)->>'score')::numeric,100::numeric,'new useful tracker with only unmarked today is not penalized');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_bool) select 'a2000000-0000-4000-8000-000000000027',today,false from public.shtab_clock();
set local role authenticated;
select is((public.discipline_score(7)->>'score')::numeric,0::numeric,'due useful but nothing done yields zero, not the no-due fallback');
select is((public.discipline_score(30)->>'days')::integer,30,'30-day response identifies its window');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.trackers set archived_at=now() where user_id=auth.uid();
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.trackers(id,name,kind,grp,impact,starts_on) select 'a2000000-0000-4000-8000-000000000028','Полезная Х','check','habits',1,today-30 from public.shtab_clock();
set local role authenticated;
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_bool) select 'a2000000-0000-4000-8000-000000000028',today+i,i<>-30 from public.shtab_clock() cross join generate_series(-30,-1) i;
set local role authenticated;
select is((public.discipline_score(30)->>'score')::numeric,100::numeric,'30-day score excludes the 31st date and unmarked today');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.tracker_entries set value_bool=false where tracker_id='a2000000-0000-4000-8000-000000000028' and date=(select today-8 from public.shtab_clock());
set local role authenticated;
select is((public.discipline_score(7)->>'score')::numeric,100::numeric,'failure eight days ago does not enter a 7-day window');
select is((public.discipline_score(30)->>'score')::numeric,97::numeric,'the same failure is included in a 30-day window');

select set_config('request.jwt.claim.sub','66666666-bbbb-4bbb-8bbb-666666666666',true);
select set_config('request.jwt.claims','{"sub":"66666666-bbbb-4bbb-8bbb-666666666666","role":"authenticated"}',true);
select is((public.overview_stats('2025-01-06','2025-01-08')->>'mood')::numeric,1::numeric,'other user stats contain only their ratings');
select is((select count(*) from public.tracker_stats('2025-01-01','2025-01-05')),1::bigint,'other user tracker stats contain only their active tracker');
select is((select count(*) from public.tracker_grid('a2000000-0000-4000-8000-000000000027',(select today from public.shtab_clock()),(select today from public.shtab_clock()))),0::bigint,'another user cannot inspect the first user tracker');
select is((public.discipline_score(7)->>'score')::numeric,0::numeric,'other user discipline ignores all first-user activity');
select set_config('request.jwt.claim.sub','',true);
select set_config('request.jwt.claims','{}',true);
select throws_ok($$select public.overview_stats('2025-01-01','2025-01-02')$$,'42501',null,'authenticated without subject cannot read overview stats');
select throws_ok($$select * from public.tracker_stats('2025-01-01','2025-01-02')$$,'42501',null,'authenticated without subject cannot read tracker stats');
select throws_ok($$select public.discipline_score(7)$$,'42501',null,'authenticated without subject cannot read discipline');
select * from finish();
rollback;
