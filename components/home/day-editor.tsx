'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Save, ShieldCheck, Trophy, TriangleAlert } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { addDays, dayRange, todayLocalDate } from '@/lib/date';
import type { DailyFormState } from '@/lib/types';

const emptyState = (date: string): DailyFormState => ({
  date,
  weightKg: '',
  steps: '',
  sleepStart: '',
  sleepEnd: '',
  calories: '',
  protein: '',
  carbs: '',
  fat: '',
});

export function DayEditor() {
  const [selectedDate, setSelectedDate] = useState(todayLocalDate());
  const [form, setForm] = useState<DailyFormState>(emptyState(todayLocalDate()));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [completedFields, setCompletedFields] = useState(0);
  const [streak, setStreak] = useState(0);
  const [yesterdayMissing, setYesterdayMissing] = useState<string[]>([]);

  useEffect(() => {
    void loadDay(selectedDate);
  }, [selectedDate]);

  const subtitle = useMemo(() => {
    return new Intl.DateTimeFormat('en', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date(`${selectedDate}T12:00:00`));
  }, [selectedDate]);

  const completionPercent = Math.round((completedFields / 2) * 100);
  const rewardCopy =
    completedFields === 2
      ? 'Check-in complete. Nice. You closed the loop for this day.'
      : completedFields === 1
        ? 'One more thing and you lock today in.'
        : 'Start the daily check-in and earn today’s streak.';

  async function loadDay(date: string) {
    setLoading(true);
    setMessage(null);
    setError(null);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;
      if (!user) throw new Error('You need to be signed in before loading metrics data.');

      const range = dayRange(date);

      const [weightResult, stepsResult] = await Promise.all([
        supabase
          .from('weight_logs')
          .select('id, weight_kg, recorded_at')
          .eq('user_id', user.id)
          .gte('recorded_at', range.startIso)
          .lte('recorded_at', range.endIso)
          .order('recorded_at', { ascending: false })
          .limit(1),
        supabase
          .from('step_logs')
          .select('steps, log_date')
          .eq('user_id', user.id)
          .eq('log_date', date)
          .maybeSingle(),
      ]);

      if (weightResult.error) throw weightResult.error;
      if (stepsResult.error) throw stepsResult.error;

      const next = emptyState(date);

      if (weightResult.data?.[0]) {
        next.weightKg = String(weightResult.data[0].weight_kg);
      }
      if (stepsResult.data) {
        next.steps = String(stepsResult.data.steps);
      }

      setForm(next);
      setCompletedFields(getCompletionCount(next));
      await Promise.all([loadYesterdayReminder(user.id, date), loadStreak(user.id)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load the selected day.');
      const next = emptyState(date);
      setForm(next);
      setCompletedFields(getCompletionCount(next));
    } finally {
      setLoading(false);
    }
  }

  async function loadYesterdayReminder(userId: string, date: string) {
    const yesterday = addDays(date, -1);
    const range = dayRange(yesterday);

    const [weightResult, stepsResult] = await Promise.all([
      supabase
        .from('weight_logs')
        .select('id')
        .eq('user_id', userId)
        .gte('recorded_at', range.startIso)
        .lte('recorded_at', range.endIso)
        .limit(1),
      supabase.from('step_logs').select('steps').eq('user_id', userId).eq('log_date', yesterday).maybeSingle(),
    ]);

    const missing: string[] = [];
    if (!weightResult.data?.length) missing.push('weight');
    if (!stepsResult.data) missing.push('steps');
    setYesterdayMissing(missing);
  }

  async function loadStreak(userId: string) {
    let current = todayLocalDate();
    let nextStreak = 0;

    for (let i = 0; i < 21; i += 1) {
      const range = dayRange(current);
      const [weightResult, stepsResult] = await Promise.all([
        supabase
          .from('weight_logs')
          .select('id')
          .eq('user_id', userId)
          .gte('recorded_at', range.startIso)
          .lte('recorded_at', range.endIso)
          .limit(1),
        supabase.from('step_logs').select('steps').eq('user_id', userId).eq('log_date', current).maybeSingle(),
      ]);

      const complete = Boolean(weightResult.data?.length && stepsResult.data);
      if (!complete) break;
      nextStreak += 1;
      current = addDays(current, -1);
    }

    setStreak(nextStreak);
  }

  async function saveDay() {
    setSaving(true);
    setMessage(null);
    setError(null);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;
      if (!user) throw new Error('You need to be signed in before saving metrics data.');

      const range = dayRange(form.date);

      if (form.weightKg) {
        await supabase
          .from('weight_logs')
          .delete()
          .eq('user_id', user.id)
          .gte('recorded_at', range.startIso)
          .lte('recorded_at', range.endIso);

        const { error } = await supabase.from('weight_logs').insert({
          user_id: user.id,
          weight_kg: Number(form.weightKg),
          recorded_at: new Date(`${form.date}T08:00:00`).toISOString(),
        });

        if (error) throw error;
      }

      if (form.steps) {
        const { error } = await supabase.from('step_logs').upsert(
          {
            user_id: user.id,
            log_date: form.date,
            steps: Number(form.steps),
          },
          { onConflict: 'user_id,log_date' },
        );

        if (error) throw error;
      }

      const nextCompleted = getCompletionCount(form);
      setCompletedFields(nextCompleted);
      setMessage(nextCompleted === 2 ? 'Daily check-in complete. Streak energy secured.' : 'Saved. Finish the missing fields to complete your daily check-in.');
      await Promise.all([loadDay(form.date), loadStreak(user.id)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saving failed.');
    } finally {
      setSaving(false);
    }
  }

  function updateField<K extends keyof DailyFormState>(field: K, value: DailyFormState[K]) {
    setForm((current) => {
      const next = { ...current, [field]: value };
      setCompletedFields(getCompletionCount(next));
      return next;
    });
  }

  return (
    <section className="grid-shell">
      <div className="panel compact-panel">
        <div className="date-controls-top">
          <button className="ghost-button" onClick={() => setSelectedDate(addDays(selectedDate, -1))}>
            <ChevronLeft size={16} /> Prev
          </button>

          <label className="date-field-wrap" aria-label="Select date">
            <CalendarDays size={16} />
            <input
              className="date-input-inline"
              type="date"
              value={selectedDate}
              onChange={(event) => setSelectedDate(event.target.value)}
            />
          </label>

          <button className="ghost-button" onClick={() => setSelectedDate(addDays(selectedDate, 1))}>
            Next <ChevronRight size={16} />
          </button>
        </div>
      </div>

      <div className="panel hero-panel">
        <div className="panel-header spaced">
          <div>
            <p className="eyebrow">Home</p>
            <h2>Daily check in</h2>
                      </div>
          <div className="date-pill">
            <CalendarDays size={16} />
            <span>{subtitle}</span>
          </div>
        </div>

        {yesterdayMissing.length > 0 && selectedDate === todayLocalDate() ? (
          <div className="alert-banner warning-banner">
            <TriangleAlert size={18} />
            <div>
              <strong>You haven’t filled in all your data from yesterday.</strong>
              <p className="muted alert-copy">Missing: {yesterdayMissing.join(', ')}.</p>
            </div>
          </div>
        ) : null}

        <div className="checkin-grid">
          <div className="reward-card">
            <div className="reward-badge">
              <Trophy size={18} />
              <span>{streak} day streak</span>
            </div>
            <h3>{completionPercent}% complete</h3>
            <p className="muted">{rewardCopy}</p>
            <div className="progress-track" aria-hidden="true">
              <div className="progress-fill" style={{ width: `${completionPercent}%` }} />
            </div>
          </div>

          <div className="checklist-row">
            <StatusChip label="Weight" done={Boolean(form.weightKg)} />
            <StatusChip label="Steps" done={Boolean(form.steps)} />
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Entry</p>
            <h3>Body basics</h3>
          </div>
        </div>

        <div className="form-grid">
          <label className="field-group">
            <span>Weight (kg)</span>
            <input
              className="field"
              type="number"
              step="0.1"
              placeholder="82.4"
              value={form.weightKg}
              onChange={(event) => updateField('weightKg', event.target.value)}
            />
          </label>

          <label className="field-group">
            <span>Steps</span>
            <input
              className="field"
              type="number"
              inputMode="numeric"
              placeholder="9500"
              value={form.steps}
              onChange={(event) => updateField('steps', event.target.value)}
            />
          </label>
        </div>
      </div>

      <div className="panel footer-panel success-panel">
        <div>
          <p className="eyebrow">Status</p>
          {loading ? <p className="muted">Loading selected date…</p> : <p className="muted">Ready for edits.</p>}
          {message ? <p className="success-text">{message}</p> : null}
          {error ? <p className="error-text">{error}</p> : null}
        </div>

        <button className="primary-button save-button" disabled={saving || loading} onClick={saveDay}>
          <Save size={16} />
          {saving ? 'Saving…' : completedFields === 2 ? 'Update completed check-in' : 'Save check-in'}
        </button>
      </div>
    </section>
  );
}

function getCompletionCount(state: DailyFormState) {
  let count = 0;
  if (state.weightKg) count += 1;
  if (state.steps) count += 1;
  return count;
}

function StatusChip({ label, done }: { label: string; done: boolean }) {
  return (
    <div className={`status-chip ${done ? 'status-chip-done' : ''}`}>
      <ShieldCheck size={16} />
      <span>{done ? `${label} logged` : `${label} missing`}</span>
    </div>
  );
}
