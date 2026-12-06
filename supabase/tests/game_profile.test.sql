begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email) values
 ('a2525252-aaaa-4aaa-8aaa-aaaaaaaaaaaa','profile-a@example.invalid'),
 ('b2525252-bbbb-4bbb-8bbb-bbbbbbbbbbbb','profile-b@example.invalid'),
 ('c2525252-cccc-4ccc-8ccc-cccccccccccc','profile-c@example.invalid');
insert into public.settings(user_id,timezone,day_boundary_hour,target_bedtime) values
 ('a2525252-aaaa-4aaa-8aaa-aaaaaaaaaaaa','UTC',4,'23:00'),
 ('b2525252-bbbb-4bbb-8bbb-bbbbbbbbbbbb','UTC',4,'23:00'),
 ('c2525252-cccc-4ccc-8ccc-cccccccccccc','UTC',4,'23:00');
create function pg_temp.day(n integer default 0) returns date language sql stable as $$
 select public.logical_date(now(),'UTC',4)+n; $$;
insert into public.game_sessions(id,user_id,day,game,difficulty,q,duration_ms,rank) values
 (gen_random_uuid(),'a2525252-aaaa-4aaa-8aaa-aaaaaaaaaaaa',pg_temp.day(-1),'stroop',70,.8,1000,null),
 (gen_random_uuid(),'a2525252-aaaa-4aaa-8aaa-aaaaaaaaaaaa',pg_temp.day(),'stroop',42,.6,1000,3),
 (gen_random_uuid(),'a2525252-aaaa-4aaa-8aaa-aaaaaaaaaaaa',pg_temp.day(-400),'stroop',10,1,1000,1),
 (gen_random_uuid(),'b2525252-bbbb-4bbb-8bbb-bbbbbbbbbbbb',pg_temp.day(),'tower',100,1,1000,5);
set local role authenticated;
select set_config('request.jwt.claim.sub','a2525252-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select set_config('request.jwt.claims','{"sub":"a2525252-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',true);
select is(jsonb_array_length(public.game_profile()->'days'),2,'only own daily rows within window');
select is((public.game_profile()->'days'->0->>'best_level')::int,70,'legacy null rank maps to rank one');
select is((public.game_profile()->'days'->1->>'best_level')::int,242,'rank three maps to level 242');
select is((public.game_profile()->'totals'->0->>'total_sessions')::int,3,'lifetime count includes history outside window');
select is((public.game_profile()->'totals'->0->>'recent_avg_q')::numeric,.8::numeric,'recent mean');
select is(jsonb_array_length(public.game_profile()->'active_days'),2,'contiguous days only');
select lives_ok('select public.game_profile(7)','minimum days accepted');
select lives_ok('select public.game_profile(365)','maximum days accepted');
select throws_ok('select public.game_profile(6)','22023','Invalid profile days','low bound');
select throws_ok('select public.game_profile(366)','22023','Invalid profile days','high bound');
select throws_ok('select public.game_profile(null)','22023','Invalid profile days','null days rejected');
select lives_ok($$select public.game_write(jsonb_build_object('expected_version',0,'schema_version',1,'state','{}'::jsonb,'claims','[]'::jsonb,'sessions',jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'day',pg_temp.day(),'game','memory','difficulty',15,'rank',3,'q',.9,'duration_ms',1000))),gen_random_uuid(),now())$$,'write accepts rank');
select is((select rank from public.game_sessions where game='memory'),3::smallint,'write persists rank');
select set_config('request.jwt.claim.sub','b2525252-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
select set_config('request.jwt.claims','{"sub":"b2525252-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}',true);
select is(jsonb_array_length(public.game_profile()->'days'),1,'other owner only sees own rows');
select is(public.game_profile()->'days'->0->>'game','tower','owner isolation');
select set_config('request.jwt.claim.sub','c2525252-cccc-4ccc-8ccc-cccccccccccc',true);
select set_config('request.jwt.claims','{"sub":"c2525252-cccc-4ccc-8ccc-cccccccccccc","role":"authenticated"}',true);
select is(public.game_profile()->'days','[]'::jsonb,'empty daily result');
select is(public.game_profile()->'totals','[]'::jsonb,'empty totals');
select * from finish();
rollback;
