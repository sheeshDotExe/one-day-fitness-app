"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, Flag, Lock, Target } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { supabase } from "@/lib/supabase/client";

type GoalType = "gain_muscle" | "gain_weight" | "lose_fat";
type CalorieMode = "adaptive" | "standard" | "custom";

type GoalConfig = {
  type: GoalType;
  title: string;
  helper: string;
  calorieOffset: number;
  weeklyRatePct: number;
  proteinFactor: number;
  fatFactor: number;
};

type GoalRow = {
  id: string;
  goal_type: GoalType;
  target_weight_kg: number | null;
  target_bodyfat_pct: number | null;
  calorie_mode: CalorieMode | null;
  custom_target_calories: number | null;
  target_steps: number | null;
  active: boolean;
  created_at: string;
};

type AnalysisRow = {
  log_date: string;
  maintenance: number | null;
  trend_weight: number | null;
  body_fat_pct: number | null;
  ffmi: number | null;
};

type WeightRow = { recorded_at: string; weight_kg: number | string };
type StepRow = { log_date: string; steps: number | string };
type NutritionRow = {
  log_date: string;
  calories: number | string;
  protein_g: number | string;
  carbs_g: number | string;
  fat_g: number | string;
};
type ProfileRow = { height_cm: number | null; age: number | null };

type GoalBase = {
  currentWeight: number | null;
  adaptiveMaintenance: number | null;
  standardMaintenance: number | null;
  maintenanceSuggestion: number | null;
  bodyFatPct: number | null;
  ffmi: number | null;
  currentWeeklyDelta: number | null;
  stepBaseline: number | null;
};

type GoalPlan = {
  currentWeight: number | null;
  targetWeight: number | null;
  targetBodyFatPct: number | null;
  maintenance: number | null;
  adaptiveMaintenance: number | null;
  standardMaintenance: number | null;
  maintenanceSuggestion: number | null;
  calorieMode: CalorieMode;
  targetCalories: number | null;
  customCalories: number | null;
  targetSteps: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  projectedWeeks: number | null;
  projectedDate: string | null;
  bodyFatPct: number | null;
  ffmi: number | null;
  currentWeeklyDelta: number | null;
  suggestedWeeklyDelta: number | null;
};

type DayScore = {
  date: string;
  label: string;
  total: number | null;
  calories: number;
  protein: number;
  steps: number;
  logging: number;
  logged: boolean;
  isToday: boolean;
  isFuture: boolean;
};

type WeekSummary = {
  weekIndex: number;
  label: string;
  shortLabel: string;
  startDate: string;
  endDate: string;
  targetWeight: number;
  averageWeight: number | null;
  hitTarget: boolean | null;
  targetCalories: number;
  proteinTarget: number;
  carbsTarget: number;
  fatTarget: number;
  averageScore: number | null;
  days: DayScore[];
};

type WeeklyGoalSystem = {
  weeks: WeekSummary[];
  currentWeek: WeekSummary | null;
  currentWeekIndex: number;
  overallAverageScore: number | null;
  lastCompletedWeek: WeekSummary | null;
  todayScore: DayScore | null;
};

const GOALS: GoalConfig[] = [
  {
    type: "gain_muscle",
    title: "Gain muscle",
    helper: "Tiny surplus, high protein, slower scale gain.",
    calorieOffset: 125,
    weeklyRatePct: 0.002,
    proteinFactor: 2.0,
    fatFactor: 0.8,
  },
  {
    type: "gain_weight",
    title: "Gain weight",
    helper: "Slightly larger surplus for faster bodyweight gain.",
    calorieOffset: 275,
    weeklyRatePct: 0.0035,
    proteinFactor: 1.8,
    fatFactor: 0.9,
  },
  {
    type: "lose_fat",
    title: "Lose fat",
    helper: "Moderate deficit, higher protein, leaner endpoint target.",
    calorieOffset: -425,
    weeklyRatePct: -0.005,
    proteinFactor: 3.307,
    fatFactor: 0.65,
  },
];

