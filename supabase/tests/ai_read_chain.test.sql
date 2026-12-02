begin;
create extension if not exists pgtap with schema extensions;
-- Exercise the optional GraphQL route even when a local stack leaves it disabled.
create extension if not exists pg_graphql with schema graphql;
select no_plan();
-- Two fictional owners populate every business source. No production test hook.
insert into auth.users(id,email) values
 ('a3510000-0000-4000-8000-000000000001','chain-a@example.invalid'),
 ('a3510000-0000-4000-8000-000000000002','chain-b@example.invalid');
insert into public.settings(user_id,timezone,target_weight) values
 ('a3510000-0000-4000-8000-000000000001','UTC',70),
 ('a3510000-0000-4000-8000-000000000002','Asia/Yekaterinburg',140);
insert into public.ai_connections(user_id,client_id,agent) values
 ('a3510000-0000-4000-8000-000000000001','fictional-chain','other'),
 ('a3510000-0000-4000-8000-000000000002','fictional-chain','other');
insert into public.days(user_id,date,mood,notes) values
 ('a3510000-0000-4000-8000-000000000001','2025-01-08',7,'Fictional note A'),
 ('a3510000-0000-4000-8000-000000000002','2025-01-08',2,'Fictional note B');
insert into public.sleep(user_id,date,bed_at,wake_at,tz) values
 ('a3510000-0000-4000-8000-000000000001','2025-01-08','2025-01-07 23:00Z','2025-01-08 07:00Z','UTC'),
 ('a3510000-0000-4000-8000-000000000002','2025-01-08','2025-01-07 23:00Z','2025-01-08 01:00Z','UTC');
insert into public.trackers(id,user_id,name,kind,grp,unit,starts_on) values
 ('b3510000-0000-4000-8000-000000000001','a3510000-0000-4000-8000-000000000001','Weight A','number','body','кг','2025-01-01'),
 ('b3510000-0000-4000-8000-000000000002','a3510000-0000-4000-8000-000000000002','Weight B','number','body','кг','2025-01-01');
insert into public.tracker_entries(user_id,tracker_id,date,value_num,note) values
 ('a3510000-0000-4000-8000-000000000001','b3510000-0000-4000-8000-000000000001','2025-01-08',72,'Entry A'),
 ('a3510000-0000-4000-8000-000000000002','b3510000-0000-4000-8000-000000000002','2025-01-08',144,'Entry B');
insert into public.tasks(user_id,date,title,list,done_at) values
 ('a3510000-0000-4000-8000-000000000001','2025-01-08','Task A','today',now()),
 ('a3510000-0000-4000-8000-000000000002','2025-01-08','Task B','today',null);
insert into public.tasks(user_id,title,list) values
 ('a3510000-0000-4000-8000-000000000001','Inbox A','inbox'),
 ('a3510000-0000-4000-8000-000000000002','Inbox B','inbox');
insert into public.actions(user_id,date,text,kind) values
 ('a3510000-0000-4000-8000-000000000001','2025-01-08','Action A','good'),
 ('a3510000-0000-4000-8000-000000000002','2025-01-08','Action B','bad');

-- Fixed test-only dispatch to the five planned tools' real source chains.
-- It does not implement public ai_get_* or claim to test their future projections.
create function pg_temp.read_source(p_tool text) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
begin
  case p_tool
  when 'get_overview' then return jsonb_build_object(
    'days',(select jsonb_agg(to_jsonb(d) order by d.date) from public.overview_days('2025-01-08','2025-01-08') d),
    'stats',public.overview_stats('2025-01-08','2025-01-08'));
  when 'get_day' then return public.today_snapshot('2025-01-08');
  when 'get_trackers' then return (select jsonb_agg(to_jsonb(t) order by t.id) from public.tracker_stats('2025-01-08','2025-01-08') t);
  when 'get_sleep' then return (select jsonb_agg(jsonb_build_object('date',d.date,'bed_local',d.bed_local,
    'wake_local',d.wake_local,'sleep_minutes',d.sleep_minutes,'sleep_score',d.sleep_score) order by d.date)
    from public.overview_days('2025-01-08','2025-01-08') d);
  when 'get_weight' then return public.weight_overview('2025-01-08','2025-01-08');
  else raise exception 'Unknown test source';
  end case;
