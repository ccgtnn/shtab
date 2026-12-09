begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email) values
 ('a2392222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','reps-a@example.invalid'),
 ('b2392222-bbbb-4bbb-8bbb-bbbbbbbbbbbb','reps-b@example.invalid');
insert into public.settings(user_id,timezone,day_boundary_hour) values
 ('a2392222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','UTC',4),('b2392222-bbbb-4bbb-8bbb-bbbbbbbbbbbb','UTC',4);
create function pg_temp.day() returns date language sql stable as $$select public.logical_date(now(),'UTC',4)$$;
create function pg_temp.claim(k text,r numeric,d date default pg_temp.day(),id uuid default gen_random_uuid(),v bigint default null) returns jsonb language sql as $$
 select public.game_write(jsonb_build_object('expected_version',coalesce(v,(select version from public.game_saves where user_id=auth.uid()),0),
 'schema_version',25,'state','{}'::jsonb,'claims',jsonb_build_array(jsonb_build_object('key',k||':'||d::text,'day',d,'ratio',r)),'sessions','[]'::jsonb),id,now());
$$;
create function pg_temp.reps(k text,n integer,d date default pg_temp.day()) returns jsonb language sql as $$
 select public.gym_bodyweight_write(d,'set',jsonb_build_object('exercise',k,'reps',n),gen_random_uuid(),now());
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','a2392222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select set_config('request.jwt.claims','{"sub":"a2392222-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',true);
select is(public.game_status()->>'unclaimed_count','0','empty rewards');
select pg_temp.reps('pushups',20);
select pg_temp.reps('squats',15);
select pg_temp.reps('pushups',10,pg_temp.day()-1);
select is(public.game_feed()->'today'->>'pushups','20','new pushups in feed');
select is(public.game_feed()->'today'->>'squats','15','new squats in feed');
select is(public.game_feed()->'yesterday'->>'pushups','10','yesterday repetitions');
select is(public.game_feed()->'today'->>'workout_done','false','bodyweight is not strength');
select is(public.game_status()->>'unclaimed_count','3','each outstanding exercise/day counted');
select lives_ok($$select pg_temp.claim('pushups',0.1,pg_temp.day(),'12392222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',0)$$,'20 accepted');
select lives_ok($$select pg_temp.claim('pushups',0.1,pg_temp.day(),'12392222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',0)$$,'same receipt retry accepted once');
select is(public.game_status()->>'unclaimed_count','2','claimed exercise disappears from counter');
select throws_ok($$select pg_temp.claim('pushups',0.1)$$,'P0422','claim_rejected:Invalid repetitions claim ratio','new receipt cannot repeat ratio');
select throws_ok($$select pg_temp.claim('pushups',0.2)$$,'P0422','claim_rejected:Invalid repetitions claim ratio','inflated count');
select pg_temp.reps('pushups',35);
select is(public.game_status()->>'unclaimed_count','3','top-up reappears');
select lives_ok($$select pg_temp.claim('pushups',0.175)$$,'35 accepted');
select pg_temp.reps('pushups',10);
select throws_ok($$select pg_temp.claim('pushups',0.18)$$,'P0422','claim_rejected:Invalid repetitions claim ratio','correction below paid blocks new award');
select pg_temp.reps('pushups',36);
select lives_ok($$select pg_temp.claim('pushups',0.18)$$,'new high accepted');
select throws_ok($$select pg_temp.claim('squats',0.0025)$$,'P0422','claim_rejected:Invalid repetitions claim ratio','fractional repetition rejected');
select throws_ok($$select pg_temp.claim('squats',1.005)$$,'P0422','claim_rejected:Invalid repetitions claim ratio','over limit rejected');
select pg_temp.reps('squats',250,pg_temp.day()-1);
select lives_ok($$do $body$ begin for n in 1..200 loop perform pg_temp.claim('squats',n::numeric/200,pg_temp.day()-1); end loop; end $body$ $$,'all integer repetitions through 200 accepted exactly');
select throws_ok($$select pg_temp.claim('squats',1,pg_temp.day()-1)$$,'P0422','claim_rejected:Invalid repetitions claim ratio','250 does not allow another payout after 200');
select set_config('request.jwt.claim.sub','b2392222-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
select set_config('request.jwt.claims','{"sub":"b2392222-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}',true);
select is(public.game_feed()->'today'->>'pushups','0','other owner sees no repetitions');
select throws_ok($$select pg_temp.claim('pushups',0.1)$$,'P0422','claim_rejected:Invalid repetitions claim ratio','other owner cannot claim repetitions');
select set_config('request.jwt.claim.sub','a2392222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select set_config('request.jwt.claims','{"sub":"a2392222-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","client_id":"reps-ai"}',true);
select throws_ok($$select pg_temp.claim('pushups',1)$$,'42501','AI connections are read-only','AI write denied');
select throws_ok($$select public.game_feed()$$,'42501','AI connections are read-only','AI feed denied');
select set_config('request.jwt.claims','{"sub":"a2392222-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',true);
select pg_temp.reps('pushups',0);
select public.gym_write(pg_temp.day(),'save_workout','{"expected_version":0,"exercises":[{"exercise_id":"00000000-0000-4000-8000-000000000005","weight_kg":null,"reps":[20,8]}]}',gen_random_uuid(),now());
select is(public.game_feed()->'today'->>'pushups','0','legacy workout sets do not enter repetition feed');
select is(public.game_feed()->'today'->>'workout_done','true','strength fact retained');
select lives_ok($$select public.game_write(jsonb_build_object('expected_version',(select version from public.game_saves where user_id=auth.uid()),'schema_version',25,'state','{}'::jsonb,'claims',jsonb_build_array(jsonb_build_object('key','barbell:'||pg_temp.day()::text,'day',pg_temp.day())),'sessions','[]'::jsonb),gen_random_uuid(),now())$$,'strength claim retained without ratio');
select * from finish();
rollback;
