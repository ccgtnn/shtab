begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Fictional identities only. All test writes roll back.
insert into auth.users(id,email) values
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','person-a@example.invalid'),
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','person-b@example.invalid');
insert into public.settings(user_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
insert into public.days(user_id,date,mood) values
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2025-01-01',5),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','2025-01-01',6);
insert into public.sleep(user_id,date,tz) values
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2025-01-01','UTC'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','2025-01-01','UTC');
insert into public.trackers(id,user_id,name,kind,grp) values
('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Таблетка А','check','pills'),
('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Привычка Б','check','habits');
insert into public.tracker_entries(user_id,tracker_id,date,value_bool) values
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','2025-01-01',true),
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','2025-01-01',false);
insert into public.actions(user_id,date,text,kind) values
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2025-01-01','Пример А','good'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','2025-01-01','Пример Б','bad');
insert into public.tasks(user_id,title) values
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Задача А'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Задача Б');

select ok(relrowsecurity,format('%s RLS enabled',relname)) from pg_class where oid in
('public.settings'::regclass,'public.days'::regclass,'public.sleep'::regclass,'public.trackers'::regclass,'public.tracker_entries'::regclass,'public.actions'::regclass,'public.tasks'::regclass);
select is(count(*)::integer,0,'no DELETE or ALL policies') from pg_policies where schemaname='public'
and tablename in ('settings','days','sleep','trackers','tracker_entries','actions','tasks') and cmd in ('DELETE','ALL');
select col_not_null('public','trackers','impact','tracker impact is required');
select is((select impact from public.trackers where id='11111111-1111-4111-8111-111111111111'),1::smallint,'omitted tracker impact defaults to 1');
select throws_ok($$insert into public.trackers(user_id,name,kind,grp,impact) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Пример','check','habits',null)$$,'23502',null,'explicit null tracker impact is rejected');
select lives_ok($$update public.trackers set impact=0 where id='11111111-1111-4111-8111-111111111111'$$,'zero impact remains valid');
select throws_ok($$update public.trackers set impact=4 where id='11111111-1111-4111-8111-111111111111'$$,'23514',null,'impact outside -3..3 is rejected');

set local role anon;
select throws_ok(format('select * from public.%I',t),'42501',null,format('anon cannot read %s',t))
from unnest(array['settings','days','sleep','trackers','tracker_entries','actions','tasks']) t;
select throws_ok(format('insert into public.%I default values',t),'42501',null,format('anon cannot insert %s',t))
from unnest(array['settings','days','sleep','trackers','tracker_entries','actions','tasks']) t;
select throws_ok(format('update public.%I set source=%L',t,'forbidden'),'42501',null,format('anon cannot update %s',t))
from unnest(array['settings','days','sleep','trackers','tracker_entries','actions','tasks']) t;
select throws_ok(format('delete from public.%I',t),'42501',null,format('anon cannot delete %s',t))
from unnest(array['settings','days','sleep','trackers','tracker_entries','actions','tasks']) t;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',true);
select results_eq(format('select count(*) from public.%I',t),'values (1::bigint)',format('A sees only own %s',t))
from unnest(array['settings','days','sleep','trackers','tracker_entries','actions','tasks']) t;
select throws_ok(format('delete from public.%I',t),'42501',null,format('authenticated cannot delete %s',t))
from unnest(array['settings','days','sleep','trackers','tracker_entries','actions','tasks']) t;
select lives_ok($$update public.settings set source='test-own'$$,'settings remain writable');
select throws_ok(format('insert into public.%I default values',t),'42501',null,format('authenticated cannot insert %s',t))
from unnest(array['days','sleep','trackers','tracker_entries','actions','tasks']) t;
select throws_ok(format('update public.%I set source=%L',t,'forbidden'),'42501',null,format('authenticated cannot update %s',t))
from unnest(array['days','sleep','trackers','tracker_entries','actions','tasks']) t;
select throws_ok($$insert into public.days(user_id,date) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','2025-01-02')$$,'42501',null,'cannot insert for another user');
select throws_ok($$update public.days set user_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$,'42501',null,'cannot transfer ownership');
select throws_ok($$update public.days set notes='forbidden' where user_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$,'42501',null,'foreign UPDATE is forbidden');
select throws_ok($$insert into public.tracker_entries(tracker_id,date) values ('22222222-2222-4222-8222-222222222222','2025-01-02')$$,'42501',null,'direct tracker entry write is forbidden');

select is(public.logical_date('2025-01-02 01:30:00+05','Asia/Yekaterinburg',4),'2025-01-01'::date,'01:30 belongs to previous day');
select is(public.logical_date('2025-01-02 04:00:00+05','Asia/Yekaterinburg',4),'2025-01-02'::date,'04:00 begins new day');
select is(public.logical_date('2025-01-01 20:30:00+00','Asia/Yekaterinburg'),'2025-01-01'::date,'default boundary is 04:00');
select is(public.logical_date('2025-03-30 02:30:00+00','Europe/Berlin',4),'2025-03-30'::date,'boundary follows local time across DST');
select throws_ok($$select public.logical_date(now(),'UTC',24)$$,'22023',null,'invalid boundary rejected');

reset role; -- Constraint checks run as the test owner, RPC access is covered separately.
select throws_ok($$insert into public.days(date) values ('2025-01-01')$$,'23505',null,'duplicate active day rejected');
update public.days set deleted_at=now() where date='2025-01-01' and user_id=auth.uid();
select lives_ok($$insert into public.days(date) values ('2025-01-01')$$,'can recreate soft-deleted day');
select throws_ok($$insert into public.sleep(date,tz) values ('2025-01-01','UTC')$$,'23505',null,'duplicate main sleep rejected');
update public.sleep set deleted_at=now() where user_id=auth.uid();
select lives_ok($$insert into public.sleep(date,tz) values ('2025-01-01','UTC')$$,'can recreate soft-deleted main sleep');
select lives_ok($$insert into public.sleep(date,tz,is_main) values ('2025-01-01','UTC',false),('2025-01-01','UTC',false)$$,'multiple naps allowed');
select throws_ok($$insert into public.tracker_entries(tracker_id,date) values ('11111111-1111-4111-8111-111111111111','2025-01-01')$$,'23505',null,'duplicate active entry rejected');
update public.tracker_entries set deleted_at=now() where user_id=auth.uid();
select lives_ok($$insert into public.tracker_entries(tracker_id,date) values ('11111111-1111-4111-8111-111111111111','2025-01-01')$$,'can recreate soft-deleted entry');
insert into public.actions(date,text,kind,external_id,deleted_at) values ('2025-01-02','Импорт А','good','fictional-import-a',now());
select throws_ok($$insert into public.actions(date,text,kind,external_id) values ('2025-01-02','Импорт А','good','fictional-import-a')$$,'23505',null,'external id stays unique after soft delete');
select throws_ok($$insert into public.days(date,mood) values ('2025-01-03',11)$$,'23514',null,'rating outside 1–10 rejected');
select throws_ok($$insert into public.trackers(name,kind,grp,schedule_days) values ('Пример','check','habits',array[8]::smallint[])$$,'23514',null,'weekday outside 1–7 rejected');
select is((select user_id from public.days where deleted_at is null and user_id=auth.uid()),'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'user_id defaults to auth.uid()');
select is((select day_boundary_hour from public.settings where user_id=auth.uid()),4::smallint,'default day boundary');
select is((select target_weight from public.settings where user_id=auth.uid()),80.0::numeric,'default target weight');
reset role;

select results_eq(format('select source from public.%I where user_id=%L',t,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),'values (''site''::text)',format('B %s unchanged',t))
from unnest(array['settings','days','sleep','trackers','tracker_entries','actions','tasks']) t;
select is((select notes from public.days where user_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),null::text,'foreign row unchanged');
update public.tasks set updated_at='2000-01-01' where user_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select is((select updated_at from public.tasks where user_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),now(),'updated_at trigger runs');

set local role authenticated;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
select set_config('request.jwt.claims','{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}',true);
select results_eq(format('select count(*) from public.%I',t),'values (1::bigint)',format('B sees only own %s',t))
from unnest(array['settings','days','sleep','trackers','tracker_entries','actions','tasks']) t;
reset role;
select * from finish();
rollback;
