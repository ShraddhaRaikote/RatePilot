alter table public.payment_goals
  add column if not exists provider text
  check (provider in ('Wise', 'Remitly', 'Revolut', 'Flywire'));
