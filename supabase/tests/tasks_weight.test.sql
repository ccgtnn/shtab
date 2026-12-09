begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
create or replace function public.shtab_clock()
returns table(user_id uuid,timezone text,boundary integer,target_bedtime time,local_now timestamp,today date)
language sql stable security invoker set search_path='' as $$select auth.uid(),'UTC'::text,4,time '23:00',timestamp '2026-12-09 12:00',date '2026-12-09'$$;
insert into auth.users(id,email) values ('c3300000-aaaa-4aaa-8aaa-aaaaaaaaaaaa','weights-a@example.invalid'),('c3300000-bbbb-4bbb-8bbb-bbbbbbbbbbbb','weights-b@example.invalid');
insert into public.settings(user_id,timezone) values ('c3300000-aaaa-4aaa-8aaa-aaaaaaaaaaaa','UTC'),('c3300000-bbbb-4bbb-8bbb-bbbbbbbbbbbb','UTC');
insert into public.tasks(id,user_id,date,list,title,done_at) values ('c3300000-0001-4000-8000-000000000001','c3300000-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2026-12-09','today','Обычное А',now());
insert into public.tasks(id,user_id,date,list,title,weight,is_main,done_at,deleted_at) values
 ('c3300000-0002-4000-8000-000000000002','c3300000-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2026-12-09','today','Обычное Б',3,false,null,null),
 ('c3300000-0003-4000-8000-000000000003','c3300000-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2026-12-09','today','Главное',2,true,now(),null),
 ('c3300000-0004-4000-8000-000000000004','c3300000-aaaa-4aaa-8aaa-aaaaaaaaaaaa',null,'inbox','Куча',3,false,now(),null),
 ('c3300000-0005-4000-8000-000000000005','c3300000-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2026-12-09','today','Удалённое',3,false,now(),now()),
 ('c3300000-0006-4000-8000-000000000006','c3300000-bbbb-4bbb-8bbb-bbbbbbbbbbbb','2026-12-09','today','Другой владелец',3,false,now(),null),
 ('c3300000-0007-4000-8000-000000000007','c3300000-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2026-12-08','today','Вчера',2,false,now(),null);
select is((select weight::integer from public.tasks where id='c3300000-0001-4000-8000-000000000001'),1,'default/legacy weight is one');
select throws_ok($$insert into public.tasks(user_id,title,list,weight) values ('c3300000-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Bad','inbox',0)$$,'23514',null,'table enforces weight range');
create function pg_temp.write_task(kind text,body jsonb) returns jsonb language sql as $$select public.today_write('2026-12-09',kind,body,gen_random_uuid(),now())$$;
create function pg_temp.claim_weight(ratio numeric) returns jsonb language sql as $$
 select public.game_write(jsonb_build_object('expected_version',coalesce((select version from public.game_saves where user_id=auth.uid()),0),'schema_version',28,'state','{}'::jsonb,
 'claims',jsonb_build_array(jsonb_build_object('key','tasks-weight:2026-12-09','day','2026-12-09','ratio',ratio)),'sessions','[]'::jsonb),gen_random_uuid(),now());
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','c3300000-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select set_config('request.jwt.claims','{"sub":"c3300000-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',true);
select is((select tasks from public.today_rings('2026-12-09')),4::numeric/7,'ring uses ordinary weights and fixed three for main');
select is((public.today_snapshot('2026-12-09')->>'main_task_done')::boolean,true,'main flag from selected snapshot');
select is((public.today_snapshot('2026-12-08')->>'main_task_done')::boolean,false,'other day has no completed main');
select is((public.game_feed()->'today'->>'task_weight_done')::integer,1,'feed excludes main/incomplete/inbox/deleted/foreign tasks');
select is((public.game_feed()->'yesterday'->>'task_weight_done')::integer,2,'yesterday is independent');
select lives_ok($$select pg_temp.write_task('task_create','{"id":"c3300000-0008-4000-8000-000000000008","title":"Новая","weight":3}')$$,'create weight three');
select is((select weight::integer from public.tasks where id='c3300000-0008-4000-8000-000000000008'),3,'weight stored');
select lives_ok($$select pg_temp.write_task('task_update','{"id":"c3300000-0003-4000-8000-000000000003","title":"Главное","weight":1}')$$,'main keeps editable stored weight');
select is((select weight::integer from public.tasks where is_main and user_id=auth.uid()),1,'main weight stored separately from fixed ring contribution');
select lives_ok($$select pg_temp.write_task('task_update','{"id":"c3300000-0003-4000-8000-000000000003","title":"Главное","weight":2.0}')$$,'integral JSON decimal is accepted as the same weight');
select lives_ok($$select pg_temp.write_task('task_update','{"id":"c3300000-0008-4000-8000-000000000008","title":"Старый клиент"}')$$,'old queued update without weight accepted');
select is((select weight::integer from public.tasks where id='c3300000-0008-4000-8000-000000000008'),3,'old update preserves weight');
select throws_ok(format('select pg_temp.write_task(%L,%L::jsonb)',kind,jsonb_build_object('id','c3300000-0008-4000-8000-000000000008','title','Bad','weight',weight)),
 '22023','Invalid task weight','reject invalid weight '||weight::text||' for '||kind)
 from (values ('task_create'),('task_inbox_create'),('task_update')) k(kind)
 cross join (values ('-1'::jsonb),('0'::jsonb),('4'::jsonb),('1.5'::jsonb),('"2"'::jsonb),('null'::jsonb),('true'::jsonb)) w(weight);
