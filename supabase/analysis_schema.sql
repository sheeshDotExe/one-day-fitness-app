-- Run this in the Supabase SQL editor before using persisted analysis in Metrics.

create extension if not exists pgcrypto;

create table if not exists public.analysis_daily (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  log_date date not null,
  weight_observed numeric(10,3),
  weight_ma3 numeric(10,3),
  weight_ma7 numeric(10,3),
  trend_weight numeric(10,3),
  calories integer,
  steps integer,
  maintenance integer,
  maintenance_traditional integer,
  maintenance_dynamic integer,
  step_burn integer,
  energy_delta integer,
  strength_score numeric(10,3),
  body_fat_pct numeric(10,3),
  ffmi numeric(10,3),
  projected_weight_28d numeric(10,3),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, log_date)
);

create index if not exists idx_analysis_daily_user_date on public.analysis_daily(user_id, log_date desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_analysis_daily_updated_at on public.analysis_daily;
create trigger trg_analysis_daily_updated_at
before update on public.analysis_daily
for each row
execute function public.set_updated_at();

alter table public.analysis_daily enable row level security;

drop policy if exists "Users can view own analysis rows" on public.analysis_daily;
create policy "Users can view own analysis rows"
on public.analysis_daily
for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert own analysis rows" on public.analysis_daily;
create policy "Users can insert own analysis rows"
on public.analysis_daily
for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can update own analysis rows" on public.analysis_daily;
create policy "Users can update own analysis rows"
on public.analysis_daily
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete own analysis rows" on public.analysis_daily;
create policy "Users can delete own analysis rows"
on public.analysis_daily
for delete
using (auth.uid() = user_id);
