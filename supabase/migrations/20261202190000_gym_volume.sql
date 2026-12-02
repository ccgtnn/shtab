-- Training volume read model. Production application requires the approved backup workflow.
begin;
create function public.gym_volume(p_from date,p_to date) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare u uuid; result jsonb;
begin
 if public.request_client_id() is not null and current_user <> 'postgres' then
  raise exception 'AI reads require audited wrappers' using errcode='42501';
 end if;
 u:=auth.uid();
 if u is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to) or p_to<p_from then
  raise exception 'Expected 1 to 400 dates' using errcode='22023';
 end if;
 if (p_to-date '2000-01-01')::bigint-(p_from-date '2000-01-01')::bigint>399 then
  raise exception 'Expected 1 to 400 dates' using errcode='22023';
 end if;
 select coalesce(jsonb_agg(to_jsonb(t) order by t.date,t.exercise_id),'[]'::jsonb) into result
 from (
  select w.date,e.exercise_id,sum(e.weight_kg*s.reps) as volume_kg,sum(s.reps) as reps,count(*) as sets
  from public.gym_workouts w
  join public.gym_workout_exercises e using(user_id,date)
  join public.gym_sets s using(user_id,date,exercise_id)
  where w.user_id=u and w.date between p_from and p_to
   and w.deleted_at is null and e.deleted_at is null and s.deleted_at is null
  group by w.date,e.exercise_id
 ) t;
 return result;
end;
$$;
revoke all on function public.gym_volume(date,date) from public,anon,authenticated,service_role;
grant execute on function public.gym_volume(date,date) to authenticated;
commit;
