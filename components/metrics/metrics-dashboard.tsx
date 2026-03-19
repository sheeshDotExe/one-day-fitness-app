'use client';

import { type ReactNode, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, Brain, Flame, Footprints, MoonStar, TrendingUp } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { formatShortDate } from '@/lib/date';
import type { ChartPoint, StatCard } from '@/lib/types';

const rangeOptions = [
  { label: '30D', value: 30 },
  { label: '90D', value: 90 },
  { label: '180D', value: 180 },
];

const STEP_FACTOR = 0.045;
const TREND_ALPHA = 0.2;
const BODYWEIGHT_KCAL_PER_KG = 7700;
const FUTURE_DAYS = 28;

type ProfileRow = {
  height_cm: number | null;
  age: number | null;
};

type WeightRow = {
  recorded_at: string;
  weight_kg: number | string;
};

type StepRow = {
  log_date: string;
  steps: number | string;
};

type SleepRow = {
  sleep_start: string;
  sleep_end: string;
  duration_minutes: number | string | null;
};

type NutritionRow = {
  log_date: string;
  calories: number | string;
  protein_g: number | string;
  carbs_g: number | string;
  fat_g: number | string;
};

type WorkoutSessionRow = {
  id: string;
  started_at: string;
};

type WorkoutExerciseRow = {
  id: string;
  session_id: string;
  exercise_name: string;
  primary_muscles: string[] | null;
};

type WorkoutSetRow = {
  workout_exercise_id: string;
  reps: number | null;
  weight_kg: number | null;
  is_completed: boolean;
};

type StrengthSnapshot = {
  date: string;
  strengthScore: number | null;
};

type AnalysisSummary = {
  maintenanceToday: number | null;
  maintenanceDynamic: number | null;
  maintenanceTraditional: number | null;
  weeklyDelta: number | null;
  projected28d: number | null;
  currentDeficit: number | null;
  bodyFatPct: number | null;
  ffmi: number | null;
  stepBaseline: number | null;
  caloriesRecent: number | null;
  currentWeight: number | null;
  maintainAtCurrentWeight: number | null;
  maintainAtTargetWeight: number | null;
  targetWeight: number | null;
  strengthScore: number | null;
};

