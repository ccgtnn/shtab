begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
-- Two fictional owners populate every business source. No production test hook.
insert into auth.users(id,email) values
 ('a3520000-0000-4000-8000-000000000001','rpcs-a@example.invalid'),
 ('a3520000-0000-4000-8000-000000000002','rpcs-b@example.invalid');
insert into public.settings(user_id,timezone,target_weight) values
 ('a3520000-0000-4000-8000-000000000001','UTC',70),
 ('a3520000-0000-4000-8000-000000000002','Asia/Yekaterinburg',140);
insert into public.ai_connections(user_id,client_id,agent) values
 ('a3520000-0000-4000-8000-000000000001','fictional-rpcs','other'),
 ('a3520000-0000-4000-8000-000000000002','fictional-rpcs','other');
insert into public.days(user_id,date,mood,notes) values
 ('a3520000-0000-4000-8000-000000000001','2025-01-08',7,'Fictional note A'),
 ('a3520000-0000-4000-8000-000000000002','2025-01-08',2,'Fictional note B');
insert into public.sleep(user_id,date,bed_at,wake_at,tz) values
 ('a3520000-0000-4000-8000-000000000001','2025-01-08','2025-01-07 23:00Z','2025-01-08 07:00Z','UTC'),
 ('a3520000-0000-4000-8000-000000000002','2025-01-08','2025-01-07 23:00Z','2025-01-08 01:00Z','UTC');
insert into public.trackers(id,user_id,name,kind,grp,unit,starts_on) values
 ('b3520000-0000-4000-8000-000000000001','a3520000-0000-4000-8000-000000000001','Weight A','number','body','кг','2025-01-01'),
 ('b3520000-0000-4000-8000-000000000002','a3520000-0000-4000-8000-000000000002','Weight B','number','body','кг','2025-01-01');
insert into public.tracker_entries(user_id,tracker_id,date,value_num,note) values
 ('a3520000-0000-4000-8000-000000000001','b3520000-0000-4000-8000-000000000001','2025-01-08',72,'Entry A'),
 ('a3520000-0000-4000-8000-000000000002','b3520000-0000-4000-8000-000000000002','2025-01-08',144,'Entry B');
insert into public.tasks(user_id,date,title,list,done_at) values
 ('a3520000-0000-4000-8000-000000000001','2025-01-08','Task A','today',now()),
 ('a3520000-0000-4000-8000-000000000002','2025-01-08','Task B','today',null);
insert into public.tasks(user_id,title,list) values
 ('a3520000-0000-4000-8000-000000000001','Inbox A','inbox'),
 ('a3520000-0000-4000-8000-000000000002','Inbox B','inbox');
insert into public.actions(user_id,date,text,kind) values
 ('a3520000-0000-4000-8000-000000000001','2025-01-08','Action A','good'),
 ('a3520000-0000-4000-8000-000000000002','2025-01-08','Action B','bad');

create extension if not exists dblink with schema extensions;
create function pg_temp.call_tool(p_tool text,p_from date default '2025-01-08',p_to date default '2025-01-08',p_notes boolean default false)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
begin
 case p_tool
 when 'get_day' then return public.ai_get_day(p_from,p_notes);
 when 'get_overview' then return public.ai_get_overview(p_from,p_to);
 when 'get_trackers' then return public.ai_get_trackers(p_from,p_to);
 when 'get_sleep' then return public.ai_get_sleep(p_from,p_to);
 when 'get_weight' then return public.ai_get_weight(p_from,p_to);
 else raise exception 'Unknown test tool'; end case;
end;
$$;
create temp table results(scenario text,tool text,payload jsonb);
grant select,insert on results to authenticated;
select ok(p.prosecdef and p.provolatile='v' and p.proowner='postgres'::regrole
 and p.proconfig @> array['search_path=""'] and p.prosrc !~* '\mexecute\M',p.proname||' trusted static definer')
from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'ai_get_%';
select ok(has_function_privilege('authenticated',p.oid,'execute')
 and not has_function_privilege('anon',p.oid,'execute') and not has_function_privilege('service_role',p.oid,'execute')
 and not exists(select 1 from aclexplode(p.proacl) a where a.grantee=0 and a.privilege_type='EXECUTE'),p.proname||' exact grants')
