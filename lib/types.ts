export type DailyFormState = {
  date: string;
  weightKg: string;
  steps: string;
  sleepStart: string;
  sleepEnd: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
};

export type ChartPoint = {
  date: string;
  weight: number | null;
  steps: number | null;
  sleepHours: number | null;
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  weightMa3?: number | null;
  weightMa7?: number | null;
  trendWeight?: number | null;
  maintenance?: number | null;
  maintenanceTraditional?: number | null;
  maintenanceDynamic?: number | null;
  maintenanceBase?: number | null;
  stepBurn?: number | null;
  energyDelta?: number | null;
  predictedWeight?: number | null;
  strengthScore?: number | null;
  bodyFatPct?: number | null;
  ffmi?: number | null;
};

export type StatCard = {
  label: string;
  value: string;
  helper: string;
};
