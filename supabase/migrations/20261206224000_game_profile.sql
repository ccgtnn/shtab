begin;
alter table public.game_sessions add column rank smallint check(rank between 1 and 5);

create or replace function public.game_write(p_payload jsonb,p_idempotency_key uuid,p_event_at timestamptz)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c record; h text; saved_hash text; receipt uuid; expected bigint; current_version bigint; next_version bigint;
 schema_v integer; item jsonb; claim_key text; claim_day date; claim_ratio numeric; old_ratio numeric;
 feed jsonb; fact jsonb; total numeric; done numeric; session_day date;
begin
 if public.request_client_id() is not null then
  raise exception 'AI connections are read-only' using errcode='42501';
 end if;
 select * into c from public.shtab_clock();
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_idempotency_key is null or p_event_at is null or not isfinite(p_event_at)
  or jsonb_typeof(p_payload) is distinct from 'object'
  or jsonb_typeof(p_payload->'expected_version') is distinct from 'number'
  or jsonb_typeof(p_payload->'schema_version') is distinct from 'number'
  or jsonb_typeof(p_payload->'state') is distinct from 'object'
  or jsonb_typeof(p_payload->'claims') is distinct from 'array'
  or jsonb_typeof(p_payload->'sessions') is distinct from 'array' then
  raise exception 'Invalid game commit envelope' using errcode='22023';
 end if;
 expected:=(p_payload->>'expected_version')::bigint;
 schema_v:=(p_payload->>'schema_version')::integer;
 if expected<0 or expected=9223372036854775807 or schema_v<=0 then
  raise exception 'Invalid game version' using errcode='22023';
 end if;
 if pg_column_size(p_payload->'state')>524288 then
  raise exception 'Game state too large' using errcode='23514';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('game:'||c.user_id::text,0));
 h:=md5(jsonb_build_array('game',p_payload,p_event_at)::text);
 insert into public.operation_receipts(user_id,idempotency_key,request_hash)
 values(c.user_id,p_idempotency_key,h) on conflict(user_id,idempotency_key) do nothing returning id into receipt;
 if receipt is null then
  select r.request_hash into saved_hash from public.operation_receipts r
   where r.user_id=c.user_id and r.idempotency_key=p_idempotency_key;
  if saved_hash is distinct from h then raise exception 'Idempotency key reused for another operation' using errcode='22023'; end if;
  -- Return the original acknowledgement even if another commit has since advanced the save.
  return jsonb_build_object('version',expected+1);
 end if;
 select s.version into current_version from public.game_saves s where s.user_id=c.user_id;
 current_version:=coalesce(current_version,0);
 if expected<>current_version then raise exception 'game_version_conflict' using errcode='P0409'; end if;
 next_version:=current_version+1;
 for item in select value from jsonb_array_elements(p_payload->'claims') loop
  if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'key') is distinct from 'string'
    or jsonb_typeof(item->'day') is distinct from 'string' then
   raise exception 'Invalid game claim' using errcode='22023';
  end if;
  claim_key:=item->>'key'; claim_day:=(item->>'day')::date;
  if claim_day not in (c.today,c.today-1) or claim_key !~ '^[a-z0-9-]+:[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or right(claim_key,10)<>to_char(claim_day,'YYYY-MM-DD') then
   raise exception 'Invalid game claim day or key' using errcode='22023';
  end if;
  if split_part(claim_key,':',1)='habits' then
   if jsonb_typeof(item->'ratio') is distinct from 'number' then
    raise exception 'Habits ratio required' using errcode='22023';
   end if;
   claim_ratio:=(item->>'ratio')::numeric;
   select g.ratio into old_ratio from public.game_claims g where g.user_id=c.user_id and g.key=claim_key;
   if feed is null then feed:=public.game_feed(); end if;
   fact:=feed->(case when claim_day=c.today then 'today' else 'yesterday' end);
   total:=(fact->>'habits_points_total')::numeric; done:=(fact->>'habits_points_done')::numeric;
   -- Compare by multiplication: no floating-point or rounded division in validation.
   if claim_ratio<=coalesce(old_ratio,0) or claim_ratio>1 or total=0 or claim_ratio*total>done then
    raise exception 'Invalid habits claim ratio' using errcode='23514';
   end if;
   insert into public.game_claims(user_id,key,day,ratio) values(c.user_id,claim_key,claim_day,claim_ratio)
    on conflict(user_id,key) do update set ratio=excluded.ratio;
  else
   if item->>'ratio' is not null then raise exception 'Ratio allowed only for habits' using errcode='22023'; end if;
   insert into public.game_claims(user_id,key,day) values(c.user_id,claim_key,claim_day)
    on conflict(user_id,key) do nothing;
   if not found then raise exception 'game_claim_already_used' using errcode='23505'; end if;
  end if;
 end loop;
 for item in select value from jsonb_array_elements(p_payload->'sessions') loop
  if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'id') is distinct from 'string'
    or jsonb_typeof(item->'day') is distinct from 'string' or jsonb_typeof(item->'game') is distinct from 'string'
    or jsonb_typeof(item->'difficulty') is distinct from 'number' or jsonb_typeof(item->'q') is distinct from 'number'
    or jsonb_typeof(item->'duration_ms') is distinct from 'number' then
   raise exception 'Invalid game session' using errcode='22023';
  end if;
  if item->>'rank' is not null then
   if jsonb_typeof(item->'rank') is distinct from 'number' then
    raise exception 'Invalid game session rank' using errcode='22023';
   end if;
   if (item->>'rank')::numeric not between 1 and 5
    or trunc((item->>'rank')::numeric)<>(item->>'rank')::numeric then
    raise exception 'Invalid game session rank' using errcode='22023';
   end if;
  end if;
  session_day:=(item->>'day')::date;
  if not isfinite(session_day) or session_day>c.today then raise exception 'Invalid game session day' using errcode='22023'; end if;
  insert into public.game_sessions(id,user_id,day,game,difficulty,q,duration_ms,rank)
   values((item->>'id')::uuid,c.user_id,session_day,item->>'game',(item->>'difficulty')::integer,
     (item->>'q')::numeric,(item->>'duration_ms')::integer,(item->>'rank')::smallint);
 end loop;
 insert into public.game_saves(user_id,schema_version,state,version,status)
  values(c.user_id,schema_v,p_payload->'state',next_version,p_payload->'status')
  on conflict(user_id) do update set schema_version=excluded.schema_version,state=excluded.state,version=excluded.version,
    status=case when p_payload ? 'status' then excluded.status else game_saves.status end;
 return jsonb_build_object('version',next_version);
