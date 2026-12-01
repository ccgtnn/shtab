begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email) values
 ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','review-a@example.invalid'),
 ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','review-b@example.invalid');
-- Keep the local clock at noon regardless of CI runtime; the real clock is not replaced.
insert into public.settings(user_id,timezone) values
 ('dddddddd-dddd-4ddd-8ddd-dddddddddddd',format('Etc/GMT%s%s',case when extract(hour from now() at time zone 'UTC')::int-12>=0 then '+' else '-' end,abs(extract(hour from now() at time zone 'UTC')::int-12)));
insert into public.trackers(id,user_id,name,kind,grp,impact,schedule_type,time_of_day,starts_on) values
 ('40000000-0000-4000-8000-000000000001','dddddddd-dddd-4ddd-8ddd-dddddddddddd','Привычка А','check','habits',3,'daily','08:00','2020-01-01'),
 ('40000000-0000-4000-8000-000000000002','dddddddd-dddd-4ddd-8ddd-dddddddddddd','Привычка Б','check','habits',1,'daily','08:00','2020-01-01'),
 ('40000000-0000-4000-8000-000000000003','dddddddd-dddd-4ddd-8ddd-dddddddddddd','Вечерняя привычка','check','habits',2,'daily','23:00','2020-01-01'),
 ('40000000-0000-4000-8000-000000000004','dddddddd-dddd-4ddd-8ddd-dddddddddddd','Таблетка А','check','pills',3,'daily','08:00','2020-01-01'),
 ('40000000-0000-4000-8000-000000000005','dddddddd-dddd-4ddd-8ddd-dddddddddddd','Таблетка Б','check','pills',1,'daily','23:00','2020-01-01'),
 ('40000000-0000-4000-8000-000000000006','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','Чужая привычка','check','habits',3,'daily',null,'2020-01-01');
insert into public.tasks(id,user_id,title,list,date,is_main,sort_order) values
 ('50000000-0000-4000-8000-000000000001','dddddddd-dddd-4ddd-8ddd-dddddddddddd','Главное дело','today','2025-01-08',true,10),
 ('50000000-0000-4000-8000-000000000002','dddddddd-dddd-4ddd-8ddd-dddddddddddd','Дело в куче','inbox',null,false,20),
 ('50000000-0000-4000-8000-000000000003','dddddddd-dddd-4ddd-8ddd-dddddddddddd','Другая дата','today','2025-01-07',false,30),
 ('50000000-0000-4000-8000-000000000004','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','Чужое дело','today','2025-01-08',false,40);
set local role authenticated;
select set_config('request.jwt.claim.sub','dddddddd-dddd-4ddd-8ddd-dddddddddddd',true);
select set_config('request.jwt.claims','{"sub":"dddddddd-dddd-4ddd-8ddd-dddddddddddd","role":"authenticated"}',true);
reset role; -- Test-owner fixture setup.
insert into public.tracker_entries(tracker_id,date,value_bool)
 select id,today,true from public.shtab_clock() cross join (values
 ('40000000-0000-4000-8000-000000000001'::uuid),('40000000-0000-4000-8000-000000000004'::uuid)) t(id);
