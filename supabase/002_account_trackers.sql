alter table public.payment_goals alter column deadline drop not null;
alter table public.payment_goals add column if not exists rate_alert boolean not null default false;
alter table public.payment_goals add column if not exists alert_matched boolean not null default false;

revoke all on public.payment_goals from anon;
grant select, insert, update, delete on public.payment_goals to authenticated;
