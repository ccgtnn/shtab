begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
-- Isolated facts and a fixed clock keep the protocol tests independent of CI dates.
create or replace function public.shtab_clock()
returns table(user_id uuid,timezone text,boundary integer,target_bedtime time,local_now timestamp,today date)
language sql stable security invoker set search_path='' as $$
 select auth.uid(),'UTC'::text,4,time '23:00',timestamp '2026-12-09 12:00',date '2026-12-09';
$$;
create or replace function private.game_day(p_day date,p_timezone text,p_boundary integer,p_target time)
returns jsonb language sql stable security invoker set search_path='' as $$
 with fact as (select jsonb_build_object('day',p_day,'sleep_logged',false,'bed_before_target',false,'wake_before_target',false,
  'workout_done',false,'workout_is_pr',false,'main_task_done',false,
  'habits_done',0,'habits_total',0,'habits_points_done',0,'habits_points_total',0)
 ||coalesce(nullif(current_setting(case when p_day=date '2026-12-09' then 'test.claim_today' else 'test.claim_yesterday' end,true),''),'{}')::jsonb as value)
 select case when current_setting('test.omit_pr',true)='yes' then value-'workout_is_pr' else value end from fact;
$$;
create or replace function private.game_sleep_week(p_day date,p_timezone text,p_boundary integer,p_target time)
returns integer language sql stable security invoker set search_path='' as $$
 select coalesce((private.game_day(p_day,p_timezone,p_boundary,p_target)->>'sleep_week')::integer,0);
$$;
create or replace function private.game_sleep_streak(p_day date,p_timezone text,p_boundary integer,p_target time)
returns integer language sql stable security invoker set search_path='' as $$
 select coalesce((private.game_day(p_day,p_timezone,p_boundary,p_target)->>'sleep_streak')::integer,0);
$$;
insert into auth.users(id,email) values
 ('a2402222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','claim-audit-a@example.invalid'),
 ('b2402222-bbbb-4bbb-8bbb-bbbbbbbbbbbb','claim-audit-b@example.invalid');
insert into public.settings(user_id,timezone,day_boundary_hour,target_bedtime,target_wake) values
 ('a2402222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','UTC',4,'23:00','09:00'),
 ('b2402222-bbbb-4bbb-8bbb-bbbbbbbbbbbb','UTC',4,'23:00','09:00');
create function pg_temp.fact(value jsonb) returns void language plpgsql as $$begin perform set_config('test.claim_today',value::text,true); end$$;
create function pg_temp.commit_claims(claims jsonb,modern boolean default true) returns jsonb language sql as $$
 select public.game_write(jsonb_build_object('expected_version',coalesce((select version from public.game_saves where user_id=auth.uid()),0),
  'schema_version',28,'state','{"audit":true}'::jsonb,'claims',claims,'sessions','[]'::jsonb)
  ||case when modern then '{"sleep_rules_version":2}'::jsonb else '{}'::jsonb end,gen_random_uuid(),now());
$$;
create function pg_temp.claim(prefix text,d date default '2026-12-09',ratio numeric default null,modern boolean default true) returns jsonb language sql as $$
 select pg_temp.commit_claims(jsonb_build_array(jsonb_build_object('key',prefix||':'||d::text,'day',d)
  ||case when ratio is null then '{}'::jsonb else jsonb_build_object('ratio',ratio) end),modern);
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','a2402222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select set_config('request.jwt.claims','{"sub":"a2402222-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',true);
select pg_temp.fact('{"sleep_logged":true,"wake_before_target":false}');
select is(public.game_status()->>'unclaimed_count','0','sleep logged without timely wake creates no phantom reward');
select pg_temp.fact('{"sleep_logged":false,"bed_before_target":true}');
select is(public.game_status()->>'unclaimed_count','0','bed target without logged sleep creates no phantom reward');
select pg_temp.fact('{"sleep_logged":true,"wake_before_target":true}');
select is(public.game_status()->>'unclaimed_count','1','timely wake with logged sleep earns sleep');
select pg_temp.fact('{"sleep_logged":true,"bed_before_target":true}');
select is(public.game_status()->>'unclaimed_count','1','logged sleep and bedtime target earns bedtime');
select pg_temp.fact('{"sleep_logged":true,"bed_before_target":true,"wake_before_target":true}');
select is(public.game_status()->>'unclaimed_count','3','ideal night earns both targets and ideal chest');

