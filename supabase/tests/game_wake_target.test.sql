begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email) values
 ('a2282222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','wake-a@example.invalid'),
 ('b2282222-bbbb-4bbb-8bbb-bbbbbbbbbbbb','wake-b@example.invalid');
insert into public.settings(user_id,timezone,day_boundary_hour,target_bedtime) values
 ('a2282222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Asia/Yekaterinburg',4,'23:00'),
 ('b2282222-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Asia/Yekaterinburg',4,'23:00');
select is((select target_wake from public.settings where user_id='a2282222-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),time '09:00','default inclusive wake goal');
create function pg_temp.d(n integer default 0) returns date language sql stable as $$
 select public.logical_date(now(),'Asia/Yekaterinburg',4)+n $$;
create function pg_temp.write_claim(v bigint,prefix text,modern boolean default true,k uuid default gen_random_uuid()) returns jsonb language sql as $$
 select public.game_write(jsonb_build_object('expected_version',v,'schema_version',20,
  'state','{}'::jsonb,'claims',jsonb_build_array(jsonb_build_object('key',prefix||':'||pg_temp.d(),'day',pg_temp.d())),
  'sessions','[]'::jsonb)||case when modern then '{"sleep_rules_version":2}'::jsonb else '{}'::jsonb end,k,now()) $$;
insert into public.sleep(user_id,date,bed_at,wake_at,tz)
 select 'a2282222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',pg_temp.d(),
 (pg_temp.d(-1)+time '23:00') at time zone 'Asia/Yekaterinburg',
 (pg_temp.d()+time '09:00') at time zone 'Asia/Yekaterinburg','Asia/Yekaterinburg';
set local role authenticated;
select set_config('request.jwt.claim.sub','a2282222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select set_config('request.jwt.claims','{"sub":"a2282222-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',true);
select is(public.game_feed()->'today'->>'wake_before_target','true','09:00 inclusive in local zone');
select is(public.game_feed()->'today'->>'bed_before_target','true','23:00 inclusive');
select is(public.game_feed()->'today'->>'sleep_streak','1','both targets make an ideal night');
select is(public.game_feed()->'settings'->>'target_wake','09:00:00','feed contains configured wake goal');
select lives_ok($$select pg_temp.write_claim(0,'chest-ideal-sleep')$$,'server accepts both targets');
select throws_ok($$select pg_temp.write_claim(1,'sleep-streak')$$,'P0422',null,'one night is not a streak milestone');
reset role;
update public.sleep set wake_at=(pg_temp.d()+time '09:01') at time zone 'Asia/Yekaterinburg'
 where user_id='a2282222-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local role authenticated;
select is(public.game_feed()->'today'->>'wake_before_target','false','09:01 misses wake');
select is(public.game_feed()->'today'->>'bed_before_target','true','only bedtime remains true');
select is(public.game_feed()->'today'->>'sleep_streak','0','late wake breaks ideal streak');
select throws_ok($$select pg_temp.write_claim(1,'chest-ideal-sleep')$$,'P0422',null,'server rejects late wake before duplicate check');
select is((select count(*) from public.game_claims where key='chest-ideal-sleep:'||pg_temp.d()),1::bigint,'previously granted award retained');
select lives_ok($$select pg_temp.write_claim(1,'bedtime')$$,'ordinary bedtime reward still accepted after late wake');
reset role;
update public.sleep set bed_at=(pg_temp.d(-1)+time '23:01') at time zone 'Asia/Yekaterinburg',
 wake_at=(pg_temp.d()+time '09:00') at time zone 'Asia/Yekaterinburg'
 where user_id='a2282222-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local role authenticated;
select is(public.game_feed()->'today'->>'bed_before_target','false','23:01 misses bedtime');
select is(public.game_feed()->'today'->>'wake_before_target','true','only wake remains true');
select is(public.game_feed()->'today'->>'sleep_streak','0','wake alone not ideal');
select throws_ok($$select pg_temp.write_claim(2,'sleep-streak')$$,'P0422',null,'server rejects wake alone');
select lives_ok($$select pg_temp.write_claim(2,'sleep')$$,'ordinary sleep reward unchanged');
reset role;
update public.sleep set bed_at=(pg_temp.d(-1)+time '23:00') at time zone 'Asia/Yekaterinburg'
 where user_id='a2282222-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
insert into public.sleep(user_id,date,bed_at,wake_at,tz)
 select 'a2282222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',pg_temp.d(n),
 (pg_temp.d(n-1)+time '23:00') at time zone 'Asia/Yekaterinburg',
 (pg_temp.d(n)+time '09:00') at time zone 'Asia/Yekaterinburg','Asia/Yekaterinburg'
 from generate_series(-2,-1) n;
set local role authenticated;
select is(public.game_feed()->'today'->>'sleep_streak','3','three inclusive ideal nights');
select lives_ok($$select pg_temp.write_claim(3,'sleep-streak')$$,'server accepts third-night milestone');
reset role;
insert into public.sleep(user_id,date,bed_at,wake_at,tz)
 select 'a2282222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',pg_temp.d(n),
 (pg_temp.d(n-1)+time '23:00') at time zone 'Asia/Yekaterinburg',
 (pg_temp.d(n)+time '09:00') at time zone 'Asia/Yekaterinburg','Asia/Yekaterinburg'
 from generate_series(-5,-3) n;
set local role authenticated;
select is(public.game_feed()->'today'->>'sleep_streak','6','six inclusive ideal nights');
select is(public.game_feed()->'yesterday'->>'sleep_streak','5','yesterday uses its own chain');
reset role;
-- A separate owner verifies sixth-night acceptance and that foreign data never leaks.
insert into public.sleep(user_id,date,bed_at,wake_at,tz)
 select 'b2282222-bbbb-4bbb-8bbb-bbbbbbbbbbbb',pg_temp.d(n),
 (pg_temp.d(n-1)+time '23:00') at time zone 'Asia/Yekaterinburg',
 (pg_temp.d(n)+time '09:00') at time zone 'Asia/Yekaterinburg','Asia/Yekaterinburg'
 from generate_series(-5,0) n;
set local role authenticated;
select set_config('request.jwt.claim.sub','b2282222-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
select set_config('request.jwt.claims','{"sub":"b2282222-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}',true);
select is((public.game_status()->>'unclaimed_count')::integer,6+(
 select count(*)::integer from (
  select distinct date_trunc('week',(f->>'day')::date::timestamp)::date week_start,n
  from jsonb_array_elements(jsonb_build_array(public.game_feed()->'today',public.game_feed()->'yesterday')) f
  cross join (values(3),(5),(7)) b(n) where (f->>'sleep_week')::integer>=n
 ) earned),'status includes regular and distinct weekly rewards');
select lives_ok($$select pg_temp.write_claim(0,'sleep-streak')$$,'server accepts sixth-night milestone');
select is((select count(*) from public.sleep where user_id='a2282222-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),0::bigint,'foreign sleep rows hidden');
select is((select count(*) from public.settings where user_id='a2282222-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),0::bigint,'foreign settings hidden');
update public.settings set target_wake='12:00' where user_id='a2282222-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
reset role;
select is((select target_wake from public.settings where user_id='a2282222-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),time '09:00','foreign update changed no rows');
update public.settings set target_wake='08:59' where user_id='b2282222-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
set local role authenticated;
select is(public.game_feed()->'today'->>'wake_before_target','false','custom wake target used');
select is(public.game_feed()->'today'->>'sleep_streak','0','custom goal applied to streak');
-- Frozen legacy payloads are unchanged, but all envelopes now validate current facts.
select throws_ok($$select pg_temp.write_claim(1,'chest-ideal-sleep',false,'22800000-0000-4000-8000-000000000001')$$,'P0422',null,'legacy queued award requires both targets');
select throws_ok($$select pg_temp.write_claim(1,'chest-ideal-sleep',false,'22800000-0000-4000-8000-000000000001')$$,'P0422',null,'unchanged legacy retry still validates facts');
select lives_ok($$select public.game_write('{"expected_version":1,"schema_version":20,"state":{},"claims":[],"sessions":[],"sleep_rules_version":2}',gen_random_uuid(),now())$$,'subsequent modern queue commit is not blocked');
select throws_ok($$select pg_temp.write_claim(2,'chest-ideal-sleep')$$,'P0422',null,'modern claims require current two-target rule');
select set_config('request.jwt.claims','{"sub":"b2282222-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated","client_id":"wake-ai"}',true);
select throws_ok($$select public.game_feed()$$,'42501','AI connections are read-only','feed OAuth guard retained');
select throws_ok($$select public.game_status()$$,'42501','AI connections are read-only','status OAuth guard retained');
select throws_ok($$select pg_temp.write_claim(3,'sleep')$$,'42501','AI connections are read-only','write OAuth guard retained');
reset role;
select ok(not has_function_privilege('authenticated','private.game_day(date,text,integer,time without time zone)','execute'),'private projection not callable');
select ok(not has_function_privilege('anon','public.game_feed()','execute'),'anon feed denied');
select * from finish();
rollback;
