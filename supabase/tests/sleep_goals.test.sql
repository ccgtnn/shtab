begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
select is(public.sleep_score_with_goals(b::timestamptz,w::timestamptz,'UTC','23:00','09:00'),expected::numeric,label)
from (values
 ('2025-02-01 23:00Z','2025-02-02 09:00Z',10,'23 to 09'),
 ('2025-02-01 23:00Z','2025-02-02 06:00Z',10,'23 to 06'),
 ('2025-02-01 22:00Z','2025-02-02 05:00Z',10,'22 to 05'),
 ('2025-02-01 23:00Z','2025-02-02 05:30Z',9,'23 to 05:30'),
 ('2025-02-01 23:00Z','2025-02-02 04:00Z',6,'23 to 04'),
 ('2025-02-02 00:30Z','2025-02-02 10:00Z',5,'00:30 to 10'),
 ('2025-02-02 01:30Z','2025-02-02 09:45Z',3.5,'01:30 to 09:45'),
 ('2025-02-02 02:00Z','2025-02-02 08:00Z',3,'02 to 08'),
 ('2025-02-02 04:00Z','2025-02-02 10:00Z',1,'04 to 10')
) v(b,w,expected,label);
select is(public.sleep_score_with_goals('2025-02-01 22:30Z','2025-02-02 08:30Z','UTC','22:30','08:30'),10::numeric,'both non-default goals inclusive');
select is(public.sleep_score_with_goals('2025-02-01 23:00:30Z','2025-02-02 09:00:30Z','UTC','23:00','09:00'),10::numeric,'seconds are linear and rounded once to a tenth');
select is(public.sleep_score_with_goals('2025-02-01 23:01:30Z','2025-02-02 09:01:30Z','UTC','23:00','09:00'),9.9::numeric,'both second-level penalties contribute before rounding');
select is(public.sleep_score_with_goals('2025-02-01 18:00Z','2025-02-02 04:00Z','Asia/Yekaterinburg','23:00','09:00'),10::numeric,'record timezone determines both goals');
select is(public.sleep_score_with_goals('2025-03-29 22:00Z','2025-03-30 04:00Z','Europe/Berlin','23:00','09:00'),8::numeric,'DST spring night has six real hours despite seven wall-clock hours');
select is(public.sleep_score_with_goals('2025-02-02 00:30Z','2025-02-02 08:00Z','UTC','00:30','09:00'),10::numeric,'after-midnight bedtime target uses wake calendar date');
select is(public.sleep_score_with_goals(null,'2025-02-02 08:00Z','UTC','23:00','09:00'),null::numeric,'no score without full sleep');
insert into auth.users(id,email) values
 ('c8000000-0000-4000-8000-000000000001','sleep-goals-a@example.invalid'),
 ('c8000000-0000-4000-8000-000000000002','sleep-goals-b@example.invalid'),
 ('c8000000-0000-4000-8000-000000000003','sleep-goals-c@example.invalid');
insert into public.settings(user_id,timezone,target_bedtime,target_wake) values
 ('c8000000-0000-4000-8000-000000000001','UTC','22:00','08:00'),
 ('c8000000-0000-4000-8000-000000000002','UTC','23:00','09:00');
insert into public.sleep(user_id,date,bed_at,wake_at,tz) values
 ('c8000000-0000-4000-8000-000000000001','2025-02-02','2025-02-01 23:00Z','2025-02-02 09:00Z','UTC'),
 ('c8000000-0000-4000-8000-000000000002','2025-02-02','2025-02-01 23:00Z','2025-02-02 09:00Z','UTC');
insert into public.ai_connections(user_id,client_id,agent) values
 ('c8000000-0000-4000-8000-000000000001','fictional-sleep-goals','other');
select set_config('request.jwt.claims','{"sub":"c8000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','c8000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is(public.sleep_score('2025-02-01 23:00Z','2025-02-02 09:00Z','UTC'),6::numeric,'wrapper reads own goals');
select is((select count(*) from public.settings),1::bigint,'foreign settings remain hidden');
select is((select sleep_score from public.overview_days('2025-02-02','2025-02-02')),6::numeric,'overview exposes owner score');
select is((select sleep from public.today_rings('2025-02-02')),0.6::numeric,'ring equals score divided by ten');
select is((public.today_snapshot('2025-02-02')#>>'{sleep,score}')::numeric,6::numeric,'Today exposes server score');
select is(public.today_snapshot('2025-02-02')#>>'{settings,target_wake}','08:00:00','Today exposes wake goal');
select is((public.overview_sleep('2025-02-02','2025-02-02')#>>'{0,sleep,segments,2,from}')::numeric,1920::numeric,'blue segment starts at the configured 08:00 goal');
select set_config('request.jwt.claims','{"sub":"c8000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','c8000000-0000-4000-8000-000000000003',true);
select is(public.sleep_score('2025-02-01 23:00Z','2025-02-02 09:00Z','UTC'),10::numeric,'missing settings uses 23 and 09, not another owner goals');
select set_config('request.jwt.claim.sub','c8000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims',jsonb_build_object('sub','c8000000-0000-4000-8000-000000000001','role','authenticated','client_id','fictional-sleep-goals','iat',floor(extract(epoch from now())))::text,true);
select throws_ok($$select public.sleep_score('2025-02-01 23:00Z','2025-02-02 09:00Z','UTC')$$,'42501','AI connection is not active','OAuth cannot bypass audited tools through scorer');
select is((public.ai_get_sleep('2025-02-02','2025-02-02')#>>'{data,sleep,0,sleep_score}')::numeric,6::numeric,'audited AI tool can execute scorer and reads owner goals');
select * from finish();
rollback;