set local role authenticated;
reset role; -- Test-owner fixture setup.
insert into public.tracker_entries(tracker_id,date,value_bool) values ('40000000-0000-4000-8000-000000000001','2025-01-08',true);
set local role authenticated;
select is((select is_available from public.trackers_due((select today from public.shtab_clock())) where id='40000000-0000-4000-8000-000000000003'),false,'evening habit is not due at noon');
select is((select trackers from public.today_rings((select today from public.shtab_clock()))),0.75::numeric,'tracker ring excludes positive-impact pills and not-yet-due habits');
select is((select pills from public.today_rings((select today from public.shtab_clock()))),1::numeric,'pills retain their independent ring');
select is((select trackers from public.today_rings('2025-01-08')),0.5::numeric,'past day counts all scheduled habits but never pills');
select lives_ok($$select public.today_write((select today from public.shtab_clock()),'entry','{"tracker_id":"40000000-0000-4000-8000-000000000003","value_bool":true}',gen_random_uuid(),now())$$,'non-pill trackers can still be marked early');
select is((select trackers from public.today_rings((select today from public.shtab_clock()))),0.75::numeric,'early marked habit enters neither numerator nor denominator before its window');
reset role; -- Test-owner fixture setup.
update public.trackers set time_of_day=(select (local_now+interval '1 hour')::time from public.shtab_clock()) where id='40000000-0000-4000-8000-000000000003';
set local role authenticated;
select is((select is_available from public.trackers_due((select today from public.shtab_clock())) where id='40000000-0000-4000-8000-000000000003'),true,'exact one-hour window is inclusive for a habit');
select is((select trackers from public.today_rings((select today from public.shtab_clock()))),5::numeric/6,'habit contributes its impact once its window opens');
reset role; -- Test-owner fixture setup.
update public.trackers set time_of_day=(select (local_now+interval '1 hour 1 second')::time from public.shtab_clock()) where id='40000000-0000-4000-8000-000000000003';
set local role authenticated;
select is((select is_available from public.trackers_due((select today from public.shtab_clock())) where id='40000000-0000-4000-8000-000000000003'),false,'habit beyond one hour remains not due');
reset role; -- Test-owner fixture setup.
update public.trackers set time_of_day='01:30' where id='40000000-0000-4000-8000-000000000003';
set local role authenticated;
select is((select is_available from public.trackers_due((select today from public.shtab_clock())) where id='40000000-0000-4000-8000-000000000003'),false,'habit before the day boundary belongs to the following calendar night');
select throws_ok($$select public.today_write((select today from public.shtab_clock()),'entry','{"tracker_id":"40000000-0000-4000-8000-000000000005","value_bool":true}',gen_random_uuid(),now())$$,'22023',null,'evening pills remain locked before their window');
select throws_ok($$select public.today_write('2025-01-08','task_main','{"id":"50000000-0000-4000-8000-000000000002"}',gen_random_uuid(),now())$$,'22023',null,'inbox task cannot become main without moving to Today');
select is((select is_main from public.tasks where id='50000000-0000-4000-8000-000000000001'),true,'inbox rejection preserves current main');
select throws_ok($$select public.today_write('2025-01-08','task_main','{"id":"50000000-0000-4000-8000-000000000003"}',gen_random_uuid(),now())$$,'22023',null,'task on another date is rejected');
select throws_ok($$select public.today_write('2025-01-08','task_main','{"id":"50000000-0000-4000-8000-000000000004"}',gen_random_uuid(),now())$$,'22023',null,'foreign task is rejected');
select is((select is_main from public.tasks where id='50000000-0000-4000-8000-000000000001'),true,'all rejected promotions preserve main');
select lives_ok($$select public.today_write('2025-01-08','day','{"mood":6,"energy":5,"wellbeing":7,"efficiency":8,"wellbeing_note":"Комментарий А"}',gen_random_uuid(),now())$$,'day write succeeds');
select is((public.today_snapshot('2025-01-08')->'day'->>'energy')::int,5,'day ratings survive snapshot reload');
select is((public.today_snapshot('2025-01-08')->'day'->>'wellbeing_note'),'Комментарий А','day comment is saved');
select lives_ok($$select public.today_write('2025-01-08','day','{"mood":7,"energy":6,"wellbeing":8,"efficiency":9,"wellbeing_note":"Комментарий Б"}',gen_random_uuid(),now())$$,'day update succeeds');
select is((select count(*) from public.days where date='2025-01-08' and deleted_at is null),1::bigint,'day upsert updates rather than duplicates');
select is((public.today_snapshot('2025-01-08')->'day'->>'mood')::int,7,'day upsert persists new value');
select lives_ok($$select public.today_write('2025-01-08','sleep','{"bed_minute":1410,"wake_minute":1920}',gen_random_uuid(),now())$$,'sleep write succeeds');
select is((public.today_snapshot('2025-01-08')->'sleep'->>'bed_minute')::numeric,1410::numeric,'sleep converts local bedtime using settings timezone');
select is((public.today_snapshot('2025-01-08')->'sleep'->>'duration_minutes')::numeric,510::numeric,'sleep duration is calculated in SQL');
select is((select tz from public.sleep where date='2025-01-08'),(select timezone from public.shtab_clock()),'sleep stores the recording timezone');
select lives_ok($$select public.today_write('2025-01-08','sleep','{"bed_minute":1380,"wake_minute":1905}',gen_random_uuid(),now())$$,'sleep update succeeds');
select is((select count(*) from public.sleep where date='2025-01-08' and is_main and deleted_at is null),1::bigint,'sleep update does not duplicate main sleep');
select lives_ok($$select public.today_write('2025-01-08','entry','{"tracker_id":"40000000-0000-4000-8000-000000000002","value_bool":true,"note":"Отметка А"}',gen_random_uuid(),now())$$,'entry write succeeds');
select is((select value_bool from public.trackers_due('2025-01-08') where id='40000000-0000-4000-8000-000000000002'),true,'entry reload preserves checked value');
select lives_ok($$select public.today_write('2025-01-08','entry','{"tracker_id":"40000000-0000-4000-8000-000000000002","value_bool":false}',gen_random_uuid(),now())$$,'entry can be unchecked');
select is((select value_bool from public.trackers_due('2025-01-08') where id='40000000-0000-4000-8000-000000000002'),false,'entry upsert preserves false');
select is((select count(*) from public.tracker_entries where tracker_id='40000000-0000-4000-8000-000000000002' and date='2025-01-08' and deleted_at is null),1::bigint,'entry upsert does not duplicate');
select lives_ok($$select public.today_write('2025-01-08','action','{"id":"60000000-0000-4000-8000-000000000001","text":"Действие А","kind":"good","time":"01:15"}',gen_random_uuid(),now())$$,'action write succeeds');
select is((select date from public.actions where id='60000000-0000-4000-8000-000000000001'),'2025-01-08'::date,'after-midnight action keeps selected logical date');
select is((select (at at time zone c.timezone)::date from public.actions cross join public.shtab_clock() c where id='60000000-0000-4000-8000-000000000001'),'2025-01-09'::date,'action before boundary is stored on next calendar date');
select lives_ok($$select public.today_write('2025-01-08','action','{"id":"60000000-0000-4000-8000-000000000001","text":"Действие Б","kind":"bad","time":"10:00"}',gen_random_uuid(),now())$$,'action edit succeeds');
select is((public.today_snapshot('2025-01-08')->'actions'->0->>'text'),'Действие Б','edited action reloads through snapshot');
select lives_ok($$select public.today_write('2025-01-08','task_create','{"id":"50000000-0000-4000-8000-000000000005","title":"Новое дело А","plan_min":25}',gen_random_uuid(),now())$$,'task_create succeeds');
select is((select plan_min from public.tasks where id='50000000-0000-4000-8000-000000000005'),25,'created task preserves planned minutes');
select lives_ok($$select public.today_write('2025-01-08','task_create','{"id":"50000000-0000-4000-8000-000000000006","title":"Новое дело Б"}',gen_random_uuid(),now())$$,'second task_create succeeds');
select lives_ok($$select public.today_write('2025-01-08','reorder','{"ids":["50000000-0000-4000-8000-000000000006","50000000-0000-4000-8000-000000000005","50000000-0000-4000-8000-000000000001","50000000-0000-4000-8000-000000000002","50000000-0000-4000-8000-000000000004"]}',gen_random_uuid(),now())$$,'reorder succeeds and ignores main/inbox/foreign tasks');
select is((select sort_order from public.tasks where id='50000000-0000-4000-8000-000000000006'),0,'first reordered task has position zero');
select is((select sort_order from public.tasks where id='50000000-0000-4000-8000-000000000005'),1,'second reordered task has position one');
select is((select sort_order from public.tasks where id='50000000-0000-4000-8000-000000000001'),10,'main task position is not changed by reorder');
select is((select sort_order from public.tasks where id='50000000-0000-4000-8000-000000000002'),20,'inbox position is not changed by reorder');
select is((public.today_snapshot('2025-01-08')->'tasks'->1->>'id'),'50000000-0000-4000-8000-000000000006','snapshot order keeps main first and applies manual ordering');
select lives_ok($$select public.today_write('2025-01-08','task_main','{"id":"50000000-0000-4000-8000-000000000005"}',gen_random_uuid(),now())$$,'valid Today task can become main');
select is((select count(*) from public.tasks where date='2025-01-08' and list='today' and is_main),1::bigint,'valid promotion leaves exactly one main');
select is((select is_main from public.tasks where id='50000000-0000-4000-8000-000000000005'),true,'requested task becomes main');
reset role;
select is((select sort_order from public.tasks where id='50000000-0000-4000-8000-000000000004'),40,'reorder did not change another user task');
select * from finish();
rollback;
