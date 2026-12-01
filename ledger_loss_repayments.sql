alter table public.ledger_entries drop constraint ledger_entries_kind_check;
alter table public.ledger_entries add constraint ledger_entries_kind_check check(kind in ('income','expense','repayment'));
create table public.ledger_loss_settings(
 user_id uuid primary key references auth.users(id) on delete cascade,
 initial_loss bigint not null check(initial_loss between 0 and 999999999999),
 updated_at timestamptz not null default now()
);
alter table public.ledger_loss_settings enable row level security;
revoke all on public.ledger_loss_settings from anon;
grant select,insert,update,delete on public.ledger_loss_settings to authenticated;
create policy ledger_loss_select on public.ledger_loss_settings for select to authenticated using((select auth.uid())=user_id);
create policy ledger_loss_insert on public.ledger_loss_settings for insert to authenticated with check((select auth.uid())=user_id);
create policy ledger_loss_update on public.ledger_loss_settings for update to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
create policy ledger_loss_delete on public.ledger_loss_settings for delete to authenticated using((select auth.uid())=user_id);