select is((public.game_status()->>'unclaimed_count')::integer,4,'status includes unclaimed weight for each eligible day');
select lives_ok($$select pg_temp.claim_weight(0.08333333333333333)$$,'accept JSON one-twelfth');
select is((public.game_status()->>'unclaimed_count')::integer,3,'status clears paid weight without fractional phantom rewards');
select throws_ok($$select pg_temp.claim_weight(0.08333333333333333)$$,'P0422','claim_rejected:Invalid tasks weight claim ratio','repeat rejected');
select throws_ok($$select pg_temp.claim_weight(1::numeric/12)$$,'P0422','claim_rejected:Invalid tasks weight claim ratio','same paid weight with a different decimal representation rejected');
select throws_ok($$select pg_temp.claim_weight(2::numeric/12)$$,'P0422','claim_rejected:Invalid tasks weight claim ratio','facts limit enforced');
select throws_ok($$select pg_temp.claim_weight(0.1)$$,'P0422','claim_rejected:Invalid tasks weight claim ratio','off-grid rejected');
select throws_ok($$select pg_temp.claim_weight(null)$$,'P0422','claim_rejected:Invalid tasks weight claim ratio','missing ratio rejected');
reset role;
update public.tasks set done_at=now() where id='c3300000-0002-4000-8000-000000000002';
set local role authenticated;
select lives_ok($$select pg_temp.claim_weight(4::numeric/12)$$,'additional weight claim');
select throws_ok($$select pg_temp.claim_weight(2::numeric/12)$$,'P0422','claim_rejected:Invalid tasks weight claim ratio','reduction rejected');
reset role;
insert into public.tasks(user_id,date,list,title,weight,done_at) select 'c3300000-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2026-12-09','today','Ещё дело',3,now() from generate_series(1,5);
set local role authenticated;
select is((public.game_feed()->'today'->>'task_weight_done')::integer,19,'feed is uncapped');
select lives_ok($$select pg_temp.claim_weight(1)$$,'daily cap accepted');
select throws_ok($$select pg_temp.claim_weight(13::numeric/12)$$,'P0422','claim_rejected:Invalid tasks weight claim ratio','over cap rejected');
select is((public.game_status()->>'unclaimed_count')::integer,3,'status stays clear after reaching the cap');
select is((select ratio from public.game_claims where user_id=auth.uid() and key='tasks-weight:2026-12-09'),1::numeric,'maximum paid ratio retained');
select * from finish();
rollback;
