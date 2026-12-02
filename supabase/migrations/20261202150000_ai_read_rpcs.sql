-- V3-5 / 2: audited RO entry points. Existing RPCs and Edge stay compatible.
begin;
-- Pure, private projection helpers; missing keys and JSON null retain their meaning.
create function private.ai_pick(p_value jsonb,p_keys text[])
returns jsonb language sql immutable security invoker set search_path='' as $$
 select case when p_value is null or p_value='null'::jsonb then 'null'::jsonb
 else coalesce((select jsonb_object_agg(k,v) from jsonb_each(p_value) e(k,v) where k=any(p_keys)),'{}'::jsonb) end;
$$;
create function private.ai_notes(p_value jsonb,p_keys text[],p_text_keys text[],p_include boolean)
returns jsonb language sql immutable security invoker set search_path='' as $$
 select case when p_value is null or p_value='null'::jsonb then 'null'::jsonb else
 private.ai_pick(p_value,p_keys)||jsonb_build_object('has_notes',exists(
   select 1 from unnest(p_text_keys) k where jsonb_typeof(p_value->k)='string' and btrim(p_value->>k)<>''))
 ||case when p_include then private.ai_pick(p_value,p_text_keys) else '{}'::jsonb end end;
$$;
create function private.ai_rows(p_value jsonb,p_keys text[],p_text_keys text[] default null,p_include boolean default false)
returns jsonb language plpgsql immutable security invoker set search_path='' as $$
begin
 if p_value is null or p_value='null'::jsonb then return 'null'::jsonb; end if;
 if jsonb_array_length(p_value)>1000 then raise exception 'AI result limit' using errcode='54000'; end if;
 return (select coalesce(jsonb_agg(case when p_text_keys is null then private.ai_pick(v,p_keys)
   else private.ai_notes(v,p_keys,p_text_keys,p_include) end order by n),'[]'::jsonb)
   from (select v,n from jsonb_array_elements(p_value) with ordinality e(v,n) limit 1001) bounded);
