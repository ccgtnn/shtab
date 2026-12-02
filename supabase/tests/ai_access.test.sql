begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
-- Entirely fictional fixtures; the transaction rolls back all changes.
insert into auth.users(id,email) values
 ('a2000000-0000-4000-8000-000000000001','ai-owner-a@example.invalid'),
 ('a2000000-0000-4000-8000-000000000002','ai-owner-b@example.invalid');
insert into public.settings(user_id,timezone) values
 ('a2000000-0000-4000-8000-000000000001','UTC'),('a2000000-0000-4000-8000-000000000002','UTC');
insert into public.days(user_id,date,mood,notes) values
 ('a2000000-0000-4000-8000-000000000001','2025-01-08',7,'Fictional note A'),
 ('a2000000-0000-4000-8000-000000000002','2025-01-08',3,'Fictional note B');
insert into public.sleep(user_id,date,bed_at,wake_at,tz) values
 ('a2000000-0000-4000-8000-000000000001','2025-01-08','2025-01-07 23:00Z','2025-01-08 07:00Z','UTC'),
 ('a2000000-0000-4000-8000-000000000002','2025-01-08','2025-01-07 22:00Z','2025-01-08 06:00Z','UTC');
insert into public.trackers(id,user_id,name,kind,grp,unit,starts_on) values
 ('b2000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','Weight A','number','body','kg','2025-01-01'),
 ('b2000000-0000-4000-8000-000000000002','a2000000-0000-4000-8000-000000000002','Weight B','number','body','kg','2025-01-01');
insert into public.tracker_entries(user_id,tracker_id,date,value_num) values
 ('a2000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001','2025-01-08',72),
 ('a2000000-0000-4000-8000-000000000002','b2000000-0000-4000-8000-000000000002','2025-01-08',84);
insert into public.actions(user_id,date,text,kind) values
 ('a2000000-0000-4000-8000-000000000001','2025-01-08','Fictional action A','good'),
 ('a2000000-0000-4000-8000-000000000002','2025-01-08','Fictional action B','bad');
insert into public.tasks(user_id,date,title,list) values
 ('a2000000-0000-4000-8000-000000000001','2025-01-08','Fictional task A','today'),
 ('a2000000-0000-4000-8000-000000000002','2025-01-08','Fictional task B','today');
insert into public.operation_receipts(user_id,idempotency_key,request_hash) values
 ('a2000000-0000-4000-8000-000000000001',gen_random_uuid(),'fictional-a'),
 ('a2000000-0000-4000-8000-000000000002',gen_random_uuid(),'fictional-b');
insert into public.ai_connections(id,user_id,client_id,agent) values
 ('c2000000-0000-4000-8000-000000000002','a2000000-0000-4000-8000-000000000002','fictional-claude-ro','claude');
create function pg_temp.read_is_blocked(p_query text) returns boolean language plpgsql as $fn$
declare n bigint;
begin
 execute 'select count(*) from (' || p_query || ') result' into n;
 return n = 0;
exception when insufficient_privilege then return true;
end;
$fn$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select is(public.request_client_id(),null::text,'site has no client_id');
select ok(public.ai_access_active('ro') and public.ai_access_active('rw'),'site keeps its access');
select set_config('test.connection_id',public.ai_connection_create('fictional-claude-ro','claude')::text,true);
select is((select mode from public.ai_connections),'ro','connection defaults to ro');
select throws_ok($$select public.ai_connection_create('fictional-claude-ro','claude')$$,'23505',null,'one active grant per owner/client');
select throws_ok($$select public.ai_connection_create('','claude')$$,'23514',null,'empty client rejected');
select throws_ok($$select public.ai_connection_create('fictional-invalid','invalid')$$,'23514',null,'agent validated');
select throws_ok($$select public.ai_connection_create('fictional-invalid','other','invalid')$$,'23514',null,'mode validated');
select lives_ok($$select public.ai_connection_revoke('c2000000-0000-4000-8000-000000000002')$$,'foreign revoke is a no-op');
select lives_ok($$insert into public.settings(user_id) values(auth.uid()) on conflict(user_id) do nothing$$,'site settings insert remains allowed');
select lives_ok($$update public.settings set target_bedtime='22:45' where user_id=auth.uid()$$,'site updates settings');
select lives_ok($$select public.today_write('2025-01-08','day','{"mood":8}',gen_random_uuid(),now())$$,'site today_write works');
select lives_ok($$select public.tracker_write('{"command":"archive","id":"00000000-0000-4000-8000-000000000000"}')$$,'site tracker_write works');
select lives_ok($$select public.import_history('{"source":"notion","trackers":[],"days":[]}')$$,'site import works');
select is((select count(*) from public.days),1::bigint,'site sees only own day');