end;
$$;
create function pg_temp.read_as_definer(p_tool text) returns jsonb
language sql stable security definer set search_path='' as $$ select pg_temp.read_source(p_tool); $$;
alter function pg_temp.read_as_definer(text) owner to postgres;
create temp table source_baseline(owner_id uuid,tool text,payload jsonb);
grant select,insert on source_baseline to authenticated;

-- Save site/RLS results for BOTH users, then compare the very same graphs while
-- nested under a postgres-owned definer with an OAuth JWT and RLS bypassed.
select set_config('request.jwt.claims','{"sub":"a3510000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
insert into pg_temp.source_baseline select auth.uid(),t,pg_temp.read_source(t)
  from unnest(array['get_overview','get_day','get_trackers','get_sleep','get_weight']) t;
select is((public.today_snapshot('2025-01-08')->'day'->>'mood')::int,7,'site A has real owned data');
select set_config('request.jwt.claims','{"sub":"a3510000-0000-4000-8000-000000000002","role":"authenticated"}',true);
insert into pg_temp.source_baseline select auth.uid(),t,pg_temp.read_source(t)
  from unnest(array['get_overview','get_day','get_trackers','get_sleep','get_weight']) t;
select is((public.today_snapshot('2025-01-08')->'day'->>'mood')::int,2,'site B has distinct real owned data');
select set_config('request.jwt.claims',jsonb_build_object('sub','a3510000-0000-4000-8000-000000000001',
  'role','authenticated','client_id','fictional-chain','iat',floor(extract(epoch from now())))::text,true);
select is(pg_temp.read_as_definer(tool),payload,'postgres graph for A equals owner-scoped site: '||tool)
from pg_temp.source_baseline where owner_id=auth.uid() order by tool;
select throws_ok(format('select pg_temp.read_source(%L)',tool),'42501',null,'direct graph for A denied: '||tool)
from pg_temp.source_baseline where owner_id=auth.uid() order by tool;
select set_config('request.jwt.claims',jsonb_build_object('sub','a3510000-0000-4000-8000-000000000002',
  'role','authenticated','client_id','fictional-chain','iat',floor(extract(epoch from now())))::text,true);
select is(pg_temp.read_as_definer(tool),payload,'postgres graph for B equals owner-scoped site: '||tool)
from pg_temp.source_baseline where owner_id=auth.uid() order by tool;
select throws_ok(format('select pg_temp.read_source(%L)',tool),'42501',null,'direct graph for B denied: '||tool)
from pg_temp.source_baseline where owner_id=auth.uid() order by tool;
select throws_ok('select * from public.'||q,'42501',null,'direct active AI RPC denied: '||q)
from unnest(array[
 'shtab_clock()', 'today_snapshot(''2025-01-08'')', 'ratings_compare(''2025-01-08'',''week'')',
 'overview_days(''2025-01-08'',''2025-01-08'')', 'overview_stats(''2025-01-08'',''2025-01-08'')',
 'tracker_grid(''b3510000-0000-4000-8000-000000000001'',''2025-01-08'',''2025-01-08'')',
 'tracker_stats(''2025-01-08'',''2025-01-08'')', 'discipline_score(7)',
 'weight_overview(''2025-01-08'',''2025-01-08'')', 'today_rings(''2025-01-08'')', 'trackers_due(''2025-01-08'')',
 'trackers_due(''9999-01-01'')', 'today_rings(''9999-01-01'')'
]) q;
select throws_ok('select * from public.'||q,'42501',null,'strict guard precedes range validation: '||q)
from unnest(array['overview_stats(null,null)','tracker_grid(null,null,null)']) q;
-- Each populated business table is invisible, including aggregate and row paths.
select is((select count(*) from pg_temp.source_baseline where owner_id=auth.uid()),5::bigint,
 'site baseline contains every source tool');
create function pg_temp.visible_count(p_table text) returns bigint
language plpgsql security invoker set search_path='' as $$
declare n bigint;
begin
 execute format('select count(*) from public.%I',p_table) into n;
 return n;
end;
$$;
select is(pg_temp.visible_count(t),0::bigint,'AI direct count empty: '||t)
from unnest(array['settings','days','sleep','trackers','tracker_entries','actions','tasks']) t;
select is_empty(format('select * from public.%I',t),'AI direct rows empty: '||t)
from unnest(array['settings','days','sleep','trackers','tracker_entries','actions','tasks']) t;
select throws_ok($$select public.ai_audit_log('get_day','ok',1)$$,'42501',null,'AI cannot manufacture legacy audit');
-- GraphQL uses the same authenticated/RLS context. These are real collection
-- queries, so a security-definer alternative would reveal the populated rows.
select diag('GraphQL query errors: '||coalesce(graphql_public.graphql(query => '{ daysCollection { edges { node { __typename } } } }')->'errors','[]'::jsonb)::text);
select is(graphql_public.graphql(query => format('{ %sCollection { edges { node { __typename } } } }',t))
 #>array['data',t||'Collection','edges'],'[]'::jsonb,'GraphQL has no AI rows: '||t)
from unnest(array['settings','days','sleep','trackers','tracker_entries','actions','tasks']) t;
-- Reuse the same signed-claims fixture after site revocation, without changing
-- iat, subject or client. Only the grant changed; all eleven direct reads deny.
reset role;
update public.ai_connections set revoked_at=clock_timestamp()
  where user_id=auth.uid() and client_id=public.request_client_id() and revoked_at is null;
set local role authenticated;
select ok(not public.ai_access_active('ro'),'same AI claims become inactive after revoke');
select throws_ok('select * from public.'||q,'42501','AI connection is not active','revoked direct MCP RPC denied: '||q)
from unnest(array[
 'shtab_clock()', 'today_snapshot(''2025-01-08'')', 'ratings_compare(''2025-01-08'',''week'')',
 'overview_days(''2025-01-08'',''2025-01-08'')', 'overview_stats(''2025-01-08'',''2025-01-08'')',
 'tracker_grid(''b3510000-0000-4000-8000-000000000002'',''2025-01-08'',''2025-01-08'')',
 'tracker_stats(''2025-01-08'',''2025-01-08'')', 'discipline_score(7)',
 'weight_overview(''2025-01-08'',''2025-01-08'')', 'today_rings(''2025-01-08'')', 'trackers_due(''2025-01-08'')'
]) q;
select throws_ok($$select private.ai_audit_finish(gen_random_uuid(),'get_day','ok',0,10,true)$$,
 '42501',null,'API cannot manufacture trusted audit');
reset role;
-- Test source comparisons are non-vacuous for every tool.
select isnt(a.payload,b.payload,'two fixture owners have different outputs for '||a.tool)
from pg_temp.source_baseline a join pg_temp.source_baseline b using(tool)
where a.owner_id='a3510000-0000-4000-8000-000000000001' and b.owner_id='a3510000-0000-4000-8000-000000000002';
select is((select count(*) from public.tracker_grid('b3510000-0000-4000-8000-000000000001','2025-01-08','2025-01-08')),
 0::bigint,'postgres graph refuses foreign tracker even without RLS');
select is((select count(*) from public.trackers_due('2025-01-08')),1::bigint,'postgres due list has one owned tracker');
select is((select user_id from public.shtab_clock()),auth.uid(),'postgres clock remains scoped to JWT owner');
select is((select mood from public.ratings_compare('2025-01-09','day')),2::numeric,'postgres comparison excludes foreign day');
select is((public.discipline_score(7)->>'days')::integer,7,'postgres discipline chain executes');
-- Emergency revocation closes AI while the same owner's site reads persist.
set local role authenticated;
select set_config('request.jwt.claims',(current_setting('request.jwt.claims')::jsonb-'client_id')::text,true);
select is(pg_temp.read_source(tool),payload,'site graph unchanged after AI revoke: '||tool)
from pg_temp.source_baseline where owner_id=auth.uid() order by tool;
select is((select count(*) from public.ai_connections where revoked_at is not null),1::bigint,
 'site still sees revoked registry row');
select is((select count(*) from public.ai_audit),0::bigint,'site still reads its audit history');
reset role;
select * from finish();
rollback;
