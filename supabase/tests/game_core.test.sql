begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email) values
 ('a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','game-a@example.invalid'),
 ('b2222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb','game-b@example.invalid');
insert into public.settings(user_id,timezone,day_boundary_hour,target_bedtime) values
 ('a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','UTC',4,'23:00'),
 ('b2222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb','UTC',4,'23:00');
create function pg_temp.day(offset_days integer default 0) returns date language sql stable as $$
 select public.logical_date(now(),'UTC',4)+offset_days; $$;
create function pg_temp.claim(prefix text,d date,ratio numeric default null) returns jsonb language sql as $$
 select jsonb_build_object('key',prefix||':'||to_char(d,'YYYY-MM-DD'),'day',d,'ratio',ratio); $$;
create function pg_temp.payload(v bigint,claims jsonb default '[]',sessions jsonb default '[]',state jsonb default '{"test":true}') returns jsonb language sql as $$
 select jsonb_build_object('expected_version',v,'schema_version',1,'state',state,'claims',claims,'sessions',sessions); $$;
create function pg_temp.w(p jsonb,k uuid default gen_random_uuid()) returns jsonb language sql as $$
 select public.game_write(p,k,now()); $$;
create function pg_temp.session(id uuid default gen_random_uuid()) returns jsonb language sql as $$
 select jsonb_build_object('id',id,'day',pg_temp.day(),'game','test','difficulty',10,'q',0.5,'duration_ms',1000); $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select set_config('request.jwt.claims','{"sub":"a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',true);
select is(public.game_load()->>'version','0','empty version');
select is(public.game_load()->'state','null'::jsonb,'empty state');
select is(public.game_load()->'schema_version','null'::jsonb,'empty schema version');
select is(public.game_load()->'claims','[]'::jsonb,'empty claims');
select is(public.game_feed()->'today',jsonb_build_object('day',pg_temp.day(),'sleep_logged',false,'bed_before_target',false,'wake_before_target',false,'sleep_streak',0,'sleep_week',0,
 'task_weight_done',0,'pushups',0,'squats',0,'workout_done',false,'workout_is_pr',false,'habits_done',0,'habits_total',0,'habits_points_done',0,'habits_points_total',0,'main_task_done',false),'empty feed has exactly the minimal projection');
select is(public.game_feed()->'yesterday'->>'day',pg_temp.day(-1)::text,'yesterday logical day');
select is((public.game_feed()->>'server_now_ms')::bigint,floor(extract(epoch from now())*1000)::bigint,'server time in milliseconds');
select is(public.logical_date('2025-01-08 03:59Z','UTC',4),'2025-01-07'::date,'before boundary');
select is(public.logical_date('2025-01-08 04:00Z','UTC',4),'2025-01-08'::date,'at boundary');
select throws_ok($$select pg_temp.w(pg_temp.payload(0,jsonb_build_array(pg_temp.claim('habits',pg_temp.day(),0.1))))$$,'P0422','claim_rejected:Invalid habits claim ratio','zero denominator forbids reward');
-- Earn the sleep/bedtime claims used below; empty-feed assertions remain above.
reset role;
insert into public.sleep(user_id,date,bed_at,wake_at,tz)
 select 'a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',pg_temp.day(n),
 (pg_temp.day(n-1)+time '22:00') at time zone 'UTC',
 (pg_temp.day(n)+time '08:00') at time zone 'UTC','UTC'
 from generate_series(-1,0) n;
