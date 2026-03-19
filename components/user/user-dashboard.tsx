'use client';

import { useEffect, useState } from 'react';
import { LogOut, Mail, MoonStar, Palette, Ruler, Save, SunMedium, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SectionHeading } from '@/components/ui/section-heading';
import { Surface } from '@/components/ui/surface';
import { useTheme } from '@/components/theme/theme-provider';
import { supabase } from '@/lib/supabase/client';

export function UserDashboard() {
  const { theme, setTheme } = useTheme();
  const [email, setEmail] = useState('');
  const [height, setHeight] = useState('');
  const [age, setAge] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void loadUser();
  }, []);

  async function loadUser() {
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;
      if (!user) throw new Error('You need to be signed in to see the user tab.');
      setEmail(user.email ?? '');

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('height_cm, age')
        .eq('id', user.id)
        .maybeSingle();

      if (profileError) throw profileError;

      setHeight(profile?.height_cm ? String(profile.height_cm) : '');
      setAge(profile?.age ? String(profile.age) : '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load user data.');
    } finally {
      setLoading(false);
    }
  }

  async function saveProfile() {
    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;
      if (!user) throw new Error('You need to be signed in to update your profile.');

      const { error: upsertError } = await supabase.from('profiles').upsert({
        id: user.id,
        height_cm: height.trim() === '' ? null : Number(height),
        age: age.trim() === '' ? null : Number(age),
      });

      if (upsertError) throw upsertError;
      setMessage('Profile updated. Theme included. Clean.');
      await loadUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
  }

  return (
    <section className="grid-shell">
      <Surface tone="hero" className="hero-panel">
        <SectionHeading
          eyebrow="User settings"
          title="Profile, theme, and account access"
          description="This is the control room for your identity, physical profile, and app appearance."
        />
        {error ? <p className="error-text">{error}</p> : null}
        {message ? <p className="success-text">{message}</p> : null}
      </Surface>

      <div className="stats-grid stats-grid-3">
        <div className="metric-card">
          <div className="metric-icon"><Mail size={18} /></div>
          <div>
            <p className="metric-label">Email</p>
            <h3>{loading ? 'Loading…' : email || '--'}</h3>
            <p className="muted">Your signed-in account</p>
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-icon"><Ruler size={18} /></div>
          <div>
            <p className="metric-label">Height</p>
            <h3>{loading ? 'Loading…' : height ? `${height} cm` : '--'}</h3>
            <p className="muted">Used for body composition math</p>
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-icon"><UserRound size={18} /></div>
          <div>
            <p className="metric-label">Age</p>
            <h3>{loading ? 'Loading…' : age || '--'}</h3>
            <p className="muted">Helps with baseline estimates</p>
          </div>
        </div>
      </div>

      <div className="two-col-grid">
        <Surface>
          <SectionHeading
            eyebrow="Edit profile"
            title="Keep the core stats current"
            description="Better input means less fake precision later in analysis and goal suggestions."
          />

          <div className="form-grid">
            <label className="field-group">
              <span>Height (cm)</span>
              <input
                className="field"
                type="number"
                inputMode="decimal"
                value={height}
                onChange={(event) => setHeight(event.target.value)}
                placeholder="182"
              />
            </label>

            <label className="field-group">
              <span>Age</span>
              <input
                className="field"
                type="number"
                inputMode="numeric"
                value={age}
                onChange={(event) => setAge(event.target.value)}
                placeholder="29"
              />
            </label>
          </div>

          <div className="panel-actions">
            <Button className="save-button" onClick={saveProfile} disabled={saving || loading}>
              <Save size={16} />
              {saving ? 'Saving…' : 'Save profile'}
            </Button>
          </div>
        </Surface>

        <Surface>
          <SectionHeading
            eyebrow="Appearance"
            title="Material You, your way"
            description="Light mode is the default. Dark mode is here when you want the room to chill out."
          />

          <div className="theme-choice-grid">
            <button
              type="button"
              className={`theme-choice-card ${theme === 'light' ? 'theme-choice-card-active' : ''}`}
              onClick={() => setTheme('light')}
            >
              <div className="theme-choice-preview theme-choice-preview-light" aria-hidden="true" />
              <div>
                <strong><SunMedium size={16} /> Light</strong>
                <p className="muted">Warm tonal surfaces with the full Material You palette.</p>
              </div>
            </button>

            <button
              type="button"
              className={`theme-choice-card ${theme === 'dark' ? 'theme-choice-card-active' : ''}`}
              onClick={() => setTheme('dark')}
            >
              <div className="theme-choice-preview theme-choice-preview-dark" aria-hidden="true" />
              <div>
                <strong><MoonStar size={16} /> Dark</strong>
                <p className="muted">Same system, lower light, still soft and readable.</p>
              </div>
            </button>
          </div>

          <div className="theme-info-pill">
            <Palette size={16} />
            <span>Saved locally on this device.</span>
          </div>
        </Surface>
      </div>

      <Surface className="footer-panel">
        <div>
          <p className="eyebrow">Session</p>
          <p className="muted">Use this page to manage account basics and visual settings.</p>
        </div>
        <Button variant="outlined" onClick={handleSignOut}>
          <LogOut size={16} />
          Log out
        </Button>
      </Surface>
    </section>
  );
}
