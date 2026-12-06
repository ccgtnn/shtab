-- V4a: money ledger, integer kopecks, site only.
begin;
create table public.money_accounts (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 name text not null check(name=btrim(name) and char_length(name) between 1 and 100),
 kind text not null check(kind in ('card','cash','savings','investment')),
 sort_order integer not null default 0, archived_at timestamptz,
 opening_balance bigint not null default 0,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
 unique(user_id,id), unique(user_id,id,kind)
);
create unique index money_accounts_name on public.money_accounts(user_id,lower(name)) where deleted_at is null;
create table public.money_categories (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 name text not null check(name=btrim(name) and char_length(name) between 1 and 100),
 direction text not null check(direction in ('expense','income')),
 sort_order integer not null default 0, archived_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
 unique(user_id,id), unique(user_id,id,direction)
);
create unique index money_categories_name on public.money_categories(user_id,direction,lower(name)) where deleted_at is null;
create table public.money_debts (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 name text not null check(name=btrim(name) and char_length(name) between 1 and 100),
 initial_amount bigint not null check(initial_amount>0), closed_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
 unique(user_id,id)
);
create unique index money_debts_name on public.money_debts(user_id,lower(name)) where deleted_at is null;
create table public.money_transactions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 date date not null check(isfinite(date)),
 kind text not null check(kind in ('expense','income','transfer','debt_payment','adjustment')),
 amount bigint not null check(amount>0), account_id uuid not null, to_account_id uuid, category_id uuid, debt_id uuid,
 direction text, note text,
 category_direction text generated always as (case when kind in ('expense','income') then kind else null end) stored,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
 foreign key(user_id,account_id) references public.money_accounts(user_id,id),
 foreign key(user_id,to_account_id) references public.money_accounts(user_id,id),
 foreign key(user_id,category_id,category_direction) references public.money_categories(user_id,id,direction),
 foreign key(user_id,debt_id) references public.money_debts(user_id,id),
 constraint money_tx_combination check (
  (kind in ('expense','income') and category_id is not null and to_account_id is null and debt_id is null and direction is null)
  or (kind='transfer' and to_account_id is not null and to_account_id<>account_id and category_id is null and debt_id is null and direction is null)
  or (kind='debt_payment' and debt_id is not null and to_account_id is null and category_id is null and direction is null)
  or (kind='adjustment' and direction is not null and direction in ('in','out') and to_account_id is null and category_id is null and debt_id is null)
 )
);
create index money_tx_month on public.money_transactions(user_id,date desc,created_at desc,id) where deleted_at is null;
create index money_tx_account on public.money_transactions(user_id,account_id,date) where deleted_at is null;
create index money_tx_destination on public.money_transactions(user_id,to_account_id,date) where deleted_at is null and to_account_id is not null;
create index money_tx_debt on public.money_transactions(user_id,debt_id,date) where deleted_at is null and debt_id is not null;
create table public.money_valuations (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 account_id uuid not null, date date not null check(isfinite(date)), value bigint not null check(value>=0),
 account_kind text generated always as ('investment'::text) stored,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
 foreign key(user_id,account_id,account_kind) references public.money_accounts(user_id,id,kind)
);
create unique index money_valuation_day on public.money_valuations(user_id,account_id,date) where deleted_at is null;

