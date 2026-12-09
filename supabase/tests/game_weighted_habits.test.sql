begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email) values ('c3333333-cccc-4ccc-8ccc-cccccccccccc','weighted@example.invalid');
insert into public.settings(user_id,timezone,day_boundary_hour) values ('c3333333-cccc-4ccc-8ccc-cccccccccccc','UTC',4);
create function pg_temp.d() returns date language sql stable as $$select public.logical_date(now(),'UTC',4)$$;
create function pg_temp.w(v bigint,r numeric) returns jsonb language sql as $$
 select public.game_write(jsonb_build_object('expected_version',v,'schema_version',4,'state','{}'::jsonb,
 'claims',jsonb_build_array(jsonb_build_object('key','habits:'||pg_temp.d(),'day',pg_temp.d(),'ratio',r)),
 'sessions','[]'::jsonb),gen_random_uuid(),now());
$$;
insert into public.trackers(user_id,id,name,grp,kind,impact,starts_on,schedule_type) values
 ('c3333333-cccc-4ccc-8ccc-cccccccccccc','44444444-0000-4000-8000-000000000001','Weight one','habits','check',1,pg_temp.d(),'daily'),
 ('c3333333-cccc-4ccc-8ccc-cccccccccccc','44444444-0000-4000-8000-000000000002','Weight two','habits','check',2,pg_temp.d(),'daily'),
 ('c3333333-cccc-4ccc-8ccc-cccccccccccc','44444444-0000-4000-8000-000000000003','Weight three','habits','check',3,pg_temp.d(),'daily');
insert into public.tracker_entries(user_id,tracker_id,date,value_bool) values
 ('c3333333-cccc-4ccc-8ccc-cccccccccccc','44444444-0000-4000-8000-000000000003',pg_temp.d(),true);
set local role authenticated;
select set_config('request.jwt.claim.sub','c3333333-cccc-4ccc-8ccc-cccccccccccc',true);
select set_config('request.jwt.claims','{"sub":"c3333333-cccc-4ccc-8ccc-cccccccccccc","role":"authenticated"}',true);
select is(public.game_feed()->'today'->>'habits_total','3','three trackers');
select is(public.game_feed()->'today'->>'habits_done','1','one completed tracker');
select is(public.game_feed()->'today'->>'habits_points_total','6','six possible points');
select is(public.game_feed()->'today'->>'habits_points_done','3','weight three completed');
select is(public.game_feed()->'yesterday'->>'habits_points_total','0','no scheduled points yesterday');
select throws_ok($$select pg_temp.w(0,0.5001)$$,'P0422','claim_rejected:Invalid habits claim ratio','above weighted maximum rejected');
select lives_ok($$select pg_temp.w(0,0.5)$$,'weighted half accepted even with only one of three trackers');
reset role;
-- Simulate a previously paid count-based ratio; never retroactively lower it.
update public.game_claims set ratio=0.6666 where user_id='c3333333-cccc-4ccc-8ccc-cccccccccccc' and day=pg_temp.d();
insert into public.tracker_entries(user_id,tracker_id,date,value_bool) values
 ('c3333333-cccc-4ccc-8ccc-cccccccccccc','44444444-0000-4000-8000-000000000001',pg_temp.d(),true);
set local role authenticated;
select is(public.game_feed()->'today'->>'habits_points_done','4','weights one plus three');
select throws_ok($$select pg_temp.w(1,0.6666)$$,'P0422','claim_rejected:Invalid habits claim ratio','old count-based ratio unchanged');
select throws_ok($$select pg_temp.w(1,0.6667)$$,'P0422','claim_rejected:Invalid habits claim ratio','rounded-up ratio rejected');
select is((select ratio from public.game_claims),0.6666::numeric,'old claim retained');
reset role;
insert into public.tracker_entries(user_id,tracker_id,date,value_bool) values
 ('c3333333-cccc-4ccc-8ccc-cccccccccccc','44444444-0000-4000-8000-000000000002',pg_temp.d(),true);
set local role authenticated;
select is(public.game_feed()->'today'->>'habits_points_done','6','all weights completed');
select lives_ok($$select pg_temp.w(1,1)$$,'top-up from old ratio accepted');
select is((select ratio from public.game_claims),1::numeric,'ratio topped up');
select is(public.game_load()->>'version','2','only successful writes advance version');
select * from finish();
rollback;
