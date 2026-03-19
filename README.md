# Pulse Metrics (Next.js + Supabase)

A sci-fi styled metrics section built for a larger website.

## What is included

- **Auth gate** shown before the dashboard
- **Home** tab for entering or editing daily metrics
- **Metrics** tab for time-series dashboards
- Supabase client wiring for the tables you already created:
  - `profiles`
  - `weight_logs`
  - `step_logs`
  - `sleep_logs`
  - `nutrition_logs`

## Setup

1. Copy `.env.example` to `.env.local`
2. Fill in your Supabase project URL and anon key
3. Install dependencies
4. Run the dev server

```bash
npm install
npm run dev
```

## Assumptions

- Supabase Auth is used directly in this project for email/password login and signup.
- RLS policies are enabled, so each user only sees their own data.
- This project is meant to plug into a larger app later, so the nav is intentionally simple.

## Important note about data behavior

For MVP speed, the **Home** page does this:

- **weight**: replaces the selected day's entry with one row at 08:00 local time
- **steps**: upserts one row per day
- **nutrition**: upserts one row per day
- **sleep**: replaces the selected day's stored sleep entry

That is fine for MVP, but later you may want:

- multiple weigh-ins per day
- multiple sleep segments
- proper timezone-aware reporting views
- a server-side API layer instead of direct client queries

## Good next upgrades

- Add server components + Supabase SSR auth
- Add a `daily_summary` SQL view for easier fetching
- Add profile editing
- Add workouts and goals
- Add optimistic UI + toast notifications


## Nutrition tracker upgrade

Before using the new meal-based nutrition page:

1. Run `supabase/nutrition_meals_schema.sql` in the Supabase SQL editor.
2. Add `KASSALAPP_API_TOKEN` to `.env.local`.
3. Restart Next.js.

The nutrition page now stores meals and meal items, then syncs summed calories/macros/price into `nutrition_logs`.


## Workout setup

Run `supabase/workout_schema.sql` in the Supabase SQL editor, then add `MUSCLEWIKI_API_KEY` to `.env.local`.