set local role authenticated;
select lives_ok($$select pg_temp.w(pg_temp.payload(0,jsonb_build_array(pg_temp.claim('sleep',pg_temp.day())),jsonb_build_array(pg_temp.session('11111111-0000-4000-8000-000000000001'))),'11111111-0000-4000-8000-000000000002')$$,'first commit');
select is(public.game_load()->>'version','1','version advanced');
select is(public.game_load()->>'schema_version','1','schema version');
select is(public.game_load()->'state','{"test":true}'::jsonb,'state persisted');
select is((select count(*) from public.game_sessions),1::bigint,'session persisted');
select is((select count(*) from public.game_claims),1::bigint,'claim persisted');
select is(pg_temp.w(pg_temp.payload(0,jsonb_build_array(pg_temp.claim('sleep',pg_temp.day())),jsonb_build_array(pg_temp.session('11111111-0000-4000-8000-000000000001'))),'11111111-0000-4000-8000-000000000002')->>'version','1','idempotent replay before version check');
select is((select count(*) from public.game_sessions),1::bigint,'replay not duplicated');
select throws_ok($$select pg_temp.w(pg_temp.payload(0),'11111111-0000-4000-8000-000000000002')$$,'22023','Idempotency key reused for another operation','changed receipt rejected');
select throws_ok($$select pg_temp.w(pg_temp.payload(0,jsonb_build_array(pg_temp.claim('other',pg_temp.day())),jsonb_build_array(pg_temp.session()),'{"bad":1}'),'11111111-0000-4000-8000-000000000003')$$,'P0409','game_version_conflict','stale version rejected');
select is(public.game_load()->>'version','1','conflict did not advance version');
select is(public.game_load()->'state','{"test":true}'::jsonb,'conflict did not change state');
select is((select count(*) from public.game_claims),1::bigint,'conflict wrote no claim');
select is((select count(*) from public.game_sessions),1::bigint,'conflict wrote no session');
select is((select count(*) from public.operation_receipts where idempotency_key='11111111-0000-4000-8000-000000000003'),0::bigint,'conflict receipt rolled back');
select throws_ok($$select pg_temp.w(pg_temp.payload(1,jsonb_build_array(pg_temp.claim('bedtime',pg_temp.day()),pg_temp.claim('sleep',pg_temp.day())),jsonb_build_array(pg_temp.session()),'{"bad":2}'))$$,'P0422','claim_rejected:game_claim_already_used','duplicate claim rolls back earlier claim');
select is((select count(*) from public.game_claims),1::bigint,'no partial claim');
select is((select count(*) from public.game_sessions),1::bigint,'no partial session');
select is(public.game_load()->>'version','1','duplicate claim no version change');
select is(public.game_load()->'state','{"test":true}'::jsonb,'duplicate claim no state change');
select throws_ok($$select pg_temp.w(pg_temp.payload(1,jsonb_build_array(pg_temp.claim('old',pg_temp.day(-2)))))$$,'P0422','claim_rejected:Invalid game claim day or key','day before yesterday rejected');
select throws_ok($$select pg_temp.w(pg_temp.payload(1,jsonb_build_array(pg_temp.claim('future',pg_temp.day(1)))))$$,'P0422','claim_rejected:Invalid game claim day or key','future claim rejected');
select throws_ok($$select pg_temp.w(pg_temp.payload(1,jsonb_build_array(jsonb_build_object('key','bad:'||pg_temp.day(-1),'day',pg_temp.day()))))$$,'P0422','claim_rejected:Invalid game claim day or key','key must match day');
select throws_ok($$select pg_temp.w(pg_temp.payload(1,jsonb_build_array(pg_temp.claim('sleep',pg_temp.day(-1),0.5))))$$,'P0422','claim_rejected:Ratio allowed only for habits','other rewards cannot carry ratio');
select throws_ok($$select pg_temp.w(pg_temp.payload(1,jsonb_build_array(pg_temp.claim('habits',pg_temp.day(-1)))))$$,'P0422','claim_rejected:Habits ratio required','habits needs ratio');
select throws_ok($$select pg_temp.w(pg_temp.payload(1,'[]','[]',jsonb_build_object('x',(select string_agg(md5(i::text),'') from generate_series(1,17000) i))))$$,'23514','Game state too large','oversize state rejected');
select throws_ok($$select pg_temp.w(pg_temp.payload(1,jsonb_build_array(pg_temp.claim('bedtime',pg_temp.day())),jsonb_build_array(pg_temp.session()||'{"q":2}'::jsonb)))$$,'23514',null,'bad session rolls back claims');
select is((select count(*) from public.game_claims),1::bigint,'bad session no partial claim');

-- Synthetic data only; exercise fixtures bypass write RPC for testing the projection.
reset role;
insert into public.sleep(user_id,date,bed_at,wake_at,tz) values
 ('a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',pg_temp.day(),(pg_temp.day()+time '00:30') at time zone 'UTC',(pg_temp.day()+time '08:00') at time zone 'UTC','UTC'),
 ('a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',pg_temp.day(-1),(pg_temp.day(-2)+time '22:30') at time zone 'UTC',(pg_temp.day(-1)+time '07:00') at time zone 'UTC','UTC')