export function GoalsDashboard() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [selectedGoal, setSelectedGoal] = useState<GoalType>("gain_muscle");
  const [calorieMode, setCalorieMode] = useState<CalorieMode>("adaptive");
  const [targetWeightInput, setTargetWeightInput] = useState("");
  const [targetBodyFatInput, setTargetBodyFatInput] = useState("11");
  const [customCaloriesInput, setCustomCaloriesInput] = useState("");
  const [targetStepsInput, setTargetStepsInput] = useState("");
  const [lastTargetEdited, setLastTargetEdited] = useState<
    "weight" | "bodyfat"
  >("bodyfat");
  const [readiness, setReadiness] = useState({
    fullDays: 0,
    bestStreak: 0,
    ready: false,
  });
  const [base, setBase] = useState<GoalBase | null>(null);
  const [plan, setPlan] = useState<GoalPlan | null>(null);
  const [forecast, setForecast] = useState<
    Array<{ week: string; weight: number }>
  >([]);
  const [activeGoal, setActiveGoal] = useState<GoalRow | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [weightRows, setWeightRows] = useState<WeightRow[]>([]);
  const [stepRows, setStepRows] = useState<StepRow[]>([]);
  const [nutritionRows, setNutritionRows] = useState<NutritionRow[]>([]);
  const [goalStartDate, setGoalStartDate] = useState<string | null>(null);

  const goalConfig = useMemo(
    () => GOALS.find((goal) => goal.type === selectedGoal) ?? GOALS[0],
    [selectedGoal],
  );

  const weeklySystem = useMemo(
    () =>
      plan && activeGoal && goalStartDate
        ? buildWeeklyGoalSystem(
            plan,
            goalConfig,
            goalStartDate,
            weightRows,
            stepRows,
            nutritionRows,
          )
        : null,
    [
      plan,
      activeGoal,
      goalStartDate,
      goalConfig,
      weightRows,
      stepRows,
      nutritionRows,
    ],
  );

  useEffect(() => {
    void loadGoals();
  }, []);

  useEffect(() => {
    if (!base?.currentWeight) return;

    const parsedTargetWeight = Number(targetWeightInput);
    const parsedTargetBodyFat = Number(targetBodyFatInput || 11);
    let resolvedTargetWeight: number | null =
      targetWeightInput.trim() !== "" && Number.isFinite(parsedTargetWeight)
        ? parsedTargetWeight
        : null;
    let resolvedTargetBodyFat: number | null =
      selectedGoal === "lose_fat" && Number.isFinite(parsedTargetBodyFat)
        ? parsedTargetBodyFat
        : null;

    if (selectedGoal === "lose_fat" && base.bodyFatPct !== null) {
      if (lastTargetEdited === "weight" && resolvedTargetWeight !== null) {
        resolvedTargetBodyFat = deriveTargetBodyFatFromWeight(
          base.currentWeight,
          base.bodyFatPct,
          resolvedTargetWeight,
        );
        if (resolvedTargetBodyFat !== null) {
          const nextBodyFatInput = resolvedTargetBodyFat.toFixed(1);
          if (targetBodyFatInput !== nextBodyFatInput) {
            setTargetBodyFatInput(nextBodyFatInput);
          }
        }
      } else if (resolvedTargetBodyFat !== null) {
        resolvedTargetWeight = deriveTargetWeightFromBodyFat(
          base.currentWeight,
          base.bodyFatPct,
          resolvedTargetBodyFat,
        );
        if (resolvedTargetWeight !== null) {
          const nextWeightInput = resolvedTargetWeight.toFixed(1);
          if (targetWeightInput !== nextWeightInput) {
            setTargetWeightInput(nextWeightInput);
          }
        }
      } else {
        resolvedTargetBodyFat = 11;
        if (targetBodyFatInput !== "11.0") setTargetBodyFatInput("11.0");
        resolvedTargetWeight = deriveTargetWeightFromBodyFat(
          base.currentWeight,
          base.bodyFatPct,
          11,
        );
        if (resolvedTargetWeight !== null) {
          const nextWeightInput = resolvedTargetWeight.toFixed(1);
          if (targetWeightInput !== nextWeightInput) {
            setTargetWeightInput(nextWeightInput);
          }
        }
      }
    }

    if (resolvedTargetWeight === null) {
      resolvedTargetWeight = defaultTargetWeight(
        selectedGoal,
        base.currentWeight,
      );
      const nextWeightInput = resolvedTargetWeight.toFixed(1);
      if (targetWeightInput !== nextWeightInput) {
        setTargetWeightInput(nextWeightInput);
      }
    }

    const customCalories =
      customCaloriesInput.trim() !== "" ? Number(customCaloriesInput) : null;
    const parsedTargetSteps = Number(targetStepsInput);
    const resolvedTargetSteps =
      targetStepsInput.trim() !== "" && Number.isFinite(parsedTargetSteps)
        ? parsedTargetSteps
        : defaultTargetSteps(selectedGoal, base.stepBaseline);

    const computedPlan = buildPlan(
      goalConfig,
      base,
      resolvedTargetWeight,
      selectedGoal === "lose_fat" ? resolvedTargetBodyFat : null,
      calorieMode,
      customCalories,
      resolvedTargetSteps,
    );

    setPlan(computedPlan);
    setForecast(buildForecast(computedPlan, goalConfig));
  }, [
    goalConfig,
    selectedGoal,
    calorieMode,
    targetWeightInput,
    targetBodyFatInput,
    customCaloriesInput,
    targetStepsInput,
    base,
    lastTargetEdited,
  ]);

  async function loadGoals() {
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) {
        throw new Error("You need to be signed in before goals can load.");
      }

      const startDate = new Date();
      startDate.setDate(startDate.getDate() - 84);
      startDate.setHours(0, 0, 0, 0);
      const startIso = startDate.toISOString();
      const startDateString = startDate.toISOString().slice(0, 10);

      const [
        profileRes,
        weightRes,
        stepRes,
        nutritionRes,
        analysisRes,
        goalRes,
      ] = await Promise.all([
        supabase
          .from("profiles")
          .select("height_cm, age")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("weight_logs")
          .select("recorded_at, weight_kg")
          .eq("user_id", user.id)
          .gte("recorded_at", startIso)
          .order("recorded_at", { ascending: true }),
        supabase
          .from("step_logs")
          .select("log_date, steps")
          .eq("user_id", user.id)
          .gte("log_date", startDateString)
          .order("log_date", { ascending: true }),
        supabase
          .from("nutrition_logs")
          .select("log_date, calories, protein_g, carbs_g, fat_g")
          .eq("user_id", user.id)
          .gte("log_date", startDateString)
          .order("log_date", { ascending: true }),
        supabase
          .from("analysis_daily")
          .select("log_date, maintenance, trend_weight, body_fat_pct, ffmi")
          .eq("user_id", user.id)
          .gte("log_date", startDateString)
          .order("log_date", { ascending: true }),
        supabase
          .from("user_goals")
          .select(
            "id, goal_type, target_weight_kg, target_bodyfat_pct, calorie_mode, custom_target_calories, target_steps, active, created_at",
          )
          .eq("user_id", user.id)
          .eq("active", true)
          .maybeSingle(),
      ]);

      if (profileRes.error) throw profileRes.error;
      if (weightRes.error) throw weightRes.error;
      if (stepRes.error) throw stepRes.error;
      if (nutritionRes.error) throw nutritionRes.error;
      if (analysisRes.error) throw analysisRes.error;
      if (goalRes.error) throw goalRes.error;

      const weights = (weightRes.data ?? []) as WeightRow[];
      const steps = (stepRes.data ?? []) as StepRow[];
      const nutrition = (nutritionRes.data ?? []) as NutritionRow[];
      const analysis = (analysisRes.data ?? []) as AnalysisRow[];
      const profile = (profileRes.data ?? null) as ProfileRow | null;
      const savedGoal = (goalRes.data ?? null) as GoalRow | null;

      setWeightRows(weights);
      setStepRows(steps);
      setNutritionRows(nutrition);
      setActiveGoal(savedGoal);
      setEditMode(!savedGoal);
      setGoalStartDate(savedGoal?.created_at?.slice(0, 10) ?? null);

      if (savedGoal) {
        setSelectedGoal(savedGoal.goal_type);
        setCalorieMode(savedGoal.calorie_mode ?? "adaptive");
        setTargetBodyFatInput(
          savedGoal.target_bodyfat_pct !== null &&
            savedGoal.target_bodyfat_pct !== undefined
            ? String(savedGoal.target_bodyfat_pct)
            : "11",
        );
        setLastTargetEdited(
          savedGoal.target_bodyfat_pct !== null ? "bodyfat" : "weight",
        );
        setCustomCaloriesInput(
          savedGoal.custom_target_calories !== null &&
            savedGoal.custom_target_calories !== undefined
            ? String(savedGoal.custom_target_calories)
            : "",
        );
        setTargetStepsInput(
          savedGoal.target_steps !== null &&
            savedGoal.target_steps !== undefined
            ? String(savedGoal.target_steps)
            : "",
        );
      }

      setReadiness(computeReadiness(weights, steps, nutrition));

      const scopedStart = savedGoal?.created_at?.slice(0, 10) ?? null;
      const scopedWeights = scopedStart
        ? weights.filter((row) => row.recorded_at.slice(0, 10) >= scopedStart)
        : weights;
      const scopedAnalysis = scopedStart
        ? analysis.filter((row) => row.log_date >= scopedStart)
        : analysis;
      const scopedNutrition = scopedStart
        ? nutrition.filter((row) => row.log_date >= scopedStart)
        : nutrition;
      const scopedSteps = scopedStart
        ? steps.filter((row) => row.log_date >= scopedStart)
        : steps;

      const baseModel = buildBaseModel(
        profile,
        scopedAnalysis,
        scopedWeights,
        scopedNutrition,
        scopedSteps,
      );
      setBase(baseModel);

      if (!savedGoal) {
        const suggestedSteps = defaultTargetSteps(
          selectedGoal,
          baseModel.stepBaseline,
        );
        setTargetStepsInput(
          suggestedSteps !== null ? String(suggestedSteps) : "",
        );
      }

      if (baseModel.currentWeight !== null) {
        const inferredTargetWeight =
          savedGoal?.goal_type === "lose_fat" &&
          savedGoal?.target_bodyfat_pct &&
          baseModel.bodyFatPct !== null
            ? deriveTargetWeightFromBodyFat(
                baseModel.currentWeight,
                baseModel.bodyFatPct,
                savedGoal.target_bodyfat_pct,
              )
            : (savedGoal?.target_weight_kg ??
              defaultTargetWeight(
                savedGoal?.goal_type ?? "gain_muscle",
                baseModel.currentWeight,
              ));

        setTargetWeightInput(inferredTargetWeight.toFixed(1));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load goals.");
    } finally {
      setLoading(false);
    }
  }

  async function saveGoal() {
    if (!plan?.currentWeight) return;
    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) {
        throw new Error("You need to be signed in before saving goals.");
      }

      const targetWeight = Number(
        (selectedGoal === "lose_fat"
          ? plan.targetWeight ||
            defaultTargetWeight(selectedGoal, plan.currentWeight)
          : Number(
              targetWeightInput ||
                plan.targetWeight ||
                defaultTargetWeight(selectedGoal, plan.currentWeight),
            )
        ).toString(),
      );

      const customCalories =
        customCaloriesInput.trim() !== "" ? Number(customCaloriesInput) : null;
      const targetBodyFat =
        selectedGoal === "lose_fat" ? Number(targetBodyFatInput || 11) : null;
      const targetSteps =
        targetStepsInput.trim() !== ""
          ? Number(targetStepsInput)
          : plan.targetSteps;

      const { error: deactivateError } = await supabase
        .from("user_goals")
        .update({ active: false })
        .eq("user_id", user.id)
        .eq("active", true);

      if (deactivateError && !deactivateError.message.includes("relation")) {
        throw deactivateError;
      }

      const { data: insertedGoal, error: insertError } = await supabase
        .from("user_goals")
        .insert({
          user_id: user.id,
          goal_type: selectedGoal,
          target_weight_kg: targetWeight,
          target_bodyfat_pct: targetBodyFat,
          calorie_mode: calorieMode,
          custom_target_calories: customCalories,
          target_steps: targetSteps,
          active: true,
        })
        .select(
          "id, goal_type, target_weight_kg, target_bodyfat_pct, calorie_mode, custom_target_calories, target_steps, active, created_at",
        )
        .single();

      if (insertError) throw insertError;

      setActiveGoal(insertedGoal as GoalRow);
      setGoalStartDate((insertedGoal as GoalRow).created_at.slice(0, 10));
      setTargetStepsInput(
        targetSteps !== null && targetSteps !== undefined
          ? String(targetSteps)
          : "",
      );
      setEditMode(false);
      setMessage(
        "Goal saved. Weekly targets and calories will now adjust off your average weekly weigh-in trend.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save goal.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="grid-shell">
      <div className="panel hero-panel">
        <div className="panel-header spaced">
          <div>
            <p className="eyebrow">Goals</p>
            <h2>Run the goal week by week.</h2>
            <p className="muted">
              The app now tracks progress by goal weeks, scores each day,
              watches your average weekly weight, and updates calories to keep
              you moving toward the target.
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="panel">
          <p className="muted">Loading goal planner…</p>
        </div>
      ) : null}
      {error ? <div className="banner banner-error">{error}</div> : null}
      {message ? <div className="banner banner-success">{message}</div> : null}

      {!loading && !readiness.ready ? (
        <div className="panel goal-locked-panel">
          <div className="goal-lock-icon">
            <Lock size={20} />
          </div>
          <div>
            <h3>Goal planner locked</h3>
            <p className="muted">
              You need at least 7 consecutive full days of weight, steps, and
              nutrition. Right now you have {readiness.bestStreak} consecutive
              full days and {readiness.fullDays} full days total.
            </p>
          </div>
        </div>
      ) : null}

      {readiness.ready && activeGoal && !editMode && !plan ? (
        <div className="panel">
          <p className="muted">Loading your active goal plan…</p>
        </div>
      ) : null}

      {readiness.ready && (plan || activeGoal) ? (
        !plan ? (
          <div className="panel">
            <p className="muted">Loading goal plan…</p>
          </div>
        ) : activeGoal && !editMode ? (
          <>
            <div className="panel">
              <div className="panel-header spaced">
                <div>
                  <p className="eyebrow">Active goal</p>
                  <h3>
                    {GOALS.find((goal) => goal.type === activeGoal.goal_type)
                      ?.title ?? "Current goal"}
                  </h3>
                  <p className="muted">
                    Weekly target weight is based on the average weight for that
                    goal week. If you miss it, next week&apos;s calories
                    compensate. If you beat it too hard, calories ease back.
                  </p>
                </div>
                <button
                  className="secondary-button goal-change-button"
                  onClick={() => setEditMode(true)}
                >
                  Change goal
                </button>
              </div>

              <div className="stats-grid stats-grid-4">
                <Metric
                  title="Week"
                  value={
                    weeklySystem?.currentWeekIndex
                      ? `Week ${weeklySystem.currentWeekIndex}`
                      : "--"
                  }
                />
                <Metric
                  title="This week target"
                  value={
                    weeklySystem?.currentWeek
                      ? `${weeklySystem.currentWeek.targetWeight.toFixed(1)} kg avg`
                      : "--"
                  }
                  helper={
                    weeklySystem?.currentWeek
                      ? `${formatRangeLabel(
                          weeklySystem.currentWeek.startDate,
                          weeklySystem.currentWeek.endDate,
                        )}`
                      : undefined
                  }
                />
                <Metric
                  title="This week average"
                  value={
                    weeklySystem?.currentWeek?.averageWeight !== null &&
                    weeklySystem?.currentWeek?.averageWeight !== undefined
                      ? `${weeklySystem.currentWeek.averageWeight.toFixed(1)} kg`
                      : "--"
                  }
                  helper={
                    weeklySystem?.currentWeek
                      ? weekHitText(
                          goalConfig.type,
                          weeklySystem.currentWeek.hitTarget,
                        )
                      : undefined
                  }
                />
                <Metric
                  title="Goal average score"
                  value={
                    weeklySystem?.overallAverageScore !== null &&
                    weeklySystem?.overallAverageScore !== undefined
                      ? `${Math.round(weeklySystem.overallAverageScore)}/100`
                      : "--"
                  }
                  helper="Average across all goal days so far"
                />
              </div>
            </div>

            {weeklySystem?.currentWeek ? (
              <div className="panel">
                <div className="panel-header spaced">
                  <div>
                    <p className="eyebrow">This week</p>
                    <h3>Daily scores</h3>
                    <p className="muted">
                      Each day scores calories, protein, steps, and logging
                      against this week&apos;s targets.
                    </p>
                  </div>
                  <div className="goal-score-badge goal-score-badge-large">
                    {weeklySystem.currentWeek.averageScore !== null
                      ? Math.round(weeklySystem.currentWeek.averageScore)
                      : "--"}
                    <span>/100</span>
                  </div>
                </div>

                {weeklySystem.todayScore ? (
                  <div className="goal-today-score-panel">
                    <div>
                      <p className="eyebrow">Today</p>
                      <h3>Today&apos;s score breakdown</h3>
                      <p className="muted">
                        See exactly what pushed the score up today and what
                        still needs work.
                      </p>
                    </div>
                    <div className="goal-today-score-layout">
                      <div className="goal-score-badge goal-score-badge-large goal-score-badge-today">
                        {weeklySystem.todayScore.total ?? "--"}
                        <span>/100</span>
                      </div>
                      <div className="stats-grid stats-grid-4 goal-score-detail-grid">
                        <Metric
                          title="Calories"
                          value={`${weeklySystem.todayScore.calories}/35`}
                          helper="How close today landed to calorie target"
                          compact
                        />
                        <Metric
                          title="Protein"
                          value={`${weeklySystem.todayScore.protein}/25`}
                          helper="Protein score for the day"
                          compact
                        />
                        <Metric
                          title="Steps"
                          value={`${weeklySystem.todayScore.steps}/15`}
                          helper="Movement score for the day"
                          compact
                        />
                        <Metric
                          title="Logging"
                          value={`${weeklySystem.todayScore.logging}/25`}
                          helper="Weight, steps, and food logging"
                          compact
                        />
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="goal-week-days-grid">
                  {weeklySystem.currentWeek.days.map((day) => (
                    <div
                      key={day.date}
                      className={`goal-day-card ${
                        day.logged ? "goal-day-card-logged" : ""
                      } ${day.isToday ? "goal-day-card-today" : ""} ${
                        day.isFuture ? "goal-day-card-future" : ""
                      }`}
                    >
                      <p className="goal-day-label">{day.label}</p>
                      <h4>{day.total ?? "--"}</h4>
                      <p className="muted">
                        {day.isFuture
                          ? "Coming up"
                          : day.logged
                            ? `${day.calories}/${day.protein}/${day.steps}/${day.logging}`
                            : "No log yet"}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="two-col-grid">
              <div className="panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Plan</p>
                    <h3>Current week calories and macros</h3>
                    <p className="muted">
                      Targets here are for the week you are in right now, not a
                      static goal preset.
                    </p>
                  </div>
                </div>

                <div className="goal-macro-strip">
                  <span>
                    {weeklySystem?.currentWeek
                      ? `${weeklySystem.currentWeek.targetCalories} kcal`
                      : plan.targetCalories !== null
                        ? `${Math.round(plan.targetCalories)} kcal`
                        : "--"}
                  </span>
                  <span>
                    {weeklySystem?.currentWeek
                      ? `${weeklySystem.currentWeek.proteinTarget}g protein`
                      : plan.protein !== null
                        ? `${Math.round(plan.protein)}g protein`
                        : "--"}
                  </span>
                  <span>
                    {weeklySystem?.currentWeek
                      ? `${weeklySystem.currentWeek.carbsTarget}g carbs`
                      : plan.carbs !== null
                        ? `${Math.round(plan.carbs)}g carbs`
                        : "--"}
                  </span>
                  <span>
                    {weeklySystem?.currentWeek
                      ? `${weeklySystem.currentWeek.fatTarget}g fat`
                      : plan.fat !== null
                        ? `${Math.round(plan.fat)}g fat`
                        : "--"}
                  </span>
                  <span>
                    {plan.targetSteps !== null
                      ? `${Math.round(plan.targetSteps)} steps`
                      : "--"}
                  </span>
                </div>

                <div className="form-grid">
                  <div className="field-group goal-target-field">
                    <span className="goal-target-label">
                      Week target weight
                    </span>
                    <div className="goal-benchmark-box">
                      {weeklySystem?.currentWeek
                        ? `${weeklySystem.currentWeek.targetWeight.toFixed(1)} kg avg`
                        : plan.targetWeight !== null
                          ? `${plan.targetWeight.toFixed(1)} kg`
                          : "--"}
                    </div>
                    <p className="muted">
                      This is the average scale weight you want to land for the
                      current goal week.
                    </p>
                  </div>
                  <div className="field-group goal-target-field">
                    <span className="goal-target-label">
                      Last completed week
                    </span>
                    <div className="goal-benchmark-box">
                      {weeklySystem?.lastCompletedWeek?.averageWeight !==
                        null &&
                      weeklySystem?.lastCompletedWeek?.averageWeight !==
                        undefined
                        ? `${weeklySystem.lastCompletedWeek.averageWeight.toFixed(1)} kg avg`
                        : "--"}
                    </div>
                    <p className="muted">
                      {weeklySystem?.lastCompletedWeek
                        ? `${weekHitText(goalConfig.type, weeklySystem.lastCompletedWeek.hitTarget)} Calories ${calorieMode === "adaptive" ? "auto-adjusted" : "stayed fixed"} from that result.`
                        : "Finish a full week to unlock the first weekly adjustment."}
                    </p>
                  </div>
                </div>
              </div>

              <div className="panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Progress</p>
                    <h3>Weekly target vs actual</h3>
                  </div>
                </div>

                <div className="stats-grid stats-grid-2">
                  <Metric
                    title="Projected pace"
                    value={
                      plan.suggestedWeeklyDelta !== null
                        ? `${plan.suggestedWeeklyDelta > 0 ? "+" : ""}${plan.suggestedWeeklyDelta.toFixed(2)} kg/week`
                        : "--"
                    }
                    helper={`Recent goal trend ${
                      plan.currentWeeklyDelta !== null
                        ? `${plan.currentWeeklyDelta > 0 ? "+" : ""}${plan.currentWeeklyDelta.toFixed(2)} kg/week`
                        : "--"
                    }`}
                    compact
                  />
                  <Metric
                    title="Estimated finish"
                    value={
                      plan.projectedWeeks !== null
                        ? `${plan.projectedWeeks.toFixed(1)} weeks`
                        : "--"
                    }
                    helper={plan.projectedDate ?? "Projection date pending"}
                    compact
                  />
                </div>

                <WeeklyProgressChart
                  weeks={weeklySystem?.weeks ?? []}
                  goalType={goalConfig.type}
                />
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="goal-card-grid">
              {GOALS.map((goal) => (
                <button
                  key={goal.type}
                  className={`goal-card ${
                    selectedGoal === goal.type ? "goal-card-active" : ""
                  }`}
                  onClick={() => setSelectedGoal(goal.type)}
                >
                  <div className="goal-card-icon">
                    <Target size={18} />
                  </div>
                  <div>
                    <h3>{goal.title}</h3>
                    <p className="muted">{goal.helper}</p>
                  </div>
                </button>
              ))}
            </div>

            <div className="stats-grid stats-grid-4">
              <Metric
                title="Current weight"
                value={
                  plan.currentWeight !== null
                    ? `${plan.currentWeight.toFixed(1)} kg`
                    : "--"
                }
                helper="Based on latest smoothed data"
              />
              <Metric
                title="Adaptive / standard"
                value={`${
                  plan.adaptiveMaintenance !== null
                    ? Math.round(plan.adaptiveMaintenance)
                    : "--"
                } / ${
                  plan.standardMaintenance !== null
                    ? Math.round(plan.standardMaintenance)
                    : "--"
                } kcal`}
                helper="Suggested adaptive anchor vs standard baseline"
              />
              <Metric
                title="Current body comp"
                value={
                  plan.bodyFatPct !== null && plan.ffmi !== null
                    ? `${plan.bodyFatPct.toFixed(1)}% / FFMI ${plan.ffmi.toFixed(1)}`
                    : "--"
                }
                helper="Uses the current analysis model"
              />
              <Metric
                title="Steps target"
                value={
                  plan.targetSteps !== null
                    ? `${Math.round(plan.targetSteps)} steps`
                    : "--"
                }
                helper="Goal-specific daily activity target"
              />
            </div>

            <div className="two-col-grid">
              <div className="panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Plan</p>
                    <h3>Suggested weekly framework</h3>
                    <p className="muted">
                      Save the goal and the page will switch into week-by-week
                      targets, scores, and calorie updates.
                    </p>
                  </div>
                </div>

                <div className="form-grid">
                  <label className="field-group">
                    <span>Target weight (kg)</span>
                    <input
                      className="field"
                      value={targetWeightInput}
                      onChange={(event) => {
                        setLastTargetEdited("weight");
                        setTargetWeightInput(event.target.value);
                      }}
                    />
                  </label>
                  {selectedGoal === "lose_fat" ? (
                    <label className="field-group">
                      <span>Target body fat (%)</span>
                      <input
                        className="field"
                        value={targetBodyFatInput}
                        onChange={(event) => {
                          setLastTargetEdited("bodyfat");
                          setTargetBodyFatInput(event.target.value);
                        }}
                      />
                      <p className="muted">
                        Target weight and target body fat stay linked here. Edit
                        either one and the other updates from the same lean-mass
                        estimate.
                      </p>
                    </label>
                  ) : (
                    <div className="field-group">
                      <span>Strength benchmark</span>
                      <div className="goal-benchmark-box">
                        Optional benchmark workout coming soon.
                      </div>
                    </div>
                  )}
                  <label className="field-group">
                    <span>Daily steps target</span>
                    <input
                      className="field"
                      value={targetStepsInput}
                      onChange={(event) =>
                        setTargetStepsInput(event.target.value)
                      }
                      placeholder={
                        plan.targetSteps !== null
                          ? String(Math.round(plan.targetSteps))
                          : ""
                      }
                    />
                    <p className="muted">
                      Suggested from your recent data and this goal, but you can
                      override it.
                    </p>
                  </label>
                </div>

                <div className="goal-mode-grid">
                  <button
                    className={`goal-mode-button ${
                      calorieMode === "adaptive"
                        ? "goal-mode-button-active"
                        : ""
                    }`}
                    onClick={() => setCalorieMode("adaptive")}
                  >
                    Adaptive weekly updates
                  </button>
                  <button
                    className={`goal-mode-button ${
                      calorieMode === "standard"
                        ? "goal-mode-button-active"
                        : ""
                    }`}
                    onClick={() => setCalorieMode("standard")}
                  >
                    Standard baseline
                  </button>
                  <button
                    className={`goal-mode-button ${
                      calorieMode === "custom" ? "goal-mode-button-active" : ""
                    }`}
                    onClick={() => setCalorieMode("custom")}
                  >
                    Custom target
                  </button>
                </div>

                {calorieMode === "custom" ? (
                  <label className="field-group">
                    <span>Custom target calories</span>
                    <input
                      className="field"
                      value={customCaloriesInput}
                      onChange={(event) =>
                        setCustomCaloriesInput(event.target.value)
                      }
                    />
                  </label>
                ) : null}

                <div className="goal-macro-strip">
                  <span>
                    {plan.targetCalories !== null
                      ? `${Math.round(plan.targetCalories)} kcal`
                      : "--"}
                  </span>
                  <span>
                    {plan.protein !== null
                      ? `${Math.round(plan.protein)}g protein`
                      : "--"}
                  </span>
                  <span>
                    {plan.carbs !== null
                      ? `${Math.round(plan.carbs)}g carbs`
                      : "--"}
                  </span>
                  <span>
                    {plan.fat !== null ? `${Math.round(plan.fat)}g fat` : "--"}
                  </span>
                </div>

                <div className="goal-action-row">
                  {activeGoal ? (
                    <button
                      className="secondary-button"
                      onClick={() => setEditMode(false)}
                      disabled={saving}
                    >
                      Cancel
                    </button>
                  ) : null}
                  <button
                    className="primary-button"
                    onClick={saveGoal}
                    disabled={saving}
                  >
                    <Flag size={16} />
                    {saving
                      ? "Saving…"
                      : activeGoal
                        ? "Update goal"
                        : "Save goal"}
                  </button>
                </div>
              </div>

              <div className="panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Projection</p>
                    <h3>Predicted progress</h3>
                  </div>
                </div>

                <div className="stats-grid stats-grid-2">
                  <Metric
                    title="Projected pace"
                    value={
                      plan.suggestedWeeklyDelta !== null
                        ? `${plan.suggestedWeeklyDelta > 0 ? "+" : ""}${plan.suggestedWeeklyDelta.toFixed(2)} kg/week`
                        : "--"
                    }
                    helper={`Recent trend ${
                      plan.currentWeeklyDelta !== null
                        ? `${plan.currentWeeklyDelta > 0 ? "+" : ""}${plan.currentWeeklyDelta.toFixed(2)} kg/week`
                        : "--"
                    }`}
                    compact
                  />
                  <Metric
                    title="Estimated finish"
                    value={
                      plan.projectedWeeks !== null
                        ? `${plan.projectedWeeks.toFixed(1)} weeks`
                        : "--"
                    }
                    helper={plan.projectedDate ?? "Projection date pending"}
                    compact
                  />
                </div>

                <ProgressForecastChart forecast={forecast} />
              </div>
            </div>
          </>
        )
      ) : null}
    </section>
  );
}

function ProgressForecastChart({
  forecast,
}: {
  forecast: Array<{ week: string; weight: number }>;
}) {
  const data = forecast.map((row, index) => ({
    ...row,
    shortWeek: `W${index + 1}`,
  }));

  if (!data.length) {
    return (
      <div className="goal-forecast-chart-empty">
        <p className="muted">Add a goal to see projected progress.</p>
      </div>
    );
  }

  return (
    <div className="goal-forecast-chart">
      <ResponsiveContainer width="100%" height={240}>
        <LineChart
          data={data}
          margin={{ top: 12, right: 18, left: 6, bottom: 0 }}
        >
          <CartesianGrid
            stroke="rgba(var(--md-primary-rgb), 0.08)"
            vertical={false}
          />
          <XAxis dataKey="shortWeek" tickLine={false} axisLine={false} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={52}
            tickMargin={8}
            domain={["dataMin - 0.5", "dataMax + 0.5"]}
          />
          <Tooltip
            contentStyle={{
              borderRadius: 18,
              border: "1px solid rgba(103, 80, 164, 0.12)",
              background: "var(--md-surface-container)",
              boxShadow: "var(--md-shadow)",
            }}
            formatter={(value: number) => [
              `${Number(value).toFixed(1)} kg`,
              "Weight",
            ]}
            labelFormatter={(
              _,
              payload: Array<{ payload?: { week?: string } }>,
            ) => payload?.[0]?.payload?.week ?? ""}
          />
          <Line
            type="monotone"
            dataKey="weight"
            stroke="var(--md-primary)"
            strokeWidth={3}
            dot={{ r: 3, strokeWidth: 0, fill: "var(--md-primary)" }}
            activeDot={{ r: 5, strokeWidth: 0, fill: "var(--md-primary)" }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function WeeklyProgressChart({
  weeks,
  goalType,
}: {
  weeks: WeekSummary[];
  goalType: GoalType;
}) {
  const data = weeks.map((week) => ({
    week: week.shortLabel,
    label: week.label,
    target: week.targetWeight,
    actual: week.averageWeight,
    calories: week.targetCalories,
  }));

  if (!data.length) {
    return (
      <div className="goal-forecast-chart-empty">
        <p className="muted">Start a goal to see weekly progress.</p>
      </div>
    );
  }

  return (
    <div className="goal-forecast-chart">
      <ResponsiveContainer width="100%" height={280}>
        <LineChart
          data={data}
          margin={{ top: 12, right: 16, left: 6, bottom: 0 }}
        >
          <CartesianGrid
            stroke="rgba(var(--md-primary-rgb), 0.08)"
            vertical={false}
          />
          <XAxis dataKey="week" tickLine={false} axisLine={false} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={52}
            tickMargin={8}
            domain={["dataMin - 0.5", "dataMax + 0.5"]}
          />
          <Tooltip<number, "target" | "actual" | "calories">
            contentStyle={{
              borderRadius: 18,
              border: "1px solid rgba(103, 80, 164, 0.12)",
              background: "var(--md-surface-container)",
              boxShadow: "var(--md-shadow)",
            }}
            formatter={(value, name) => [
              name === "target" || name === "actual"
                ? `${Number(value).toFixed(1)} kg`
                : `${Math.round(Number(value))} kcal`,
              name === "target"
                ? "Target avg"
                : name === "actual"
                  ? "Actual avg"
                  : "Calories",
            ]}
            labelFormatter={(
              _,
              payload: Array<{ payload?: { label?: string } }>,
            ) => payload?.[0]?.payload?.label ?? ""}
          />
          <ReferenceLine
            y={data[data.length - 1]?.target}
            stroke="rgba(var(--md-primary-rgb), 0.12)"
            strokeDasharray="4 4"
            ifOverflow="extendDomain"
          />
          <Line
            type="monotone"
            dataKey="target"
            stroke="var(--md-primary)"
            strokeWidth={2.5}
            dot={{ r: 3, strokeWidth: 0, fill: "var(--md-primary)" }}
          />
          <Line
            type="monotone"
            dataKey="actual"
            stroke="var(--md-tertiary)"
            strokeWidth={3}
            dot={{ r: 4, strokeWidth: 0, fill: "var(--md-tertiary)" }}
            connectNulls={false}
          />
        </LineChart>
      </ResponsiveContainer>
      <p className="muted">
        Purple is the target weekly average. Mauve is your actual weekly
        average. Calories shift week to week only when adaptive mode is on.
      </p>
    </div>
  );
}

function buildWeeklyGoalSystem(
  plan: GoalPlan,
  goal: GoalConfig,
  goalStartDate: string,
  weights: WeightRow[],
  steps: StepRow[],
  nutrition: NutritionRow[],
): WeeklyGoalSystem {
  if (!plan.currentWeight || !plan.maintenance || !plan.targetSteps) {
    return {
      weeks: [],
      currentWeek: null,
      currentWeekIndex: 0,
      overallAverageScore: null,
      lastCompletedWeek: null,
      todayScore: null,
    };
  }

  const today = new Date().toISOString().slice(0, 10);
  const startWeight =
    average(initialGoalWeights(weights, goalStartDate)) ??
    firstWeightAfterDate(weights, goalStartDate) ??
    plan.currentWeight;
  const desiredWeeklyDelta = Number(
    (startWeight * goal.weeklyRatePct).toFixed(2),
  );
  const baseCalories =
    plan.calorieMode === "custom"
      ? Number(plan.customCalories ?? plan.targetCalories ?? 0)
      : Number((plan.maintenance + goal.calorieOffset).toFixed(0));
  const totalWeeks = Math.max(
    1,
    Math.max(
      8,
      diffDays(goalStartDate, today) >= 0
        ? Math.floor(diffDays(goalStartDate, today) / 7) + 1
        : 1,
    ),
  );

  const weightMap = mapWeightsByDate(weights);
  const stepMap = new Map(
    steps.map((row) => [row.log_date, Number(row.steps)]),
  );
  const nutritionMap = new Map(
    nutrition.map((row) => [
      row.log_date,
      { calories: Number(row.calories), protein: Number(row.protein_g) },
    ]),
  );

  const weeks: WeekSummary[] = [];
  let runningCalories = baseCalories;
  let lastCompletedWeek: WeekSummary | null = null;
  const allScores: number[] = [];

  for (let index = 1; index <= totalWeeks; index += 1) {
    const weekStart = addDays(goalStartDate, (index - 1) * 7);
    const weekEnd = addDays(weekStart, 6);
    const targetWeight = Number(
      (startWeight + desiredWeeklyDelta * index).toFixed(1),
    );
    const avgWeight = average(
      weightMap
        .filter((row) => row.date >= weekStart && row.date <= weekEnd)
        .map((row) => row.weight),
    );
    const effectiveWeight = avgWeight ?? targetWeight;
    const proteinTarget = Math.round(effectiveWeight * goal.proteinFactor);
    const fatTarget = Math.round(
      Math.max(effectiveWeight * goal.fatFactor, effectiveWeight * 0.55),
    );
    const carbsTarget = Math.max(
      0,
      Math.round((runningCalories - proteinTarget * 4 - fatTarget * 9) / 4),
    );

    const days: DayScore[] = [];
    for (let dayIndex = 0; dayIndex < 7; dayIndex += 1) {
      const date = addDays(weekStart, dayIndex);
      const isFuture = date > today;
      const score = isFuture
        ? buildFutureDayScore(date)
        : computeDayScore(
            date,
            runningCalories,
            proteinTarget,
            plan.targetSteps,
            weightMap,
            stepMap,
            nutritionMap,
          );
      if (score.total !== null) allScores.push(score.total);
      days.push(score);
    }

    const averageScore = average(days.map((day) => day.total ?? Number.NaN));
    const hitTarget =
      avgWeight === null
        ? null
        : didHitWeeklyTarget(goal.type, avgWeight, targetWeight);
    const summary: WeekSummary = {
      weekIndex: index,
      label: `Week ${index}`,
      shortLabel: `W${index}`,
      startDate: weekStart,
      endDate: weekEnd,
      targetWeight,
      averageWeight: avgWeight !== null ? Number(avgWeight.toFixed(1)) : null,
      hitTarget,
      targetCalories: Math.round(runningCalories),
      proteinTarget,
      carbsTarget,
      fatTarget,
      averageScore:
        averageScore !== null ? Number(averageScore.toFixed(0)) : null,
      days,
    };
    weeks.push(summary);

    if (weekEnd < today) {
      lastCompletedWeek = summary;
      if (plan.calorieMode === "adaptive" && avgWeight !== null) {
        runningCalories = adjustWeeklyCalories(
          goal.type,
          runningCalories,
          avgWeight - targetWeight,
        );
      }
    }
  }

  const currentWeek =
    weeks.find((week) => week.startDate <= today && week.endDate >= today) ??
    weeks.at(-1) ??
    null;
  const todayScore =
    currentWeek?.days.find((day) => day.date === today) ?? null;

  return {
    weeks,
    currentWeek,
    currentWeekIndex: currentWeek?.weekIndex ?? 0,
    overallAverageScore: average(allScores),
    lastCompletedWeek,
    todayScore,
  };
}

function computeDayScore(
  date: string,
  targetCalories: number,
  targetProtein: number,
  targetSteps: number,
  weights: Array<{ date: string; weight: number }>,
  steps: Map<string, number>,
  nutrition: Map<string, { calories: number; protein: number }>,
): DayScore {
  const dayNutrition = nutrition.get(date) ?? null;
  const daySteps = steps.get(date) ?? null;
  const weightLogged = weights.some((row) => row.date === date);
  const caloriesValue = dayNutrition?.calories ?? null;
  const proteinValue = dayNutrition?.protein ?? null;

  let calorieScore = 0;
  if (caloriesValue !== null) {
    const diff = Math.abs(caloriesValue - targetCalories);
    calorieScore = Math.max(
      0,
      Math.round(35 * (1 - Math.min(diff, 600) / 600)),
    );
  }

  let proteinScore = 0;
  if (proteinValue !== null) {
    proteinScore = Math.round(
      25 * Math.min(proteinValue / Math.max(targetProtein, 1), 1),
    );
  }

  let stepsScore = 0;
  if (daySteps !== null) {
    stepsScore = Math.round(
      15 * Math.min(daySteps / Math.max(targetSteps, 1), 1),
    );
  }

  const loggingScore =
    (dayNutrition ? 10 : 0) +
    (daySteps !== null ? 7 : 0) +
    (weightLogged ? 8 : 0);
  const total = calorieScore + proteinScore + stepsScore + loggingScore;

  return {
    date,
    label: formatDayLabel(date),
    total,
    calories: calorieScore,
    protein: proteinScore,
    steps: stepsScore,
    logging: loggingScore,
    logged: Boolean(dayNutrition || daySteps !== null || weightLogged),
    isToday: date === new Date().toISOString().slice(0, 10),
    isFuture: false,
  };
}

function buildFutureDayScore(date: string): DayScore {
  return {
    date,
    label: formatDayLabel(date),
    total: null,
    calories: 0,
    protein: 0,
    steps: 0,
    logging: 0,
    logged: false,
    isToday: false,
    isFuture: true,
  };
}

function adjustWeeklyCalories(
  goalType: GoalType,
  currentCalories: number,
  diffFromTarget: number,
) {
  if (goalType === "lose_fat") {
    if (diffFromTarget > 0.2) return Math.round(currentCalories - 110);
    if (diffFromTarget < -0.2) return Math.round(currentCalories + 80);
    return currentCalories;
  }
  if (diffFromTarget < -0.15) return Math.round(currentCalories + 110);
  if (diffFromTarget > 0.2) return Math.round(currentCalories - 70);
  return currentCalories;
}

function didHitWeeklyTarget(
  goalType: GoalType,
  averageWeight: number,
  targetWeight: number,
) {
  if (goalType === "lose_fat") return averageWeight <= targetWeight + 0.15;
  return averageWeight >= targetWeight - 0.15;
}

function weekHitText(goalType: GoalType, hitTarget: boolean | null) {
  if (hitTarget === null) return "Still waiting for enough data this week.";
  if (hitTarget) {
    return goalType === "lose_fat"
      ? "On or under target for the week."
      : "On or above target for the week.";
  }
  return "Missed the weekly target, so the next week compensates.";
}

function initialGoalWeights(weights: WeightRow[], goalStartDate: string) {
  return weights
    .filter((row) => row.recorded_at.slice(0, 10) >= goalStartDate)
    .slice(0, 3)
    .map((row) => Number(row.weight_kg));
}

function firstWeightAfterDate(weights: WeightRow[], date: string) {
  const row = weights.find((item) => item.recorded_at.slice(0, 10) >= date);
  return row ? Number(row.weight_kg) : null;
}

function mapWeightsByDate(weights: WeightRow[]) {
  return weights.map((row) => ({
    date: row.recorded_at.slice(0, 10),
    weight: Number(row.weight_kg),
  }));
}

function buildBaseModel(
  profile: ProfileRow | null,
  analysisRows: AnalysisRow[],
  weights: WeightRow[],
  nutrition: NutritionRow[],
  steps: StepRow[],
): GoalBase {
  const latestAnalysis = analysisRows.at(-1) ?? null;
  const currentWeight = latestAnalysis?.trend_weight ?? latestWeight(weights);
  const stepBaseline = average(
    steps.slice(-14).map((row) => Number(row.steps)),
  );
  const standardMaintenance = computeStandardMaintenance(
    currentWeight,
    profile?.height_cm ?? null,
    profile?.age ?? null,
    latestAnalysis?.body_fat_pct ?? null,
    stepBaseline,
  );
  const adaptiveTrendMaintenance =
    computeGoalPeriodTrendMaintenance(analysisRows, nutrition) ??
    fallbackMaintenance(weights, nutrition);
  const maintenanceSuggestion = blendMaintenance(
    standardMaintenance,
    adaptiveTrendMaintenance,
    analysisRows,
    nutrition,
  );
  const adaptiveMaintenance = adaptiveTrendMaintenance ?? maintenanceSuggestion;
  const bodyFatPct = latestAnalysis?.body_fat_pct ?? null;
  const ffmi = latestAnalysis?.ffmi ?? null;

  const latestTrendWeight = latestAnalysis?.trend_weight ?? null;
  const eightDaysAgoTrendWeight = analysisRows.at(-8)?.trend_weight ?? null;
  const currentWeeklyDelta =
    analysisRows.length >= 8 &&
    latestTrendWeight !== null &&
    eightDaysAgoTrendWeight !== null
      ? Number((latestTrendWeight - eightDaysAgoTrendWeight).toFixed(2))
      : fallbackWeeklyDelta(weights);

  return {
    currentWeight,
    adaptiveMaintenance,
    standardMaintenance,
    maintenanceSuggestion,
    bodyFatPct,
    ffmi,
    currentWeeklyDelta,
    stepBaseline,
  };
}

function buildPlan(
  goal: GoalConfig,
  base: GoalBase,
  targetWeight: number | null,
  targetBodyFatPct: number | null,
  calorieMode: CalorieMode,
  customCalories: number | null,
  targetSteps: number | null,
): GoalPlan {
  const currentWeight = base.currentWeight;
  const adaptiveMaintenance = base.adaptiveMaintenance;
  const standardMaintenance = base.standardMaintenance;
  const maintenanceSuggestion =
    base.maintenanceSuggestion ?? adaptiveMaintenance ?? standardMaintenance;
  const chosenMaintenance =
    calorieMode === "adaptive"
      ? maintenanceSuggestion
      : calorieMode === "standard"
        ? standardMaintenance
        : customCalories;

  if (currentWeight === null || chosenMaintenance === null) {
    return {
      currentWeight,
      targetWeight,
      targetBodyFatPct,
      maintenance: chosenMaintenance,
      adaptiveMaintenance,
      standardMaintenance,
      maintenanceSuggestion,
      calorieMode,
      targetCalories: customCalories,
      customCalories,
      targetSteps,
      protein: null,
      carbs: null,
      fat: null,
      projectedWeeks: null,
      projectedDate: null,
      bodyFatPct: base.bodyFatPct,
      ffmi: base.ffmi,
      currentWeeklyDelta: base.currentWeeklyDelta,
      suggestedWeeklyDelta: null,
    };
  }

  let targetCalories =
    calorieMode === "custom" && customCalories !== null
      ? customCalories
      : chosenMaintenance + goal.calorieOffset;

  const desiredWeeklyDelta = currentWeight * goal.weeklyRatePct;

  if (calorieMode === "adaptive" && base.currentWeeklyDelta !== null) {
    const mismatch = base.currentWeeklyDelta - desiredWeeklyDelta;
    if (goal.type === "lose_fat") {
      if (mismatch > 0.12) targetCalories -= 90;
      if (mismatch < -0.2) targetCalories += 90;
    } else {
      if (mismatch < -0.08) targetCalories += 80;
      if (mismatch > 0.18) targetCalories -= 60;
    }
  }

  const protein = currentWeight * goal.proteinFactor;
  const fat = Math.max(currentWeight * goal.fatFactor, currentWeight * 0.55);
  const carbs = Math.max(0, (targetCalories - protein * 4 - fat * 9) / 4);
  const suggestedWeeklyDelta = Number(
    (((targetCalories - chosenMaintenance) * 7) / 7700).toFixed(2),
  );
  const weeklyAbs = Math.max(Math.abs(suggestedWeeklyDelta), 0.1);
  const projectedWeeks =
    targetWeight !== null
      ? Math.abs(targetWeight - currentWeight) / weeklyAbs
      : null;
  const finish = projectedWeeks !== null ? addWeeks(projectedWeeks) : null;

  return {
    currentWeight,
    targetWeight,
    targetBodyFatPct,
    maintenance: chosenMaintenance,
    adaptiveMaintenance,
    standardMaintenance,
    maintenanceSuggestion,
    calorieMode,
    targetCalories: Number(targetCalories.toFixed(0)),
    customCalories,
    targetSteps,
    protein: Number(protein.toFixed(0)),
    carbs: Number(carbs.toFixed(0)),
    fat: Number(fat.toFixed(0)),
    projectedWeeks:
      projectedWeeks !== null ? Number(projectedWeeks.toFixed(1)) : null,
    projectedDate: finish,
    bodyFatPct: base.bodyFatPct,
    ffmi: base.ffmi,
    currentWeeklyDelta: base.currentWeeklyDelta,
    suggestedWeeklyDelta,
  };
}

function buildForecast(plan: GoalPlan, goal: GoalConfig) {
  if (plan.currentWeight === null) return [];
  const weeklyChange =
    plan.suggestedWeeklyDelta ??
    Number((plan.currentWeight * goal.weeklyRatePct).toFixed(2));
  const rows: Array<{ week: string; weight: number }> = [];

  for (let i = 1; i <= 8; i += 1) {
    rows.push({
      week: `Week ${i}`,
      weight: Number((plan.currentWeight + weeklyChange * i).toFixed(1)),
    });
  }

  return rows;
}

function computeReadiness(
  weights: WeightRow[],
  steps: StepRow[],
  nutrition: NutritionRow[],
) {
  const map = new Map<
    string,
    { weight: boolean; steps: boolean; nutrition: boolean }
  >();

  const ensure = (date: string) => {
    if (!map.has(date)) {
      map.set(date, { weight: false, steps: false, nutrition: false });
    }
    return map.get(date)!;
  };

  for (const row of weights) ensure(row.recorded_at.slice(0, 10)).weight = true;
  for (const row of steps) ensure(row.log_date).steps = true;
  for (const row of nutrition) ensure(row.log_date).nutrition = true;

  const dates = Array.from(map.keys()).sort();
  let fullDays = 0;
  let currentStreak = 0;
  let bestStreak = 0;

  for (const date of dates) {
    const entry = map.get(date)!;
    const full = entry.weight && entry.steps && entry.nutrition;
    if (full) {
      fullDays += 1;
      currentStreak += 1;
      bestStreak = Math.max(bestStreak, currentStreak);
    } else {
      currentStreak = 0;
    }
  }

  return { fullDays, bestStreak, ready: bestStreak >= 7 };
}

function latestWeight(weights: WeightRow[]) {
  const last = weights.at(-1);
  return last ? Number(last.weight_kg) : null;
}

function interpolateZeroCalories(values: number[]) {
  const next = [...values];
  let previousIndex: number | null = null;

  for (let i = 0; i < next.length; i += 1) {
    const current = next[i];
    if (!Number.isFinite(current) || current <= 0) continue;

    if (previousIndex !== null && i - previousIndex > 1) {
      const start = next[previousIndex];
      const end = current;
      const gap = i - previousIndex;
      for (let j = 1; j < gap; j += 1) {
        const ratio = j / gap;
        next[previousIndex + j] = Number(
          (start + (end - start) * ratio).toFixed(0),
        );
      }
    }

    previousIndex = i;
  }

  return next.map((value) =>
    Number.isFinite(value) && value > 0 ? value : null,
  );
}

function recentInterpolatedCalories(nutrition: NutritionRow[], days: number) {
  const recent = nutrition.slice(-days).map((row) => Number(row.calories));
  return interpolateZeroCalories(recent).filter(
    (value): value is number => value !== null,
  );
}

function fallbackMaintenance(weights: WeightRow[], nutrition: NutritionRow[]) {
  const recentWeights = weights.slice(-14).map((row) => Number(row.weight_kg));
  const recentCalories = recentInterpolatedCalories(nutrition, 14);
  if (recentWeights.length < 7 || recentCalories.length < 7) return null;
  const avgCalories =
    recentCalories.reduce((sum, value) => sum + value, 0) /
    recentCalories.length;
  const delta = recentWeights[recentWeights.length - 1] - recentWeights[0];
  const dailyEnergy = (delta * 7700) / Math.max(1, recentWeights.length - 1);
  return Number((avgCalories - dailyEnergy).toFixed(0));
}

function fallbackWeeklyDelta(weights: WeightRow[]) {
  const recentWeights = weights.slice(-8).map((row) => Number(row.weight_kg));
  if (recentWeights.length < 7) return null;
  return Number(
    (recentWeights[recentWeights.length - 1] - recentWeights[0]).toFixed(2),
  );
}

function computeStandardMaintenance(
  weightKg: number | null,
  heightCm: number | null,
  age: number | null,
  bodyFatPct: number | null,
  steps: number | null,
) {
  if (!weightKg || !heightCm) return null;
  const leanMass =
    bodyFatPct !== null ? weightKg * (1 - bodyFatPct / 100) : weightKg * 0.84;
  const cunningham = 370 + 21.6 * leanMass;
  const mifflinNeutral =
    (10 * weightKg +
      6.25 * heightCm -
      5 * (age ?? 30) +
      5 +
      (10 * weightKg + 6.25 * heightCm - 5 * (age ?? 30) - 161)) /
    2;
  const base = cunningham * 0.65 + mifflinNeutral * 0.35;
  const nonExercise = base * 0.25;
  const stepBurn = (steps ?? 7000) * 0.04;
  return Number((base + nonExercise + stepBurn).toFixed(0));
}

function computeGoalPeriodTrendMaintenance(
  analysisRows: AnalysisRow[],
  nutrition: NutritionRow[],
) {
  const nutritionMap = new Map(
    nutrition.map((row) => [row.log_date, Number(row.calories)]),
  );
  const usable = analysisRows
    .filter((row) => row.maintenance !== null && nutritionMap.has(row.log_date))
    .slice(-28);
  if (usable.length < 7) return null;

  let weighted = 0;
  let totalWeight = 0;

  usable.forEach((row, index) => {
    const weight = Math.pow(1.12, index);
    weighted += Number(row.maintenance) * weight;
    totalWeight += weight;
  });

  return totalWeight ? Number((weighted / totalWeight).toFixed(0)) : null;
}

function blendMaintenance(
  standard: number | null,
  trend: number | null,
  analysisRows: AnalysisRow[],
  nutrition: NutritionRow[],
) {
  if (standard === null) return trend;
  if (trend === null) return standard;

  const recentAnalysis = analysisRows
    .slice(-21)
    .filter((row) => row.trend_weight !== null);
  const recentNutrition = recentInterpolatedCalories(nutrition, 21);
  if (recentAnalysis.length < 8 || recentNutrition.length < 8) return standard;

  const avgCalories =
    recentNutrition.reduce((sum, value) => sum + value, 0) /
    recentNutrition.length;
  const firstWeight = Number(recentAnalysis[0].trend_weight);
  const lastWeight = Number(
    recentAnalysis[recentAnalysis.length - 1].trend_weight,
  );
  const observedDailyDelta =
    (lastWeight - firstWeight) / Math.max(1, recentAnalysis.length - 1);
  const impliedDailyDeltaFromStandard = (avgCalories - standard) / 7700;
  const disagreement =
    Math.abs(observedDailyDelta - impliedDailyDeltaFromStandard) * 7700;
  if (disagreement < 140) return standard;

  const daysFactor = Math.min(1, (recentAnalysis.length - 7) / 21);
  const trendGap = trend - standard;
  const pull = disagreement >= 260 ? 0.65 : 0.4;
  return Number((standard + trendGap * pull * daysFactor).toFixed(0));
}

function deriveTargetWeightFromBodyFat(
  currentWeight: number,
  currentBodyFatPct: number,
  targetBodyFatPct: number,
) {
  const leanMass = currentWeight * (1 - currentBodyFatPct / 100);
  return leanMass / Math.max(0.01, 1 - targetBodyFatPct / 100);
}

function deriveTargetBodyFatFromWeight(
  currentWeight: number,
  currentBodyFatPct: number,
  targetWeight: number,
) {
  const leanMass = currentWeight * (1 - currentBodyFatPct / 100);
  const derived = (1 - leanMass / Math.max(targetWeight, 0.01)) * 100;
  return Number(Math.max(3, Math.min(45, derived)).toFixed(1));
}

function defaultTargetWeight(goal: GoalType, currentWeight: number) {
  if (goal === "gain_muscle") return currentWeight + 2;
  if (goal === "gain_weight") return currentWeight + 5;
  return currentWeight - 5;
}

function defaultTargetSteps(goal: GoalType, stepBaseline: number | null) {
  const baseline = Math.round(stepBaseline ?? 8000);
  if (goal === "lose_fat") {
    return Math.min(16000, Math.max(8000, baseline + 1500));
  }
  if (goal === "gain_muscle") {
    return Math.min(12000, Math.max(7000, baseline));
  }
  return Math.min(12000, Math.max(6000, baseline - 500));
}

function average(values: number[]) {
  const valid = values.filter((value) => Number.isFinite(value));
  if (!valid.length) return null;
  return valid.reduce((sum, value) => sum + value, 0) / valid.length;
}

function addWeeks(weeks: number) {
  const finish = new Date();
  finish.setDate(finish.getDate() + Math.round(weeks * 7));
  return finish.toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function addDays(dateString: string, days: number) {
  const date = new Date(`${dateString}T00:00:00`);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function diffDays(from: string, to: string) {
  const start = new Date(`${from}T00:00:00`).getTime();
  const end = new Date(`${to}T00:00:00`).getTime();
  return Math.round((end - start) / 86400000);
}

function formatDayLabel(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en", {
    weekday: "short",
    day: "numeric",
  });
}

function formatRangeLabel(startDate: string, endDate: string) {
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  return `${start.toLocaleDateString("en", {
    month: "short",
    day: "numeric",
  })} – ${end.toLocaleDateString("en", {
    month: "short",
    day: "numeric",
  })}`;
}

function Metric({
  title,
  value,
  helper,
  compact = false,
}: {
  title: string;
  value: string;
  helper?: string;
  compact?: boolean;
}) {
  return (
    <div className={`metric-card ${compact ? "compact-panel" : ""}`}>
      <div className="metric-icon">
        <Activity size={18} />
      </div>
      <div>
        <p className="metric-label">{title}</p>
        <h3>{value}</h3>
        {helper ? <p className="muted">{helper}</p> : null}
      </div>
    </div>
  );
}
