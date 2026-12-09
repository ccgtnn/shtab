begin;
create table public.gym_bodyweight (
 user_id uuid not null references auth.users(id),
 date date not null check(isfinite(date)),
 kind text not null check(kind in ('pushups','squats')),
 reps integer not null check(reps between 0 and 9999),
 primary key(user_id,date,kind)
);
alter table public.gym_bodyweight enable row level security;
revoke all on public.gym_bodyweight from public,anon,authenticated,service_role;
grant select on public.gym_bodyweight to authenticated;
create policy select_own on public.gym_bodyweight for select to authenticated using(user_id=(select auth.uid()));
create policy ai_read_active on public.gym_bodyweight as restrictive for select to authenticated using((select public.ai_access_active('ro')));
create policy ai_site_only on public.gym_bodyweight as restrictive for select to authenticated using((select public.request_client_id()) is null);
create policy insert_own on public.gym_bodyweight for insert to authenticated with check(user_id=(select auth.uid()) and (select public.request_client_id()) is null);
create policy update_own on public.gym_bodyweight for update to authenticated using(user_id=(select auth.uid()) and (select public.request_client_id()) is null) with check(user_id=(select auth.uid()) and (select public.request_client_id()) is null);

create function public.gym_bodyweight_day(p_date date) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 if public.request_client_id() is not null and current_user <> 'postgres' then raise exception 'AI connections are read-only' using errcode='42501'; end if;
 select jsonb_agg(jsonb_build_object('kind',k,'reps',coalesce(b.reps,0),'legacy',case when k='pushups' then coalesce((
 select sum(s.reps) from public.gym_sets s join public.gym_workouts w using(user_id,date)
 join public.gym_workout_exercises e using(user_id,date,exercise_id)
 where s.user_id=auth.uid() and s.date=p_date and s.exercise_id='00000000-0000-4000-8000-000000000005'
 and s.deleted_at is null and w.deleted_at is null and e.deleted_at is null),0) else 0 end) order by k) into result
 from unnest(array['pushups','squats']) k left join public.gym_bodyweight b on b.user_id=auth.uid() and b.date=p_date and b.kind=k;
 return result;
end $$;
create function public.gym_bodyweight_history(p_kind text,p_period text,p_from date default null,p_to date default null) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 if public.request_client_id() is not null and current_user <> 'postgres' then raise exception 'AI connections are read-only' using errcode='42501'; end if;
 if p_kind not in ('pushups','squats') or p_period not in ('week','month') then raise exception 'Invalid history' using errcode='22023'; end if;
 with daily as (
 select b.date,b.reps::bigint reps from public.gym_bodyweight b where b.user_id=auth.uid() and b.kind=p_kind
 union all
 select s.date,sum(s.reps) from public.gym_sets s join public.gym_workouts w using(user_id,date) join public.gym_workout_exercises e using(user_id,date,exercise_id)
 where p_kind='pushups' and s.user_id=auth.uid() and s.exercise_id='00000000-0000-4000-8000-000000000005' and s.deleted_at is null and w.deleted_at is null and e.deleted_at is null group by s.date
 ), bounds as (select date_trunc(p_period,min(date)) lo,greatest(date_trunc(p_period,max(date)),date_trunc(p_period,(public.shtab_clock()).today)) hi from daily),
 buckets as (select d::date date,coalesce((select sum(reps) from daily where date_trunc(p_period,daily.date)=d),0) reps from bounds, lateral generate_series(lo,hi,case when p_period='week' then interval '1 week' else interval '1 month' end) d),
 selected as (select * from buckets where (p_from is null or date>=p_from) and (p_to is null or date<=p_to))
 select jsonb_build_object('points',coalesce((select jsonb_agg(jsonb_build_object('date',date,'value',reps) order by date) from buckets),'[]'::jsonb),'total',coalesce(sum(reps),0),'average',coalesce(avg(reps),0),'best',coalesce(max(reps),0)) into result from selected;
 return result;
end $$;
create function public.gym_bodyweight_write(p_date date,p_kind text,p_payload jsonb,p_idempotency_key uuid,p_event_at timestamptz) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c record; h text; saved text; receipt uuid; n numeric;
begin
 if public.request_client_id() is not null then raise exception 'AI connections are read-only' using errcode='42501'; end if;
 select * into c from public.shtab_clock();
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_date is null or not isfinite(p_date) or p_date>c.today or p_kind is null or p_kind not in ('add','set') or p_payload->>'exercise' is null or p_payload->>'exercise' not in ('pushups','squats') or jsonb_typeof(p_payload->'reps') is distinct from 'number' or p_idempotency_key is null or p_event_at is null or not isfinite(p_event_at) then raise exception 'Invalid operation' using errcode='22023'; end if;
 n:=(p_payload->>'reps')::numeric;
 if n<>trunc(n) or n<0 or n>9999 or (p_kind='add' and n not between 1 and 999) then raise exception 'Invalid repetitions' using errcode='22023'; end if;
 h:=md5(jsonb_build_array('gym-bodyweight',p_date,p_kind,p_payload,p_event_at)::text);
 insert into public.operation_receipts(user_id,idempotency_key,request_hash) values(c.user_id,p_idempotency_key,h) on conflict(user_id,idempotency_key) do nothing returning id into receipt;
 if receipt is null then
 select request_hash into saved from public.operation_receipts where user_id=c.user_id and idempotency_key=p_idempotency_key;
 if saved is distinct from h then raise exception 'Idempotency key reused' using errcode='22023'; end if;
 return public.gym_bodyweight_day(p_date);
 end if;
 perform pg_advisory_xact_lock(hashtextextended('gym:'||c.user_id::text,0));
 insert into public.gym_bodyweight(user_id,date,kind,reps) values(c.user_id,p_date,p_payload->>'exercise',n::integer)
 on conflict(user_id,date,kind) do update set reps=case when p_kind='set' then excluded.reps else gym_bodyweight.reps+excluded.reps end;
 return public.gym_bodyweight_day(p_date);
end $$;
revoke all on function public.gym_bodyweight_day(date), public.gym_bodyweight_history(text,text,date,date), public.gym_bodyweight_write(date,text,jsonb,uuid,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.gym_bodyweight_day(date), public.gym_bodyweight_history(text,text,date,date), public.gym_bodyweight_write(date,text,jsonb,uuid,timestamptz) to authenticated;
commit;