on conflict (user_id,date) where is_main and deleted_at is null do update set bed_at=excluded.bed_at,wake_at=excluded.wake_at;
insert into public.gym_exercises(user_id,id,name,kind) values
 ('a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-0000-4000-8000-000000000001','Test lift','weighted');
insert into public.gym_workouts(user_id,date,version) select 'a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',pg_temp.day(n),1 from generate_series(-3,0) n;
insert into public.gym_workout_exercises(user_id,date,exercise_id,kind,weight_kg)
 select 'a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',pg_temp.day(n),'22222222-0000-4000-8000-000000000001','weighted',weight
 from (values(-3,10),(-2,10),(-1,12),(0,12)) v(n,weight);
insert into public.gym_sets(user_id,date,exercise_id,position,reps)
 select 'a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',pg_temp.day(n),'22222222-0000-4000-8000-000000000001',1,reps
 from (values(-3,5),(-2,5),(-1,4),(0,6)) v(n,reps);
insert into public.trackers(user_id,id,name,grp,kind,impact,starts_on,schedule_type,interval_days,archived_at) values
 ('a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-0000-4000-8000-000000000001','Test habit A','habits','check',1,pg_temp.day(-2),'daily',null,null),
 ('a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-0000-4000-8000-000000000002','Test habit B','habits','number',2,pg_temp.day(-2),'interval',2,null),
 ('a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-0000-4000-8000-000000000003','Test habit C','habits','check',-1,pg_temp.day(-2),'daily',null,null),
 ('a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-0000-4000-8000-000000000004','Test habit D','habits','check',1,pg_temp.day(-2),'daily',null,now()),
 ('a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-0000-4000-8000-000000000005','Test other','pills','check',1,pg_temp.day(-2),'daily',null,null);
insert into public.tracker_entries(user_id,tracker_id,date,value_bool) values
 ('a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-0000-4000-8000-000000000001',pg_temp.day(),true),
 ('a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-0000-4000-8000-000000000001',pg_temp.day(-1),false);
insert into public.tasks(user_id,title,list,date,is_main,done_at)
 values('a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Test task','today',pg_temp.day(),true,now());
set local role authenticated;
select is(public.game_feed()->'today'->>'sleep_logged','true','sleep wake recorded');
select is(public.game_feed()->'today'->>'bed_before_target','false','00:30 is later than previous evening 23:00');
select is(public.game_feed()->'yesterday'->>'bed_before_target','true','22:30 before target');
select is(public.game_feed()->'today'->>'workout_done','true','saved workout with sets');
select is(public.game_feed()->'yesterday'->>'workout_is_pr','true','new weight record even with fewer reps');
select is(public.game_feed()->'today'->>'workout_is_pr','true','same max weight with more reps is record');
select is(public.game_feed()->'today'->>'habits_total','2','only positive active due habits');
select is(public.game_feed()->'today'->>'habits_done','1','true check counted');
select is(public.game_feed()->'today'->>'habits_points_total','3','weights of due positive habits');
select is(public.game_feed()->'today'->>'habits_points_done','1','completed weight one');
select is(public.game_feed()->'yesterday'->>'habits_points_total','1','yesterday due weights');
select is(public.game_feed()->'yesterday'->>'habits_points_done','0','false mark has zero points');
select is(public.game_feed()->'yesterday'->>'habits_total','1','interval not due yesterday');
select is(public.game_feed()->'yesterday'->>'habits_done','0','false not counted');
select is(public.game_feed()->'today'->>'main_task_done','true','main task done');
select is(public.game_feed()->'yesterday'->>'main_task_done','false','no main task');
select lives_ok($$select pg_temp.w(pg_temp.payload(1,jsonb_build_array(pg_temp.claim('habits',pg_temp.day(),0.3333),pg_temp.claim('bedtime',pg_temp.day(-1)))))$$,'first habits claim and yesterday accepted');
select throws_ok($$select pg_temp.w(pg_temp.payload(2,jsonb_build_array(pg_temp.claim('habits',pg_temp.day(),0.3333))))$$,'P0422','claim_rejected:Invalid habits claim ratio','equal ratio rejected');
select throws_ok($$select pg_temp.w(pg_temp.payload(2,jsonb_build_array(pg_temp.claim('habits',pg_temp.day(),0.3))))$$,'P0422','claim_rejected:Invalid habits claim ratio','lower ratio rejected');
select throws_ok($$select pg_temp.w(pg_temp.payload(2,jsonb_build_array(pg_temp.claim('habits',pg_temp.day(),0.3334))))$$,'P0422','claim_rejected:Invalid habits claim ratio','above actual rejected');
select is((select ratio from public.game_claims where key like 'habits:%'),0.3333::numeric,'failed ratios unchanged');
reset role;
update public.settings set target_bedtime='01:00' where user_id='a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
insert into public.tracker_entries(user_id,tracker_id,date,value_num) values
 ('a2222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-0000-4000-8000-000000000002',pg_temp.day(),0);