end;
$$;

-- Daily history is bounded; exact lifetime counts, recent seven sessions and
-- the contiguous streak are independent of the requested graph window.
create function public.game_profile(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c record;
begin
 if public.request_client_id() is not null then
  raise exception 'AI connections are read-only' using errcode='42501';
 end if;
 select * into c from public.shtab_clock();
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_days is null or p_days not between 7 and 365 then
  raise exception 'Invalid profile days' using errcode='22023';
 end if;
 return (
  with daily as (
   select s.day,s.game,count(*) as sessions,max((coalesce(s.rank,1)-1)*100+s.difficulty) as best_level,avg(s.q) as avg_q
   from public.game_sessions s where s.user_id=auth.uid()
    and s.day between c.today-(p_days-1) and c.today
   group by s.day,s.game
  ), ranked as (
   select s.game,s.q,row_number() over(partition by s.game order by s.day desc,s.created_at desc,s.id desc) as rn
   from public.game_sessions s where s.user_id=auth.uid() and s.day<=c.today
  ), totals as (
   select game,count(*) as total_sessions,avg(q) filter(where rn<=7) as recent_avg_q from ranked group by game
  ), active as (
   select distinct s.day from public.game_sessions s where s.user_id=auth.uid() and s.day<=c.today
  ), ordered as (
   select day,row_number() over(order by day desc) as rn,max(day) over() as latest from active
  ), consecutive as (
   select day from ordered where latest>=c.today-1 and latest-day=rn-1
  )
  select jsonb_build_object('today',c.today,
   'days',coalesce((select jsonb_agg(to_jsonb(d) order by d.day,d.game) from daily d),'[]'::jsonb),
   'totals',coalesce((select jsonb_agg(to_jsonb(t) order by t.game) from totals t),'[]'::jsonb),
   'active_days',coalesce((select jsonb_agg(day order by day) from consecutive),'[]'::jsonb))
 );
end;
$$;
alter function public.game_profile(integer) owner to postgres;
revoke all on function public.game_profile(integer) from public,anon,authenticated,service_role;
grant execute on function public.game_profile(integer) to authenticated;
commit;
