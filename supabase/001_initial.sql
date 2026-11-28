create extension if not exists pgcrypto;

create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text, avatar_url text, preferred_currency text default 'GBP',
 created_at timestamptz default now(), updated_at timestamptz default now()
);
create table if not exists public.payment_goals (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 title text not null, category text not null, source_country text, destination_country text,
 funding_currency char(3) not null, recipient_currency char(3) not null,
 transfer_intent text not null check (transfer_intent in ('fixed_recipient','fixed_sender')),
 amount numeric(18,4) not null check(amount>0), budget numeric(18,4), baseline_rate numeric(18,8), target_rate numeric(18,8),
 deadline date not null, estimated_fee numeric(18,4) default 0, notes text,
 status text default 'active' check(status in ('active','archived','completed','deleted')),
 created_at timestamptz default now(), updated_at timestamptz default now()
);
create table if not exists public.alerts (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 goal_id uuid references public.payment_goals(id) on delete cascade, alert_type text not null, threshold numeric(18,8),
 notification_channel text default 'in_app', is_active boolean default true, last_triggered_at timestamptz,
 created_at timestamptz default now()
);
create table if not exists public.alert_history (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 alert_id uuid references public.alerts(id) on delete cascade, goal_id uuid references public.payment_goals(id) on delete cascade,
 message text not null, triggered_at timestamptz default now(), read_at timestamptz
);
create table if not exists public.market_rates (
 id bigserial primary key, currency_pair text not null, rate numeric(18,8) not null,
 observation_timestamp timestamptz not null, fetched_at timestamptz not null, data_source text not null,
 unique(currency_pair, observation_timestamp)
);
create table if not exists public.forecast_results (
 id uuid primary key default gen_random_uuid(), currency_pair text not null, model_name text not null,
 forecast_horizon integer not null check(forecast_horizon>0), forecast_data jsonb not null, generated_at timestamptz default now()
);
create index on public.payment_goals(user_id); create index on public.alerts(user_id); create index on public.market_rates(currency_pair, observation_timestamp desc);
alter table public.profiles enable row level security; alter table public.payment_goals enable row level security;
alter table public.alerts enable row level security; alter table public.alert_history enable row level security;
create policy profiles_self on public.profiles for all using (auth.uid()=id) with check(auth.uid()=id);
create policy goals_self on public.payment_goals for all using (auth.uid()=user_id) with check(auth.uid()=user_id);
create policy alerts_self on public.alerts for all using (auth.uid()=user_id) with check(auth.uid()=user_id);
create policy alert_history_self on public.alert_history for all using (auth.uid()=user_id) with check(auth.uid()=user_id);
