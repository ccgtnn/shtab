begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email) values
 ('d4444444-dddd-4ddd-8ddd-dddddddddddd','status@example.invalid'),
 ('e4444444-eeee-4eee-8eee-eeeeeeeeeeee','other@example.invalid');
insert into public.settings(user_id,timezone,day_boundary_hour,target_bedtime) values
 ('d4444444-dddd-4ddd-8ddd-dddddddddddd','UTC',4,'23:00'),
 ('e4444444-eeee-4eee-8eee-eeeeeeeeeeee','UTC',4,'23:00');
create function pg_temp.d(n integer default 0) returns date language sql stable as $$select public.logical_date(now(),'UTC',4)+n$$;
create function pg_temp.ms() returns bigint language sql stable as $$select floor(extract(epoch from now())*1000)::bigint$$;
create function pg_temp.w(v bigint,extra jsonb default '{}') returns jsonb language sql as $$
 select public.game_write(jsonb_build_object('expected_version',v,'schema_version',4,'state','{}'::jsonb,'claims','[]'::jsonb,'sessions','[]'::jsonb)||extra,gen_random_uuid(),now());
$$;
create function pg_temp.status(a bigint,b bigint) returns jsonb language sql as $$
 select jsonb_build_object('status',jsonb_build_object('afk_settled_at_ms',a,'afk_full_at_ms',b));
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','d4444444-dddd-4ddd-8ddd-dddddddddddd',true);
select set_config('request.jwt.claims','{"sub":"d4444444-dddd-4ddd-8ddd-dddddddddddd","role":"authenticated"}',true);
select is(public.game_status()->>'has_save','false','no save');
select is(public.game_status()->'afk_percent','null'::jsonb,'no save AFK null');
select is(public.game_status()->>'unclaimed_count','0','empty facts');
select is((select count(*) from jsonb_object_keys(public.game_status())),4::bigint,'exact minimal response keys');
select is(jsonb_array_length(public.game_status()->'zones'),3,'three zones');
select lives_ok($$select pg_temp.w(0)$$,'old client creates save without status');
select is(public.game_status()->>'has_save','true','has save');
select is(public.game_status()->'afk_percent','null'::jsonb,'old save AFK null');
select lives_ok($$select pg_temp.w(1,pg_temp.status(pg_temp.ms()-1000,pg_temp.ms()+1000))$$,'valid metadata');
select is((public.game_status()->>'afk_percent')::numeric,50::numeric,'half full');
select lives_ok($$select pg_temp.w(2)$$,'old commit preserves metadata');
select is((public.game_status()->>'afk_percent')::numeric,50::numeric,'metadata unchanged');
select throws_ok($$select pg_temp.w(3,pg_temp.status(2,1))$$,'23514',null,'reversed metadata rejected');
select throws_ok($$select pg_temp.w(3,'{"status":null}')$$,'23514',null,'explicit JSON null rejected');
select throws_ok($$select pg_temp.w(3,'{"status":{"afk_settled_at_ms":1.5,"afk_full_at_ms":2}}')$$,'23514',null,'fractional timestamp rejected');
select throws_ok($$select pg_temp.w(3,'{"status":{"afk_settled_at_ms":"1","afk_full_at_ms":2}}')$$,'23514',null,'string timestamp rejected');
select throws_ok($$select pg_temp.w(3,'{"status":{"afk_settled_at_ms":1}}')$$,'23514',null,'missing timestamp rejected');
select throws_ok($$select pg_temp.w(3,'{"status":{"afk_settled_at_ms":1,"afk_full_at_ms":2,"extra":true}}')$$,'23514',null,'extra key rejected');
select throws_ok($$select pg_temp.w(3,pg_temp.status(-1,2))$$,'23514',null,'negative timestamp rejected');
select throws_ok($$select pg_temp.w(3,'{"status":{"afk_settled_at_ms":1,"afk_full_at_ms":9223372036854775808}}')$$,'23514',null,'bigint overflow rejected');
select is(public.game_load()->>'version','3','bad metadata writes rolled back');
select lives_ok($$select pg_temp.w(3,pg_temp.status(pg_temp.ms()-2000,pg_temp.ms()-1000))$$,'past full');
select is((public.game_status()->>'afk_percent')::numeric,100::numeric,'clamp high');
select lives_ok($$select pg_temp.w(4,pg_temp.status(pg_temp.ms()+1000,pg_temp.ms()+2000))$$,'future settled');
select is((public.game_status()->>'afk_percent')::numeric,0::numeric,'clamp low');
select lives_ok($$select pg_temp.w(5,pg_temp.status(pg_temp.ms(),pg_temp.ms()))$$,'already full');
select is((public.game_status()->>'afk_percent')::numeric,100::numeric,'zero interval full');
reset role;
-- Exercise the same private zone projection as the RPC, at fixed UTC+5 times.
select is((select string_agg(z->>'state',',' order by ord) from jsonb_array_elements(private.game_zones(pg_temp.d(),('2025-01-08 '||t||'+05')::timestamptz)) with ordinality a(z,ord)),expected,'zone boundary '||t)
from (values ('00:30','missed,missed,missed'),('03:59','missed,missed,missed'),('04:00','ready,upcoming,upcoming'),('11:59','ready,upcoming,upcoming'),('12:00','missed,ready,upcoming'),('17:59','missed,ready,upcoming'),('18:00','missed,missed,ready'),('22:59','missed,missed,ready'),('23:00','missed,missed,missed')) v(t,expected);
insert into public.game_claims(user_id,key,day) values ('d4444444-dddd-4ddd-8ddd-dddddddddddd','training-morning:'||pg_temp.d(),pg_temp.d());
select is(private.game_zones(pg_temp.d(),'2025-01-08 20:00+05')->0->>'state','done','claim takes precedence over time');
-- Night is the tail of the claimed day; at 04:00 the new day has no claims.
select is((select string_agg(z->>'state',',' order by ord)
 from jsonb_array_elements(private.game_zones(pg_temp.d()+day_offset,((pg_temp.d()+1)::text||' '||t||'+05')::timestamptz)) with ordinality a(z,ord)),expected,'logical day boundary with previous claim '||t)