set local role authenticated;
select is(public.game_feed()->'today'->>'bed_before_target','true','00:30 before 01:00 target');
select is(public.game_feed()->'today'->>'habits_done','2','numeric zero is a mark');
select is(public.game_feed()->'today'->>'habits_points_done','3','numeric zero earns weight two');
select lives_ok($$select pg_temp.w(pg_temp.payload(2,jsonb_build_array(pg_temp.claim('habits',pg_temp.day(),1))))$$,'increment ratio after another habit');
select is((select ratio from public.game_claims where key like 'habits:%'),1::numeric,'ratio increased');
select is(public.game_load()->>'version','3','successful topup advances save');
select is(pg_temp.w(pg_temp.payload(0,jsonb_build_array(pg_temp.claim('sleep',pg_temp.day())),jsonb_build_array(pg_temp.session('11111111-0000-4000-8000-000000000001'))),'11111111-0000-4000-8000-000000000002')->>'version','1','late retry returns original version');
select is(public.game_load()->>'version','3','late retry does not rewind save');
select is(jsonb_array_length(public.game_load()->'claims'),3,'load includes both claim days');
select throws_ok($$insert into public.game_saves(user_id,schema_version,state,version) values(auth.uid(),1,'{}',0)$$,'42501',null,'direct insert denied');
select throws_ok($$update public.game_claims set ratio=1$$,'42501',null,'direct claim update denied');
select throws_ok($$delete from public.game_sessions$$,'42501',null,'direct session delete denied');
select set_config('request.jwt.claim.sub','b2222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
select set_config('request.jwt.claims','{"sub":"b2222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}',true);
select is((select count(*) from public.game_saves),0::bigint,'RLS saves');
select is((select count(*) from public.game_claims),0::bigint,'RLS claims');
select is((select count(*) from public.game_sessions),0::bigint,'RLS sessions');
select is(public.game_load()->>'version','0','foreign save hidden');
select is(public.game_feed()->'today'->>'habits_total','0','foreign habits hidden');
select is(public.game_feed()->'today'->>'habits_points_total','0','foreign habit weights hidden');
select is(public.game_feed()->'today'->>'habits_points_done','0','foreign completed weights hidden');
select is(public.game_feed()->'today'->>'workout_done','false','foreign workout hidden');
select is(public.game_feed()->'today'->>'sleep_logged','false','foreign sleep hidden');
select is(public.game_feed()->'today'->>'main_task_done','false','foreign task hidden');
reset role;
insert into public.sleep(user_id,date,bed_at,wake_at,tz) values
 ('b2222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb',pg_temp.day(),
 (pg_temp.day(-1)+time '22:00') at time zone 'UTC',
 (pg_temp.day()+time '08:00') at time zone 'UTC','UTC');
set local role authenticated;
select lives_ok($$select pg_temp.w(pg_temp.payload(0,jsonb_build_array(pg_temp.claim('sleep',pg_temp.day()))))$$,'different owner can use same claim key');
select set_config('request.jwt.claims','{"sub":"b2222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated","client_id":"test-game-ai"}',true);
select throws_ok($$select public.game_feed()$$,'42501','AI connections are read-only','OAuth feed blocked');
select throws_ok($$select public.game_load()$$,'42501','AI connections are read-only','OAuth load blocked');
select throws_ok($$select pg_temp.w(pg_temp.payload(1))$$,'42501','AI connections are read-only','OAuth write blocked');
select is((select count(*) from public.game_saves),0::bigint,'OAuth direct saves hidden');
select is((select count(*) from public.game_claims),0::bigint,'OAuth direct claims hidden');
select * from finish();
rollback;