-- Same grants and restrictive OAuth gates as gym; all mutations via RPC.
do $$
declare t text;
begin
 foreach t in array array['money_accounts','money_categories','money_transactions','money_debts','money_valuations'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy select_own on public.%I for select to authenticated using(user_id=(select auth.uid()))',t);
  execute format('create policy insert_own on public.%I for insert to authenticated with check(user_id=(select auth.uid()))',t);
  execute format('create policy update_own on public.%I for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()))',t);
  execute format('create policy ai_read_active on public.%I as restrictive for select to authenticated using((select public.ai_access_active(''ro'')))',t);
  execute format('create policy ai_site_only on public.%I as restrictive for select to authenticated using((select public.request_client_id()) is null)',t);
  execute format('create policy ai_no_insert on public.%I as restrictive for insert to authenticated with check((select public.request_client_id()) is null)',t);
  execute format('create policy ai_no_update on public.%I as restrictive for update to authenticated using((select public.request_client_id()) is null) with check((select public.request_client_id()) is null)',t);
  execute format('create trigger touch_updated_at before update on public.%I for each row execute function public.touch_updated_at()',t);
 end loop;
end;
$$;

create function private.money_defaults(p_user uuid) returns void
language plpgsql volatile security invoker set search_path='' as $$
begin
 if p_user is distinct from auth.uid() or p_user is null or current_user <> 'postgres' then
  raise exception 'Site write context required' using errcode='42501';
 end if;
 -- Caller holds the money owner lock. Archived/deleted categories do not trigger reseeding.
 if not exists(select 1 from public.money_categories where user_id=p_user) then
  insert into public.money_categories(user_id,name,direction,sort_order)
  select p_user,v.name,v.direction,v.pos from (values
   ('Продукты','expense',1),('Связь и интернет','expense',2),('Подписки','expense',3),
   ('Коммуналка','expense',4),('Здоровье','expense',5),('Прочее','expense',6),
   ('Авито','income',1),('Работа и подработка','income',2),('Прочее','income',3)
  ) v(name,direction,pos);
 end if;
end;
$$;

create function private.money_balances(p_user uuid,p_date date)
returns table(account_id uuid,ledger_balance numeric,balance numeric,valuation_date date)
language sql stable security invoker set search_path='' as $$
 with flows as (
  select t.account_id,case when t.kind='income' or (t.kind='adjustment' and t.direction='in')
    then t.amount::numeric else -t.amount::numeric end delta
  from public.money_transactions t where t.user_id=p_user and t.deleted_at is null and t.date<=p_date
  union all
  select t.to_account_id,t.amount::numeric from public.money_transactions t
  where t.user_id=p_user and t.deleted_at is null and t.date<=p_date and t.kind='transfer'
 ), sums as (select f.account_id,sum(f.delta) delta from flows f group by f.account_id)
 select a.id,a.opening_balance+coalesce(s.delta,0),
  coalesce(v.value::numeric,a.opening_balance+coalesce(s.delta,0)),v.date
 from public.money_accounts a left join sums s on s.account_id=a.id
 left join lateral (
  select x.value,x.date from public.money_valuations x
  where x.user_id=p_user and x.account_id=a.id and x.deleted_at is null and x.date<=p_date and a.kind='investment'
  order by x.date desc limit 1
 ) v on true
 where a.user_id=p_user and p_user=auth.uid() and a.deleted_at is null;
$$;
revoke all on function private.money_defaults(uuid),private.money_balances(uuid,date) from public,anon,authenticated,service_role;

-- Volatile definer only because first access materializes categories.
-- No OAuth read wrappers for money in V4a.
create function public.money_snapshot(p_month date default null) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare c record; m date; next_m date; result jsonb;
begin
 if public.request_client_id() is not null then
  raise exception 'AI connections are read-only' using errcode='42501';
 end if;
 select * into c from public.shtab_clock();
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_month is not null and not isfinite(p_month) then raise exception 'Invalid month' using errcode='22023'; end if;
 m:=date_trunc('month',coalesce(p_month,c.today))::date;
 next_m:=(m+interval '1 month')::date;
 perform pg_advisory_xact_lock(hashtextextended('money:'||c.user_id::text,0));
 perform private.money_defaults(c.user_id);
 with balances as (select * from private.money_balances(c.user_id,c.today)),
 tx as (select * from public.money_transactions t where t.user_id=c.user_id and t.deleted_at is null and t.date<=c.today),
 month_tx as (select * from tx t where t.date>=m and t.date<next_m),
 debts as (
  select d.*,coalesce((select sum(t.amount) from tx t where t.kind='debt_payment' and t.debt_id=d.id),0) paid
  from public.money_debts d where d.user_id=c.user_id and d.deleted_at is null
 ),
 recent as (
  select t.category_id,max(t.date) last_date,max(t.created_at) last_created from tx t
  join public.money_categories cat on cat.user_id=c.user_id and cat.id=t.category_id
  where t.kind='expense' and cat.deleted_at is null and cat.archived_at is null
  group by t.category_id order by last_date desc,last_created desc,t.category_id limit 6
 )
 select jsonb_build_object(
  'today',c.today,'month',m,'currency','RUB',
  'accounts',coalesce((select jsonb_agg((to_jsonb(a)-'user_id'-'deleted_at')||jsonb_build_object(
    'opening_balance',a.opening_balance::text,'balance',b.balance::text,'ledger_balance',b.ledger_balance::text,'valuation_date',b.valuation_date)
    order by a.sort_order,a.id) from public.money_accounts a join balances b on b.account_id=a.id where a.user_id=c.user_id),'[]'::jsonb),
  'total_balance',coalesce((select sum(b.balance) from balances b),0)::text,
  'categories',coalesce((select jsonb_agg(to_jsonb(cat)-'user_id'-'deleted_at' order by cat.direction,cat.sort_order,cat.id)
    from public.money_categories cat where cat.user_id=c.user_id and cat.deleted_at is null),'[]'::jsonb),
  'expense_total',coalesce((select sum(t.amount) from month_tx t where t.kind='expense'),0)::text,
  'income_total',coalesce((select sum(t.amount) from month_tx t where t.kind='income'),0)::text,
  'expenses_by_category',coalesce((select jsonb_agg(to_jsonb(x) order by x.category_id) from (
    select t.category_id,cat.name,sum(t.amount)::text amount from month_tx t
    join public.money_categories cat on cat.user_id=c.user_id and cat.id=t.category_id
    where t.kind='expense' group by t.category_id,cat.name) x),'[]'::jsonb),
  'debts',coalesce((select jsonb_agg((to_jsonb(d)-'user_id'-'deleted_at'-'paid')||jsonb_build_object(
    'initial_amount',d.initial_amount::text,'paid',d.paid::text,'remaining',(d.initial_amount-d.paid)::text,
    'payments',coalesce((select jsonb_agg((to_jsonb(p)-'user_id'-'deleted_at'-'category_direction')||jsonb_build_object('amount',p.amount::text)
      order by p.date desc,p.created_at desc,p.id) from (
      select * from tx t where t.kind='debt_payment' and t.debt_id=d.id order by t.date desc,t.created_at desc,t.id limit 20
    ) p),'[]'::jsonb)) order by d.created_at,d.id) from debts d),'[]'::jsonb),
  'debt_remaining',coalesce((select sum(d.initial_amount-d.paid) from debts d),0)::text,
  'transactions',coalesce((select jsonb_agg((to_jsonb(t)-'user_id'-'deleted_at'-'category_direction')||jsonb_build_object('amount',t.amount::text)
    order by t.date desc,t.created_at desc,t.id) from (
     select * from month_tx order by date desc,created_at desc,id limit 30
    ) t),'[]'::jsonb),
  'recent_expense_categories',coalesce((select jsonb_agg(r.category_id order by r.last_date desc,r.last_created desc,r.category_id) from recent r),'[]'::jsonb)
 ) into result;
 return result;
end;
$$;

create function public.money_write(p_date date,p_kind text,p_payload jsonb,p_idempotency_key uuid,p_event_at timestamptz)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c record; receipt uuid; h text; saved text; v_id uuid; v_event timestamptz;
 v_account uuid; v_to uuid; v_category uuid; v_debt uuid; v_kind text; v_direction text; v_amount bigint;
 v_balance numeric; v_delta numeric; v_valuation date; v_actual bigint; v_archived boolean;
begin
 if public.request_client_id() is not null then
  raise exception 'AI connections are read-only' using errcode='42501';
 end if;
 select * into c from public.shtab_clock();
 if c.user_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_kind is null or p_kind not in ('account_create','account_update','account_archive','category_create','category_update','category_archive',
  'tx_create','tx_update','tx_delete','debt_create','debt_update','valuation_set','reconcile')
  or p_payload is null or jsonb_typeof(p_payload)<>'object' or p_idempotency_key is null or p_event_at is null or not isfinite(p_event_at)
  or p_date is null or not isfinite(p_date) or p_date>c.today then
  raise exception 'Invalid money operation envelope' using errcode='22023';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('money:'||c.user_id::text,0));
 h:=md5(jsonb_build_array('money',p_date,p_kind,p_payload,p_event_at)::text);
 insert into public.operation_receipts(user_id,idempotency_key,request_hash) values(c.user_id,p_idempotency_key,h)
 on conflict(user_id,idempotency_key) do nothing returning id into receipt;
 if receipt is null then
  select r.request_hash into saved from public.operation_receipts r where r.user_id=c.user_id and r.idempotency_key=p_idempotency_key;
  if saved is distinct from h then raise exception 'Idempotency key reused for another operation' using errcode='22023'; end if;
  return public.money_snapshot(p_date);
 end if;
 perform private.money_defaults(c.user_id);
 v_event:=least(p_event_at,now());
 v_id:=(p_payload->>'id')::uuid;
 if p_kind not in ('valuation_set','reconcile') and v_id is null then raise exception 'ID required' using errcode='22023'; end if;
 if p_kind='account_create' then
  insert into public.money_accounts(id,user_id,name,kind,sort_order,opening_balance)
  values(v_id,c.user_id,btrim(p_payload->>'name'),p_payload->>'kind',coalesce((p_payload->>'sort_order')::integer,0),coalesce((p_payload->>'opening_balance')::bigint,0));
 elsif p_kind='account_update' then
  update public.money_accounts a set name=btrim(p_payload->>'name'),sort_order=coalesce((p_payload->>'sort_order')::integer,a.sort_order),
   opening_balance=coalesce((p_payload->>'opening_balance')::bigint,a.opening_balance)
  where a.user_id=c.user_id and a.id=v_id and a.deleted_at is null;
  if not found then raise exception 'Account not found' using errcode='22023'; end if;
 elsif p_kind='category_create' then
  insert into public.money_categories(id,user_id,name,direction,sort_order)
  values(v_id,c.user_id,btrim(p_payload->>'name'),p_payload->>'direction',coalesce((p_payload->>'sort_order')::integer,0));
 elsif p_kind='category_update' then
  update public.money_categories cat set name=btrim(p_payload->>'name'),sort_order=coalesce((p_payload->>'sort_order')::integer,cat.sort_order)
  where cat.user_id=c.user_id and cat.id=v_id and cat.deleted_at is null;
  if not found then raise exception 'Category not found' using errcode='22023'; end if;
 elsif p_kind in ('account_archive','category_archive') then
  if jsonb_typeof(p_payload->'archived') is distinct from 'boolean' then raise exception 'Invalid archived flag' using errcode='22023'; end if;
  v_archived:=(p_payload->>'archived')::boolean;
  if p_kind='account_archive' then
   update public.money_accounts a set archived_at=case when v_archived then coalesce(a.archived_at,v_event) end
   where a.user_id=c.user_id and a.id=v_id and a.deleted_at is null;
  else
   update public.money_categories cat set archived_at=case when v_archived then coalesce(cat.archived_at,v_event) end
   where cat.user_id=c.user_id and cat.id=v_id and cat.deleted_at is null;
  end if;
  if not found then raise exception 'Catalog item not found' using errcode='22023'; end if;
 elsif p_kind in ('tx_create','tx_update') then
  v_kind:=p_payload->>'kind'; v_direction:=p_payload->>'direction'; v_amount:=(p_payload->>'amount')::bigint;
  v_account:=(p_payload->>'account_id')::uuid; v_to:=(p_payload->>'to_account_id')::uuid;
  v_category:=(p_payload->>'category_id')::uuid; v_debt:=(p_payload->>'debt_id')::uuid;
  if not exists(select 1 from public.money_accounts a where a.user_id=c.user_id and a.id=v_account and a.deleted_at is null)
   or (v_to is not null and not exists(select 1 from public.money_accounts a where a.user_id=c.user_id and a.id=v_to and a.deleted_at is null))
   or (v_category is not null and not exists(select 1 from public.money_categories cat where cat.user_id=c.user_id and cat.id=v_category and cat.deleted_at is null))
   or (v_debt is not null and not exists(select 1 from public.money_debts d where d.user_id=c.user_id and d.id=v_debt and d.deleted_at is null)) then
   raise exception 'Money reference not found' using errcode='22023';
  end if;
  if p_kind='tx_create' then
   insert into public.money_transactions(id,user_id,date,kind,amount,account_id,to_account_id,category_id,debt_id,direction,note)
   values(v_id,c.user_id,p_date,v_kind,v_amount,v_account,v_to,v_category,v_debt,v_direction,p_payload->>'note');
  else
   update public.money_transactions t set date=p_date,kind=v_kind,amount=v_amount,account_id=v_account,to_account_id=v_to,
    category_id=v_category,debt_id=v_debt,direction=v_direction,note=p_payload->>'note'
   where t.user_id=c.user_id and t.id=v_id and t.deleted_at is null;
   if not found then raise exception 'Transaction not found' using errcode='22023'; end if;
  end if;
 elsif p_kind='tx_delete' then
  update public.money_transactions t set deleted_at=v_event where t.user_id=c.user_id and t.id=v_id and t.deleted_at is null;
  if not found then raise exception 'Transaction not found' using errcode='22023'; end if;
 elsif p_kind='debt_create' then
  insert into public.money_debts(id,user_id,name,initial_amount)
  values(v_id,c.user_id,btrim(p_payload->>'name'),(p_payload->>'initial_amount')::bigint);
 elsif p_kind='debt_update' then
  update public.money_debts d set name=btrim(p_payload->>'name'),initial_amount=(p_payload->>'initial_amount')::bigint
  where d.user_id=c.user_id and d.id=v_id and d.deleted_at is null;
  if not found then raise exception 'Debt not found' using errcode='22023'; end if;
 elsif p_kind in ('valuation_set','reconcile') then
  v_account:=(p_payload->>'account_id')::uuid;
  if not exists(select 1 from public.money_accounts a where a.user_id=c.user_id and a.id=v_account and a.deleted_at is null
   and (p_kind='reconcile' or a.kind='investment')) then raise exception 'Account not found or not investment' using errcode='22023'; end if;
  if p_kind='valuation_set' then
   v_actual:=(p_payload->>'value')::bigint;
   insert into public.money_valuations(user_id,account_id,date,value) values(c.user_id,v_account,p_date,v_actual)
   on conflict(user_id,account_id,date) where deleted_at is null do update set value=excluded.value;
  else
   v_actual:=(p_payload->>'actual_balance')::bigint;
   if v_actual is null then raise exception 'Actual balance required' using errcode='22023'; end if;
   select b.balance,b.valuation_date into strict v_balance,v_valuation from private.money_balances(c.user_id,p_date) b where b.account_id=v_account;
   v_delta:=v_actual-v_balance;
   if v_delta<>0 then
    insert into public.money_transactions(user_id,date,kind,amount,account_id,direction,note)
    values(c.user_id,p_date,'adjustment',abs(v_delta)::bigint,v_account,case when v_delta>0 then 'in' else 'out' end,p_payload->>'note');
    -- A valued investment must also refresh its mark; otherwise the adjustment would be invisible.
    if v_valuation is not null then
     insert into public.money_valuations(user_id,account_id,date,value) values(c.user_id,v_account,p_date,v_actual)
     on conflict(user_id,account_id,date) where deleted_at is null do update set value=excluded.value;
    end if;
   end if;
  end if;
 end if;
 if p_kind in ('tx_create','tx_update','tx_delete','debt_create','debt_update') then
  if exists(select 1 from public.money_debts d where d.user_id=c.user_id and d.deleted_at is null and d.initial_amount <
   (select coalesce(sum(t.amount),0) from public.money_transactions t where t.user_id=c.user_id and t.debt_id=d.id and t.kind='debt_payment' and t.deleted_at is null)) then
   raise exception 'Debt overpayment' using errcode='23514';
  end if;
  update public.money_debts d set closed_at=case when d.initial_amount=(
   select coalesce(sum(t.amount),0) from public.money_transactions t where t.user_id=c.user_id and t.debt_id=d.id and t.kind='debt_payment' and t.deleted_at is null)
   then coalesce(d.closed_at,v_event) else null end
  where d.user_id=c.user_id and d.deleted_at is null and (d.closed_at is not null) is distinct from (d.initial_amount=(
   select coalesce(sum(t.amount),0) from public.money_transactions t where t.user_id=c.user_id and t.debt_id=d.id and t.kind='debt_payment' and t.deleted_at is null));
 end if;
 return public.money_snapshot(p_date);
end;
$$;
alter function public.money_snapshot(date) owner to postgres;
alter function public.money_write(date,text,jsonb,uuid,timestamptz) owner to postgres;
revoke all on function public.money_snapshot(date),public.money_write(date,text,jsonb,uuid,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.money_snapshot(date),public.money_write(date,text,jsonb,uuid,timestamptz) to authenticated;
commit;