-- The same client_id belongs to another owner too: every lookup must scope user_id.
select set_config('request.jwt.claims',jsonb_set('{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated","client_id":"fictional-claude-ro","session_id":"d2000000-0000-4000-8000-000000000001","exp":4102444800}'::jsonb,'{iat}',to_jsonb(floor(extract(epoch from now()))))::text,true);
select is(public.request_client_id(),'fictional-claude-ro','extracts actual OAuth client_id claim');
select ok(public.ai_access_active('ro'),'registered RO connection active');
select ok(not public.ai_access_active('rw'),'RO is not RW');
select ok(not public.ai_access_active('invalid'),'unknown requested mode denied');
select is((select count(*) from public.ai_connections),0::bigint,'AI cannot read the registry');
select ok(public.ai_access_active(),'definer registry lookup still sees active grant');
select throws_ok($$select * from public.today_snapshot('2025-01-08')$$,'42501',null,'direct AI source denied');
select throws_ok($$select * from public.overview_stats('2025-01-08','2025-01-08')$$,'42501',null,'direct AI source denied');
select throws_ok($$select * from public.tracker_stats('2025-01-08','2025-01-08')$$,'42501',null,'direct AI source denied');
select throws_ok($$select * from public.tracker_grid('b2000000-0000-4000-8000-000000000002','2025-01-08','2025-01-08')$$,'42501',null,'direct AI source denied');
select is((select count(*) from public.settings),0::bigint,'own settings hidden from active AI');
select is((select count(*) from public.sleep),0::bigint,'own sleep hidden from active AI');
select is((select count(*) from public.tracker_entries),0::bigint,'own entry hidden from active AI');
select is((select count(*) from public.actions),0::bigint,'own action hidden from active AI');
select is((select count(*) from public.tasks),0::bigint,'own task hidden from active AI');
select is((select count(*) from public.operation_receipts),0::bigint,'AI cannot read operation receipts');
select throws_ok($$select public.today_write(null,null,null,null,null)$$,'42501','AI connections are read-only','today guard runs before validation/receipts');
select throws_ok($$select public.tracker_write(null)$$,'42501','AI connections are read-only','tracker guard precedes all work');
select throws_ok($$select public.import_history(null)$$,'42501','AI connections are read-only','import guard precedes all work');
select throws_ok($$select public.ai_connection_create('fictional-self','other')$$,'42501','AI connections are read-only','AI cannot authorize itself');
select throws_ok(format('select public.ai_connection_revoke(%L)',current_setting('test.connection_id')),'42501','AI connections are read-only','AI cannot revoke connections');
select is((with changed as (update public.settings set timezone='Europe/London' where user_id=auth.uid() returning user_id) select count(*) from changed),0::bigint,'AI settings update changes no rows');
select throws_ok($$insert into public.settings(user_id) values(auth.uid()) on conflict(user_id) do update set timezone=excluded.timezone$$,'42501',null,'AI cannot upsert settings');
select throws_ok($$insert into public.ai_connections(client_id,agent) values('fictional-direct','other')$$,'42501',null,'registry direct insert denied');
select throws_ok($$update public.ai_connections set revoked_at=now()$$,'42501',null,'registry direct update denied');
select throws_ok($$delete from public.ai_connections$$,'42501',null,'registry direct delete denied');
select throws_ok(format('insert into public.%I default values',t),'42501',null,t||' direct insert denied')
from unnest(array['days','sleep','trackers','tracker_entries','actions','tasks','operation_receipts']) t;
select throws_ok(format('update public.%I set user_id=auth.uid()',t),'42501',null,t||' direct update denied')
from unnest(array['days','sleep','trackers','tracker_entries','actions','tasks','operation_receipts']) t;

