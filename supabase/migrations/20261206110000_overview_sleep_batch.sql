-- One bounded sleep-only query; reuse the same server-side segments in Today.
begin;
create function public.overview_sleep(p_from date,p_to date)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare c record; s record; segments jsonb; b numeric; w numeric; goal numeric; duration numeric; rows jsonb:='[]';
begin
  if public.request_client_id() is not null and current_user <> 'postgres' then
    raise exception 'AI connection is not active' using errcode = '42501';
  end if;
  select * into c from public.shtab_clock();
  if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to)
     or p_to < p_from or p_to - p_from > 399 then
    raise exception 'Sleep range must contain 1 to 400 dates' using errcode='22023';
  end if;
 for s in select sl.*,extract(epoch from ((sl.bed_at at time zone sl.tz)-(sl.date-1)::timestamp))/60 bed_minute,
   extract(epoch from ((sl.wake_at at time zone sl.tz)-(sl.date-1)::timestamp))/60 wake_minute
 from public.sleep sl where sl.user_id=c.user_id and sl.date between p_from and p_to and sl.is_main and sl.deleted_at is null order by sl.date
 loop
 segments:='[]'::jsonb; duration:=null;
 if s.bed_at is not null and s.wake_at is not null then
   b:=greatest(1260,least(2160,s.bed_minute)); w:=greatest(1260,least(2160,s.wake_minute));
   goal:=extract(epoch from c.target_bedtime)/60+case when c.target_bedtime<time '12:00' then 1440 else 0 end;
   duration:=extract(epoch from (s.wake_at-s.bed_at))/60;
   if s.bed_minute<=goal then
     segments:=segments||jsonb_build_array(jsonb_build_object('from',b,'to',greatest(b,least(w,1920)),'tone','green'));
   else
     segments:=segments||jsonb_build_array(jsonb_build_object('from',greatest(1260,least(2160,goal)),'to',b,'tone','red'),
       jsonb_build_object('from',b,'to',greatest(b,least(w,1920)),'tone','gray'));
   end if;
   segments:=segments||jsonb_build_array(jsonb_build_object('from',greatest(b,1920),'to',greatest(greatest(b,1920),w),'tone','blue'));
 end if;
 rows:=rows||jsonb_build_array(jsonb_build_object('date',s.date,'sleep',to_jsonb(s)||jsonb_build_object('duration_minutes',duration,'segments',segments)));
 end loop;
 return rows;
end;
$$;
alter function public.overview_sleep(date,date) owner to postgres;
revoke all on function public.overview_sleep(date,date) from public,anon,service_role;
grant execute on function public.overview_sleep(date,date) to authenticated;

-- Keep the live snapshot's accumulated security patches and all other fields.
do $migration$
declare old_src text; new_src text;
  old_decl text := $anchor$declare c record; s record; result jsonb; segments jsonb:='[]'; b numeric; w numeric; goal numeric; duration numeric;$anchor$;
  old_block text := $anchor$ select sl.*,extract(epoch from ((sl.bed_at at time zone sl.tz)-(p_date-1)::timestamp))/60 bed_minute,
   extract(epoch from ((sl.wake_at at time zone sl.tz)-(p_date-1)::timestamp))/60 wake_minute
 into s from public.sleep sl where sl.user_id=c.user_id and sl.date=p_date and sl.is_main and sl.deleted_at is null;
 if found and s.bed_at is not null and s.wake_at is not null then
   b:=greatest(1260,least(2160,s.bed_minute)); w:=greatest(1260,least(2160,s.wake_minute));
   goal:=extract(epoch from c.target_bedtime)/60+case when c.target_bedtime<time '12:00' then 1440 else 0 end;
   duration:=extract(epoch from (s.wake_at-s.bed_at))/60;
   if s.bed_minute<=goal then
     segments:=segments||jsonb_build_array(jsonb_build_object('from',b,'to',greatest(b,least(w,1920)),'tone','green'));
   else
     segments:=segments||jsonb_build_array(jsonb_build_object('from',greatest(1260,least(2160,goal)),'to',b,'tone','red'),
       jsonb_build_object('from',b,'to',greatest(b,least(w,1920)),'tone','gray'));
   end if;
   segments:=segments||jsonb_build_array(jsonb_build_object('from',greatest(b,1920),'to',greatest(greatest(b,1920),w),'tone','blue'));
 end if;
$anchor$;
  old_value text := $anchor$case when s.id is null then null else to_jsonb(s)||jsonb_build_object('duration_minutes',duration,'segments',segments) end$anchor$;
  fn regprocedure := 'public.today_snapshot(date)'::regprocedure;
begin
  select prosrc into strict old_src from pg_catalog.pg_proc where oid=fn;
  if position(old_decl in old_src)=0 or position(old_block in old_src)=0 or position(old_value in old_src)=0 then
    raise exception 'Missing Today sleep extraction anchor';
  end if;
  new_src:=replace(old_src,old_decl,'declare c record; result jsonb;');
  new_src:=replace(new_src,old_block,'');
  new_src:=replace(new_src,old_value,$anchor$public.overview_sleep(p_date,p_date)#>'{0,sleep}'$anchor$);
  execute replace(pg_catalog.pg_get_functiondef(fn),old_src,new_src);
end;
$migration$;
commit;
