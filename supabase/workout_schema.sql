-- Run this in the Supabase SQL editor before using the workout tracker.

create extension if not exists pgcrypto;

create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  duration_seconds integer not null default 0,
  source text not null default 'empty',
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (duration_seconds >= 0)
);

create table if not exists public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise_id integer,
  exercise_name text not null,
  primary_muscles text[] not null default '{}',
  category text,
  difficulty text,
  force text,
  exercise_order integer not null default 1,
  rest_seconds integer not null default 180,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (rest_seconds >= 0)
);

create table if not exists public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  workout_exercise_id uuid not null references public.workout_exercises(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  set_number integer not null,
  reps integer,
  weight_kg numeric(10,2),
  notes text,
  is_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (set_number > 0),
  check (reps is null or reps >= 0),
  check (weight_kg is null or weight_kg >= 0)
);

create index if not exists idx_workout_sessions_user_started on public.workout_sessions(user_id, started_at desc);
create index if not exists idx_workout_exercises_user_created on public.workout_exercises(user_id, created_at desc);
create index if not exists idx_workout_exercises_session_order on public.workout_exercises(session_id, exercise_order asc);
create index if not exists idx_workout_sets_exercise_set_number on public.workout_sets(workout_exercise_id, set_number asc);
create index if not exists idx_workout_sets_user_created on public.workout_sets(user_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_workout_sessions_updated_at on public.workout_sessions;
create trigger trg_workout_sessions_updated_at
before update on public.workout_sessions
for each row
execute function public.set_updated_at();

drop trigger if exists trg_workout_exercises_updated_at on public.workout_exercises;
create trigger trg_workout_exercises_updated_at
before update on public.workout_exercises
for each row
execute function public.set_updated_at();

drop trigger if exists trg_workout_sets_updated_at on public.workout_sets;
create trigger trg_workout_sets_updated_at
before update on public.workout_sets
for each row
execute function public.set_updated_at();

alter table public.workout_sessions enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sets enable row level security;

drop policy if exists "Users can view own workout sessions" on public.workout_sessions;
create policy "Users can view own workout sessions"
on public.workout_sessions
for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert own workout sessions" on public.workout_sessions;
create policy "Users can insert own workout sessions"
on public.workout_sessions
for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can update own workout sessions" on public.workout_sessions;
create policy "Users can update own workout sessions"
on public.workout_sessions
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete own workout sessions" on public.workout_sessions;
create policy "Users can delete own workout sessions"
on public.workout_sessions
for delete
using (auth.uid() = user_id);

drop policy if exists "Users can view own workout exercises" on public.workout_exercises;
create policy "Users can view own workout exercises"
on public.workout_exercises
for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert own workout exercises" on public.workout_exercises;
create policy "Users can insert own workout exercises"
on public.workout_exercises
for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can update own workout exercises" on public.workout_exercises;
create policy "Users can update own workout exercises"
on public.workout_exercises
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete own workout exercises" on public.workout_exercises;
create policy "Users can delete own workout exercises"
on public.workout_exercises
for delete
using (auth.uid() = user_id);

drop policy if exists "Users can view own workout sets" on public.workout_sets;
create policy "Users can view own workout sets"
on public.workout_sets
for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert own workout sets" on public.workout_sets;
create policy "Users can insert own workout sets"
on public.workout_sets
for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can update own workout sets" on public.workout_sets;
create policy "Users can update own workout sets"
on public.workout_sets
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete own workout sets" on public.workout_sets;
create policy "Users can delete own workout sets"
on public.workout_sets
for delete
using (auth.uid() = user_id);