from (values ('00:30',0,'done,missed,missed'),('03:59',0,'done,missed,missed'),('04:00',1,'ready,upcoming,upcoming')) v(t,day_offset,expected);
insert into public.trackers(user_id,id,name,grp,kind,impact,starts_on,schedule_type) values
 ('d4444444-dddd-4ddd-8ddd-dddddddddddd','55555555-0000-4000-8000-000000000001','One','habits','check',1,pg_temp.d(-1),'daily'),
 ('d4444444-dddd-4ddd-8ddd-dddddddddddd','55555555-0000-4000-8000-000000000002','Two','habits','check',2,pg_temp.d(-1),'daily'),
 ('d4444444-dddd-4ddd-8ddd-dddddddddddd','55555555-0000-4000-8000-000000000003','Three','habits','check',3,pg_temp.d(-1),'daily');
insert into public.tracker_entries(user_id,tracker_id,date,value_bool) values
 ('d4444444-dddd-4ddd-8ddd-dddddddddddd','55555555-0000-4000-8000-000000000002',pg_temp.d(),true),
 ('d4444444-dddd-4ddd-8ddd-dddddddddddd','55555555-0000-4000-8000-000000000003',pg_temp.d(-1),true);
insert into public.sleep(user_id,date,bed_at,wake_at,tz) values
 ('d4444444-dddd-4ddd-8ddd-dddddddddddd',pg_temp.d(),(pg_temp.d(-1)+time '22:00') at time zone 'UTC',(pg_temp.d()+time '08:00') at time zone 'UTC','UTC');
insert into public.tasks(user_id,title,list,date,is_main,done_at) values
 ('d4444444-dddd-4ddd-8ddd-dddddddddddd','Test','today',pg_temp.d(-1),true,now());
set local role authenticated;
select is(public.game_status()->>'unclaimed_count','7','sleep, bedtime, two habit days, main task and two chest rewards');
reset role;
insert into public.game_claims(user_id,key,day,ratio) values
 ('d4444444-dddd-4ddd-8ddd-dddddddddddd','habits:'||pg_temp.d(),pg_temp.d(),0.3333),
 ('d4444444-dddd-4ddd-8ddd-dddddddddddd','habits:'||pg_temp.d(-1),pg_temp.d(-1),0.3),
 ('d4444444-dddd-4ddd-8ddd-dddddddddddd','sleep:'||pg_temp.d(),pg_temp.d(),null);
set local role authenticated;
select is(public.game_status()->>'unclaimed_count','5','rounded paid ratio not phantom; yesterday top-up remains');
reset role;
insert into public.tracker_entries(user_id,tracker_id,date,value_bool) values
 ('d4444444-dddd-4ddd-8ddd-dddddddddddd','55555555-0000-4000-8000-000000000001',pg_temp.d(),true);
set local role authenticated;
select is(public.game_status()->>'unclaimed_count','6','new weighted top-up');
select set_config('request.jwt.claim.sub','e4444444-eeee-4eee-8eee-eeeeeeeeeeee',true);
select set_config('request.jwt.claims','{"sub":"e4444444-eeee-4eee-8eee-eeeeeeeeeeee","role":"authenticated"}',true);
select is(public.game_status()->>'has_save','false','other owner save hidden');
select is(public.game_status()->>'unclaimed_count','0','other owner facts hidden');
select is(public.game_status()->'afk_percent','null'::jsonb,'other owner status hidden');
select set_config('request.jwt.claims','{"sub":"e4444444-eeee-4eee-8eee-eeeeeeeeeeee","role":"authenticated","client_id":"test-game-ai"}',true);
select throws_ok($$select public.game_status()$$,'42501','AI connections are read-only','OAuth blocked');
select * from finish();
rollback;