-- Revoke from the website, then reuse the SAME unexpired claims immediately.
select set_config('request.jwt.claims','{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select lives_ok(format('select public.ai_connection_revoke(%L)',current_setting('test.connection_id')),'site revokes own grant');
select lives_ok(format('select public.ai_connection_revoke(%L)',current_setting('test.connection_id')),'revoke is idempotent');
select is((select count(*) from public.ai_connections where revoked_at is not null),1::bigint,'revoked row is retained');
select set_config('request.jwt.claims',jsonb_set('{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated","client_id":"fictional-claude-ro","session_id":"d2000000-0000-4000-8000-000000000001","exp":4102444800}'::jsonb,'{iat}',to_jsonb(floor(extract(epoch from now()))))::text,true);
select ok(not public.ai_access_active(),'revoked access fails before JWT expiry');
select is((select count(*) from public.settings),0::bigint,'revoked settings empty');
select is((select count(*) from public.days),0::bigint,'revoked days empty');
select is((select count(*) from public.sleep),0::bigint,'revoked sleep empty');
select is((select count(*) from public.trackers),0::bigint,'revoked trackers empty');
select is((select count(*) from public.tracker_entries),0::bigint,'revoked entries empty');
select is((select count(*) from public.actions),0::bigint,'revoked actions empty');
select is((select count(*) from public.tasks),0::bigint,'revoked tasks empty');
select is((select count(*) from public.operation_receipts),0::bigint,'revoked receipts empty');
select is((select count(*) from public.ai_connections),0::bigint,'revoked registry empty, without RLS recursion');
select throws_ok('select * from public.'||q,'42501','AI connection is not active','revoked read RPC denied: '||q)
from unnest(array[
 'shtab_clock()', 'today_snapshot(''2025-01-08'')', 'ratings_compare(''2025-01-08'',''week'')',
 'overview_days(''2025-01-08'',''2025-01-08'')', 'overview_stats(''2025-01-08'',''2025-01-08'')',
 'tracker_grid(''b2000000-0000-4000-8000-000000000001'',''2025-01-08'',''2025-01-08'')',
 'tracker_stats(''2025-01-08'',''2025-01-08'')', 'discipline_score(7)',
 'weight_overview(''2025-01-08'',''2025-01-08'')', 'today_rings(''2025-01-08'')'
]) q;
select ok(pg_temp.read_is_blocked($$select * from public.trackers_due('2025-01-08')$$),'revoked due list is empty or denied');
select throws_ok($$select public.today_write('2025-01-08','day','{}',gen_random_uuid(),now())$$,'42501','AI connections are read-only','revoked AI still cannot write');
select throws_ok($$select public.ai_connection_create('fictional-self','other')$$,'42501','AI connections are read-only','revoked AI cannot recreate grant');

select set_config('request.jwt.claims',jsonb_set('{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated","client_id":"fictional-unknown"}'::jsonb,'{iat}',to_jsonb(floor(extract(epoch from now()))))::text,true);
select ok(not public.ai_access_active(),'unknown client denied');
select is((select count(*) from public.days),0::bigint,'unknown client sees no user data');
select is((select count(*) from public.ai_connections),0::bigint,'unknown client sees no registry');
select throws_ok($$select public.today_snapshot('2025-01-08')$$,'42501','AI connection is not active','unknown read RPC denied');
select throws_ok($$select public.tracker_write('{}')$$,'42501','AI connections are read-only','unknown client write denied');
select throws_ok($$select public.ai_connection_revoke('c2000000-0000-4000-8000-000000000002')$$,'42501','AI connections are read-only','unknown client cannot revoke');
select set_config('request.jwt.claims',jsonb_set('{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated","client_id":""}'::jsonb,'{iat}',to_jsonb(floor(extract(epoch from now()))))::text,true);
select is(public.request_client_id(),'','empty client_id is not mistaken for site');
select ok(not public.ai_access_active(),'empty client_id fails closed');

select set_config('request.jwt.claims',jsonb_set('{"sub":"a2000000-0000-4000-8000-000000000002","role":"authenticated","client_id":"fictional-claude-ro"}'::jsonb,'{iat}',to_jsonb(floor(extract(epoch from now()))))::text,true);
select ok(public.ai_access_active(),'other owner grant survived foreign revoke');
select is((select count(*) from public.ai_connections),0::bigint,'other owner AI cannot read registry either');
select throws_ok($$select * from public.today_snapshot('2025-01-08')$$,'42501',null,'direct AI source denied');

select set_config('request.jwt.claims','{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select set_config('test.new_connection_id',public.ai_connection_create('fictional-claude-ro','claude','ro','Fictional re-consent')::text,true);
select isnt(current_setting('test.connection_id'),current_setting('test.new_connection_id'),'re-consent creates a new row');
select is((select count(*) from public.ai_connections),2::bigint,'history retained after re-consent');
select set_config('request.jwt.claims',jsonb_set('{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated","client_id":"fictional-claude-ro","session_id":"d2000000-0000-4000-8000-000000000001","exp":4102444800}'::jsonb,'{iat}',to_jsonb(floor(extract(epoch from now()))))::text,true);
select ok(public.ai_access_active(),'freshly issued token can read after explicit re-consent');
select set_config('request.jwt.claims','{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select set_config('test.rw_id',public.ai_connection_create('fictional-rw','chatgpt','rw')::text,true);
select set_config('request.jwt.claims',jsonb_set('{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated","client_id":"fictional-rw"}'::jsonb,'{iat}',to_jsonb(floor(extract(epoch from now()))))::text,true);
select ok(public.ai_access_active('ro') and public.ai_access_active('rw'),'registered RW is readable too');
select throws_ok($$select public.today_write(null,null,null,null,null)$$,'42501','AI connections are read-only','even RW-labelled grants cannot write in this stage');
select throws_ok($$update public.settings set timezone='Europe/London'$$,'42501',null,'RW cannot change settings without SELECT visibility');
select is((with changed as (update public.settings set timezone='Europe/London' returning user_id) select count(*) from changed),0::bigint,'RW settings update with returning changes no rows');
select set_config('request.jwt.claims','{}',true);
select throws_ok($$select public.ai_connection_create('fictional-no-user','other')$$,'42501','Authentication required','missing subject cannot create connection');
select throws_ok($$select public.ai_connection_revoke('c2000000-0000-4000-8000-000000000002')$$,'42501','Authentication required','missing subject cannot revoke connection');
reset role;
select * from finish();
rollback;
