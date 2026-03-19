'use client';

import { useState } from 'react';
import { CheckCircle2, LogIn, MoonStar, Sparkles, SunMedium, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Surface } from '@/components/ui/surface';
import { useTheme } from '@/components/theme/theme-provider';
import { supabase } from '@/lib/supabase/client';

export function AuthScreen() {
  const { theme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage(null);
    setError(null);

    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;
        setMessage('Logged in. Opening your dashboard now.');
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
        });

        if (error) throw error;
        setMessage('Account created. Check your inbox if email verification is enabled.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Auth failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-orb auth-orb-primary" aria-hidden="true" />
      <div className="auth-orb auth-orb-secondary" aria-hidden="true" />
      <div className="auth-grid">
        <Surface className="auth-card auth-copy" tone="hero">
          <div className="auth-brand">
            <div className="brand-mark auth-brand-mark">
              <Sparkles size={18} />
            </div>
            <div>
              <p className="eyebrow">adaptive fitness system</p>
              <h1>One Day</h1>
            </div>
          </div>

          <div className="auth-copy-body">
            <h2 className="auth-title">A softer look. Same serious engine.</h2>
            <p className="muted auth-copy-text">
              Track the signal, spot the trend, and make better calls on food, training, and recovery without the usual guesswork.
            </p>
          </div>

          <div className="auth-feature-stack">
            {['Daily check-ins', 'Adaptive goals', 'Workout + nutrition loop'].map((item) => (
              <div key={item} className="auth-feature-row">
                <CheckCircle2 size={18} />
                <span>{item}</span>
              </div>
            ))}
          </div>

          <button type="button" className="theme-toggle auth-theme-toggle" onClick={toggleTheme}>
            <span className="theme-toggle-icon" aria-hidden="true">
              {theme === 'light' ? <MoonStar size={16} /> : <SunMedium size={16} />}
            </span>
            <span>{theme === 'light' ? 'Preview dark mode' : 'Back to light mode'}</span>
          </button>
        </Surface>

        <Surface className="auth-card auth-form-card">
          <div className="segmented-control auth-segmented" role="tablist" aria-label="Auth mode">
            <button
              className={`segment ${mode === 'login' ? 'segment-active' : ''}`}
              onClick={() => setMode('login')}
              type="button"
            >
              <LogIn size={16} />
              Login
            </button>
            <button
              className={`segment ${mode === 'signup' ? 'segment-active' : ''}`}
              onClick={() => setMode('signup')}
              type="button"
            >
              <UserPlus size={16} />
              Sign up
            </button>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            <div>
              <p className="eyebrow">{mode === 'login' ? 'Welcome back' : 'Create account'}</p>
              <h2>{mode === 'login' ? 'Login to continue' : 'Create your account'}</h2>
              <p className="muted">
                {mode === 'login'
                  ? 'Use your email and password to unlock your data.'
                  : 'Create the account first, then the system can start learning from your inputs.'}
              </p>
            </div>

            <label className="field-group field-group-full">
              <span>Email</span>
              <input
                className="field"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>

            <label className="field-group field-group-full">
              <span>Password</span>
              <input
                className="field"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={6}
              />
            </label>

            {message ? <p className="success-text">{message}</p> : null}
            {error ? <p className="error-text">{error}</p> : null}

            <Button className="auth-submit" disabled={loading} type="submit" fullWidth>
              {loading ? 'Processing…' : mode === 'login' ? 'Login' : 'Create account'}
            </Button>
          </form>
        </Surface>
      </div>
    </div>
  );
}
