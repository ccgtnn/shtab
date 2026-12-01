begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email) values ('ffffffff-ffff-4fff-8fff-ffffffffffff','other-group@example.invalid');
insert into public.settings(user_id,timezone) values ('ffffffff-ffff-4fff-8fff-ffffffffffff','UTC');
set local role authenticated;
select set_config('request.jwt.claim.sub','ffffffff-ffff-4fff-8fff-ffffffffffff',true);
select set_config('request.jwt.claims','{"sub":"ffffffff-ffff-4fff-8fff-ffffffffffff","role":"authenticated"}',true);
select lives_ok($$select public.tracker_write('{"id":"70000000-0000-4000-8000-000000000001","name":"Трекер А","kind":"check","grp":"other","impact":3,"schedule_type":"daily","schedule_days":[],"starts_on":"2025-01-01"}')$$,'tracker_write creates an other tracker');
select is((select grp from public.trackers where id='70000000-0000-4000-8000-000000000001'),'other','new category is stored');
select is((select grp from public.trackers_due('2025-01-08') where id='70000000-0000-4000-8000-000000000001'),'other','other tracker is scheduled normally');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.trackers(name,kind,grp,impact,schedule_type,starts_on) values ('Привычка Б','check','habits',1,'daily','2025-01-01');
set local role authenticated;
select is((select trackers from public.today_rings('2025-01-08')),0::numeric,'unmarked other tracker does not count as completed');
select lives_ok($$select public.today_write('2025-01-08','entry','{"tracker_id":"70000000-0000-4000-8000-000000000001","value_bool":true}',gen_random_uuid(),now())$$,'other tracker entry can be saved');
select is((select value_bool from public.trackers_due('2025-01-08') where id='70000000-0000-4000-8000-000000000001'),true,'scheduled other tracker carries its entry');
select is((select trackers from public.today_rings('2025-01-08')),0.75::numeric,'other tracker contributes its normal positive impact to tracker ring');
reset role; -- Test-owner fixture setup; never grant write access back to authenticated.
insert into public.trackers(name,kind,grp,impact,schedule_type,starts_on) values ('Таблетка А','check','pills',3,'daily','2025-01-01');
set local role authenticated;
select is((select trackers from public.today_rings('2025-01-08')),0.75::numeric,'other contributes to trackers while pills remain excluded');
select lives_ok(format('select public.tracker_write(%L::jsonb)',jsonb_build_object('id',gen_random_uuid(),'name','Пример А','kind','check','grp',grp,'impact',1,'schedule_type','daily','schedule_days','[]'::jsonb,'starts_on','2025-01-01')::text),format('existing category %s remains accepted',grp))
from unnest(array['pills','habits','body','symptoms']) grp;
select throws_ok($$select public.tracker_write('{"id":"70000000-0000-4000-8000-000000000002","name":"Пример Б","kind":"check","grp":"unknown","impact":1,"schedule_type":"daily","schedule_days":[],"starts_on":"2025-01-01"}')$$,'23514',null,'unknown categories remain rejected');
select * from finish();
rollback;
