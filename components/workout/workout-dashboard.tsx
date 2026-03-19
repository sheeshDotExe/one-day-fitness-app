"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronLeft,
  Clock3,
  Dumbbell,
  Ellipsis,
  Info,
  Play,
  Plus,
  Search,
  TimerReset,
  Trash2,
  X,
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";

const ACTIVE_WORKOUT_KEY = "one-day-active-workout";

const starterOptions = [
  {
    key: "empty",
    label: "Empty workout",
    helper: "Start clean and build the session live.",
    disabled: false,
  },
  {
    key: "routine",
    label: "From routines",
    helper: "Soon: launch saved templates fast.",
    disabled: true,
  },
  {
    key: "recommended",
    label: "Recommended",
    helper: "Soon: suggested sessions based on your streak.",
    disabled: true,
  },
] as const;

type StarterOption = (typeof starterOptions)[number];

type ExerciseSearchResult = {
  id: number;
  name: string;
  primary_muscles?: string[] | null;
  category?: string | null;
  difficulty?: string | null;
  force?: string | null;
  mechanic?: string | null;
  steps?: string[] | null;
  videos?: { url?: string | null; gender?: string | null }[] | null;
};

type RecentExercise = {
  exercise_id: number | null;
  exercise_name: string;
  primary_muscles: string[];
  category: string | null;
  difficulty: string | null;
  force: string | null;
  last_done_at: string;
};

type PreviousSet = {
  set_number: number;
  reps: number | null;
  weight_kg: number | null;
  notes: string | null;
};

type WorkoutSetDraft = {
  id: string;
  setNumber: number;
  weightKg: string;
  reps: string;
  notes: string;
  completed: boolean;
};

type WorkoutExerciseDraft = {
  id: string;
  exerciseId: number | null;
  name: string;
  primaryMuscles: string[];
  category: string | null;
  difficulty: string | null;
  force: string | null;
  restSeconds: number;
  previousSets: PreviousSet[];
  sets: WorkoutSetDraft[];
};

type ActiveWorkout = {
  startedAt: string;
  exercises: WorkoutExerciseDraft[];
};

type WorkoutSummary = {
  id: string;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  exercises: {
    exercise_name: string;
    primary_muscles: string[];
    set_count: number;
    volume: number;
  }[];
};

type WorkoutDetail = {
  id: string;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  exercises: {
    id: string;
    exercise_name: string;
    primary_muscles: string[];
    category: string | null;
    rest_seconds: number;
    sets: {
      id: string;
      set_number: number;
      reps: number | null;
      weight_kg: number | null;
      notes: string | null;
      is_completed: boolean;
    }[];
  }[];
};

function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeActiveWorkout(raw: any): ActiveWorkout {
  return {
    startedAt: raw?.startedAt ?? new Date().toISOString(),
    exercises: Array.isArray(raw?.exercises)
      ? raw.exercises.map((exercise: any) => ({
          id: exercise?.id ?? uid("exercise"),
          exerciseId: exercise?.exerciseId ?? null,
          name: exercise?.name ?? "Exercise",
          primaryMuscles: Array.isArray(exercise?.primaryMuscles)
            ? exercise.primaryMuscles
            : [],
          category: exercise?.category ?? null,
          difficulty: exercise?.difficulty ?? null,
          force: exercise?.force ?? null,
          restSeconds:
            typeof exercise?.restSeconds === "number"
              ? exercise.restSeconds
              : 180,
          previousSets: Array.isArray(exercise?.previousSets)
            ? exercise.previousSets
            : [],
          sets: Array.isArray(exercise?.sets)
            ? exercise.sets.map((set: any, index: number) => ({
                id: set?.id ?? uid("set"),
                setNumber:
                  typeof set?.setNumber === "number"
                    ? set.setNumber
                    : index + 1,
                weightKg: set?.weightKg ?? "",
                reps: set?.reps ?? "",
                notes: set?.notes ?? "",
                completed: Boolean(set?.completed),
              }))
            : [emptySet(1)],
        }))
      : [],
  };
}

function formatSeconds(seconds: number) {
  const total = Math.max(0, seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return [
    hours > 0 ? String(hours).padStart(2, "0") : null,
    String(minutes).padStart(2, "0"),
    String(secs).padStart(2, "0"),
  ]
    .filter(Boolean)
    .join(":");
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function emptySet(index: number): WorkoutSetDraft {
  return {
    id: uid("set"),
    setNumber: index,
    weightKg: "",
    reps: "",
    notes: "",
    completed: false,
  };
}

function normalizeExercisePayload(payload: any): ExerciseSearchResult[] {
  if (Array.isArray(payload?.results)) return payload.results;
  if (Array.isArray(payload?.data?.results)) return payload.data.results;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload)) return payload;
  return [];
}

function getTopMuscles(exercises: WorkoutSummary["exercises"]) {
  const counts = new Map<string, number>();
  exercises.forEach((exercise) => {
    (exercise.primary_muscles || []).forEach((muscle) => {
      counts.set(muscle, (counts.get(muscle) ?? 0) + 1);
    });
  });
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name)
    .slice(0, 6);
}

