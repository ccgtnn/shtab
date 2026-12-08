begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','person-a@example.invalid'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','person-b@example.invalid');
-- A fixed-offset timezone puts local noon at test runtime, without replacing the clock.
insert into public.settings(user_id,timezone) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',format('Etc/GMT%s%s',case when extract(hour from now() at time zone 'UTC')::int-12>=0 then '+' else '-' end,abs(extract(hour from now() at time zone 'UTC')::int-12))),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','UTC');
insert into public.days(user_id,date,mood,energy,wellbeing,efficiency,deleted_at) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2025-01-07',2,4,6,8,null),('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2025-01-06',4,6,8,10,null),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2025-01-08',10,10,10,10,null),('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2025-01-05',9,9,9,9,now()),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2024-12-01',8,8,8,8,null),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','2025-01-07',10,10,10,10,null);
insert into public.tasks(id,user_id,title,list,date,is_main,done_at,deleted_at) values
 ('10000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Дело А','today','2025-01-08',true,now(),null),
 ('10000000-0000-4000-8000-000000000002','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Дело Б','today','2025-01-08',false,null,null),
 ('10000000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Удалённое','today','2025-01-08',true,null,now()),
 ('10000000-0000-4000-8000-000000000004','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Чужое','today','2025-01-08',true,null,null),
 ('10000000-0000-4000-8000-000000000005','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','В куче','inbox','2025-01-08',false,null,null);
insert into public.sleep(user_id,date,bed_at,wake_at,tz) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2025-01-08','2025-01-08 00:30Z','2025-01-08 08:00Z','UTC'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2025-01-07','2025-01-06 23:00Z','2025-01-07 08:00Z','UTC'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2025-01-06','2025-01-06 01:00Z','2025-01-06 08:00Z','UTC'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','2025-01-08','2025-01-07 21:00Z','2025-01-08 08:00Z','UTC');
insert into public.trackers(id,user_id,name,kind,grp,impact,schedule_type,schedule_days,time_of_day,starts_on,archived_at) values
 ('20000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Привычка А','check','habits',3,'daily',null,null,'2025-01-01',null),
 ('20000000-0000-4000-8000-000000000002','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Привычка Б','check','habits',1,'daily',null,null,'2025-01-01',null),
 ('20000000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Вред','check','habits',-3,'daily',null,null,'2025-01-01',null),
 ('20000000-0000-4000-8000-000000000004','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Таблетка А','check','pills',0,'daily',null,'08:00','2025-01-01',null),
 ('20000000-0000-4000-8000-000000000005','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Таблетка Б','check','pills',0,'daily',null,'23:00','2025-01-01',null),
 ('20000000-0000-4000-8000-000000000006','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Архив','check','habits',3,'daily',null,null,'2025-01-01',now()),
 ('20000000-0000-4000-8000-000000000007','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Позже','check','habits',3,'daily',null,null,'2025-01-09',null),
 ('20000000-0000-4000-8000-000000000008','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','По средам','check','symptoms',0,'weekly',array[3]::smallint[],null,'2025-01-01',null),
 ('20000000-0000-4000-8000-000000000009','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','По понедельникам','check','symptoms',0,'weekdays',array[1]::smallint[],null,'2025-01-01',null),
 ('20000000-0000-4000-8000-000000000010','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Чужой','check','habits',3,'daily',null,null,'2025-01-01',null);