from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'ai_get_%';
select ok(not has_function_privilege(r,p.oid,'execute'),r||' cannot call '||p.proname)
from pg_proc p cross join unnest(array['anon','authenticated','service_role']) r
where p.pronamespace='private'::regnamespace;
select set_config('request.jwt.claims',jsonb_build_object('sub','a3520000-0000-4000-8000-000000000001','role','authenticated','client_id','fictional-rpcs','iat',floor(extract(epoch from now())))::text,true);
set local role authenticated;
insert into pg_temp.results select 'owner_a',t,pg_temp.call_tool(t) from unnest(array['get_overview','get_day','get_trackers','get_sleep','get_weight']) t;
reset role;
select set_config('request.jwt.claims',jsonb_build_object('sub','a3520000-0000-4000-8000-000000000002','role','authenticated','client_id','fictional-rpcs','iat',floor(extract(epoch from now())))::text,true);
set local role authenticated;
insert into pg_temp.results select 'owner_b',t,pg_temp.call_tool(t) from unnest(array['get_overview','get_day','get_trackers','get_sleep','get_weight']) t;
reset role;
select is(payload->>'ok','true',scenario||' success: '||tool) from results where scenario in ('owner_a','owner_b');
-- Compare every tool with the site/RLS source projected by the same whitelist.
-- The pre-existing chain suite independently proves the complete dependency graph.
select is((payload#>>'{data,snapshot,day,mood}')::int,7,'day A owns mood') from results where scenario='owner_a' and tool='get_day';
select is((payload#>>'{data,days,0,mood}')::int,7,'overview A owns mood') from results where scenario='owner_a' and tool='get_overview';
select is(payload#>>'{data,trackers,0,name}','Weight A','trackers A owns tracker') from results where scenario='owner_a' and tool='get_trackers';
select is((payload#>>'{data,sleep,0,sleep_minutes}')::numeric,480::numeric,'sleep A owns sleep') from results where scenario='owner_a' and tool='get_sleep';
select is((payload#>>'{data,weight,points,0,value}')::numeric,72::numeric,'weight A owns point') from results where scenario='owner_a' and tool='get_weight';
select isnt(a.payload->'data',b.payload->'data','distinct real data for both owners: '||a.tool)
from results a join results b using(tool) where a.scenario='owner_a' and b.scenario='owner_b';
select ok(payload::text !~ 'Fictional note B|Task B|Inbox B|Action B|Entry B|Weight B|user_id|tracker_id|client_id|import_batch|source',
 'no foreign or internal fields: '||tool) from results where scenario='owner_a';
select ok(not (payload#>'{data,snapshot,day}') ? 'notes' and not (payload#>'{data,snapshot,actions,0}') ? 'text'
 and not (payload#>'{data,snapshot,trackers,0}') ? 'note','notes omitted recursively') from results where scenario='owner_a' and tool='get_day';
select set_config('request.jwt.claims',jsonb_build_object('sub','a3520000-0000-4000-8000-000000000001','role','authenticated','client_id','fictional-rpcs','iat',floor(extract(epoch from now())))::text,true);
set local role authenticated;
insert into results values ('notes','get_day',public.ai_get_day('2025-01-08',true));
insert into results values ('default_notes','get_day',public.ai_get_day('2025-01-08'));
reset role;
select is(payload#>>'{data,snapshot,day,notes}','Fictional note A','explicit notes return owner text') from results where scenario='notes';
select is(payload#>>'{data,snapshot,actions,0,text}','Action A','explicit action text') from results where scenario='notes';
select is(payload#>>'{data,snapshot,trackers,0,note}','Entry A','explicit tracker note') from results where scenario='notes';
select ok(not (payload#>'{data,snapshot,day}') ? 'notes','default notes is false') from results where scenario='default_notes';
-- No client means a site JWT: no AI audit can be attributed to this token.
select set_config('request.jwt.claims',jsonb_build_object('sub','a3520000-0000-4000-8000-000000000001','role','authenticated','client_id',null,'iat',floor(extract(epoch from now())))::text,true);
set local role authenticated;
insert into pg_temp.results select 'site',t,pg_temp.call_tool(t) from unnest(array['get_overview','get_day','get_trackers','get_sleep','get_weight']) t;
reset role;
select is(payload#>>'{error,code}','denied','site token refused: '||tool) from results where scenario='site';
select set_config('request.jwt.claims',jsonb_build_object('sub','a3520000-0000-4000-8000-000000000001','role','authenticated','client_id','fictional-rpcs','iat',floor(extract(epoch from now())))::text,true);
update public.ai_connections set revoked_at=clock_timestamp() where user_id=auth.uid() and client_id='fictional-rpcs';
set local role authenticated;
insert into pg_temp.results select 'revoked',t,pg_temp.call_tool(t) from unnest(array['get_overview','get_day','get_trackers','get_sleep','get_weight']) t;
reset role;
select is(payload#>>'{error,code}','denied','revoked token refused: '||tool) from results where scenario='revoked';
update public.ai_connections set revoked_at=null where user_id=auth.uid() and client_id='fictional-rpcs';
set local role authenticated;
insert into pg_temp.results select 'null',t,pg_temp.call_tool(t ,null,'2025-01-08',false) from unnest(array['get_overview','get_day','get_trackers','get_sleep','get_weight']) t;
reset role;
select is(payload#>>'{error,code}','invalid','null rejected: '||tool) from results where scenario='null';
set local role authenticated;
insert into pg_temp.results select 'infinity',t,pg_temp.call_tool(t ,'infinity','infinity',false) from unnest(array['get_overview','get_day','get_trackers','get_sleep','get_weight']) t;
reset role;
select is(payload#>>'{error,code}','invalid','infinity rejected: '||tool) from results where scenario='infinity';
set local role authenticated;
insert into pg_temp.results select 'future',t,pg_temp.call_tool(t ,'9999-01-01','9999-01-01',false) from unnest(array['get_overview','get_day','get_trackers','get_sleep','get_weight']) t;
reset role;
select is(payload#>>'{error,code}','invalid','future rejected: '||tool) from results where scenario='future';
set local role authenticated;
insert into results values ('null_notes','get_day',public.ai_get_day('2025-01-08',null));
reset role;
select is(payload#>>'{error,code}','invalid','NULL include_notes invalid') from results where scenario='null_notes';
-- Range endpoints: 400 is valid input even if the output needs narrowing.
set local role authenticated;
select is(public.ai_get_overview('2025-01-09','2025-01-08')#>>'{error,code}','invalid','reverse range: overview');
select is(public.ai_get_overview('2024-01-01','2025-02-04')#>>'{error,code}','invalid','401 dates: overview');
select ok(coalesce(public.ai_get_overview('2024-01-01','2025-02-03')#>>'{error,code}','ok') in ('ok','too_large'),'400 dates passes input validation: overview');
select is(public.ai_get_trackers('2025-01-09','2025-01-08')#>>'{error,code}','invalid','reverse range: trackers');
select is(public.ai_get_trackers('2024-01-01','2025-02-04')#>>'{error,code}','invalid','401 dates: trackers');
select ok(coalesce(public.ai_get_trackers('2024-01-01','2025-02-03')#>>'{error,code}','ok') in ('ok','too_large'),'400 dates passes input validation: trackers');
select is(public.ai_get_sleep('2025-01-09','2025-01-08')#>>'{error,code}','invalid','reverse range: sleep');
select is(public.ai_get_sleep('2024-01-01','2025-02-04')#>>'{error,code}','invalid','401 dates: sleep');
select ok(coalesce(public.ai_get_sleep('2024-01-01','2025-02-03')#>>'{error,code}','ok') in ('ok','too_large'),'400 dates passes input validation: sleep');
select is(public.ai_get_weight('2025-01-09','2025-01-08')#>>'{error,code}','invalid','reverse range: weight');
select is(public.ai_get_weight('2024-01-01','2025-02-04')#>>'{error,code}','invalid','401 dates: weight');
select ok(coalesce(public.ai_get_weight('2024-01-01','2025-02-03')#>>'{error,code}','ok') in ('ok','too_large'),'400 dates passes input validation: weight');
reset role;
savepoint quota_case;
insert into public.ai_audit(user_id,client_id,tool,status,duration_ms,created_at,quota_counted)
select auth.uid(),public.request_client_id(),'get_day','ok',0,clock_timestamp(),true
from generate_series(1,59-(select count(*)::int from public.ai_audit where user_id=auth.uid() and client_id=public.request_client_id() and quota_counted));
set local role authenticated;
insert into results values ('sixtieth','get_overview',pg_temp.call_tool('get_overview'));
insert into results values ('limited','get_overview',pg_temp.call_tool('get_overview'));
reset role;
select is(payload->>'ok','true','60th succeeds: get_overview') from results where scenario='sixtieth';
select is(payload#>>'{error,code}','rate_limited','61st refused: get_overview') from results where scenario='limited';
select ok((payload#>>'{error,retry_after_seconds}')::int between 1 and 60,'Retry-After envelope: get_overview') from results where scenario='limited';
select is(current_setting('response.status'),'429','HTTP 429: get_overview');
select ok(current_setting('response.headers')::jsonb @> '[{"Cache-Control":"no-store"}]'::jsonb,'no-store header: get_overview');
select is((select count(*) from public.ai_audit a join results r on a.request_id=(r.payload->>'request_id')::uuid where r.scenario='limited' and not a.quota_counted),1::bigint,'one uncounted refusal audit: get_overview');
select ok(current_setting('response.headers')::jsonb @> jsonb_build_array(jsonb_build_object('Retry-After',(select payload#>>'{error,retry_after_seconds}' from results where scenario='limited'))),'HTTP Retry-After matches envelope: get_overview');
rollback to quota_case;
savepoint quota_case;
insert into public.ai_audit(user_id,client_id,tool,status,duration_ms,created_at,quota_counted)
select auth.uid(),public.request_client_id(),'get_day','ok',0,clock_timestamp(),true
from generate_series(1,59-(select count(*)::int from public.ai_audit where user_id=auth.uid() and client_id=public.request_client_id() and quota_counted));
set local role authenticated;
insert into results values ('sixtieth','get_day',pg_temp.call_tool('get_day'));
insert into results values ('limited','get_day',pg_temp.call_tool('get_day'));
reset role;
select is(payload->>'ok','true','60th succeeds: get_day') from results where scenario='sixtieth';
select is(payload#>>'{error,code}','rate_limited','61st refused: get_day') from results where scenario='limited';
select ok((payload#>>'{error,retry_after_seconds}')::int between 1 and 60,'Retry-After envelope: get_day') from results where scenario='limited';
select is(current_setting('response.status'),'429','HTTP 429: get_day');
select ok(current_setting('response.headers')::jsonb @> '[{"Cache-Control":"no-store"}]'::jsonb,'no-store header: get_day');
select is((select count(*) from public.ai_audit a join results r on a.request_id=(r.payload->>'request_id')::uuid where r.scenario='limited' and not a.quota_counted),1::bigint,'one uncounted refusal audit: get_day');
select ok(current_setting('response.headers')::jsonb @> jsonb_build_array(jsonb_build_object('Retry-After',(select payload#>>'{error,retry_after_seconds}' from results where scenario='limited'))),'HTTP Retry-After matches envelope: get_day');
rollback to quota_case;
savepoint quota_case;
insert into public.ai_audit(user_id,client_id,tool,status,duration_ms,created_at,quota_counted)
select auth.uid(),public.request_client_id(),'get_day','ok',0,clock_timestamp(),true
from generate_series(1,59-(select count(*)::int from public.ai_audit where user_id=auth.uid() and client_id=public.request_client_id() and quota_counted));
set local role authenticated;
insert into results values ('sixtieth','get_trackers',pg_temp.call_tool('get_trackers'));
insert into results values ('limited','get_trackers',pg_temp.call_tool('get_trackers'));
reset role;
select is(payload->>'ok','true','60th succeeds: get_trackers') from results where scenario='sixtieth';
select is(payload#>>'{error,code}','rate_limited','61st refused: get_trackers') from results where scenario='limited';
select ok((payload#>>'{error,retry_after_seconds}')::int between 1 and 60,'Retry-After envelope: get_trackers') from results where scenario='limited';
select is(current_setting('response.status'),'429','HTTP 429: get_trackers');
select ok(current_setting('response.headers')::jsonb @> '[{"Cache-Control":"no-store"}]'::jsonb,'no-store header: get_trackers');
select is((select count(*) from public.ai_audit a join results r on a.request_id=(r.payload->>'request_id')::uuid where r.scenario='limited' and not a.quota_counted),1::bigint,'one uncounted refusal audit: get_trackers');
select ok(current_setting('response.headers')::jsonb @> jsonb_build_array(jsonb_build_object('Retry-After',(select payload#>>'{error,retry_after_seconds}' from results where scenario='limited'))),'HTTP Retry-After matches envelope: get_trackers');
rollback to quota_case;
savepoint quota_case;
insert into public.ai_audit(user_id,client_id,tool,status,duration_ms,created_at,quota_counted)
select auth.uid(),public.request_client_id(),'get_day','ok',0,clock_timestamp(),true
from generate_series(1,59-(select count(*)::int from public.ai_audit where user_id=auth.uid() and client_id=public.request_client_id() and quota_counted));
set local role authenticated;
insert into results values ('sixtieth','get_sleep',pg_temp.call_tool('get_sleep'));
insert into results values ('limited','get_sleep',pg_temp.call_tool('get_sleep'));
reset role;
select is(payload->>'ok','true','60th succeeds: get_sleep') from results where scenario='sixtieth';
select is(payload#>>'{error,code}','rate_limited','61st refused: get_sleep') from results where scenario='limited';
select ok((payload#>>'{error,retry_after_seconds}')::int between 1 and 60,'Retry-After envelope: get_sleep') from results where scenario='limited';
select is(current_setting('response.status'),'429','HTTP 429: get_sleep');
select ok(current_setting('response.headers')::jsonb @> '[{"Cache-Control":"no-store"}]'::jsonb,'no-store header: get_sleep');
select is((select count(*) from public.ai_audit a join results r on a.request_id=(r.payload->>'request_id')::uuid where r.scenario='limited' and not a.quota_counted),1::bigint,'one uncounted refusal audit: get_sleep');
select ok(current_setting('response.headers')::jsonb @> jsonb_build_array(jsonb_build_object('Retry-After',(select payload#>>'{error,retry_after_seconds}' from results where scenario='limited'))),'HTTP Retry-After matches envelope: get_sleep');
rollback to quota_case;
savepoint quota_case;
insert into public.ai_audit(user_id,client_id,tool,status,duration_ms,created_at,quota_counted)
select auth.uid(),public.request_client_id(),'get_day','ok',0,clock_timestamp(),true
from generate_series(1,59-(select count(*)::int from public.ai_audit where user_id=auth.uid() and client_id=public.request_client_id() and quota_counted));
set local role authenticated;
insert into results values ('sixtieth','get_weight',pg_temp.call_tool('get_weight'));
insert into results values ('limited','get_weight',pg_temp.call_tool('get_weight'));
reset role;
select is(payload->>'ok','true','60th succeeds: get_weight') from results where scenario='sixtieth';
select is(payload#>>'{error,code}','rate_limited','61st refused: get_weight') from results where scenario='limited';
select ok((payload#>>'{error,retry_after_seconds}')::int between 1 and 60,'Retry-After envelope: get_weight') from results where scenario='limited';
select is(current_setting('response.status'),'429','HTTP 429: get_weight');
select ok(current_setting('response.headers')::jsonb @> '[{"Cache-Control":"no-store"}]'::jsonb,'no-store header: get_weight');
select is((select count(*) from public.ai_audit a join results r on a.request_id=(r.payload->>'request_id')::uuid where r.scenario='limited' and not a.quota_counted),1::bigint,'one uncounted refusal audit: get_weight');
select ok(current_setting('response.headers')::jsonb @> jsonb_build_array(jsonb_build_object('Retry-After',(select payload#>>'{error,retry_after_seconds}' from results where scenario='limited'))),'HTTP Retry-After matches envelope: get_weight');
rollback to quota_case;
savepoint large_case;
update public.days set notes=repeat('я',4097) where user_id=auth.uid();
set local role authenticated;
insert into results values ('long_text','get_day',public.ai_get_day('2025-01-08',true));
insert into results values ('hidden_long_text','get_day',public.ai_get_day('2025-01-08'));
reset role;
select is(payload#>>'{error,code}','too_large','8194 UTF-8 bytes rejected') from results where scenario='long_text';
select is(payload->>'ok','true','hidden long notes do not count as emitted text') from results where scenario='hidden_long_text';
rollback to large_case;
savepoint text_boundary;
update public.days set notes=repeat('я',4096) where user_id=auth.uid();
set local role authenticated;
select is(public.ai_get_day('2025-01-08',true)->>'ok','true','8192 UTF-8 bytes allowed');
reset role;
rollback to text_boundary;
savepoint escaped_bytes;
update public.days set notes=repeat(chr(92),8000),wellbeing_note=repeat(chr(92),8000) where user_id=auth.uid();
set local role authenticated;
insert into results values ('escaped','get_day',public.ai_get_day('2025-01-08',true));
reset role;
select is(payload#>>'{error,code}','too_large','JSON escaping exceeds 24 KiB although each text is below 8 KiB') from results where scenario='escaped';
select is(current_setting('response.status'),'413','too_large uses HTTP 413');
rollback to escaped_bytes;
savepoint elements;
insert into public.tasks(user_id,date,title,list) select auth.uid(),'2025-01-08','Task '||g,'today' from generate_series(1,1001) g;
set local role authenticated;
insert into results values ('large','get_day',public.ai_get_day('2025-01-08'));
reset role;
select is(payload#>>'{error,code}','too_large','day array exceeds 1000') from results where scenario='large';
select ok(not r.payload ? 'data' and a.status='too_large' and a.quota_counted
 and a.response_bytes=octet_length(r.payload::text),'oversize hides data and audits one counted attempt: '||r.tool)
from results r join public.ai_audit a on a.request_id=(r.payload->>'request_id')::uuid where scenario='large';
select is((select count(*) from public.ai_audit a join results r on a.request_id=(r.payload->>'request_id')::uuid where scenario='large'),1::bigint,'oversize audit exactly once');
rollback to elements;
savepoint tracker_elements;
insert into public.trackers(user_id,name,kind,grp,starts_on) select auth.uid(),'Tracker '||g,'check','other','2025-01-08' from generate_series(1,1001) g;
set local role authenticated;
insert into results values ('large','get_trackers',public.ai_get_trackers('2025-01-08','2025-01-08'));
reset role;
select is(payload#>>'{error,code}','too_large','trackers array exceeds 1000') from results where scenario='large';
select ok(not r.payload ? 'data' and a.status='too_large' and a.quota_counted
 and a.response_bytes=octet_length(r.payload::text),'oversize hides data and audits one counted attempt: '||r.tool)
from results r join public.ai_audit a on a.request_id=(r.payload->>'request_id')::uuid where scenario='large';
select is((select count(*) from public.ai_audit a join results r on a.request_id=(r.payload->>'request_id')::uuid where scenario='large'),1::bigint,'oversize audit exactly once');
rollback to tracker_elements;
savepoint weight_bytes;
-- Real weight columns cannot currently produce 24 KiB in 400 dates. A
-- transaction-local source replacement proves the wrapper still fails closed
-- if that read contract grows; rolled back before other tests, no shipped hook.
create or replace function public.weight_overview(p_from date,p_to date)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('target_weight',80,'trend_kg_per_week',null,'forecast_date',null,
 'trend_line',null,'points',(select jsonb_agg(jsonb_build_object('date','2025-01-08','value',1)) from generate_series(1,1001)));
$$;
set local role authenticated;
insert into results values ('large','get_weight',public.ai_get_weight('2025-01-08','2025-01-08'));
reset role;
select is(payload#>>'{error,code}','too_large','weight oversized source refused without truncation') from results where scenario='large';
select ok(not r.payload ? 'data' and a.status='too_large' and a.quota_counted
 and a.response_bytes=octet_length(r.payload::text),'oversize hides data and audits one counted attempt: '||r.tool)
from results r join public.ai_audit a on a.request_id=(r.payload->>'request_id')::uuid where scenario='large';
select is((select count(*) from public.ai_audit a join results r on a.request_id=(r.payload->>'request_id')::uuid where scenario='large'),1::bigint,'oversize audit exactly once');
rollback to weight_bytes;
savepoint envelope_bytes;
set local role authenticated;
insert into results values ('large','get_overview',pg_temp.call_tool('get_overview','2024-01-01','2025-02-03'));
reset role;
select is(payload#>>'{error,code}','too_large','400 dates exceed envelope without truncation: get_overview') from results where scenario='large';
select is((select status from public.ai_audit where request_id=(select (payload->>'request_id')::uuid from results where scenario='large')),'too_large','too_large audited: get_overview');
select ok(not r.payload ? 'data' and a.status='too_large' and a.quota_counted
 and a.response_bytes=octet_length(r.payload::text),'oversize hides data and audits one counted attempt: '||r.tool)
from results r join public.ai_audit a on a.request_id=(r.payload->>'request_id')::uuid where scenario='large';
select is((select count(*) from public.ai_audit a join results r on a.request_id=(r.payload->>'request_id')::uuid where scenario='large'),1::bigint,'oversize audit exactly once');
rollback to envelope_bytes;
savepoint envelope_bytes;
set local role authenticated;
insert into results values ('large','get_sleep',pg_temp.call_tool('get_sleep','2024-01-01','2025-02-03'));
reset role;
select is(payload#>>'{error,code}','too_large','400 dates exceed envelope without truncation: get_sleep') from results where scenario='large';
select is((select status from public.ai_audit where request_id=(select (payload->>'request_id')::uuid from results where scenario='large')),'too_large','too_large audited: get_sleep');
select ok(not r.payload ? 'data' and a.status='too_large' and a.quota_counted
 and a.response_bytes=octet_length(r.payload::text),'oversize hides data and audits one counted attempt: '||r.tool)
from results r join public.ai_audit a on a.request_id=(r.payload->>'request_id')::uuid where scenario='large';
select is((select count(*) from public.ai_audit a join results r on a.request_id=(r.payload->>'request_id')::uuid where scenario='large'),1::bigint,'oversize audit exactly once');
rollback to envelope_bytes;
select extensions.dblink_connect('rpc_slots',format('host=%s port=%s dbname=%I user=postgres password=postgres',inet_server_addr(),current_setting('port'),current_database()));
select extensions.dblink_exec('rpc_slots','begin');
insert into public.ai_connections(user_id,client_id,agent) values(auth.uid(),'fictional-concurrency','other');
select set_config('request.jwt.claims',jsonb_build_object('sub','a3520000-0000-4000-8000-000000000001','role','authenticated','client_id','fictional-concurrency','iat',floor(extract(epoch from now())))::text,true);
select * from extensions.dblink('rpc_slots',format('select pg_advisory_xact_lock(%s),pg_advisory_xact_lock(%s)',
 (private.ai_quota_keys())[1],(private.ai_quota_keys())[2])) as x(a text,b text);
set local role authenticated;
insert into pg_temp.results select 'concurrency',t,pg_temp.call_tool(t) from unnest(array['get_overview','get_day','get_trackers','get_sleep','get_weight']) t;
reset role;
select is(payload#>>'{error,code}','rate_limited','both slots occupied: '||tool) from results where scenario='concurrency';
select is(payload#>>'{error,retry_after_seconds}','1','concurrency retry 1s: '||tool) from results where scenario='concurrency';
select extensions.dblink_exec('rpc_slots','rollback');
select extensions.dblink_disconnect('rpc_slots');
-- The next attempt works once the separate backend releases both slots.
set local role authenticated;
select is(public.ai_get_day('2025-01-08')->>'ok','true','released slots admit next wrapper');
reset role;
select set_config('request.jwt.claims',jsonb_build_object('sub','a3520000-0000-4000-8000-000000000001','role','authenticated','client_id','fictional-rpcs','iat',floor(extract(epoch from now())))::text,true);
savepoint rollback_attempt;
set local role authenticated;
insert into pg_temp.results select 'rollback',t,pg_temp.call_tool(t) from unnest(array['get_overview','get_day','get_trackers','get_sleep','get_weight']) t;
reset role;
rollback to rollback_attempt;
select is((select count(*) from public.ai_audit a join results r on a.request_id=(r.payload->>'request_id')::uuid where r.scenario='rollback'),0::bigint,'rollback leaves no audit/quota');
-- Strong check independent of the rolled-back results table.
create temp table quota_before as select count(*) n from public.ai_audit where quota_counted;
savepoint rollback_again;
set local role authenticated;
insert into pg_temp.results select 'rollback_again',t,pg_temp.call_tool(t) from unnest(array['get_overview','get_day','get_trackers','get_sleep','get_weight']) t;
reset role;
rollback to rollback_again;
select is((select count(*) from public.ai_audit where quota_counted),(select n from quota_before),'five rolled-back wrappers consume no quota');
-- Every persisted response in this transaction has exactly one matching audit,
-- with server tool, status, byte length and quota attribution. Site has none.
select is((select count(*) from public.ai_audit a where a.request_id=(r.payload->>'request_id')::uuid),
 case when scenario='site' then 0 else 1 end::bigint,'exactly one audit: '||scenario||'/'||tool) from results r;
select ok(a.tool=r.tool and a.status=case when r.payload->>'ok'='true' then 'ok' else r.payload#>>'{error,code}' end
 and a.response_bytes=octet_length(r.payload::text)
 and a.quota_counted=(r.scenario not in ('revoked','concurrency')),'trusted audit metadata: '||scenario||'/'||r.tool)
from results r join public.ai_audit a on a.request_id=(r.payload->>'request_id')::uuid;
select ok(not payload ? 'data','errors contain no data: '||scenario||'/'||tool) from results where payload->>'ok'='false';
-- Failure to persist audit must never return business data or make a second attempt.
savepoint audit_failure;
alter table public.ai_audit add constraint fictional_audit_failure check (tool<>'get_day') not valid;
set local role authenticated;
select is(public.ai_get_day('2025-01-08')#>>'{error,code}','error','audit insert failure hides data');
select is(current_setting('response.status'),'503','audit insert failure HTTP 503');
reset role;
rollback to audit_failure;
savepoint source_failure;
create or replace function public.weight_overview(p_from date,p_to date)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin raise exception 'Fictional sensitive source error' using errcode='22023'; end;
$$;
set local role authenticated;
insert into results values ('source_error','get_weight',public.ai_get_weight('2025-01-08','2025-01-08'));
reset role;
select is(payload#>>'{error,code}','error','source errors become generic envelope') from results where scenario='source_error';
select ok(not payload ? 'data' and payload::text not like '%sensitive%','source errors never expose SQLERRM or data') from results where scenario='source_error';
select is((select count(*) from public.ai_audit a join results r on a.request_id=(r.payload->>'request_id')::uuid
 where scenario='source_error' and a.status='error' and a.quota_counted),1::bigint,'handled source error counts quota and audits once');
rollback to source_failure;
select throws_ok($$select private.ai_check_payload(jsonb_build_array(repeat('я',4097)))$$,'54000',null,'byte limit independently enforced');
select lives_ok($$select private.ai_check_payload((select jsonb_agg(null::text) from generate_series(1,1000)))$$,'1000 emitted elements allowed');
select throws_ok($$select private.ai_check_payload((select jsonb_agg(null::text) from generate_series(1,1001)))$$,'54000',null,'1001 elements rejected');
select throws_ok($$select private.ai_check_payload(jsonb_build_object('a',(select jsonb_agg(null::text) from generate_series(1,600)), 'b',(select jsonb_agg(null::text) from generate_series(1,401))))$$,'54000',null,'element count sums all arrays');
savepoint null_projection;
create or replace function public.today_snapshot(p_date date default null)
returns jsonb language sql stable security invoker set search_path='' as $$ select 'null'::jsonb; $$;
set local role authenticated;
select is(pg_temp.call_tool('get_day')#>'{data,snapshot}','null'::jsonb,'null source object stays null: snapshot');
reset role;
rollback to null_projection;
savepoint null_projection;
create or replace function public.overview_stats(p_from date,p_to date)
returns jsonb language sql stable security invoker set search_path='' as $$ select 'null'::jsonb; $$;
set local role authenticated;
select is(pg_temp.call_tool('get_overview')#>'{data,stats}','null'::jsonb,'null source object stays null: stats');
reset role;
rollback to null_projection;
savepoint null_projection;
create or replace function public.weight_overview(p_from date,p_to date)
returns jsonb language sql stable security invoker set search_path='' as $$ select 'null'::jsonb; $$;
set local role authenticated;
select is(pg_temp.call_tool('get_weight')#>'{data,weight}','null'::jsonb,'null source object stays null: weight');
reset role;
rollback to null_projection;
set local role authenticated;
select is((public.ai_get_day('2025-01-08')#>>'{data,snapshot,day,mood}')::integer,7,
 'real source restored after transaction-local projection fixtures');
reset role;
select * from finish();
rollback;
