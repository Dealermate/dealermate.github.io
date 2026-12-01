create table public.ledger_entries (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 entry_date date not null,
 kind text not null check(kind in ('income','expense')),
 amount bigint not null check(amount > 0 and amount <= 999999999999),
 category text not null check(char_length(category) between 1 and 60),
 title text not null check(char_length(title) between 1 and 200),
 car_number text not null default '' check(char_length(car_number)<=30),
 memo text not null default '' check(char_length(memo)<=2000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index ledger_entries_user_date on public.ledger_entries(user_id,entry_date desc);
alter table public.ledger_entries enable row level security;
revoke all on public.ledger_entries from anon;
grant select,insert,update,delete on public.ledger_entries to authenticated;
create policy ledger_select_own on public.ledger_entries for select to authenticated using ((select auth.uid())=user_id);
create policy ledger_insert_own on public.ledger_entries for insert to authenticated with check ((select auth.uid())=user_id);
create policy ledger_update_own on public.ledger_entries for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy ledger_delete_own on public.ledger_entries for delete to authenticated using ((select auth.uid())=user_id);
