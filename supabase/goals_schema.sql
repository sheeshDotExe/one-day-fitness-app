-- Run this in the Supabase SQL editor before using the Goals page.

create extension if not exists pgcrypto;

create table if not exists public.user_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_type text not null check (goal_type in ('gain_muscle', 'gain_weight', 'lose_fat')),
  target_weight_kg numeric(10,2),
  target_bodyfat_pct numeric(10,2),
  calorie_mode text not null default 'adaptive' check (calorie_mode in ('adaptive', 'standard', 'custom')),
  custom_target_calories integer,
  target_steps integer,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_goals add column if not exists target_bodyfat_pct numeric(10,2);
alter table public.user_goals add column if not exists calorie_mode text not null default 'adaptive';
alter table public.user_goals add column if not exists custom_target_calories integer;
alter table public.user_goals add column if not exists target_steps integer;

create index if not exists idx_user_goals_user_active on public.user_goals(user_id, active, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_user_goals_updated_at on public.user_goals;
create trigger trg_user_goals_updated_at
before update on public.user_goals
for each row
execute function public.set_updated_at();

alter table public.user_goals enable row level security;

drop policy if exists "Users can view own goals" on public.user_goals;
create policy "Users can view own goals"
on public.user_goals
for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert own goals" on public.user_goals;
create policy "Users can insert own goals"
on public.user_goals
for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can update own goals" on public.user_goals;
create policy "Users can update own goals"
on public.user_goals
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete own goals" on public.user_goals;
create policy "Users can delete own goals"
on public.user_goals
for delete
using (auth.uid() = user_id);
