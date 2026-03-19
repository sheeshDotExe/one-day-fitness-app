-- Run this in the Supabase SQL editor before using the new nutrition tracker.

create extension if not exists pgcrypto;

alter table public.nutrition_logs
add column if not exists total_price numeric(10,2) not null default 0;

create table if not exists public.nutrition_meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  meal_key text,
  meal_name text not null,
  meal_order integer not null default 1,
  meal_time time,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_nutrition_meals_user_date on public.nutrition_meals(user_id, log_date, meal_order);

create table if not exists public.nutrition_meal_items (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null references public.nutrition_meals(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id integer,
  product_name text not null,
  product_brand text,
  ean text,
  grams numeric(10,2) not null check (grams > 0),
  calories numeric(10,2) not null default 0,
  protein_g numeric(10,2) not null default 0,
  carbs_g numeric(10,2) not null default 0,
  fat_g numeric(10,2) not null default 0,
  line_price numeric(10,2) not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_nutrition_meal_items_meal on public.nutrition_meal_items(meal_id, created_at);
create index if not exists idx_nutrition_meal_items_user on public.nutrition_meal_items(user_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_nutrition_meals_updated_at on public.nutrition_meals;
create trigger trg_nutrition_meals_updated_at
before update on public.nutrition_meals
for each row
execute function public.set_updated_at();

alter table public.nutrition_meals enable row level security;
alter table public.nutrition_meal_items enable row level security;

create policy if not exists "Users can view own nutrition meals"
on public.nutrition_meals
for select
using (auth.uid() = user_id);

create policy if not exists "Users can insert own nutrition meals"
on public.nutrition_meals
for insert
with check (auth.uid() = user_id);

create policy if not exists "Users can update own nutrition meals"
on public.nutrition_meals
for update
using (auth.uid() = user_id);

create policy if not exists "Users can delete own nutrition meals"
on public.nutrition_meals
for delete
using (auth.uid() = user_id);

create policy if not exists "Users can view own nutrition meal items"
on public.nutrition_meal_items
for select
using (auth.uid() = user_id);

create policy if not exists "Users can insert own nutrition meal items"
on public.nutrition_meal_items
for insert
with check (auth.uid() = user_id);

create policy if not exists "Users can update own nutrition meal items"
on public.nutrition_meal_items
for update
using (auth.uid() = user_id);

create policy if not exists "Users can delete own nutrition meal items"
on public.nutrition_meal_items
for delete
using (auth.uid() = user_id);