insert into public.tracker_entries(user_id,tracker_id,date,value_bool) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','20000000-0000-4000-8000-000000000001','2025-01-08',true),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','20000000-0000-4000-8000-000000000002','2025-01-08',false),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','20000000-0000-4000-8000-000000000003','2025-01-08',true),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','20000000-0000-4000-8000-000000000004','2025-01-08',true),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','20000000-0000-4000-8000-000000000010','2025-01-08',true);
select ok(not has_function_privilege('anon','public.today_rings(date)','EXECUTE'),'anon cannot call rings');
select ok(not has_function_privilege('anon','public.ratings_compare(date,text)','EXECUTE'),'anon cannot compare');
select ok(not has_function_privilege('anon','public.trackers_due(date)','EXECUTE'),'anon cannot read scheduled trackers');
set local role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',true);
select is((select tasks from public.today_rings('2025-01-08')),0.75::numeric,'main task is three shares, ordinary one; inbox/deleted/foreign ignored');
select is((select sleep from public.today_rings('2025-01-08')),0.7::numeric,'90-minute bedtime delay gives score seven and ring 0.7');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.sleep set bed_at='2025-01-07 22:30Z' where date='2025-01-08';
set local role authenticated;
select is((select sleep from public.today_rings('2025-01-08')),1::numeric,'early bedtime fills sleep ring');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.sleep set bed_at='2025-01-08 02:00Z' where date='2025-01-08';
set local role authenticated;
select is((select sleep from public.today_rings('2025-01-08')),0.3::numeric,'late bedtime and six-hour sleep give ring 0.3');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
update public.sleep set deleted_at=now() where date='2025-01-08';
set local role authenticated;
select is((select sleep from public.today_rings('2025-01-08')),0::numeric,'missing active sleep gives zero');
select is((select tasks from public.today_rings('2025-01-01')),0::numeric,'empty tasks gives zero');
select is((select pills from public.today_rings('2025-01-08')),0.5::numeric,'past day includes every scheduled pill');
select is((select trackers from public.today_rings('2025-01-08')),0.75::numeric,'only positive impacts enter weighted tracker ring');
select is((select marked from public.trackers_due('2025-01-08') where id='20000000-0000-4000-8000-000000000002'),true,'false-valued entry is still marked');
select is((select value_bool from public.trackers_due('2025-01-08') where id='20000000-0000-4000-8000-000000000002'),false,'entry value preserved');
select ok(exists(select 1 from public.trackers_due('2025-01-08') where name='По средам'),'weekly schedule uses ISO weekdays');
select ok(not exists(select 1 from public.trackers_due('2025-01-07') where name='По средам'),'weekly skips other weekdays');
select ok(exists(select 1 from public.trackers_due('2025-01-06') where name='По понедельникам'),'weekdays schedule uses selected weekdays');
select ok(not exists(select 1 from public.trackers_due('2025-01-08') where name in ('Архив','Позже','Чужой','По понедельникам')),'archived/future/foreign/unscheduled trackers hidden');
select ok((select bool_and(is_available) from public.trackers_due('2025-01-08') where grp='pills'),'past pills have no time restriction');
select is((select is_available from public.trackers_due((select today from public.shtab_clock())) where name='Таблетка Б'),false,'today evening pill is unavailable before its one-hour window');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.tracker_entries(tracker_id,date,value_bool) select '20000000-0000-4000-8000-000000000004',today,true from public.shtab_clock();
set local role authenticated;
select is((select pills from public.today_rings((select today from public.shtab_clock()))),1::numeric,'today denominator includes only due pills');
select is((select mood from public.ratings_compare('2025-01-08','day')),2::numeric,'day compares previous day, not selected or foreign rows');
select is((select energy from public.ratings_compare('2025-01-08','week')),5::numeric,'week averages prior seven days');
select is((select mood from public.ratings_compare('2025-01-08','month')),3::numeric,'month excludes older rows');
select is((select round(mood,2) from public.ratings_compare('2025-01-08','all')),4.67::numeric,'all includes older history');
select is((select bedtime_minutes from public.ratings_compare('2025-01-08','week')),0::numeric,'mean bedtime handles 23:00 and 01:00 around midnight');
select throws_ok($$select * from public.ratings_compare('2025-01-08','invalid')$$,'22023',null,'invalid period rejected');
select is((select mood from public.ratings_compare('2020-01-01','all')),null::numeric,'no history produces null mean');
select is(jsonb_array_length(public.today_snapshot('2025-01-08')->'tasks'),2,'snapshot tasks obey ownership and soft delete');
select is((public.today_snapshot('2025-01-08')->>'ratings_available')::boolean,true,'past ratings are always open');
select lives_ok($$select public.today_write('2025-01-08','task_start','{"id":"10000000-0000-4000-8000-000000000002"}','30000000-0000-4000-8000-000000000001',now()-interval '17 minutes')$$,'timer starts');
select lives_ok($$select public.today_write('2025-01-08','task_stop','{"id":"10000000-0000-4000-8000-000000000002"}','30000000-0000-4000-8000-000000000002',now()-interval '2 minutes')$$,'timer stops');
select is((select fact_min from public.tasks where id='10000000-0000-4000-8000-000000000002'),15,'timer minutes calculated in SQL');
select lives_ok($$select public.today_write('2025-01-08','task_stop','{"id":"10000000-0000-4000-8000-000000000002"}','30000000-0000-4000-8000-000000000002',now()-interval '2 minutes')$$,'same operation can retry');
select is((select fact_min from public.tasks where id='10000000-0000-4000-8000-000000000002'),15,'retry does not double count minutes');
select throws_ok($$select public.today_write('2025-01-08','task_done','{"id":"10000000-0000-4000-8000-000000000002","done":true}','30000000-0000-4000-8000-000000000002',now()-interval '2 minutes')$$,'22023',null,'idempotency key cannot be reused for different payload');
select throws_ok($$select public.today_write('2025-01-08','entry','{"tracker_id":"20000000-0000-4000-8000-000000000010","value_bool":true}','30000000-0000-4000-8000-000000000003',now())$$,'22023',null,'cannot write another user tracker');
select throws_ok($$select public.today_write((select today+1 from public.shtab_clock()),'task_delete','{"id":"10000000-0000-4000-8000-000000000002"}','30000000-0000-4000-8000-000000000004',now())$$,'22023',null,'future writes rejected');
select is((public.today_snapshot((select today from public.shtab_clock()))->>'ratings_available')::boolean,false,'current local noon ratings are locked');
update public.settings set timezone=format('Etc/GMT%s%s',case when ((extract(hour from now() at time zone 'UTC')::int-1+12)%24)-12>=0 then '+' else '-' end,abs(((extract(hour from now() at time zone 'UTC')::int-1+12)%24)-12));
select is((public.today_snapshot((select today from public.shtab_clock()))->>'ratings_available')::boolean,true,'ratings remain open after midnight until logical boundary');
select * from finish();
rollback;
