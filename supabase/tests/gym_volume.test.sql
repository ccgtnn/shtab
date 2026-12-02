begin;
create extension if not exists pgtap with schema extensions;
select plan(12);
insert into auth.users(id,email) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','volume-a@example.invalid'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','volume-b@example.invalid');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',true);
select public.gym_write('2025-01-01','save_workout','{"expected_version":0,"exercises":[
 {"exercise_id":"00000000-0000-4000-8000-000000000001","weight_kg":12.5,"reps":[8,6]},
 {"exercise_id":"00000000-0000-4000-8000-000000000005","reps":[12,9]}
]}',gen_random_uuid(),'2025-01-01 12:00Z') is not null as saved;
select public.gym_write('2025-01-02','save_workout','{"expected_version":0,"exercises":[
 {"exercise_id":"00000000-0000-4000-8000-000000000001","weight_kg":10,"reps":[4,3]}
]}',gen_random_uuid(),'2025-01-02 12:00Z') is not null as saved;
select public.gym_write('2025-01-02','save_workout','{"expected_version":1,"exercises":[
 {"exercise_id":"00000000-0000-4000-8000-000000000001","weight_kg":10,"reps":[4]}
]}',gen_random_uuid(),'2025-01-02 12:00Z') is not null as edited;

select is(public.gym_volume('2025-01-01','2025-01-01')->0,
 '{"date":"2025-01-01","exercise_id":"00000000-0000-4000-8000-000000000001","volume_kg":175,"reps":14,"sets":2}'::jsonb,'weighted sum over sets');
select is(public.gym_volume('2025-01-01','2025-01-01')->1,
 '{"date":"2025-01-01","exercise_id":"00000000-0000-4000-8000-000000000005","volume_kg":null,"reps":21,"sets":2}'::jsonb,'pushups have reps and no weight');
select is(public.gym_volume('2025-01-02','2025-01-02')->0->'volume_kg','40'::jsonb,'soft-deleted sets excluded');
select is(jsonb_array_length(public.gym_volume('2025-01-01','2025-01-01'::date+399)),3,'400 inclusive days accepted');
select throws_ok($$select public.gym_volume('2025-01-01','2025-01-01'::date+400)$$,'22023','Expected 1 to 400 dates','401 dates rejected');
select throws_ok($$select public.gym_volume('2025-01-02','2025-01-01')$$,'22023','Expected 1 to 400 dates','reverse range rejected');
select throws_ok($$select public.gym_volume(null,'2025-01-01')$$,'22023','Expected 1 to 400 dates','null rejected');
select throws_ok($$select public.gym_volume('2025-01-01','infinity')$$,'22023','Expected 1 to 400 dates','infinite range rejected');
select is(public.gym_volume('2025-01-03','2025-01-03'),'[]'::jsonb,'outside range excluded');
select set_config('request.jwt.claims','{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}',true);
select is(public.gym_volume('2025-01-01','2025-01-02'),'[]'::jsonb,'another user cannot see workouts');
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","client_id":"gym-volume-ai"}',true);
select throws_ok($$select public.gym_volume(null,null)$$,'42501','AI reads require audited wrappers','AI guard runs first');
select ok(has_function_privilege('authenticated','public.gym_volume(date,date)','execute')
  and not has_function_privilege('anon','public.gym_volume(date,date)','execute')
  and not has_function_privilege('service_role','public.gym_volume(date,date)','execute'),'only authenticated has execute grant');
select * from finish();
rollback;
