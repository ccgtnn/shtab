begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
-- A transaction-local clock makes Sunday/Monday and New Year tests independent of CI date.
create or replace function public.shtab_clock()
returns table(user_id uuid,timezone text,boundary integer,target_bedtime time,local_now timestamp,today date)
language sql stable security invoker set search_path='' as $$
 select auth.uid(),'UTC'::text,4,time '23:00',
  coalesce(nullif(current_setting('test.game_day',true),''),'2027-01-03')::date+time '12:00',
  coalesce(nullif(current_setting('test.game_day',true),''),'2027-01-03')::date;
$$;
insert into auth.users(id,email) values
 ('a2292222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','weekly-a@example.invalid'),
 ('b2292222-bbbb-4bbb-8bbb-bbbbbbbbbbbb','weekly-b@example.invalid');
insert into public.settings(user_id,timezone,day_boundary_hour,target_bedtime,target_wake) values
 ('a2292222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','UTC',4,'23:00','09:00'),
 ('b2292222-bbbb-4bbb-8bbb-bbbbbbbbbbbb','UTC',4,'23:00','09:00');
create function pg_temp.add_night(d date) returns void language sql as $$
 insert into public.sleep(user_id,date,bed_at,wake_at,tz,is_main)
 values('a2292222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',d,(d-1+time '22:00') at time zone 'UTC',(d+time '08:00') at time zone 'UTC','UTC',true);
$$;
create function pg_temp.claim(prefix text,d date default '2027-01-03',modern boolean default true) returns jsonb language sql as $$
 select public.game_write(jsonb_build_object('expected_version',coalesce((select version from public.game_saves where user_id=auth.uid()),0),
  'schema_version',24,'state','{}'::jsonb,'claims',jsonb_build_array(jsonb_build_object('key',prefix||':'||d::text,'day',d)),
  'sessions','[]'::jsonb)||case when modern then '{"sleep_rules_version":2}'::jsonb else '{}'::jsonb end,gen_random_uuid(),now());
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','a2292222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select set_config('request.jwt.claims','{"sub":"a2292222-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',true);
select is(public.game_feed()->'today'->>'sleep_week','0','empty week');
select ok(public.game_feed()->'today' ? 'sleep_streak','legacy field remains');
reset role;
select pg_temp.add_night('2026-12-28');select pg_temp.add_night('2027-01-03');
set local role authenticated;
select is(public.game_feed()->'today'->>'sleep_week','2','nonconsecutive nights cross New Year');
select throws_ok($$select pg_temp.claim('sleep-week-3')$$,'P0422',null,'3 not earned');
select throws_ok($$select pg_temp.claim('sleep-week-5')$$,'P0422',null,'5 not earned');
select throws_ok($$select pg_temp.claim('sleep-week-7',date '2027-01-03',false)$$,'P0422',null,'7 checked even on legacy envelope');
select throws_ok($$select pg_temp.claim('sleep-week-6')$$,'P0422',null,'unknown threshold rejected');
select throws_ok($$select pg_temp.claim('sleep-week-03')$$,'P0422',null,'noncanonical threshold rejected');
reset role;
select pg_temp.add_night('2026-12-30');select pg_temp.add_night('2027-01-02');
set local role authenticated;
select is(public.game_feed()->'today'->>'sleep_week','4','gaps do not reset the week');
select is(public.game_feed()->'yesterday'->>'sleep_week','3','yesterday counts only through itself');
select is(public.game_status()->>'unclaimed_count','7','3 regular claims per day plus one weekly threshold, not twice');
select lives_ok($$select pg_temp.claim('sleep-week-3')$$,'3 accepted');
select throws_ok($$select pg_temp.claim('sleep-week-3',date '2027-01-02')$$,'P0422',null,'same threshold on another day of same week refused');
reset role;
select pg_temp.add_night('2027-01-01');
set local role authenticated;
select is(public.game_feed()->'today'->>'sleep_week','5','fifth night');
select lives_ok($$select pg_temp.claim('sleep-week-5')$$,'5 accepted');
select lives_ok($$select pg_temp.claim('sleep-streak')$$,'old in-flight streak still accepted under the original rules');
select throws_ok($$select pg_temp.claim('sleep-week-7')$$,'P0422',null,'7 still not earned');
reset role;
select pg_temp.add_night('2026-12-29');select pg_temp.add_night('2026-12-31');
set local role authenticated;
select is(public.game_feed()->'today'->>'sleep_week','7','all seven counted');
select is(public.game_status()->>'unclaimed_count','7','only final weekly threshold outstanding beside regular rewards');
select lives_ok($$select pg_temp.claim('sleep-week-7')$$,'7 accepted');
select throws_ok($$select pg_temp.claim('sleep-week-7')$$,'P0422',null,'7 once per week');
select throws_ok($$select pg_temp.claim('sleep-week-5',date '2027-01-02')$$,'P0422',null,'5 once per week');
select is(public.game_status()->>'unclaimed_count','6','paid thresholds no longer counted');
reset role;
update public.sleep set bed_at='2027-01-03 00:30+00' where user_id='a2292222-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and date='2027-01-03';
set local role authenticated;
select is(public.game_feed()->'today'->>'sleep_week','6','late night excluded');
select throws_ok($$select pg_temp.claim('sleep-week-3')$$,'P0422',null,'current nonideal night refused before duplicate check');
select set_config('test.game_day','2027-01-04',true);
select is(public.game_feed()->'today'->>'sleep_week','0','Monday resets');
select throws_ok($$select pg_temp.claim('sleep-week-3',date '2027-01-04')$$,'P0422',null,'old week does not earn Monday bonus');
select throws_ok($$select pg_temp.claim('sleep-streak',date '2027-01-04',false)$$,'P0422',null,'immutable legacy envelope also requires current sleep facts');
reset role;
select pg_temp.add_night('2027-01-04');select pg_temp.add_night('2027-01-05');select pg_temp.add_night('2027-01-06');
set local role authenticated;
select set_config('test.game_day','2027-01-06',true);
select lives_ok($$select pg_temp.claim('sleep-week-3',date '2027-01-06')$$,'new week can earn threshold again');
select set_config('request.jwt.claim.sub','b2292222-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
select set_config('request.jwt.claims','{"sub":"b2292222-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}',true);
select is(public.game_feed()->'today'->>'sleep_week','0','foreign sleep not counted');
select is((select count(*) from public.sleep where user_id='a2292222-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),0::bigint,'RLS hides foreign rows');
select throws_ok($$select pg_temp.claim('sleep-week-3',date '2027-01-06')$$,'P0422',null,'foreign nights cannot earn a claim');
select set_config('request.jwt.claims','{"sub":"b2292222-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated","client_id":"test-ai"}',true);
select throws_ok($$select public.game_feed()$$,'42501',null,'AI feed denied');
select throws_ok($$select public.game_status()$$,'42501',null,'AI status denied');
select throws_ok($$select pg_temp.claim('sleep-week-3',date '2027-01-06')$$,'42501',null,'AI writes denied');
reset role;
select ok(not has_function_privilege('authenticated','private.game_sleep_week(date,text,integer,time)','execute'),'private helper inaccessible');
select ok(not has_function_privilege('anon','public.game_feed()','execute'),'anon feed denied');
select * from finish();
rollback;
