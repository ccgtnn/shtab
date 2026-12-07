begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email) values
 ('a2262222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','sleep-a@example.invalid'),
 ('b2262222-bbbb-4bbb-8bbb-bbbbbbbbbbbb','sleep-b@example.invalid');
insert into public.settings(user_id,timezone,day_boundary_hour,target_bedtime) values
 ('a2262222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','UTC',4,'23:00'),
 ('b2262222-bbbb-4bbb-8bbb-bbbbbbbbbbbb','UTC',4,'23:00');
create function pg_temp.d(n integer default 0) returns date language sql stable as $$
 select public.logical_date(now(),'UTC',4)+n; $$;
create function pg_temp.add_nights(first_day integer,last_day integer) returns void language sql as $$
 insert into public.sleep(user_id,date,bed_at,wake_at,tz)
 select 'a2262222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',pg_temp.d(n),
  (pg_temp.d(n-1)+time '22:00') at time zone 'UTC',(pg_temp.d(n)+time '08:00') at time zone 'UTC','UTC'
 from generate_series(first_day,last_day) n; $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','a2262222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select set_config('request.jwt.claims','{"sub":"a2262222-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',true);
select is(public.game_feed()->'today'->>'sleep_streak','0','no sleep');
reset role;
select pg_temp.add_nights(0,0);
set local role authenticated;
select is(public.game_feed()->'today'->>'sleep_streak','1','one ideal day');
select is(public.game_feed()->'yesterday'->>'sleep_streak','0','no yesterday');
reset role;
select pg_temp.add_nights(-2,-1);
set local role authenticated;
select is(public.game_feed()->'today'->>'sleep_streak','3','three ideal days');
reset role;
select pg_temp.add_nights(-5,-3);
set local role authenticated;
select is(public.game_feed()->'today'->>'sleep_streak','6','six ideal days');
reset role;
select pg_temp.add_nights(-6,-6);
set local role authenticated;
select is(public.game_feed()->'today'->>'sleep_streak','7','seven ideal days');
select is(public.game_feed()->'yesterday'->>'sleep_streak','6','yesterday has its own streak');
reset role;
update public.sleep set bed_at=(pg_temp.d(-2)+time '00:30') at time zone 'UTC' where user_id='a2262222-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and date=pg_temp.d(-2);
set local role authenticated;
select is(public.game_feed()->'today'->>'sleep_streak','2','late bedtime breaks streak');
reset role;
update public.sleep set deleted_at=now() where user_id='a2262222-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and date=pg_temp.d(-1);
set local role authenticated;
select is(public.game_feed()->'today'->>'sleep_streak','1','missing day breaks streak');
select is(public.game_feed()->'yesterday'->>'sleep_streak','0','missing yesterday zero');
select set_config('request.jwt.claim.sub','b2262222-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
select set_config('request.jwt.claims','{"sub":"b2262222-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}',true);
select is(public.game_feed()->'today'->>'sleep_streak','0','foreign sleep invisible');
select is(public.game_feed()->'yesterday'->>'sleep_streak','0','foreign yesterday invisible');
reset role;
select ok(not has_function_privilege('authenticated','private.game_sleep_streak(date,text,integer,time without time zone)','execute'),'private streak helper inaccessible');
select * from finish();
rollback;