function BodyMap({ muscles }: { muscles: string[] }) {
  const front = ["Chest", "Shoulders", "Abs", "Quadriceps", "Biceps"];
  const back = ["Back", "Glutes", "Hamstrings", "Triceps", "Calves"];
  const normalized = muscles.map((m) => m.toLowerCase());
  const active = (part: string) =>
    normalized.some(
      (m) =>
        m.includes(part.toLowerCase().slice(0, 4)) ||
        part.toLowerCase().includes(m.toLowerCase().slice(0, 4)),
    );

  return (
    <div className="body-map-grid">
      <div>
        <p className="section-kicker">front</p>
        <div className="body-map-column">
          {front.map((part) => (
            <span
              key={part}
              className={`body-part-pill ${
                active(part) ? "body-part-pill-active" : ""
              }`}
            >
              {part}
            </span>
          ))}
        </div>
      </div>
      <div>
        <p className="section-kicker">back</p>
        <div className="body-map-column">
          {back.map((part) => (
            <span
              key={part}
              className={`body-part-pill ${
                active(part) ? "body-part-pill-active" : ""
              }`}
            >
              {part}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function WorkoutDashboard() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [activeWorkout, setActiveWorkout] = useState<ActiveWorkout | null>(
    null,
  );
  const [view, setView] = useState<"overview" | "active">("overview");
  const [showStartModal, setShowStartModal] = useState(false);
  const [showExerciseModal, setShowExerciseModal] = useState(false);
  const [exerciseQuery, setExerciseQuery] = useState("");
  const [searchResults, setSearchResults] = useState<ExerciseSearchResult[]>(
    [],
  );
  const [searching, setSearching] = useState(false);
  const [recentExercises, setRecentExercises] = useState<RecentExercise[]>([]);
  const [selectedExerciseKeys, setSelectedExerciseKeys] = useState<string[]>(
    [],
  );
  const [activeExerciseMenu, setActiveExerciseMenu] = useState<string | null>(
    null,
  );
  const [exerciseInfo, setExerciseInfo] = useState<ExerciseSearchResult | null>(
    null,
  );
  const [lastWorkouts, setLastWorkouts] = useState<WorkoutSummary[]>([]);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [restState, setRestState] = useState<{
    exerciseId: string;
    endsAt: number;
    startedAt: number;
    duration: number;
  } | null>(null);
  const [restSecondsLeft, setRestSecondsLeft] = useState(0);
  const [workoutDetail, setWorkoutDetail] = useState<WorkoutDetail | null>(
    null,
  );

  useEffect(() => {
    const raw =
      typeof window !== "undefined"
        ? window.localStorage.getItem(ACTIVE_WORKOUT_KEY)
        : null;
    if (raw) {
      try {
        const parsed = normalizeActiveWorkout(JSON.parse(raw));
        setActiveWorkout(parsed);
        setView("active");
      } catch {
        window.localStorage.removeItem(ACTIVE_WORKOUT_KEY);
      }
    }
    void bootstrap();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!activeWorkout) {
      window.localStorage.removeItem(ACTIVE_WORKOUT_KEY);
      return;
    }
    window.localStorage.setItem(
      ACTIVE_WORKOUT_KEY,
      JSON.stringify(activeWorkout),
    );
  }, [activeWorkout]);

  useEffect(() => {
    if (activeWorkout) setView("active");
  }, [activeWorkout]);

  useEffect(() => {
    if (!activeWorkout) {
      setSessionSeconds(0);
      return;
    }
    const tick = () => {
      setSessionSeconds(
        Math.floor(
          (Date.now() - new Date(activeWorkout.startedAt).getTime()) / 1000,
        ),
      );
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeWorkout]);

  useEffect(() => {
    if (!restState) {
      setRestSecondsLeft(0);
      return;
    }
    const tick = () => {
      const left = Math.max(
        0,
        Math.ceil((restState.endsAt - Date.now()) / 1000),
      );
      setRestSecondsLeft(left);
      if (left <= 0) setRestState(null);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [restState]);

  const filteredRecentExercises = useMemo(() => {
    const q = exerciseQuery.trim().toLowerCase();
    if (!q) return recentExercises;
    return recentExercises.filter((exercise) => {
      const hay = `${exercise.exercise_name} ${exercise.primary_muscles.join(
        " ",
      )} ${exercise.category ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [recentExercises, exerciseQuery]);

  const totalCompletedSets = useMemo(
    () =>
      activeWorkout?.exercises.reduce(
        (acc, exercise) =>
          acc + exercise.sets.filter((set) => set.completed).length,
        0,
      ) ?? 0,
    [activeWorkout],
  );

  const modalExercises = (
    searchResults.length > 0 ? searchResults : filteredRecentExercises
  ) as any[];

  async function getUserId() {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user)
      throw new Error("You need to be signed in before workout can load.");
    return user.id;
  }

  async function bootstrap() {
    setLoading(true);
    setError(null);
    try {
      const userId = await getUserId();
      await Promise.all([
        loadRecentExercises(userId),
        loadLastWorkouts(userId),
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Workout section failed to boot.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadRecentExercises(userId: string) {
    const { data, error: queryError } = await supabase
      .from("workout_exercises")
      .select(
        "exercise_id, exercise_name, primary_muscles, category, difficulty, force, created_at",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(120);

    if (queryError) throw queryError;

    const seen = new Map<string, RecentExercise>();
    (data ?? []).forEach((row: any) => {
      const key = `${row.exercise_id ?? "na"}:${row.exercise_name}`;
      if (seen.has(key)) return;
      seen.set(key, {
        exercise_id: row.exercise_id ?? null,
        exercise_name: row.exercise_name,
        primary_muscles: row.primary_muscles ?? [],
        category: row.category ?? null,
        difficulty: row.difficulty ?? null,
        force: row.force ?? null,
        last_done_at: row.created_at,
      });
    });
    setRecentExercises([...seen.values()]);
  }

  async function loadLastWorkouts(userId: string) {
    const { data: sessions, error: sessionError } = await supabase
      .from("workout_sessions")
      .select("id, started_at, ended_at, duration_seconds")
      .eq("user_id", userId)
      .not("ended_at", "is", null)
      .order("started_at", { ascending: false })
      .limit(6);

    if (sessionError) throw sessionError;
    if (!sessions?.length) {
      setLastWorkouts([]);
      return;
    }

    const sessionIds = sessions.map((session) => session.id);
    const { data: exercises, error: exerciseError } = await supabase
      .from("workout_exercises")
      .select("id, session_id, exercise_name, primary_muscles")
      .in("session_id", sessionIds)
      .order("exercise_order", { ascending: true });

    if (exerciseError) throw exerciseError;

    const exerciseIds = (exercises ?? []).map((exercise: any) => exercise.id);
    let sets: any[] = [];
    if (exerciseIds.length > 0) {
      const { data: setRows, error: setError } = await supabase
        .from("workout_sets")
        .select("workout_exercise_id, reps, weight_kg, is_completed")
        .in("workout_exercise_id", exerciseIds);
      if (setError) throw setError;
      sets = setRows ?? [];
    }

    const summaries: WorkoutSummary[] = sessions.map((session: any) => {
      const sessionExercises = (exercises ?? [])
        .filter((exercise: any) => exercise.session_id === session.id)
        .map((exercise: any) => {
          const exerciseSets = sets.filter(
            (set) =>
              set.workout_exercise_id === exercise.id && set.is_completed,
          );
          const volume = exerciseSets.reduce(
            (acc, set) =>
              acc + Number(set.weight_kg ?? 0) * Number(set.reps ?? 0),
            0,
          );
          return {
            exercise_name: exercise.exercise_name,
            primary_muscles: exercise.primary_muscles ?? [],
            set_count: exerciseSets.length,
            volume,
          };
        });
      return {
        id: session.id,
        started_at: session.started_at,
        ended_at: session.ended_at,
        duration_seconds: session.duration_seconds ?? 0,
        exercises: sessionExercises,
      };
    });
    setLastWorkouts(summaries);
  }

  function startEmptyWorkout() {
    const next: ActiveWorkout = {
      startedAt: new Date().toISOString(),
      exercises: [],
    };
    setActiveWorkout(next);
    setView("active");
    setShowStartModal(false);
    setMessage("Workout started. Build it live.");
  }

  async function fetchPreviousPerformance(
    userId: string,
    exerciseName: string,
  ) {
    const { data: previousExercise, error: previousExerciseError } =
      await supabase
        .from("workout_exercises")
        .select("id")
        .eq("user_id", userId)
        .eq("exercise_name", exerciseName)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

    if (previousExerciseError) throw previousExerciseError;
    if (!previousExercise) return [] as PreviousSet[];

    const { data: sets, error: setError } = await supabase
      .from("workout_sets")
      .select("reps, weight_kg, notes, set_number, is_completed")
      .eq("workout_exercise_id", previousExercise.id)
      .order("set_number", { ascending: true });

    if (setError) throw setError;

    return (sets ?? [])
      .filter((set: any) => set.is_completed !== false)
      .map((set: any) => ({
        set_number: set.set_number,
        reps: set.reps ?? null,
        weight_kg: set.weight_kg ?? null,
        notes: set.notes ?? null,
      })) as PreviousSet[];
  }

  function toggleExerciseSelection(
    exercise: ExerciseSearchResult | RecentExercise,
  ) {
    const key = `${"exercise_id" in exercise ? (exercise.exercise_id ?? "na") : exercise.id}:${
      "exercise_name" in exercise ? exercise.exercise_name : exercise.name
    }`;
    setSelectedExerciseKeys((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  }

  async function addSelectedExercises() {
    const chosen = modalExercises.filter((exercise: any) => {
      const key = `${exercise.exercise_id ?? exercise.id}:${
        exercise.exercise_name ?? exercise.name
      }`;
      return selectedExerciseKeys.includes(key);
    });
    if (!chosen.length) return;

    try {
      const userId = await getUserId();
      const nextExercises: WorkoutExerciseDraft[] = [];
      for (const result of chosen) {
        const exerciseName =
          "exercise_name" in result ? result.exercise_name : result.name;
        const muscles = result.primary_muscles ?? [];
        const previousSets = await fetchPreviousPerformance(
          userId,
          exerciseName,
        );
        nextExercises.push({
          id: uid("exercise"),
          exerciseId:
            "exercise_id" in result ? (result.exercise_id ?? null) : result.id,
          name: exerciseName,
          primaryMuscles: muscles,
          category: result.category ?? null,
          difficulty: result.difficulty ?? null,
          force: result.force ?? null,
          restSeconds: 180,
          previousSets,
          sets: [emptySet(1)],
        });
      }

      setActiveWorkout((current) => {
        const baseWorkout = current ?? {
          startedAt: new Date().toISOString(),
          exercises: [],
        };
        return {
          ...baseWorkout,
          exercises: [...baseWorkout.exercises, ...nextExercises],
        };
      });
      setShowExerciseModal(false);
      setSearchResults([]);
      setSelectedExerciseKeys([]);
      setExerciseQuery("");
      setMessage(
        `${chosen.length} exercise${chosen.length > 1 ? "s" : ""} added to the session.`,
      );
      setView("active");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not add those exercises.",
      );
    }
  }

  async function searchExercises() {
    if (exerciseQuery.trim().length < 2) return;
    setSearching(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/musclewiki/search?q=${encodeURIComponent(
          exerciseQuery.trim(),
        )}&limit=50`,
      );
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(
          payload.detail ?? payload.error ?? "Exercise search failed.",
        );
      }
      setSearchResults(normalizeExercisePayload(payload));
      setSelectedExerciseKeys([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Exercise search failed.");
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }

  function updateSet(
    exerciseId: string,
    setId: string,
    patch: Partial<WorkoutSetDraft>,
  ) {
    setActiveWorkout((current) => {
      if (!current) return current;
      return {
        ...current,
        exercises: current.exercises.map((exercise) => {
          if (exercise.id !== exerciseId) return exercise;
          return {
            ...exercise,
            sets: exercise.sets.map((set) =>
              set.id === setId ? { ...set, ...patch } : set,
            ),
          };
        }),
      };
    });
  }

  function addSet(exerciseId: string) {
    setActiveWorkout((current) => {
      if (!current) return current;
      return {
        ...current,
        exercises: current.exercises.map((exercise) => {
          if (exercise.id !== exerciseId) return exercise;
          return {
            ...exercise,
            sets: [...exercise.sets, emptySet(exercise.sets.length + 1)],
          };
        }),
      };
    });
  }

  function removeSet(exerciseId: string, setId: string) {
    setActiveWorkout((current) => {
      if (!current) return current;
      return {
        ...current,
        exercises: current.exercises.map((exercise) => {
          if (exercise.id !== exerciseId) return exercise;
          const nextSets = exercise.sets
            .filter((set) => set.id !== setId)
            .map((set, index) => ({ ...set, setNumber: index + 1 }));
          return {
            ...exercise,
            sets: nextSets.length ? nextSets : [emptySet(1)],
          };
        }),
      };
    });
  }

  function removeExercise(exerciseId: string) {
    setActiveWorkout((current) =>
      current
        ? {
            ...current,
            exercises: current.exercises.filter(
              (exercise) => exercise.id !== exerciseId,
            ),
          }
        : current,
    );
    if (restState?.exerciseId === exerciseId) setRestState(null);
    setActiveExerciseMenu(null);
  }

  function cancelWorkout() {
    setActiveWorkout(null);
    setRestState(null);
    setView("overview");
    setShowExerciseModal(false);
    setMessage("Active workout cancelled. Nothing was saved.");
  }

  function updateExerciseRest(exerciseId: string, restSeconds: number) {
    setActiveWorkout((current) => {
      if (!current) return current;
      return {
        ...current,
        exercises: current.exercises.map((exercise) =>
          exercise.id === exerciseId ? { ...exercise, restSeconds } : exercise,
        ),
      };
    });
    setActiveExerciseMenu(null);
  }

  function toggleSetComplete(
    exerciseId: string,
    setId: string,
    nextValue: boolean,
  ) {
    let restDuration = 180;
    setActiveWorkout((current) => {
      if (!current) return current;
      return {
        ...current,
        exercises: current.exercises.map((exercise) => {
          if (exercise.id !== exerciseId) return exercise;
          restDuration = exercise.restSeconds;
          return {
            ...exercise,
            sets: exercise.sets.map((set) =>
              set.id === setId ? { ...set, completed: nextValue } : set,
            ),
          };
        }),
      };
    });
    if (nextValue) {
      const startedAt = Date.now();
      setRestState({
        exerciseId,
        startedAt,
        duration: restDuration,
        endsAt: startedAt + restDuration * 1000,
      });
    }
  }

  async function openExerciseInfo(exercise: WorkoutExerciseDraft) {
    if (exercise.exerciseId == null) {
      setExerciseInfo({
        id: -1,
        name: exercise.name,
        primary_muscles: exercise.primaryMuscles,
        category: exercise.category,
        difficulty: exercise.difficulty,
        force: exercise.force,
        steps: [],
        videos: [],
      });
      setActiveExerciseMenu(null);
      return;
    }

    try {
      const response = await fetch(
        `/api/musclewiki/exercises/${exercise.exerciseId}`,
      );
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(
          payload.detail ?? payload.error ?? "Could not load exercise info.",
        );
      }
      setExerciseInfo(payload);
      setActiveExerciseMenu(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load exercise info.",
      );
    }
  }

  async function openWorkoutDetail(sessionId: string) {
    try {
      const { data: session, error: sessionError } = await supabase
        .from("workout_sessions")
        .select("id, started_at, ended_at, duration_seconds")
        .eq("id", sessionId)
        .single();
      if (sessionError) throw sessionError;

      const { data: exercises, error: exerciseError } = await supabase
        .from("workout_exercises")
        .select(
          "id, exercise_name, primary_muscles, category, rest_seconds, exercise_order",
        )
        .eq("session_id", sessionId)
        .order("exercise_order", { ascending: true });
      if (exerciseError) throw exerciseError;

      const exerciseIds = (exercises ?? []).map((item: any) => item.id);
      let sets: any[] = [];
      if (exerciseIds.length) {
        const { data: setRows, error: setError } = await supabase
          .from("workout_sets")
          .select(
            "id, workout_exercise_id, set_number, reps, weight_kg, notes, is_completed",
          )
          .in("workout_exercise_id", exerciseIds)
          .order("set_number", { ascending: true });
        if (setError) throw setError;
        sets = setRows ?? [];
      }

      setWorkoutDetail({
        id: session.id,
        started_at: session.started_at,
        ended_at: session.ended_at,
        duration_seconds: session.duration_seconds ?? 0,
        exercises: (exercises ?? []).map((exercise: any) => ({
          id: exercise.id,
          exercise_name: exercise.exercise_name,
          primary_muscles: exercise.primary_muscles ?? [],
          category: exercise.category ?? null,
          rest_seconds: exercise.rest_seconds ?? 180,
          sets: sets.filter((set) => set.workout_exercise_id === exercise.id),
        })),
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load workout detail.",
      );
    }
  }

  async function finishWorkout() {
    if (!activeWorkout) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const userId = await getUserId();
      const endedAt = new Date();
      const startedAt = new Date(activeWorkout.startedAt);
      const durationSeconds = Math.max(
        0,
        Math.round((endedAt.getTime() - startedAt.getTime()) / 1000),
      );

      const { data: sessionRow, error: sessionError } = await supabase
        .from("workout_sessions")
        .insert({
          user_id: userId,
          started_at: activeWorkout.startedAt,
          ended_at: endedAt.toISOString(),
          duration_seconds: durationSeconds,
          source: "empty",
        })
        .select("id")
        .single();
      if (sessionError) throw sessionError;

      for (let index = 0; index < activeWorkout.exercises.length; index += 1) {
        const exercise = activeWorkout.exercises[index];
        const { data: exerciseRow, error: exerciseError } = await supabase
          .from("workout_exercises")
          .insert({
            session_id: sessionRow.id,
            user_id: userId,
            exercise_id: exercise.exerciseId,
            exercise_name: exercise.name,
            primary_muscles: exercise.primaryMuscles,
            category: exercise.category,
            difficulty: exercise.difficulty,
            force: exercise.force,
            exercise_order: index + 1,
            rest_seconds: exercise.restSeconds,
          })
          .select("id")
          .single();
        if (exerciseError) throw exerciseError;

        if (exercise.sets.length) {
          const payload = exercise.sets.map((set, setIndex) => ({
            workout_exercise_id: exerciseRow.id,
            user_id: userId,
            set_number: setIndex + 1,
            reps: set.reps ? Number(set.reps) : null,
            weight_kg: set.weightKg ? Number(set.weightKg) : null,
            notes: set.notes || null,
            is_completed: set.completed,
          }));
          const { error: setError } = await supabase
            .from("workout_sets")
            .insert(payload);
          if (setError) throw setError;
        }
      }

      setActiveWorkout(null);
      setRestState(null);
      setView("overview");
      setMessage("Workout finished and saved. Nice work.");
      await bootstrap();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not finish workout. Make sure the workout SQL migration is run first.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <section className="grid-shell">
        <article className="panel hero-panel">
          <p className="eyebrow">Workout</p>
          <h2>Loading workout systems</h2>
          <p className="muted">
            Checking your recent training history and live session state…
          </p>
        </article>
      </section>
    );
  }

  return (
    <section className="grid-shell">
      <article className="panel hero-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Workout</p>
            <h2>Train live. Keep the log clean.</h2>
            <p className="muted">
              Start a session, stack exercises, and keep your last performance
              in view.
            </p>
          </div>
          <div className="date-controls">
            {activeWorkout && (
              <button
                className={`secondary-button ${
                  view === "active" ? "secondary-button-active" : ""
                }`}
                onClick={() => setView("active")}
              >
                <Play size={16} /> Active workout
              </button>
            )}
            <button
              className="primary-button"
              onClick={() => setShowStartModal(true)}
            >
              <Plus size={16} /> Start new workout
            </button>
          </div>
        </div>

        <div className="stats-grid stats-grid-3">
          <div className="metric-card compact-panel">
            <p className="metric-label">Session timer</p>
            <h3>{activeWorkout ? formatSeconds(sessionSeconds) : "00:00"}</h3>
            <p className="muted">Live once the session starts.</p>
          </div>
          <div className="metric-card compact-panel">
            <p className="metric-label">Active rest</p>
            <h3>{restState ? formatSeconds(restSecondsLeft) : "—"}</h3>
            <p className="muted">Auto-resets every time you tick off a set.</p>
          </div>
          <div className="metric-card compact-panel">
            <p className="metric-label">Completed sets</p>
            <h3>{totalCompletedSets}</h3>
            <p className="muted">Locked sets from your current workout.</p>
          </div>
        </div>
      </article>

      {error && <div className="banner banner-error">{error}</div>}
      {message && <div className="banner banner-success">{message}</div>}

      {view === "active" && activeWorkout ? (
        <article className="panel">
          <div className="panel-header spaced">
            <div>
              <p className="eyebrow">Current session</p>
              <h2>Live workout</h2>
              <p className="muted">
                Started {formatDateTime(activeWorkout.startedAt)}
              </p>
            </div>
            <div className="date-controls">
              <button
                className="secondary-button"
                onClick={() => setView("overview")}
              >
                <ChevronLeft size={16} /> Back to workout hub
              </button>
              <button className="secondary-button" onClick={cancelWorkout}>
                <X size={16} /> Cancel workout
              </button>
              <button
                className="primary-button"
                onClick={() => setShowExerciseModal(true)}
              >
                <Plus size={16} /> Add exercise
              </button>
              <button
                className="primary-button primary-button-danger"
                onClick={() => void finishWorkout()}
                disabled={saving}
              >
                <Check size={16} /> {saving ? "Saving…" : "Finish session"}
              </button>
            </div>
          </div>

          {activeWorkout.exercises.length === 0 ? (
            <div className="empty-state-panel">
              <Dumbbell size={18} />
              <div>
                <strong>No exercises yet.</strong>
                <p className="muted">
                  Hit add exercise, pull from recent work, or search MuscleWiki.
                </p>
              </div>
            </div>
          ) : (
            <div className="exercise-stack">
              {activeWorkout.exercises.map((exercise) => (
                <div key={exercise.id} className="exercise-card">
                  <div className="exercise-card-header">
                    <div>
                      <h3>{exercise.name}</h3>
                      <p className="muted">
                        {exercise.primaryMuscles.length
                          ? exercise.primaryMuscles.join(" • ")
                          : "No muscle tags yet"}
                        {exercise.category ? ` • ${exercise.category}` : ""}
                      </p>
                    </div>
                    <div className="exercise-card-actions">
                      <span className="rest-chip">
                        <Clock3 size={14} />{" "}
                        {Math.floor(exercise.restSeconds / 60)} min rest
                      </span>
                      <button
                        className="icon-button"
                        onClick={() =>
                          setActiveExerciseMenu(
                            activeExerciseMenu === exercise.id
                              ? null
                              : exercise.id,
                          )
                        }
                      >
                        <Ellipsis size={16} />
                      </button>
                      {activeExerciseMenu === exercise.id && (
                        <div className="exercise-menu">
                          <button
                            onClick={() => void openExerciseInfo(exercise)}
                          >
                            <Info size={14} /> Exercise info
                          </button>
                          <button
                            onClick={() => updateExerciseRest(exercise.id, 120)}
                          >
                            <TimerReset size={14} /> Rest 2 min
                          </button>
                          <button
                            onClick={() => updateExerciseRest(exercise.id, 180)}
                          >
                            <TimerReset size={14} /> Rest 3 min
                          </button>
                          <button
                            onClick={() => updateExerciseRest(exercise.id, 240)}
                          >
                            <TimerReset size={14} /> Rest 4 min
                          </button>
                          <button
                            className="danger"
                            onClick={() => removeExercise(exercise.id)}
                          >
                            <Trash2 size={14} /> Remove exercise
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="exercise-set-table">
                    <div className="exercise-set-row exercise-set-head exercise-set-row-extended">
                      <span>Set</span>
                      <span>Previous</span>
                      <span>Kg</span>
                      <span>Reps</span>
                      <span>Notes</span>
                      <span>Done</span>
                      <span>Remove</span>
                    </div>
                    {exercise.sets.map((set) => {
                      const previousSet =
                        (exercise.previousSets ?? []).find(
                          (item) => item.set_number === set.setNumber,
                        ) ?? null;
                      return (
                        <div
                          key={set.id}
                          className="exercise-set-row exercise-set-row-extended"
                        >
                          <span className="set-number">{set.setNumber}</span>
                          <span className="previous-lift-chip">
                            {previousSet?.reps || previousSet?.weight_kg
                              ? `${previousSet.reps ?? "—"} x ${
                                  previousSet.weight_kg ?? "—"
                                }kg`
                              : "First time"}
                          </span>
                          <input
                            className="input"
                            inputMode="decimal"
                            placeholder={
                              previousSet?.weight_kg != null
                                ? String(previousSet.weight_kg)
                                : "0"
                            }
                            value={set.weightKg}
                            onChange={(e) =>
                              updateSet(exercise.id, set.id, {
                                weightKg: e.target.value,
                              })
                            }
                          />
                          <input
                            className="input"
                            inputMode="numeric"
                            placeholder={
                              previousSet?.reps != null
                                ? String(previousSet.reps)
                                : "0"
                            }
                            value={set.reps}
                            onChange={(e) =>
                              updateSet(exercise.id, set.id, {
                                reps: e.target.value,
                              })
                            }
                          />
                          <input
                            className="input"
                            placeholder={previousSet?.notes ?? "Notes"}
                            value={set.notes}
                            onChange={(e) =>
                              updateSet(exercise.id, set.id, {
                                notes: e.target.value,
                              })
                            }
                          />
                          <button
                            className={`set-check-button ${
                              set.completed ? "set-check-button-done" : ""
                            }`}
                            onClick={() =>
                              toggleSetComplete(
                                exercise.id,
                                set.id,
                                !set.completed,
                              )
                            }
                            aria-label={
                              set.completed
                                ? "Mark set as not done"
                                : "Mark set as done"
                            }
                          >
                            <Check size={16} />
                          </button>
                          <button
                            className="icon-button set-remove-button"
                            onClick={() => removeSet(exercise.id, set.id)}
                            aria-label="Remove set"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    className="secondary-button full-width-button"
                    onClick={() => addSet(exercise.id)}
                  >
                    <Plus size={16} /> Add set
                  </button>
                </div>
              ))}
            </div>
          )}
        </article>
      ) : (
        <div className="two-col-grid">
          <article className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Recent work</p>
                <h2>Last workouts</h2>
                <p className="muted">
                  Quick recap of the sessions you just put in the bank.
                </p>
              </div>
              {activeWorkout ? (
                <button
                  className="secondary-button"
                  onClick={() => setView("active")}
                >
                  <Play size={16} /> Jump back into active workout
                </button>
              ) : null}
            </div>
            <div className="recent-workout-list">
              {lastWorkouts.length === 0 ? (
                <div className="empty-state-panel">
                  <Dumbbell size={18} />
                  <div>
                    <strong>No saved workouts yet.</strong>
                    <p className="muted">
                      Your finished sessions will land here with a body-part hit
                      map.
                    </p>
                  </div>
                </div>
              ) : (
                lastWorkouts.map((workout) => {
                  const muscles = getTopMuscles(workout.exercises);
                  const totalSets = workout.exercises.reduce(
                    (acc, exercise) => acc + exercise.set_count,
                    0,
                  );
                  return (
                    <button
                      key={workout.id}
                      className="history-card history-card-button"
                      onClick={() => void openWorkoutDetail(workout.id)}
                    >
                      <div className="history-card-head">
                        <div>
                          <h3>{formatDateTime(workout.started_at)}</h3>
                          <p className="muted">
                            {formatSeconds(workout.duration_seconds)} •{" "}
                            {workout.exercises.length} exercises • {totalSets}{" "}
                            sets
                          </p>
                        </div>
                        <div className="history-chip-stack">
                          {workout.exercises.slice(0, 3).map((exercise) => (
                            <span
                              key={exercise.exercise_name}
                              className="history-chip"
                            >
                              {exercise.exercise_name}
                            </span>
                          ))}
                        </div>
                      </div>
                      <BodyMap muscles={muscles} />
                    </button>
                  );
                })
              )}
            </div>
          </article>

          <article className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Exercise memory</p>
                <h2>Recent lifts</h2>
                <p className="muted">
                  This is the shortlist you’ll search through first before
                  hitting MuscleWiki.
                </p>
              </div>
            </div>
            <div className="recent-exercise-grid">
              {recentExercises.slice(0, 12).map((exercise) => (
                <button
                  key={`${exercise.exercise_id}-${exercise.exercise_name}`}
                  className="recent-exercise-card"
                  onClick={() => {
                    setShowExerciseModal(true);
                    setExerciseQuery(exercise.exercise_name);
                  }}
                >
                  <strong>{exercise.exercise_name}</strong>
                  <span>
                    {exercise.primary_muscles.join(" • ") ||
                      "No muscle tags yet"}
                  </span>
                  <small>
                    Last done {formatDateTime(exercise.last_done_at)}
                  </small>
                </button>
              ))}
              {!recentExercises.length && (
                <div className="empty-state-panel">
                  <Search size={18} />
                  <div>
                    <strong>No recent lifts yet.</strong>
                    <p className="muted">
                      Once you finish a few sessions they’ll show up here for
                      fast reuse.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </article>
        </div>
      )}

      {showStartModal && (
        <div
          className="overlay-backdrop"
          onClick={() => setShowStartModal(false)}
        >
          <div className="overlay-card" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header spaced">
              <div>
                <p className="eyebrow">New workout</p>
                <h2>Pick a launch mode</h2>
              </div>
              <button
                className="icon-button"
                onClick={() => setShowStartModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-option-list">
              {starterOptions.map((option: StarterOption) => {
                const disabled = option.disabled ?? false;
                return (
                  <button
                    key={option.key}
                    className={`modal-option-card ${
                      disabled ? "modal-option-card-disabled" : ""
                    }`}
                    onClick={() => !disabled && startEmptyWorkout()}
                    disabled={disabled}
                  >
                    <strong>{option.label}</strong>
                    <span>{option.helper}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showExerciseModal && (
        <div
          className="overlay-backdrop"
          onClick={() => setShowExerciseModal(false)}
        >
          <div
            className="overlay-card overlay-card-large"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="panel-header spaced">
              <div>
                <p className="eyebrow">Add exercise</p>
                <h2>Recent first. MuscleWiki when needed.</h2>
                <p className="muted">
                  Type to filter recent lifts. Click search when you want fresh
                  results. Pick multiple at once.
                </p>
              </div>
              <button
                className="icon-button"
                onClick={() => setShowExerciseModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="search-toolbar-row">
              <div className="search-input-row">
                <Search size={16} />
                <input
                  value={exerciseQuery}
                  onChange={(e) => setExerciseQuery(e.target.value)}
                  placeholder="Search exercise name, muscle, equipment…"
                />
              </div>
              <button
                className="primary-button"
                onClick={() => void searchExercises()}
                disabled={searching || exerciseQuery.trim().length < 2}
              >
                <Search size={16} />{" "}
                {searching ? "Searching…" : "Search MuscleWiki"}
              </button>
              <button
                className="secondary-button"
                onClick={() => {
                  setSearchResults([]);
                  setSelectedExerciseKeys([]);
                }}
              >
                Show recent
              </button>
            </div>
            <div className="search-results-scroll">
              {modalExercises.map((exercise: any) => {
                const name = exercise.exercise_name ?? exercise.name;
                const muscles = exercise.primary_muscles ?? [];
                const helper = [
                  exercise.category,
                  exercise.difficulty,
                  exercise.force,
                ]
                  .filter(Boolean)
                  .join(" • ");
                const key = `${exercise.exercise_id ?? exercise.id}:${name}`;
                const selected = selectedExerciseKeys.includes(key);
                return (
                  <button
                    key={key}
                    className={`search-result-card ${
                      selected ? "search-result-card-selected" : ""
                    }`}
                    onClick={() => toggleExerciseSelection(exercise)}
                  >
                    <div>
                      <strong>{name}</strong>
                      <p>{muscles.join(" • ") || "No muscle tags yet"}</p>
                    </div>
                    <span>
                      {helper ||
                        ("last_done_at" in exercise
                          ? `Last done ${formatDateTime(exercise.last_done_at)}`
                          : "Ready to add")}
                    </span>
                  </button>
                );
              })}
              {!modalExercises.length && (
                <div className="empty-state-panel">
                  <Search size={18} />
                  <div>
                    <strong>No matches yet.</strong>
                    <p className="muted">
                      Try a broader query like curl, squat, row, press, or
                      lunge.
                    </p>
                  </div>
                </div>
              )}
            </div>
            <div
              className="panel-header spaced"
              style={{ marginTop: 16, marginBottom: 0 }}
            >
              <p className="muted">{selectedExerciseKeys.length} selected</p>
              <button
                className="primary-button"
                onClick={() => void addSelectedExercises()}
                disabled={!selectedExerciseKeys.length}
              >
                <Plus size={16} /> Add selected
              </button>
            </div>
          </div>
        </div>
      )}

      {exerciseInfo && (
        <div className="overlay-backdrop" onClick={() => setExerciseInfo(null)}>
          <div
            className="overlay-card overlay-card-large"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="panel-header spaced">
              <div>
                <p className="eyebrow">Exercise info</p>
                <h2>{exerciseInfo.name}</h2>
                <p className="muted">
                  {(exerciseInfo.primary_muscles ?? []).join(" • ") ||
                    "No muscle tags yet"}
                </p>
              </div>
              <button
                className="icon-button"
                onClick={() => setExerciseInfo(null)}
              >
                <X size={16} />
              </button>
            </div>
            {(exerciseInfo.videos ?? []).find((video) => video.url)?.url ? (
              <div className="panel compact-panel" style={{ marginBottom: 16 }}>
                <p className="metric-label">Demo video</p>
                <video
                  controls
                  playsInline
                  className="exercise-video"
                  src={`/api/musclewiki/media?url=${encodeURIComponent(
                    (exerciseInfo.videos ?? []).find((video) => video.url)
                      ?.url ?? "",
                  )}`}
                />
              </div>
            ) : null}
            <div className="stats-grid stats-grid-2">
              <div className="metric-card compact-panel">
                <p className="metric-label">Category</p>
                <h3>{exerciseInfo.category ?? "—"}</h3>
              </div>
              <div className="metric-card compact-panel">
                <p className="metric-label">Difficulty</p>
                <h3>{exerciseInfo.difficulty ?? "—"}</h3>
              </div>
            </div>
            <div className="panel compact-panel" style={{ marginTop: 16 }}>
              <p className="metric-label">Steps</p>
              <ol className="steps-list">
                {(exerciseInfo.steps ?? []).map((step, index) => (
                  <li key={`${index}-${step}`}>{step}</li>
                ))}
                {!(exerciseInfo.steps ?? []).length && (
                  <li>No step breakdown returned for this exercise yet.</li>
                )}
              </ol>
            </div>
          </div>
        </div>
      )}

      {workoutDetail && (
        <div
          className="overlay-backdrop"
          onClick={() => setWorkoutDetail(null)}
        >
          <div
            className="overlay-card overlay-card-large"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="panel-header spaced">
              <div>
                <p className="eyebrow">Workout detail</p>
                <h2>{formatDateTime(workoutDetail.started_at)}</h2>
                <p className="muted">
                  {formatSeconds(workoutDetail.duration_seconds)} •{" "}
                  {workoutDetail.exercises.length} exercises
                </p>
              </div>
              <button
                className="icon-button"
                onClick={() => setWorkoutDetail(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="exercise-stack">
              {workoutDetail.exercises.map((exercise) => (
                <div key={exercise.id} className="exercise-card">
                  <div className="exercise-card-header">
                    <div>
                      <h3>{exercise.exercise_name}</h3>
                      <p className="muted">
                        {exercise.primary_muscles.join(" • ") ||
                          "No muscle tags yet"}
                        {exercise.category ? ` • ${exercise.category}` : ""}
                      </p>
                    </div>
                    <span className="rest-chip">
                      <Clock3 size={14} />{" "}
                      {Math.floor(exercise.rest_seconds / 60)} min rest
                    </span>
                  </div>
                  <div className="exercise-set-table">
                    <div className="exercise-set-row exercise-set-head exercise-set-row-detail">
                      <span>Set</span>
                      <span>Weight</span>
                      <span>Reps</span>
                      <span>Done</span>
                      <span>Notes</span>
                    </div>
                    {exercise.sets.map((set) => (
                      <div
                        key={set.id}
                        className="exercise-set-row exercise-set-row-detail"
                      >
                        <span className="set-number">{set.set_number}</span>
                        <span className="previous-lift-chip">
                          {set.weight_kg ?? "—"} kg
                        </span>
                        <span className="previous-lift-chip">
                          {set.reps ?? "—"} reps
                        </span>
                        <span className="previous-lift-chip">
                          {set.is_completed ? "Done" : "Skipped"}
                        </span>
                        <span className="muted">{set.notes || "—"}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
