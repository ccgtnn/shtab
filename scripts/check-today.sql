begin;
-- Only fictional fixtures; every write, including Auth, is rolled back.
set local statement_timeout = '20s';
set local plpgsql.check_asserts = on;
insert into auth.users(id,email) values ('c4b5710f-6e70-4ace-9c12-b10385723009','smoke-v1a@example.invalid');
set local role authenticated;
do $$ begin
 perform set_config('request.jwt.claim.sub','c4b5710f-6e70-4ace-9c12-b10385723009',true);
 perform set_config('request.jwt.claims','{"sub":"c4b5710f-6e70-4ace-9c12-b10385723009","role":"authenticated"}',true);
end $$;
insert into public.settings(user_id) values (auth.uid()) on conflict(user_id) do nothing;
do $smoke$
declare
 d date; snapshot jsonb; tracker_id uuid:=gen_random_uuid();
 number_id uuid:=gen_random_uuid(); inbox_id uuid:=gen_random_uuid();
 task_a uuid:=gen_random_uuid(); task_b uuid:=gen_random_uuid(); action_id uuid:=gen_random_uuid();
begin
 select today-1 into d from public.shtab_clock();
 snapshot:=public.today_snapshot();
 assert snapshot->>'today' is not null, 'Today is active';
 snapshot:=public.today_write(d,'day','{"mood":6,"energy":5,"wellbeing":7,"efficiency":8,"wellbeing_note":"Комментарий А"}',gen_random_uuid(),now());
 assert (snapshot->'day'->>'mood')::int=6, 'day save';
 snapshot:=public.today_write(d,'sleep','{"bed_minute":1410,"wake_minute":1920}',gen_random_uuid(),now());
 assert (snapshot->'sleep'->>'duration_minutes')::numeric=510, 'sleep save';
 perform public.tracker_write(jsonb_build_object('id',tracker_id,'name','Привычка А','kind','check','grp','habits','impact',1,'schedule_type','daily','schedule_days','[]'::jsonb,'starts_on',d));
 snapshot:=public.today_write(d,'entry',jsonb_build_object('tracker_id',tracker_id,'value_bool',true),gen_random_uuid(),now());
 perform public.tracker_write(jsonb_build_object('id',number_id,'name','Число А','kind','number','grp','other','impact',0,'schedule_type','daily','schedule_days','[]'::jsonb,'starts_on',d));
 perform public.today_write(d,'entry',jsonb_build_object('tracker_id',number_id,'value_num',3),gen_random_uuid(),now());
 snapshot:=public.today_write(d,'entry_clear',jsonb_build_object('id',(select entry_id from public.trackers_due(d) where id=number_id),'tracker_id',number_id),gen_random_uuid(),now());
 assert not (select marked from public.trackers_due(d) where id=number_id), 'entry clear';
 snapshot:=public.today_write(d,'task_inbox_create',jsonb_build_object('id',inbox_id,'title','Куча А'),gen_random_uuid(),now());
 assert jsonb_array_length(snapshot->'inbox')=1, 'inbox create';
 assert (select value_bool from public.trackers_due(d) where id=tracker_id), 'entry save';
 snapshot:=public.today_write(d,'action',jsonb_build_object('id',action_id,'text','Действие А','kind','good','time','10:15'),gen_random_uuid(),now());
 assert jsonb_array_length(snapshot->'actions')=1, 'action save';
 snapshot:=public.today_write(d,'task_create',jsonb_build_object('id',task_a,'title','Дело А','plan_min',20),gen_random_uuid(),now());
 snapshot:=public.today_write(d,'task_create',jsonb_build_object('id',task_b,'title','Дело Б'),gen_random_uuid(),now());
 assert jsonb_array_length(snapshot->'tasks')=2, 'task create';
 snapshot:=public.today_write(d,'reorder',jsonb_build_object('ids',jsonb_build_array(task_b,task_a)),gen_random_uuid(),now());
 assert snapshot->'tasks'->0->>'id'=task_b::text, 'task reorder';
 perform public.today_write(d,'task_start',jsonb_build_object('id',task_a),gen_random_uuid(),now()-interval '20 minutes');
 snapshot:=public.today_write(d,'task_stop',jsonb_build_object('id',task_a),gen_random_uuid(),now()-interval '5 minutes');
 assert (select fact_min from public.tasks where id=task_a)=15, 'timer save';
 assert (public.today_snapshot(d)->'day'->>'mood')::int=6, 'reload retains day';
end;
$smoke$;
select public.today_snapshot((select today-1 from public.shtab_clock()));
rollback;