end;
$$;
-- Count all emitted array elements and UTF-8 bytes of every emitted string,
-- including nested arrays; never inspect hidden notes as emitted text.
create function private.ai_check_payload(p_value jsonb)
returns void language plpgsql immutable security invoker set search_path='' as $$
declare v_count bigint; v_long boolean;
begin
 with recursive nodes(v) as (
   select p_value
   union all
   select e.v from nodes n cross join lateral (
     select value as v from jsonb_each(case when jsonb_typeof(n.v)='object' then n.v else '{}'::jsonb end)
     union all
     select value from jsonb_array_elements(case when jsonb_typeof(n.v)='array' then n.v else '[]'::jsonb end)
   ) e
 ) select coalesce(sum(case when jsonb_typeof(v)='array' then jsonb_array_length(v) else 0 end),0),
   coalesce(bool_or(jsonb_typeof(v)='string' and octet_length(v#>>'{}')>8192),false)
 into v_count,v_long from nodes;
 if v_count>1000 or v_long then raise exception 'AI result limit' using errcode='54000'; end if;
end;
$$;

create function public.ai_get_overview(p_from date,p_to date)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 v_request uuid:=gen_random_uuid(); v_start timestamptz:=clock_timestamp();
 v_admit jsonb; v_counted boolean:=false; v_code text; v_reason text; v_retry integer;
 v_raw jsonb; v_rows jsonb; v_data jsonb; v_result jsonb; v_today date; v_http text;
begin
 -- Site tokens never enter quota, business reads or AI audit.
 if auth.uid() is null or nullif(btrim(public.request_client_id()),'') is null then
   v_code:='denied';
 elsif not public.ai_access_active('ro') then
   v_code:='denied'; v_reason:='inactive';
 else
   v_admit:=private.ai_quota_admit();
   if not (v_admit->>'allowed')::boolean then
     v_code:='rate_limited'; v_reason:=v_admit->>'reason'; v_retry:=(v_admit->>'retry_after')::integer;
   else
     v_counted:=true;
     -- Validation/read exceptions roll back only this subblock, retaining quota locks.
     begin
       if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to) or p_from>p_to or p_to-p_from>399 then
         v_code:='invalid'; v_reason:='range';
       else
         select c.today into v_today from public.shtab_clock() c;
         if p_to>v_today then v_code:='invalid'; v_reason:='range';
         else
           select coalesce(jsonb_agg(private.ai_pick(to_jsonb(d),array['date','bed_local','wake_local','sleep_minutes','sleep_score','mood','energy','wellbeing','efficiency','has_notes','ring_tasks','ring_sleep','ring_pills','ring_trackers','actions_good','actions_bad']) order by d.date),'[]'::jsonb) into v_rows from (select * from public.overview_days(p_from,p_to) limit 1001) d;
      v_raw:=public.overview_stats(p_from,p_to);
      v_data:=jsonb_build_object('days',v_rows,'stats',case when v_raw is null or v_raw='null'::jsonb then 'null'::jsonb else private.ai_pick(v_raw,array['mood','energy','wellbeing','efficiency','sleep_score','sleep_minutes','bedtime_minutes'])||jsonb_build_object('counts',private.ai_pick(v_raw->'counts',array['mood','energy','wellbeing','efficiency','sleep_score','sleep_minutes','bedtime_minutes'])) end);
           perform private.ai_check_payload(v_data);
         end if;
       end if;
     exception
       when sqlstate '54000' then v_code:='too_large'; v_reason:='size';
       when others then v_code:='error'; v_reason:='internal';
     end;
   end if;
 end if;
 v_result:=case when v_code is null then jsonb_build_object('ok',true,'request_id',v_request,'data',v_data)
   else jsonb_build_object('ok',false,'request_id',v_request,'error',jsonb_build_object('code',v_code)
     ||case when v_retry is null then '{}'::jsonb else jsonb_build_object('retry_after_seconds',v_retry) end) end;
 if octet_length(v_result::text)>24576 then
   v_code:='too_large'; v_reason:='size';
   v_result:=jsonb_build_object('ok',false,'request_id',v_request,'error',jsonb_build_object('code',v_code));
 end if;
 if auth.uid() is not null and nullif(btrim(public.request_client_id()),'') is not null then
   -- An audit failure must discard data. No retry or second audit insertion.
   begin
     perform private.ai_audit_finish(v_request,'get_overview',coalesce(v_code,'ok'),
       least(2147483647,greatest(0,floor(extract(epoch from clock_timestamp()-v_start)*1000)))::integer,
       octet_length(v_result::text),v_counted,v_reason);
   exception when others then
     v_code:='error';
     v_result:=jsonb_build_object('ok',false,'request_id',v_request,'error',jsonb_build_object('code','error'));
   end;
 end if;
 v_http:=case v_code when 'denied' then '403' when 'rate_limited' then '429' when 'invalid' then '400'
   when 'too_large' then '413' when 'error' then '503' else '200' end;
 perform set_config('response.status',v_http,true);
 perform set_config('response.headers',case when v_code='rate_limited' then
   jsonb_build_array(jsonb_build_object('Cache-Control','no-store'),jsonb_build_object('Retry-After',v_retry::text))::text
   else '[{"Cache-Control":"no-store"}]' end,true);
 return v_result;
end;
$$;
alter function public.ai_get_overview(date,date) owner to postgres;
revoke all on function public.ai_get_overview(date,date) from public,anon,authenticated,service_role;
grant execute on function public.ai_get_overview(date,date) to authenticated;

create function public.ai_get_day(p_date date,p_include_notes boolean default false)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 v_request uuid:=gen_random_uuid(); v_start timestamptz:=clock_timestamp();
 v_admit jsonb; v_counted boolean:=false; v_code text; v_reason text; v_retry integer;
 v_raw jsonb; v_rows jsonb; v_data jsonb; v_result jsonb; v_today date; v_http text;
begin
 -- Site tokens never enter quota, business reads or AI audit.
 if auth.uid() is null or nullif(btrim(public.request_client_id()),'') is null then
   v_code:='denied';
 elsif not public.ai_access_active('ro') then
   v_code:='denied'; v_reason:='inactive';
 else
   v_admit:=private.ai_quota_admit();
   if not (v_admit->>'allowed')::boolean then
     v_code:='rate_limited'; v_reason:=v_admit->>'reason'; v_retry:=(v_admit->>'retry_after')::integer;
   else
     v_counted:=true;
     -- Validation/read exceptions roll back only this subblock, retaining quota locks.
     begin
       if p_date is null or not isfinite(p_date) or p_include_notes is null then
         v_code:='invalid'; v_reason:='range';
       else
         select c.today into v_today from public.shtab_clock() c;
         if p_date>v_today then v_code:='invalid'; v_reason:='range';
         else
           v_raw:=public.today_snapshot(p_date);
           -- Bound the combined emitted arrays before projection aggregation.
           if coalesce(jsonb_array_length(v_raw->'tasks'),0)
             +coalesce(jsonb_array_length(v_raw->'inbox'),0)
             +coalesce(jsonb_array_length(v_raw->'trackers'),0)
             +coalesce(jsonb_array_length(v_raw->'actions'),0)
             +coalesce(jsonb_array_length(v_raw#>'{sleep,segments}'),0)>1000 then
             raise exception 'AI result limit' using errcode='54000';
           end if;
      v_data:=jsonb_build_object('snapshot',case when v_raw is null or v_raw='null'::jsonb then 'null'::jsonb else private.ai_pick(v_raw,array['date','today','server_now','local_time','ratings_available','action_axis_end'])||jsonb_build_object('settings',private.ai_pick(v_raw->'settings',array['timezone','day_boundary_hour','target_bedtime']),
      'day',private.ai_notes(v_raw->'day',array['date','mood','energy','wellbeing','efficiency'],array['notes','wellbeing_note'],p_include_notes),
      'sleep',case when v_raw->'sleep'='null'::jsonb then 'null'::jsonb else private.ai_pick(v_raw->'sleep',array['date','bed_at','wake_at','tz','is_main','duration_minutes'])||jsonb_build_object('segments',private.ai_rows(v_raw#>'{sleep,segments}',array['from','to','tone'])) end,
      'rings',private.ai_pick(v_raw->'rings',array['tasks','sleep','pills','trackers']),
      'trackers',private.ai_rows(v_raw->'trackers',array['id','name','kind','grp','impact','unit','time_of_day','marked','value_bool','value_num','is_available','unlock_at'],array['note'],p_include_notes),
      'tasks',private.ai_rows(v_raw->'tasks',array['id','title','list','date','is_main','sort_order','plan_min','fact_min','timer_started_at','done_at'],array['note','notes','comment','comments','description'],p_include_notes),
      'inbox',private.ai_rows(v_raw->'inbox',array['id','title','list','date','is_main','sort_order','plan_min','fact_min','timer_started_at','done_at'],array['note','notes','comment','comments','description'],p_include_notes),
      'actions',private.ai_rows(v_raw->'actions',array['id','date','at','kind','local_time','minute'],array['text','note','comment'],p_include_notes)) end);
           perform private.ai_check_payload(v_data);
         end if;
       end if;
     exception
       when sqlstate '54000' then v_code:='too_large'; v_reason:='size';
       when others then v_code:='error'; v_reason:='internal';
     end;
   end if;
 end if;
 v_result:=case when v_code is null then jsonb_build_object('ok',true,'request_id',v_request,'data',v_data)
   else jsonb_build_object('ok',false,'request_id',v_request,'error',jsonb_build_object('code',v_code)
     ||case when v_retry is null then '{}'::jsonb else jsonb_build_object('retry_after_seconds',v_retry) end) end;
 if octet_length(v_result::text)>24576 then
   v_code:='too_large'; v_reason:='size';
   v_result:=jsonb_build_object('ok',false,'request_id',v_request,'error',jsonb_build_object('code',v_code));
 end if;
 if auth.uid() is not null and nullif(btrim(public.request_client_id()),'') is not null then
   -- An audit failure must discard data. No retry or second audit insertion.
   begin
     perform private.ai_audit_finish(v_request,'get_day',coalesce(v_code,'ok'),
       least(2147483647,greatest(0,floor(extract(epoch from clock_timestamp()-v_start)*1000)))::integer,
       octet_length(v_result::text),v_counted,v_reason);
   exception when others then
     v_code:='error';
     v_result:=jsonb_build_object('ok',false,'request_id',v_request,'error',jsonb_build_object('code','error'));
   end;
 end if;
 v_http:=case v_code when 'denied' then '403' when 'rate_limited' then '429' when 'invalid' then '400'
   when 'too_large' then '413' when 'error' then '503' else '200' end;
 perform set_config('response.status',v_http,true);
 perform set_config('response.headers',case when v_code='rate_limited' then
   jsonb_build_array(jsonb_build_object('Cache-Control','no-store'),jsonb_build_object('Retry-After',v_retry::text))::text
   else '[{"Cache-Control":"no-store"}]' end,true);
 return v_result;
end;
$$;
alter function public.ai_get_day(date,boolean) owner to postgres;
revoke all on function public.ai_get_day(date,boolean) from public,anon,authenticated,service_role;
grant execute on function public.ai_get_day(date,boolean) to authenticated;

create function public.ai_get_sleep(p_from date,p_to date)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 v_request uuid:=gen_random_uuid(); v_start timestamptz:=clock_timestamp();
 v_admit jsonb; v_counted boolean:=false; v_code text; v_reason text; v_retry integer;
 v_raw jsonb; v_rows jsonb; v_data jsonb; v_result jsonb; v_today date; v_http text;
begin
 -- Site tokens never enter quota, business reads or AI audit.
 if auth.uid() is null or nullif(btrim(public.request_client_id()),'') is null then
   v_code:='denied';
 elsif not public.ai_access_active('ro') then
   v_code:='denied'; v_reason:='inactive';
 else
   v_admit:=private.ai_quota_admit();
   if not (v_admit->>'allowed')::boolean then
     v_code:='rate_limited'; v_reason:=v_admit->>'reason'; v_retry:=(v_admit->>'retry_after')::integer;
   else
     v_counted:=true;
     -- Validation/read exceptions roll back only this subblock, retaining quota locks.
     begin
       if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to) or p_from>p_to or p_to-p_from>399 then
         v_code:='invalid'; v_reason:='range';
       else
         select c.today into v_today from public.shtab_clock() c;
         if p_to>v_today then v_code:='invalid'; v_reason:='range';
         else
           select coalesce(jsonb_agg(private.ai_pick(to_jsonb(d),array['date','bed_local','wake_local','sleep_minutes','sleep_score']) order by d.date),'[]'::jsonb) into v_rows from (select * from public.overview_days(p_from,p_to) limit 1001) d;
      v_data:=jsonb_build_object('sleep',v_rows);
           perform private.ai_check_payload(v_data);
         end if;
       end if;
     exception
       when sqlstate '54000' then v_code:='too_large'; v_reason:='size';
       when others then v_code:='error'; v_reason:='internal';
     end;
   end if;
 end if;
 v_result:=case when v_code is null then jsonb_build_object('ok',true,'request_id',v_request,'data',v_data)
   else jsonb_build_object('ok',false,'request_id',v_request,'error',jsonb_build_object('code',v_code)
     ||case when v_retry is null then '{}'::jsonb else jsonb_build_object('retry_after_seconds',v_retry) end) end;
 if octet_length(v_result::text)>24576 then
   v_code:='too_large'; v_reason:='size';
   v_result:=jsonb_build_object('ok',false,'request_id',v_request,'error',jsonb_build_object('code',v_code));
 end if;
 if auth.uid() is not null and nullif(btrim(public.request_client_id()),'') is not null then
   -- An audit failure must discard data. No retry or second audit insertion.
   begin
     perform private.ai_audit_finish(v_request,'get_sleep',coalesce(v_code,'ok'),
       least(2147483647,greatest(0,floor(extract(epoch from clock_timestamp()-v_start)*1000)))::integer,
       octet_length(v_result::text),v_counted,v_reason);
   exception when others then
     v_code:='error';
     v_result:=jsonb_build_object('ok',false,'request_id',v_request,'error',jsonb_build_object('code','error'));
   end;
 end if;
 v_http:=case v_code when 'denied' then '403' when 'rate_limited' then '429' when 'invalid' then '400'
   when 'too_large' then '413' when 'error' then '503' else '200' end;
 perform set_config('response.status',v_http,true);
 perform set_config('response.headers',case when v_code='rate_limited' then
   jsonb_build_array(jsonb_build_object('Cache-Control','no-store'),jsonb_build_object('Retry-After',v_retry::text))::text
   else '[{"Cache-Control":"no-store"}]' end,true);
 return v_result;
end;
$$;
alter function public.ai_get_sleep(date,date) owner to postgres;
revoke all on function public.ai_get_sleep(date,date) from public,anon,authenticated,service_role;
grant execute on function public.ai_get_sleep(date,date) to authenticated;

create function public.ai_get_trackers(p_from date,p_to date)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 v_request uuid:=gen_random_uuid(); v_start timestamptz:=clock_timestamp();
 v_admit jsonb; v_counted boolean:=false; v_code text; v_reason text; v_retry integer;
 v_raw jsonb; v_rows jsonb; v_data jsonb; v_result jsonb; v_today date; v_http text;
begin
 -- Site tokens never enter quota, business reads or AI audit.
 if auth.uid() is null or nullif(btrim(public.request_client_id()),'') is null then
   v_code:='denied';
 elsif not public.ai_access_active('ro') then
   v_code:='denied'; v_reason:='inactive';
 else
   v_admit:=private.ai_quota_admit();
   if not (v_admit->>'allowed')::boolean then
     v_code:='rate_limited'; v_reason:=v_admit->>'reason'; v_retry:=(v_admit->>'retry_after')::integer;
   else
     v_counted:=true;
     -- Validation/read exceptions roll back only this subblock, retaining quota locks.
     begin
       if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to) or p_from>p_to or p_to-p_from>399 then
         v_code:='invalid'; v_reason:='range';
       else
         select c.today into v_today from public.shtab_clock() c;
         if p_to>v_today then v_code:='invalid'; v_reason:='range';
         else
           select coalesce(jsonb_agg(private.ai_pick(to_jsonb(t),array['id','name','grp','kind','impact','due_days','done_days','missed_days','unmarked_days','current_streak','best_streak'])),'[]'::jsonb) into v_rows from (select * from public.tracker_stats(p_from,p_to) limit 1001) t;
      v_data:=jsonb_build_object('trackers',v_rows);
           perform private.ai_check_payload(v_data);
         end if;
       end if;
     exception
       when sqlstate '54000' then v_code:='too_large'; v_reason:='size';
       when others then v_code:='error'; v_reason:='internal';
     end;
   end if;
 end if;
 v_result:=case when v_code is null then jsonb_build_object('ok',true,'request_id',v_request,'data',v_data)
   else jsonb_build_object('ok',false,'request_id',v_request,'error',jsonb_build_object('code',v_code)
     ||case when v_retry is null then '{}'::jsonb else jsonb_build_object('retry_after_seconds',v_retry) end) end;
 if octet_length(v_result::text)>24576 then
   v_code:='too_large'; v_reason:='size';
   v_result:=jsonb_build_object('ok',false,'request_id',v_request,'error',jsonb_build_object('code',v_code));
 end if;
 if auth.uid() is not null and nullif(btrim(public.request_client_id()),'') is not null then
   -- An audit failure must discard data. No retry or second audit insertion.
   begin
     perform private.ai_audit_finish(v_request,'get_trackers',coalesce(v_code,'ok'),
       least(2147483647,greatest(0,floor(extract(epoch from clock_timestamp()-v_start)*1000)))::integer,
       octet_length(v_result::text),v_counted,v_reason);
   exception when others then
     v_code:='error';
     v_result:=jsonb_build_object('ok',false,'request_id',v_request,'error',jsonb_build_object('code','error'));
   end;
 end if;
 v_http:=case v_code when 'denied' then '403' when 'rate_limited' then '429' when 'invalid' then '400'
   when 'too_large' then '413' when 'error' then '503' else '200' end;
 perform set_config('response.status',v_http,true);
 perform set_config('response.headers',case when v_code='rate_limited' then
   jsonb_build_array(jsonb_build_object('Cache-Control','no-store'),jsonb_build_object('Retry-After',v_retry::text))::text
   else '[{"Cache-Control":"no-store"}]' end,true);
 return v_result;
end;
$$;
alter function public.ai_get_trackers(date,date) owner to postgres;
revoke all on function public.ai_get_trackers(date,date) from public,anon,authenticated,service_role;
grant execute on function public.ai_get_trackers(date,date) to authenticated;

create function public.ai_get_weight(p_from date,p_to date)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 v_request uuid:=gen_random_uuid(); v_start timestamptz:=clock_timestamp();
 v_admit jsonb; v_counted boolean:=false; v_code text; v_reason text; v_retry integer;
 v_raw jsonb; v_rows jsonb; v_data jsonb; v_result jsonb; v_today date; v_http text;
begin
 -- Site tokens never enter quota, business reads or AI audit.
 if auth.uid() is null or nullif(btrim(public.request_client_id()),'') is null then
   v_code:='denied';
 elsif not public.ai_access_active('ro') then
   v_code:='denied'; v_reason:='inactive';
 else
   v_admit:=private.ai_quota_admit();
   if not (v_admit->>'allowed')::boolean then
     v_code:='rate_limited'; v_reason:=v_admit->>'reason'; v_retry:=(v_admit->>'retry_after')::integer;
   else
     v_counted:=true;
     -- Validation/read exceptions roll back only this subblock, retaining quota locks.
     begin
       if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to) or p_from>p_to or p_to-p_from>399 then
         v_code:='invalid'; v_reason:='range';
       else
         select c.today into v_today from public.shtab_clock() c;
         if p_to>v_today then v_code:='invalid'; v_reason:='range';
         else
           v_raw:=public.weight_overview(p_from,p_to);
      v_data:=jsonb_build_object('weight',case when v_raw is null or v_raw='null'::jsonb then 'null'::jsonb else private.ai_pick(v_raw,array['target_weight','trend_kg_per_week','forecast_date'])||jsonb_build_object('points',private.ai_rows(v_raw->'points',array['date','value']),'trend_line',case when v_raw->'trend_line'='null'::jsonb then 'null'::jsonb else jsonb_build_object('from',private.ai_pick(v_raw#>'{trend_line,from}',array['date','value']),'to',private.ai_pick(v_raw#>'{trend_line,to}',array['date','value'])) end) end);
           perform private.ai_check_payload(v_data);
         end if;
       end if;
     exception
       when sqlstate '54000' then v_code:='too_large'; v_reason:='size';
       when others then v_code:='error'; v_reason:='internal';
     end;
   end if;
 end if;
 v_result:=case when v_code is null then jsonb_build_object('ok',true,'request_id',v_request,'data',v_data)
   else jsonb_build_object('ok',false,'request_id',v_request,'error',jsonb_build_object('code',v_code)
     ||case when v_retry is null then '{}'::jsonb else jsonb_build_object('retry_after_seconds',v_retry) end) end;
 if octet_length(v_result::text)>24576 then
   v_code:='too_large'; v_reason:='size';
   v_result:=jsonb_build_object('ok',false,'request_id',v_request,'error',jsonb_build_object('code',v_code));
 end if;
 if auth.uid() is not null and nullif(btrim(public.request_client_id()),'') is not null then
   -- An audit failure must discard data. No retry or second audit insertion.
   begin
     perform private.ai_audit_finish(v_request,'get_weight',coalesce(v_code,'ok'),
       least(2147483647,greatest(0,floor(extract(epoch from clock_timestamp()-v_start)*1000)))::integer,
       octet_length(v_result::text),v_counted,v_reason);
   exception when others then
     v_code:='error';
     v_result:=jsonb_build_object('ok',false,'request_id',v_request,'error',jsonb_build_object('code','error'));
   end;
 end if;
 v_http:=case v_code when 'denied' then '403' when 'rate_limited' then '429' when 'invalid' then '400'
   when 'too_large' then '413' when 'error' then '503' else '200' end;
 perform set_config('response.status',v_http,true);
 perform set_config('response.headers',case when v_code='rate_limited' then
   jsonb_build_array(jsonb_build_object('Cache-Control','no-store'),jsonb_build_object('Retry-After',v_retry::text))::text
   else '[{"Cache-Control":"no-store"}]' end,true);
 return v_result;
end;
$$;
alter function public.ai_get_weight(date,date) owner to postgres;
revoke all on function public.ai_get_weight(date,date) from public,anon,authenticated,service_role;
grant execute on function public.ai_get_weight(date,date) to authenticated;

alter function private.ai_pick(jsonb,text[]) owner to postgres;
alter function private.ai_notes(jsonb,text[],text[],boolean) owner to postgres;
alter function private.ai_rows(jsonb,text[],text[],boolean) owner to postgres;
alter function private.ai_check_payload(jsonb) owner to postgres;
revoke all on function private.ai_pick(jsonb,text[]),private.ai_notes(jsonb,text[],text[],boolean),
 private.ai_rows(jsonb,text[],text[],boolean),private.ai_check_payload(jsonb)
 from public,anon,authenticated,service_role;
commit;