-- Every simple claim is checked against the same day facts as the badge.
select pg_temp.fact('{}');
select throws_ok($$select pg_temp.claim('sleep')$$,'P0422','claim_rejected:Reward not earned for this day','sleep: false facts rejected');
select pg_temp.fact('{"sleep_logged":true,"wake_before_target":true}');
select lives_ok($$select pg_temp.claim('sleep')$$,'sleep: true facts accepted');
select pg_temp.fact('{}');
select throws_ok($$select pg_temp.claim('bedtime')$$,'P0422','claim_rejected:Reward not earned for this day','bedtime: false facts rejected');
select pg_temp.fact('{"sleep_logged":true,"bed_before_target":true}');
select lives_ok($$select pg_temp.claim('bedtime')$$,'bedtime: true facts accepted');
select pg_temp.fact('{}');
select throws_ok($$select pg_temp.claim('barbell')$$,'P0422','claim_rejected:Reward not earned for this day','barbell: false facts rejected');
select pg_temp.fact('{"workout_done":true}');
select lives_ok($$select pg_temp.claim('barbell')$$,'barbell: true facts accepted');
select pg_temp.fact('{}');
select throws_ok($$select pg_temp.claim('main-task')$$,'P0422','claim_rejected:Reward not earned for this day','main-task: false facts rejected');
select pg_temp.fact('{"main_task_done":true}');
select lives_ok($$select pg_temp.claim('main-task')$$,'main-task: true facts accepted');
select pg_temp.fact('{}');
select throws_ok($$select pg_temp.claim('chest-barbell')$$,'P0422','claim_rejected:Reward not earned for this day','chest-barbell: false facts rejected');
select pg_temp.fact('{"workout_done":true}');
select lives_ok($$select pg_temp.claim('chest-barbell')$$,'chest-barbell: true facts accepted');
select pg_temp.fact('{}');
select throws_ok($$select pg_temp.claim('chest-main-task')$$,'P0422','claim_rejected:Reward not earned for this day','chest-main-task: false facts rejected');
select pg_temp.fact('{"main_task_done":true}');
select lives_ok($$select pg_temp.claim('chest-main-task')$$,'chest-main-task: true facts accepted');
select pg_temp.fact('{"sleep_logged":true,"wake_before_target":true}');
select throws_ok($$select pg_temp.claim('sleep')$$,'P0422','claim_rejected:game_claim_already_used','duplicate simple reward uses the stable rejection code');
select pg_temp.fact('{"workout_done":true,"workout_is_pr":false}');
select throws_ok($$select pg_temp.claim('barbell-pr')$$,'P0422','claim_rejected:Reward not earned for this day','false PR fact rejected');
select pg_temp.fact('{"workout_done":true,"workout_is_pr":true}');
select lives_ok($$select pg_temp.claim('barbell-pr')$$,'present true PR fact accepted');
select throws_ok($$select pg_temp.commit_claims('[{"key":"sleep:2026-12-09","day":"not-a-date"}]')$$,'P0422','claim_rejected:Invalid game claim value','bad date cast is a claim rejection');
select throws_ok($$select pg_temp.commit_claims('[{"key":"sleep:2026-12-08","day":"2026-12-09"}]')$$,'P0422','claim_rejected:Invalid game claim day or key','key/day mismatch uses the stable code');
select throws_ok($$select pg_temp.commit_claims('[{"key":"sleep:2026-12-10","day":"2026-12-10"}]')$$,'P0422','claim_rejected:Invalid game claim day or key','future claims rejected');
select throws_ok($$select pg_temp.commit_claims('[{"key":7,"day":"2026-12-09"}]')$$,'P0422','claim_rejected:Invalid game claim','bad claim shape uses the stable code');
select pg_temp.fact('{"habits_points_total":2,"habits_points_done":1}');
select lives_ok($$select pg_temp.claim('habits',date '2026-12-09',0.5)$$,'earned habits ratio accepted');
select throws_ok($$select pg_temp.claim('habits',date '2026-12-09',0.75)$$,'P0422','claim_rejected:Invalid habits claim ratio','excess habits ratio rejected');
select throws_ok($$select pg_temp.claim('habits',date '2026-12-09',0.5)$$,'P0422','claim_rejected:Invalid habits claim ratio','repeated ratio rejected');
select throws_ok($$select pg_temp.claim('habits',date '2026-12-08')$$,'P0422','claim_rejected:Habits ratio required','missing ratio has a stable rejection');
reset role;
insert into public.gym_bodyweight(user_id,date,kind,reps) values
 ('a2402222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2026-12-09','pushups',250),
 ('a2402222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2026-12-09','squats',200);
