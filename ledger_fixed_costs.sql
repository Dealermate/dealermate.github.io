create table public.ledger_fixed_costs (
 user_id uuid not null references auth.users(id) on delete cascade,
 month date not null check(extract(day from month)=1 and month>='1900-01-01'),
 name_1 text not null default '' check(char_length(name_1)<=100), amount_1 bigint not null default 0 check(amount_1 between 0 and 999999999999),
 name_2 text not null default '' check(char_length(name_2)<=100), amount_2 bigint not null default 0 check(amount_2 between 0 and 999999999999),
 name_3 text not null default '' check(char_length(name_3)<=100), amount_3 bigint not null default 0 check(amount_3 between 0 and 999999999999),
 name_4 text not null default '' check(char_length(name_4)<=100), amount_4 bigint not null default 0 check(amount_4 between 0 and 999999999999),
 updated_at timestamptz not null default now(), primary key(user_id,month)
);
alter table public.ledger_fixed_costs enable row level security;
revoke all on public.ledger_fixed_costs from anon;
grant select,insert,update,delete on public.ledger_fixed_costs to authenticated;
create policy fixed_costs_select on public.ledger_fixed_costs for select to authenticated using((select auth.uid())=user_id);
create policy fixed_costs_insert on public.ledger_fixed_costs for insert to authenticated with check((select auth.uid())=user_id);
create policy fixed_costs_update on public.ledger_fixed_costs for update to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
create policy fixed_costs_delete on public.ledger_fixed_costs for delete to authenticated using((select auth.uid())=user_id);