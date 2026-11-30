-- Additive V0 core. No personal data or hosted-only credentials.
create function public.logical_date(ts timestamptz, tz text, boundary_hour integer default 4)
returns date language plpgsql immutable strict set search_path = '' as $$
begin
  if boundary_hour < 0 or boundary_hour > 23 then
    raise exception 'boundary_hour must be between 0 and 23' using errcode = '22023';
  end if;
  return ((ts at time zone tz) - pg_catalog.make_interval(hours => boundary_hour))::date;
end;
$$;

create function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

-- settings is the explicit exception to id-as-PK: one row per auth user.
-- A stable UUID id is still available, with a technical uniqueness constraint.
create table public.settings (
  id uuid not null default gen_random_uuid() unique,
  user_id uuid primary key default auth.uid() references auth.users(id),
  source text not null default 'site',
  timezone text not null default 'Asia/Yekaterinburg',
  day_boundary_hour smallint not null default 4 check (day_boundary_hour between 0 and 23),
  target_bedtime time not null default '23:00',
  target_weight numeric(5,1) not null default 80 check (target_weight > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  source text not null default 'site',
  date date not null,
  mood smallint check (mood between 1 and 10),
  energy smallint check (energy between 1 and 10),
  wellbeing smallint check (wellbeing between 1 and 10),
  efficiency smallint check (efficiency between 1 and 10),
  wellbeing_note text,
  notes text,
  import_batch_id uuid,
  external_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index days_active_date on public.days(user_id, date) where deleted_at is null;
create unique index days_external_id on public.days(user_id, external_id) where external_id is not null;

create table public.sleep (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  source text not null default 'site',
  date date not null,
  bed_at timestamptz,
  wake_at timestamptz,
  tz text not null,
  is_main boolean not null default true,
  import_batch_id uuid,
  external_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint sleep_time_order check (wake_at is null or bed_at is null or wake_at > bed_at)
);
create unique index sleep_active_main on public.sleep(user_id, date) where is_main and deleted_at is null;
create unique index sleep_external_id on public.sleep(user_id, external_id) where external_id is not null;
create index sleep_user_date on public.sleep(user_id, date) where deleted_at is null;

create table public.trackers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  source text not null default 'site',
  name text not null,
  kind text not null check (kind in ('check', 'number', 'scale')),
  grp text not null check (grp in ('pills', 'habits', 'body', 'symptoms')),
  impact smallint not null default 1 check (impact between -3 and 3),
  schedule_type text not null default 'daily' check (schedule_type in ('daily', 'weekdays', 'weekly')),
  schedule_days smallint[] check (schedule_days <@ array[1,2,3,4,5,6,7]::smallint[]),
  time_of_day time,
  unit text,
  default_view text not null default 'grid' check (default_view in ('grid', 'list', 'chart')),
  sort_order integer not null default 0,
  starts_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  constraint trackers_id_user_key unique (id, user_id)
);
create index trackers_active_sort on public.trackers(user_id, sort_order) where archived_at is null;

create table public.tracker_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  source text not null default 'site',
  tracker_id uuid not null references public.trackers(id),
  date date not null,
  value_bool boolean,
  value_num numeric(10,2),
  note text,
  import_batch_id uuid,
  external_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- RLS on the child alone would allow linking a known UUID owned by another user.
  constraint tracker_entries_owner_fk foreign key (tracker_id, user_id) references public.trackers(id, user_id)
);
create unique index tracker_entries_active_date on public.tracker_entries(tracker_id, date) where deleted_at is null;
create unique index tracker_entries_external_id on public.tracker_entries(user_id, external_id) where external_id is not null;
create index tracker_entries_user_date on public.tracker_entries(user_id, date) where deleted_at is null;

create table public.actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  source text not null default 'site',
  date date not null,
  at timestamptz,
  text text not null,
  kind text not null check (kind in ('good', 'bad')),
  import_batch_id uuid,
  external_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index actions_external_id on public.actions(user_id, external_id) where external_id is not null;
create index actions_user_date on public.actions(user_id, date) where deleted_at is null;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  source text not null default 'site',
  title text not null,
  list text not null default 'inbox' check (list in ('today', 'inbox')),
  date date,
  is_main boolean not null default false,
  sort_order integer not null default 0,
  plan_min integer check (plan_min >= 0),
  fact_min integer check (fact_min >= 0),
  timer_started_at timestamptz,
  done_at timestamptz,
  goal_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index tasks_active_list on public.tasks(user_id, list, date, sort_order) where deleted_at is null;

-- Explicit grants: do not depend on project automatic grants or automatic RLS.
do $$
declare table_name text;
begin
  foreach table_name in array array['settings', 'days', 'sleep', 'trackers', 'tracker_entries', 'actions', 'tasks'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on table public.%I from public, anon, authenticated', table_name);
    execute format('grant select, insert, update on table public.%I to authenticated', table_name);
    execute format('create policy select_own on public.%I for select to authenticated using (user_id = (select auth.uid()))', table_name);
    execute format('create policy insert_own on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', table_name);
    execute format('create policy update_own on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', table_name);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.touch_updated_at()', table_name);
  end loop;
end;
$$;
revoke all on function public.logical_date(timestamptz, text, integer) from public, anon;
grant execute on function public.logical_date(timestamptz, text, integer) to authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;