export function MetricsDashboard() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<ChartPoint[]>([]);
  const [summary, setSummary] = useState<AnalysisSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadMetrics(days);
  }, [days]);

  async function loadMetrics(selectedDays: number) {
    setLoading(true);
    setError(null);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;
      if (!user) throw new Error('You need to be signed in before metrics can load.');

      const startDate = new Date();
      startDate.setDate(startDate.getDate() - selectedDays + 1);
      startDate.setHours(0, 0, 0, 0);
      const startDateString = startDate.toISOString().slice(0, 10);
      const startIso = startDate.toISOString();

      const analysisStartDate = new Date();
      analysisStartDate.setDate(analysisStartDate.getDate() - 180);
      analysisStartDate.setHours(0, 0, 0, 0);
      const analysisStartDateString = analysisStartDate.toISOString().slice(0, 10);

      const workoutStartDate = new Date();
      workoutStartDate.setDate(workoutStartDate.getDate() - 180);
      workoutStartDate.setHours(0, 0, 0, 0);
      const workoutStartIso = workoutStartDate.toISOString();

      const [profileRes, weights, steps, sleeps, nutrition, workoutSessionsRes, workoutExercisesRes, workoutSetsRes] = await Promise.all([
        supabase.from('profiles').select('height_cm, age').eq('id', user.id).maybeSingle(),
        supabase
          .from('weight_logs')
          .select('weight_kg, recorded_at')
          .eq('user_id', user.id)
          .gte('recorded_at', analysisStartDate.toISOString())
          .order('recorded_at', { ascending: true }),
        supabase
          .from('step_logs')
          .select('log_date, steps')
          .eq('user_id', user.id)
          .gte('log_date', analysisStartDateString)
          .order('log_date', { ascending: true }),
        supabase
          .from('sleep_logs')
          .select('sleep_start, sleep_end, duration_minutes')
          .eq('user_id', user.id)
          .gte('sleep_start', analysisStartDate.toISOString())
          .order('sleep_start', { ascending: true }),
        supabase
          .from('nutrition_logs')
          .select('log_date, calories, protein_g, carbs_g, fat_g')
          .eq('user_id', user.id)
          .gte('log_date', analysisStartDateString)
          .order('log_date', { ascending: true }),
        supabase
          .from('workout_sessions')
          .select('id, started_at')
          .eq('user_id', user.id)
          .gte('started_at', workoutStartIso)
          .order('started_at', { ascending: true }),
        supabase
          .from('workout_exercises')
          .select('id, session_id, exercise_name, primary_muscles')
          .eq('user_id', user.id)
          .order('created_at', { ascending: true }),
        supabase
          .from('workout_sets')
          .select('workout_exercise_id, reps, weight_kg, is_completed')
          .eq('user_id', user.id)
          .eq('is_completed', true)
          .order('created_at', { ascending: true }),
      ]);

      if (profileRes.error) throw profileRes.error;
      if (weights.error) throw weights.error;
      if (steps.error) throw steps.error;
      if (sleeps.error) throw sleeps.error;
      if (nutrition.error) throw nutrition.error;
      if (workoutSessionsRes.error) throw workoutSessionsRes.error;
      if (workoutExercisesRes.error) throw workoutExercisesRes.error;
      if (workoutSetsRes.error) throw workoutSetsRes.error;

      const map = new Map<string, ChartPoint>();
      for (let i = selectedDays - 1; i >= 0; i -= 1) {
        const date = new Date();
        date.setHours(0, 0, 0, 0);
        date.setDate(date.getDate() - i);
        const key = date.toISOString().slice(0, 10);
        map.set(key, {
          date: key,
          weight: null,
          steps: null,
          sleepHours: null,
          calories: null,
          protein: null,
          carbs: null,
          fat: null,
          weightMa3: null,
          weightMa7: null,
          trendWeight: null,
          maintenance: null,
          maintenanceTraditional: null,
          maintenanceDynamic: null,
          maintenanceBase: null,
          stepBurn: null,
          energyDelta: null,
          predictedWeight: null,
          strengthScore: null,
          bodyFatPct: null,
          ffmi: null,
        });
      }

      for (const row of (weights.data ?? []) as WeightRow[]) {
        const key = row.recorded_at.slice(0, 10);
        const entry = map.get(key);
        if (entry) entry.weight = Number(row.weight_kg);
      }

      for (const row of (steps.data ?? []) as StepRow[]) {
        const entry = map.get(row.log_date);
        if (entry) entry.steps = Number(row.steps);
      }

      for (const row of (nutrition.data ?? []) as NutritionRow[]) {
        const entry = map.get(row.log_date);
        if (entry) {
          entry.calories = Number(row.calories);
          entry.protein = Number(row.protein_g);
          entry.carbs = Number(row.carbs_g);
          entry.fat = Number(row.fat_g);
        }
      }

      for (const row of (sleeps.data ?? []) as SleepRow[]) {
        const key = row.sleep_end.slice(0, 10);
        const entry = map.get(key);
        if (entry) {
          const minutes = Number(row.duration_minutes ?? 0);
          entry.sleepHours = Math.round((minutes / 60) * 10) / 10;
        }
      }

      const strengthSnapshots = buildStrengthSnapshots(
        (workoutSessionsRes.data ?? []) as WorkoutSessionRow[],
        (workoutExercisesRes.data ?? []) as WorkoutExerciseRow[],
        (workoutSetsRes.data ?? []) as WorkoutSetRow[],
      );

      for (const snapshot of strengthSnapshots) {
        const entry = map.get(snapshot.date);
        if (entry) entry.strengthScore = snapshot.strengthScore;
      }

      const interpolated = interpolateChartData(Array.from(map.values()));
      addMovingAverages(interpolated, 'weight', 'weightMa3', 3);
      addMovingAverages(interpolated, 'weight', 'weightMa7', 7);
      addTrendWeight(interpolated);
      const computedSummary = addEnergyModel(interpolated, profileRes.data as ProfileRow | null);

      const recentWindow = interpolated.filter((point) => point.date >= startDateString);
      const extendedData = appendForecast(recentWindow, computedSummary);
      await persistAnalysis(user.id, interpolated, computedSummary);
      setSummary(computedSummary);
      setData(extendedData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load metrics.');
    } finally {
      setLoading(false);
    }
  }

  const cards = useMemo<StatCard[]>(() => {
    const actualData = data.filter((item) => !item.date.includes('forecast'));
    const latest = actualData.at(-1) ?? null;
    const avgSteps = average(actualData.map((item) => item.steps));
    const avgSleep = average(actualData.map((item) => item.sleepHours));

    return [
      {
        label: 'Weight 3D / 7D',
        value:
          latest?.weightMa3 !== null && latest?.weightMa3 !== undefined && latest?.weightMa7 !== null && latest?.weightMa7 !== undefined
            ? `${latest.weightMa3.toFixed(1)} / ${latest.weightMa7.toFixed(1)} kg`
            : '--',
        helper: 'Fast vs stable trend',
      },
      {
        label: 'Maintenance',
        value: summary?.maintenanceToday !== null && summary?.maintenanceToday !== undefined ? `${Math.round(summary.maintenanceToday)} kcal` : '--',
        helper: summary?.maintenanceTraditional !== null && summary?.maintenanceTraditional !== undefined ? `Blend: ${Math.round(summary.maintenanceTraditional)} traditional / ${Math.round(summary.maintenanceDynamic ?? summary.maintenanceTraditional)} trend` : 'Recency-weighted blend',
      },
      {
        label: 'Current deficit',
        value:
          summary?.currentDeficit !== null && summary?.currentDeficit !== undefined
            ? `${summary.currentDeficit > 0 ? '+' : ''}${Math.round(summary.currentDeficit)} kcal`
            : '--',
        helper: 'Recent intake vs maintenance',
      },
      {
        label: 'Projected 28D',
        value: summary?.projected28d !== null && summary?.projected28d !== undefined ? `${summary.projected28d.toFixed(1)} kg` : '--',
        helper: 'Trend-weight projection',
      },
      {
        label: 'Avg steps',
        value: avgSteps !== null ? `${Math.round(avgSteps).toLocaleString()}` : '--',
        helper: 'Movement baseline',
      },
      {
        label: 'Avg sleep',
        value: avgSleep !== null ? `${avgSleep.toFixed(1)} h` : '--',
        helper: 'Recovery context',
      },
      {
        label: 'Body fat est.',
        value: summary?.bodyFatPct !== null && summary?.bodyFatPct !== undefined ? `${summary.bodyFatPct.toFixed(1)} %` : '--',
        helper: 'Strength + activity adjusted',
      },
      {
        label: 'FFMI',
        value: summary?.ffmi !== null && summary?.ffmi !== undefined ? `${summary.ffmi.toFixed(1)}` : '--',
        helper: 'Lean-mass estimate from weight, height, strength',
      },
    ];
  }, [data, summary]);

  return (
    <section className="grid-shell">
      <div className="panel hero-panel">
        <div className="panel-header spaced">
          <div>
            <p className="eyebrow">Metrics</p>
            <h2>Time-series command center</h2>
            <p className="muted">Trend weight, maintenance, calorie balance, forecasts, and body-comp estimates in one place.</p>
          </div>
          <div className="segmented-control" role="tablist" aria-label="Date range">
            {rangeOptions.map((option) => (
              <button
                key={option.value}
                className={`segment ${days === option.value ? 'segment-active' : ''}`}
                onClick={() => setDays(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        {loading ? <p className="muted">Loading dashboard…</p> : null}
        {error ? <p className="error-text">{error}</p> : null}
      </div>

      <div className="stats-grid">
        {cards.map((card, index) => {
          const icons = [TrendingUp, Flame, Activity, Activity, Footprints, MoonStar, Brain, Activity];
          const Icon = icons[index] ?? Activity;
          return (
            <div className="metric-card" key={card.label}>
              <div className="metric-icon"><Icon size={18} /></div>
              <div>
                <p className="metric-label">{card.label}</p>
                <h3>{card.value}</h3>
                <p className="muted">{card.helper}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="stats-grid stats-grid-3">
        <InsightCard
          title="Maintenance at bodyweight"
          value={summary?.maintainAtCurrentWeight !== null && summary?.maintainAtCurrentWeight !== undefined ? `${Math.round(summary.maintainAtCurrentWeight)} kcal` : '--'}
          helper={
            summary?.targetWeight !== null && summary?.targetWeight !== undefined && summary?.maintainAtTargetWeight !== null && summary?.maintainAtTargetWeight !== undefined
              ? `At ${summary.targetWeight.toFixed(1)} kg, maintenance is estimated around ${Math.round(summary.maintainAtTargetWeight)} kcal. Traditional anchor: ${summary.maintenanceTraditional !== null && summary.maintenanceTraditional !== undefined ? Math.round(summary.maintenanceTraditional) : '--'} kcal.`
              : 'Recency-weighted trend model blended with a traditional body-size estimate.'
          }
        />
        <InsightCard
          title="Weekly trend"
          value={summary?.weeklyDelta !== null && summary?.weeklyDelta !== undefined ? `${summary.weeklyDelta > 0 ? '+' : ''}${summary.weeklyDelta.toFixed(2)} kg / week` : '--'}
          helper="This is trend weight, not noisy day-to-day scale spikes."
        />
        <InsightCard
          title="Strength signal"
          value={summary?.strengthScore !== null && summary?.strengthScore !== undefined ? `${summary.strengthScore.toFixed(2)}x` : '--'}
          helper="Derived from your recent completed working sets and used as a body-comp prior."
        />
      </div>

      <div className="chart-grid metrics-chart-grid">
        <ChartPanel title="Weight trend + forecast" subtitle="Raw scale weight, 3-day, 7-day, trend weight, and projected trend.">
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={data}>
              <CartesianGrid stroke="rgba(145, 160, 185, 0.14)" vertical={false} />
              <XAxis dataKey="date" tickFormatter={formatForecastDate} stroke="#7c8aa5" />
              <YAxis stroke="#7c8aa5" domain={['dataMin - 1', 'dataMax + 1']} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={formatForecastDate} />
              <Legend />
              <Line type="monotone" dataKey="weight" name="Scale" stroke="#7c3aed" strokeWidth={2} dot={false} connectNulls />
              <Line type="monotone" dataKey="weightMa3" name="3D avg" stroke="#22d3ee" strokeWidth={2} dot={false} connectNulls />
              <Line type="monotone" dataKey="weightMa7" name="7D avg" stroke="#60a5fa" strokeWidth={3} dot={false} connectNulls />
              <Line type="monotone" dataKey="trendWeight" name="Trend" stroke="#22c55e" strokeWidth={2.5} dot={false} connectNulls />
              <Line type="monotone" dataKey="predictedWeight" name="Forecast" stroke="#f97316" strokeWidth={3} dot={false} connectNulls strokeDasharray="8 6" />
            </LineChart>
          </ResponsiveContainer>
        </ChartPanel>

        <ChartPanel title="Calories vs maintenance" subtitle="Estimated maintenance resists water-weight noise by using smoothed trend weight.">
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={data.filter((item) => !item.date.includes('forecast'))}>
              <CartesianGrid stroke="rgba(145, 160, 185, 0.14)" vertical={false} />
              <XAxis dataKey="date" tickFormatter={formatShortDate} stroke="#7c8aa5" />
              <YAxis stroke="#7c8aa5" />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={formatShortDate} />
              <Legend />
              <Line type="monotone" dataKey="calories" name="Calories" stroke="#f97316" strokeWidth={3} dot={false} connectNulls />
              <Line type="monotone" dataKey="maintenance" name="Maintenance" stroke="#22c55e" strokeWidth={2.5} dot={false} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        </ChartPanel>

        <ChartPanel title="Surplus / deficit" subtitle="Positive means above maintenance. Negative means below.">
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={data.filter((item) => !item.date.includes('forecast'))}>
              <CartesianGrid stroke="rgba(145, 160, 185, 0.14)" vertical={false} />
              <XAxis dataKey="date" tickFormatter={formatShortDate} stroke="#7c8aa5" />
              <YAxis stroke="#7c8aa5" />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={formatShortDate} />
              <Bar dataKey="energyDelta" name="Energy delta" fill="#8b5cf6" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartPanel>

        <ChartPanel title="Steps + strength signal" subtitle="Movement and training strength are both folded into the analysis model.">
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={data.filter((item) => !item.date.includes('forecast'))}>
              <CartesianGrid stroke="rgba(145, 160, 185, 0.14)" vertical={false} />
              <XAxis dataKey="date" tickFormatter={formatShortDate} stroke="#7c8aa5" />
              <YAxis yAxisId="left" stroke="#7c8aa5" />
              <YAxis yAxisId="right" orientation="right" stroke="#7c8aa5" />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={formatShortDate} />
              <Legend />
              <Area yAxisId="left" type="monotone" dataKey="steps" name="Steps" stroke="#22d3ee" fill="#22d3ee33" strokeWidth={2.5} connectNulls />
              <Line yAxisId="right" type="monotone" dataKey="strengthScore" name="Strength" stroke="#ef4444" strokeWidth={2.5} dot={false} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        </ChartPanel>
      </div>
    </section>
  );
}

function ChartPanel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="panel chart-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Trend</p>
          <h3>{title}</h3>
          <p className="muted">{subtitle}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function InsightCard({ title, value, helper }: { title: string; value: string; helper: string }) {
  return (
    <div className="panel compact-panel">
      <p className="eyebrow">Analysis</p>
      <h3>{title}</h3>
      <div style={{ marginTop: 14, fontSize: '1.9rem', fontWeight: 700 }}>{value}</div>
      <p className="muted">{helper}</p>
    </div>
  );
}

function average(values: Array<number | null | undefined>) {
  const valid = values.filter((value): value is number => value !== null && value !== undefined && Number.isFinite(value));
  if (!valid.length) return null;
  return valid.reduce((sum, value) => sum + value, 0) / valid.length;
}

function weightedAverage(
  entries: Array<{ value: number | null | undefined; ageInDays: number }>,
  halfLifeDays: number,
) {
  let weightedSum = 0;
  let totalWeight = 0;

  for (const entry of entries) {
    if (entry.value === null || entry.value === undefined || !Number.isFinite(entry.value)) continue;
    const weight = Math.pow(0.5, entry.ageInDays / Math.max(1, halfLifeDays));
    weightedSum += entry.value * weight;
    totalWeight += weight;
  }

  if (!totalWeight) return null;
  return weightedSum / totalWeight;
}

function estimateDynamicMaintenanceBase(points: ChartPoint[]) {
  const entries: Array<{ value: number; ageInDays: number }> = [];

  for (let i = 1; i < points.length; i += 1) {
    const point = points[i];
    const previous = points[i - 1];
    if (point.calories === null || point.calories === undefined) continue;
    if (point.trendWeight === null || point.trendWeight === undefined) continue;
    if (previous.trendWeight === null || previous.trendWeight === undefined) continue;

    const tissueEnergy = (point.trendWeight - previous.trendWeight) * BODYWEIGHT_KCAL_PER_KG;
    const stepBurn = (point.steps ?? 0) * STEP_FACTOR;
    const baseEstimate = point.calories - tissueEnergy - stepBurn;
    entries.push({ value: baseEstimate, ageInDays: points.length - i - 1 });
  }

  const weighted = weightedAverage(entries, 4);
  if (weighted === null) return null;
  return Number(weighted.toFixed(0));
}

function blendMaintenanceBase(dynamicBase: number | null, traditionalBase: number | null, points: ChartPoint[]) {
  if (dynamicBase === null && traditionalBase === null) return null;
  if (dynamicBase === null) return traditionalBase;
  if (traditionalBase === null) return dynamicBase;

  const recentPoints = points.slice(-21);
  const validTrendPoints = recentPoints.filter(
    (point) => point.calories !== null && point.calories !== undefined && point.trendWeight !== null && point.trendWeight !== undefined,
  ).length;
  const disagreement = Math.abs(dynamicBase - traditionalBase);
  const trendEvidence = clamp(validTrendPoints / 16, 0, 1);
  const disproofStrength = clamp((disagreement - 120) / 420, 0, 1);
  const dynamicWeight = clamp(0.1 + trendEvidence * disproofStrength * 0.7, 0.1, 0.8);
  const blended = traditionalBase + (dynamicBase - traditionalBase) * dynamicWeight;
  return Number(blended.toFixed(0));
}

function estimateTraditionalMaintenanceBase(
  weightKg: number | null,
  heightCm: number | null,
  age: number,
  bodyFatPct: number | null,
  strengthScore: number | null,
) {
  if (!weightKg || !heightCm) return null;

  const leanMassKg = bodyFatPct !== null ? weightKg * (1 - bodyFatPct / 100) : weightKg * 0.84;
  const cunninghamBmr = 500 + 22 * leanMassKg;
  const mifflinMale = 10 * weightKg + 6.25 * heightCm - 5 * age + 5;
  const mifflinFemale = 10 * weightKg + 6.25 * heightCm - 5 * age - 161;
  const mifflinNeutral = (mifflinMale + mifflinFemale) / 2;
  const baseBmr = cunninghamBmr * 0.65 + mifflinNeutral * 0.35;
  const nonExerciseActivity = baseBmr * 0.28;
  const strengthFactor = strengthScore !== null ? clamp((strengthScore / Math.max(weightKg, 1) - 1.05) * 110, -20, 110) : 0;
  return Number((baseBmr + nonExerciseActivity + strengthFactor).toFixed(0));
}

function rollingAverage(values: Array<number | null>, endIndex: number, window: number) {
  const slice = values.slice(Math.max(0, endIndex - window + 1), endIndex + 1);
  return average(slice);
}

function interpolateChartData(points: ChartPoint[]): ChartPoint[] {
  const keys: Array<keyof Omit<ChartPoint, 'date'>> = ['weight', 'steps', 'sleepHours', 'calories', 'protein', 'carbs', 'fat', 'strengthScore'];
  const cloned = points.map((point) => ({ ...point }));

  for (const key of keys) {
    interpolateSeries(cloned, key);
  }

  return cloned;
}

function interpolateSeries(points: ChartPoint[], key: keyof Omit<ChartPoint, 'date'>) {
  let previousIndex: number | null = null;

  for (let i = 0; i < points.length; i += 1) {
    const currentValue = points[i][key];
    const numericValue = typeof currentValue === 'number' ? currentValue : currentValue !== null && currentValue !== undefined ? Number(currentValue) : null;
    const isMissing = numericValue === null || Number.isNaN(numericValue) || (key === 'calories' && numericValue <= 0);
    if (isMissing) continue;

    if (previousIndex !== null && i - previousIndex > 1) {
      const start = Number(points[previousIndex][key]);
      const end = Number(numericValue);
      const gap = i - previousIndex;

      for (let j = 1; j < gap; j += 1) {
        const ratio = j / gap;
        points[previousIndex + j][key] = Number((start + (end - start) * ratio).toFixed(2));
      }
    }

    previousIndex = i;
  }
}

function addMovingAverages(
  points: ChartPoint[],
  sourceKey: 'weight',
  targetKey: 'weightMa3' | 'weightMa7',
  window: number,
) {
  const values = points.map((point) => point[sourceKey]);
  for (let i = 0; i < points.length; i += 1) {
    const avgValue = rollingAverage(values, i, window);
    points[i][targetKey] = avgValue !== null ? Number(avgValue.toFixed(2)) : null;
  }
}

function addTrendWeight(points: ChartPoint[]) {
  let previousTrend: number | null = null;

  for (const point of points) {
    if (point.weight === null) {
      point.trendWeight = previousTrend;
      continue;
    }

    if (previousTrend === null) {
      previousTrend = point.weight;
      point.trendWeight = point.weight;
      continue;
    }

    previousTrend = Number((TREND_ALPHA * point.weight + (1 - TREND_ALPHA) * previousTrend).toFixed(3));
    point.trendWeight = previousTrend;
  }
}

function addEnergyModel(points: ChartPoint[], profile: ProfileRow | null): AnalysisSummary {
  const modelWindow = points.slice(-Math.min(points.length, 42));
  const currentWeight =
    lastDefined(modelWindow.slice(-7).map((point) => point.trendWeight)) ??
    lastDefined(points.map((point) => point.trendWeight));
  const strengthScore = weightedAverage(
    modelWindow.map((point, index) => ({ value: point.strengthScore, ageInDays: modelWindow.length - index - 1 })),
    10,
  );
  const recentStepAverage = weightedAverage(
    modelWindow.map((point, index) => ({ value: point.steps, ageInDays: modelWindow.length - index - 1 })),
    5,
  );
  const age = profile?.age ?? 30;
  const heightCm = profile?.height_cm ?? null;
  const bodyFatPct = estimateBodyFat(currentWeight, heightCm, age, strengthScore);
  const ffmi = estimateFfmi(currentWeight, heightCm, bodyFatPct);

  const dynamicBase = estimateDynamicMaintenanceBase(modelWindow);
  const traditionalBase = estimateTraditionalMaintenanceBase(currentWeight, heightCm, age, bodyFatPct, strengthScore);
  const maintenanceBase = blendMaintenanceBase(dynamicBase, traditionalBase, modelWindow);

  for (const point of points) {
    const stepBurn = point.steps !== null && point.steps !== undefined ? point.steps * STEP_FACTOR : 0;
    point.stepBurn = Number(stepBurn.toFixed(0));
    point.maintenanceBase = maintenanceBase;
    point.maintenanceTraditional = traditionalBase !== null ? Number((traditionalBase + stepBurn).toFixed(0)) : null;
    point.maintenanceDynamic = dynamicBase !== null ? Number((dynamicBase + stepBurn).toFixed(0)) : null;
    point.maintenance = maintenanceBase !== null ? Number((maintenanceBase + stepBurn).toFixed(0)) : null;
    point.bodyFatPct = bodyFatPct;
    point.ffmi = ffmi;

    if (point.calories !== null && point.maintenance !== null) {
      point.energyDelta = Number((point.calories - point.maintenance).toFixed(0));
    } else {
      point.energyDelta = null;
    }
  }

  const recent = points.slice(-10);
  const currentMaintenance = weightedAverage(
    recent.map((point, index) => ({ value: point.maintenance, ageInDays: recent.length - index - 1 })),
    3,
  ) ?? (maintenanceBase !== null && recentStepAverage !== null ? maintenanceBase + recentStepAverage * STEP_FACTOR : maintenanceBase);
  const recentCalories = weightedAverage(
    recent.map((point, index) => ({ value: point.calories, ageInDays: recent.length - index - 1 })),
    3,
  );
  const currentDeficit = recentCalories !== null && currentMaintenance !== null ? Number((recentCalories - currentMaintenance).toFixed(0)) : null;
  const weeklyDelta = currentDeficit !== null ? Number((((currentDeficit * 7) / BODYWEIGHT_KCAL_PER_KG)).toFixed(2)) : null;
  const projected28d = currentWeight !== null && currentDeficit !== null ? Number((currentWeight + (currentDeficit * FUTURE_DAYS) / BODYWEIGHT_KCAL_PER_KG).toFixed(1)) : null;

  const targetWeight = currentWeight !== null ? Number((currentWeight - 2).toFixed(1)) : null;
  const maintainAtTargetWeight =
    maintenanceBase !== null && targetWeight !== null && recentStepAverage !== null && currentWeight !== null
      ? Number((maintenanceBase + recentStepAverage * STEP_FACTOR + (targetWeight - currentWeight) * 24).toFixed(0))
      : null;

  return {
    maintenanceToday: currentMaintenance !== null ? Number(currentMaintenance.toFixed(0)) : null,
    maintenanceDynamic: dynamicBase !== null && recentStepAverage !== null ? Number((dynamicBase + recentStepAverage * STEP_FACTOR).toFixed(0)) : dynamicBase,
    maintenanceTraditional: traditionalBase !== null && recentStepAverage !== null ? Number((traditionalBase + recentStepAverage * STEP_FACTOR).toFixed(0)) : traditionalBase,
    weeklyDelta,
    projected28d,
    currentDeficit,
    bodyFatPct,
    ffmi,
    stepBaseline: recentStepAverage,
    caloriesRecent: recentCalories,
    currentWeight,
    maintainAtCurrentWeight: currentMaintenance !== null ? Number(currentMaintenance.toFixed(0)) : null,
    maintainAtTargetWeight,
    targetWeight,
    strengthScore,
  };
}

function appendForecast(points: ChartPoint[], summary: AnalysisSummary): ChartPoint[] {
  const cloned = points.map((point) => ({ ...point }));
  const last = cloned.at(-1);
  if (!last || summary.currentWeight === null || summary.currentWeight === undefined) return cloned;

  const dailyDelta = summary.currentDeficit !== null && summary.currentDeficit !== undefined ? summary.currentDeficit / BODYWEIGHT_KCAL_PER_KG : 0;
  let current = summary.currentWeight;

  for (let i = 1; i <= FUTURE_DAYS; i += 1) {
    const date = new Date(`${last.date}T00:00:00`);
    date.setDate(date.getDate() + i);
    current = Number((current + dailyDelta).toFixed(3));

    cloned.push({
      date: `${date.toISOString().slice(0, 10)}-forecast`,
      weight: null,
      steps: null,
      sleepHours: null,
      calories: null,
      protein: null,
      carbs: null,
      fat: null,
      weightMa3: null,
      weightMa7: null,
      trendWeight: null,
      maintenance: summary.maintenanceToday ?? null,
      energyDelta: summary.currentDeficit ?? null,
      predictedWeight: Number(current.toFixed(2)),
      strengthScore: null,
    });
  }

  return cloned;
}

function buildStrengthSnapshots(
  sessions: WorkoutSessionRow[],
  exercises: WorkoutExerciseRow[],
  sets: WorkoutSetRow[],
): StrengthSnapshot[] {
  const sessionDateById = new Map<string, string>();
  for (const session of sessions) {
    sessionDateById.set(session.id, session.started_at.slice(0, 10));
  }

  const exerciseById = new Map<string, WorkoutExerciseRow>();
  for (const exercise of exercises) {
    if (sessionDateById.has(exercise.session_id)) exerciseById.set(exercise.id, exercise);
  }

  const liftBuckets = new Map<string, number[]>();

  for (const set of sets) {
    if (!set.is_completed) continue;
    const exercise = exerciseById.get(set.workout_exercise_id);
    if (!exercise) continue;
    const date = sessionDateById.get(exercise.session_id);
    if (!date) continue;
    const reps = set.reps ?? 0;
    const weight = set.weight_kg ?? 0;
    if (reps <= 0 || weight <= 0) continue;

    const exerciseName = exercise.exercise_name.toLowerCase();
    if (!isMainStrengthLift(exerciseName)) continue;

    const est1rm = weight * (1 + reps / 30);
    if (!liftBuckets.has(date)) liftBuckets.set(date, []);
    liftBuckets.get(date)?.push(est1rm);
  }

  return Array.from(liftBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, values]) => ({
      date,
      strengthScore: values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1)) : null,
    }));
}

function isMainStrengthLift(name: string) {
  return ['bench', 'squat', 'deadlift', 'overhead press', 'row', 'pull up', 'pull-up', 'lat pulldown'].some((term) => name.includes(term));
}

function lastDefined(values: Array<number | null | undefined>) {
  for (let i = values.length - 1; i >= 0; i -= 1) {
    const value = values[i];
    if (value !== null && value !== undefined && Number.isFinite(value)) return value;
  }
  return null;
}

function estimateBodyFat(
  weightKg: number | null,
  heightCm: number | null,
  age: number,
  strengthScore: number | null,
) {
  if (!weightKg || !heightCm) return null;
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  const relativeStrength = strengthScore !== null ? strengthScore / Math.max(weightKg, 1) : null;

  // Traditional BMI/age-style anchor, then only lightly adjust with strength.
  // Steps are intentionally excluded from body-fat and FFMI estimation.
  const base = 1.08 * bmi + 0.09 * age - 11.5;
  const strengthAdjustment = relativeStrength !== null ? clamp((relativeStrength - 1.0) * 6.0, -1.0, 4.0) : 0;

  return Number(clamp(base - strengthAdjustment, 6, 28).toFixed(1));
}

function estimateFfmi(weightKg: number | null, heightCm: number | null, bodyFatPct: number | null) {
  if (!weightKg || !heightCm || bodyFatPct === null) return null;
  const heightM = heightCm / 100;
  const ffm = weightKg * (1 - bodyFatPct / 100);
  return Number((ffm / (heightM * heightM)).toFixed(1));
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}


async function persistAnalysis(userId: string, points: ChartPoint[], summary: AnalysisSummary) {
  const rows = points.map((point) => ({
    user_id: userId,
    log_date: point.date,
    weight_observed: point.weight,
    weight_ma3: point.weightMa3 ?? null,
    weight_ma7: point.weightMa7 ?? null,
    trend_weight: point.trendWeight ?? null,
    calories: point.calories ?? null,
    steps: point.steps ?? null,
    maintenance: point.maintenance ?? null,
    maintenance_traditional: point.maintenanceTraditional ?? null,
    maintenance_dynamic: point.maintenanceDynamic ?? null,
    step_burn: point.stepBurn ?? null,
    energy_delta: point.energyDelta ?? null,
    strength_score: point.strengthScore ?? null,
    body_fat_pct: point.bodyFatPct ?? summary.bodyFatPct ?? null,
    ffmi: point.ffmi ?? summary.ffmi ?? null,
    projected_weight_28d: summary.projected28d,
  }));

  const { error } = await supabase
    .from('analysis_daily')
    .upsert(rows, { onConflict: 'user_id,log_date' });

  if (error) {
    console.warn('Could not persist analysis rows', error.message);
  }
}

function formatForecastDate(value: string) {
  return formatShortDate(value.replace('-forecast', ''));
}

const tooltipStyle = {
  background: 'rgba(6, 11, 24, 0.96)',
  border: '1px solid rgba(145, 160, 185, 0.18)',
  borderRadius: 16,
  color: '#edf2ff',
};