set local role authenticated;
select lives_ok($$select pg_temp.claim('pushups',date '2026-12-09',1)$$,'200 paid reps accepted even if 250 were done');
select lives_ok($$select pg_temp.claim('squats',date '2026-12-09',1)$$,'200 squats accepted');
select throws_ok($$select pg_temp.claim('pushups',date '2026-12-09',1.25)$$,'P0422','claim_rejected:Invalid repetitions claim ratio','more than 200 repetitions cannot be paid');
select throws_ok($$select pg_temp.claim('squats',date '2026-12-08',0.0025)$$,'P0422','claim_rejected:Invalid repetitions claim ratio','fractional repetition rejected');
-- Training has no Shtab facts: the unique claim key prevents duplicate rewards.
select pg_temp.fact('{}');
select lives_ok($$select pg_temp.claim('training-morning')$$,'today morning training accepted without Shtab facts');
select lives_ok($$select pg_temp.claim('training-evening-2')$$,'today second evening training accepted without Shtab facts');
select throws_ok($$select pg_temp.claim('training-morning')$$,'P0422','claim_rejected:game_claim_already_used','training reward cannot be claimed twice');
select throws_ok($$select pg_temp.claim('training-night')$$,'P0422','claim_rejected:Unknown game claim prefix','unknown training zone rejected');
select throws_ok($$select pg_temp.claim('future-reward')$$,'P0422','claim_rejected:Unknown game claim prefix','unknown prefix rejected');
select throws_ok($$select pg_temp.claim('sleep-week-6')$$,'P0422','claim_rejected:Unknown game claim prefix','unknown weekly threshold prefix rejected');
select throws_ok($$select pg_temp.claim('sleep-week-03')$$,'P0422','claim_rejected:Unknown game claim prefix','noncanonical weekly prefix rejected');
select set_config('test.claim_yesterday','{"workout_done":true}',true);
select set_config('test.omit_pr','yes',true);
select lives_ok($$select pg_temp.claim('barbell-pr',date '2026-12-08')$$,'legacy feed without PR fact retains its old behavior');
select set_config('test.omit_pr','no',true);
select pg_temp.fact('{}');
select throws_ok($$select pg_temp.claim('chest-ideal-sleep',date '2026-12-09',null,false)$$,'P0422','claim_rejected:Ideal sleep requires bedtime and wake targets','ideal sleep checked even without sleep_rules_version');
select throws_ok($$select pg_temp.claim('sleep-streak',date '2026-12-09',null,false)$$,'P0422','claim_rejected:Ideal sleep requires bedtime and wake targets','legacy streak checked even without sleep_rules_version');
select pg_temp.fact('{"sleep_logged":true,"bed_before_target":true,"wake_before_target":false,"sleep_streak":3}');
select throws_ok($$select pg_temp.claim('chest-ideal-sleep',date '2026-12-09',null,false)$$,'P0422','claim_rejected:Ideal sleep requires bedtime and wake targets','legacy ideal claim cannot bypass the wake target');
select pg_temp.fact('{"sleep_logged":true,"bed_before_target":true,"wake_before_target":true,"sleep_streak":2}');
select throws_ok($$select pg_temp.claim('sleep-streak',date '2026-12-09',null,false)$$,'P0422','claim_rejected:Ideal sleep requires bedtime and wake targets','legacy streak must be an earned milestone');
select pg_temp.fact('{"sleep_logged":true,"bed_before_target":true,"wake_before_target":true,"sleep_streak":3,"sleep_week":7}');
select lives_ok($$select pg_temp.claim('chest-ideal-sleep',date '2026-12-09',null,false)$$,'earned legacy ideal claim accepted without mutating its payload');
select lives_ok($$select pg_temp.claim('sleep-streak',date '2026-12-09',null,false)$$,'earned legacy milestone accepted');
select lives_ok($$select pg_temp.claim('sleep-week-3')$$,'weekly 3 accepted');
select lives_ok($$select pg_temp.claim('sleep-week-5')$$,'weekly 5 accepted');
select lives_ok($$select pg_temp.claim('sleep-week-7')$$,'weekly 7 accepted');
select set_config('test.claim_yesterday','{"sleep_logged":true,"bed_before_target":true,"wake_before_target":true,"sleep_week":7}',true);
select throws_ok($$select pg_temp.claim('sleep-week-3',date '2026-12-08')$$,'P0422','claim_rejected:Sleep week threshold already claimed','weekly milestone cannot be paid again on another day');
select set_config('test.claim_yesterday','{}',true);
select throws_ok($$select pg_temp.claim('sleep-week-7',date '2026-12-08')$$,'P0422','claim_rejected:Sleep week threshold not earned','weekly milestone checks the requested day');
select pg_temp.fact('{"sleep_logged":true,"bed_before_target":true,"wake_before_target":true}');
select throws_ok($$select pg_temp.claim('sleep',date '2026-12-08',0.5)$$,'P0422','claim_rejected:Reward not earned for this day','fact check happens before malformed ratio for an unearned day');
select set_config('request.jwt.claim.sub','b2402222-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
select set_config('request.jwt.claims','{"sub":"b2402222-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}',true);
select throws_ok($$select pg_temp.claim('pushups',date '2026-12-09',0.1)$$,'P0422','claim_rejected:Invalid repetitions claim ratio','another owner cannot claim the first owner repetitions');
select is((select count(*) from public.game_claims),0::bigint,'other owner cannot read first owner claims');
select set_config('test.audit_payload',jsonb_build_object('expected_version',0,'schema_version',28,'state','{"owner_b":true}'::jsonb,
 'claims',jsonb_build_array(jsonb_build_object('key','sleep:2026-12-09','day','2026-12-09')),'sessions','[]'::jsonb)::text,true);
select is(public.game_write(current_setting('test.audit_payload')::jsonb,'24000000-0000-4000-8000-000000000001',timestamp with time zone '2026-12-09 12:00Z')->>'version','1','other owner earns their own same-named reward');
select pg_temp.fact('{}');
select is(public.game_write(current_setting('test.audit_payload')::jsonb,'24000000-0000-4000-8000-000000000001',timestamp with time zone '2026-12-09 12:00Z')->>'version','1','exact receipt retry returns original acknowledgement even after facts change');
select set_config('request.jwt.claims','{"sub":"b2402222-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated","client_id":"audit-test-ai"}',true);
select throws_ok($$select pg_temp.claim('main-task')$$,'42501','AI connections are read-only','AI write guard preserved');
select throws_ok($$select public.game_status()$$,'42501','AI connections are read-only','AI status guard preserved');

select * from finish();
rollback;
