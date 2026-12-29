import React, { useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface CloudSyncCardProps {
  ui: any;
  user: any;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error' | 'conflict';
  lastSyncedAt: string | null;
  onSyncNow: () => void;
  onPullNow: () => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.88-3c-1.07.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.11-6.7-4.95H1.29v3.1A12 12 0 0 0 12 24Z" />
    <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.29a12 12 0 0 0 0 10.8l4.01-3.1Z" />
    <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.6l4.01 3.1C6.24 6.86 8.88 4.75 12 4.75Z" />
  </svg>
);

const GithubIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.11.78-.25.78-.55v-1.94c-3.2.69-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.13v3.16c0 .31.21.67.79.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
  </svg>
);

const AppleIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path d="M16.36 12.64c-.02-2.27 1.85-3.36 1.94-3.42-1.06-1.55-2.71-1.76-3.29-1.78-1.4-.14-2.74.83-3.45.83-.72 0-1.82-.81-2.99-.79-1.54.02-2.96.9-3.75 2.28-1.6 2.77-.41 6.87 1.15 9.12.76 1.1 1.67 2.34 2.86 2.29 1.15-.05 1.58-.74 2.97-.74 1.38 0 1.77.74 2.99.72 1.24-.02 2.02-1.12 2.78-2.23.88-1.28 1.24-2.52 1.26-2.58-.03-.01-2.45-.94-2.47-3.7ZM14.12 5.95c.63-.77 1.06-1.83.94-2.9-.91.04-2.02.61-2.67 1.37-.58.67-1.1 1.76-.96 2.8 1.02.08 2.06-.51 2.69-1.27Z" />
  </svg>
);

export function CloudSyncCard({
  ui,
  user,
  syncStatus,
  lastSyncedAt,
  onSyncNow,
  onPullNow,
  showToast
}: CloudSyncCardProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [inlineErr, setInlineErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<'google' | 'github' | 'apple' | null>(null);

  if (!isSupabaseConfigured || !supabase) {
    return (
      <div className={`p-4 rounded-2xl space-y-1.5 ${ui.surface}`}>
        <p className="text-xs font-extrabold">Cloud Sync</p>
        <p className={`text-[11px] leading-relaxed ${ui.muted}`}>
          Cloud sync isn&apos;t configured in this build. Your data stays safely stored on this device.
        </p>
      </div>
    );
  }

  const handleOAuth = async (provider: 'google' | 'github' | 'apple') => {
    setInlineErr('');
    setOauthBusy(provider);
    try {
      const redirectTo =
        typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : undefined;
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo }
      });
      if (error) throw error;
    } catch (err: any) {
      const label = provider === 'google' ? 'Google' : provider === 'github' ? 'GitHub' : 'Apple';
      const raw = err?.message || '';
      const msg = raw.toLowerCase().includes('not enabled') || raw.toLowerCase().includes('unsupported provider')
        ? `${label} sign-in isn't enabled yet. Turn it on in Supabase Authentication → Providers.`
        : raw || `Could not sign in with ${label}.`;
      setInlineErr(msg);
      showToast(msg, 'error');
      setOauthBusy(null);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlineErr('');
    if (!email.trim() || password.length < 6) {
      const msg = 'Enter a valid email and a 6+ character password.';
      setInlineErr(msg);
      showToast(msg, 'error');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        showToast('Account created! Check your email if confirmation is required.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        showToast('Signed in — checking cloud backup');
      }
      setPassword('');
    } catch (err: any) {
      const msg = err?.message || 'Could not sign in. Please try again.';
      setInlineErr(msg);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await supabase.auth.signOut();
      showToast('Signed out (your data stays on this device)');
    } finally {
      setBusy(false);
    }
  };

  if (user) {
    return (
      <div className={`p-4 rounded-2xl space-y-3 ${ui.surface}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-extrabold">Cloud Sync</p>
            <p className={`text-[11px] truncate ${ui.muted}`}>{user.email}</p>
            <p className={`text-[10px] mt-0.5 ${syncStatus === 'conflict' ? ui.amberText : ui.muted}`}>
              {syncStatus === 'syncing'
                ? 'Syncing...'
                : syncStatus === 'conflict'
                ? 'Both devices changed — choose Back up now or Restore from cloud.'
                : syncStatus === 'error'
                ? 'Sync paused — check your connection.'
                : lastSyncedAt
                ? `Last synced ${new Date(lastSyncedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`
                : 'Ready to sync'}
            </p>
          </div>
          <button
            onClick={handleSignOut}
            disabled={busy}
            className={`px-3 py-2 rounded-xl text-[11px] font-bold disabled:opacity-50 ${ui.outflowBg}`}
          >
            Sign Out
          </button>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onSyncNow}
            disabled={syncStatus === 'syncing'}
            className={`flex-1 py-2.5 rounded-xl text-xs disabled:opacity-50 ${ui.cta}`}
          >
            Back up now
          </button>
          <button
            onClick={onPullNow}
            disabled={syncStatus === 'syncing'}
            className={`flex-1 py-2.5 rounded-xl text-xs font-bold border disabled:opacity-50 ${ui.border}`}
          >
            Restore from cloud
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`p-4 rounded-2xl space-y-3 ${ui.surface}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-extrabold">Cloud Sync (Optional)</p>
        <div className="flex gap-1 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setInlineErr('');
            }}
            className={`px-3 py-1.5 rounded-full ${mode === 'signin' ? ui.cta : ui.muted}`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setInlineErr('');
            }}
            className={`px-3 py-1.5 rounded-full ${mode === 'signup' ? ui.cta : ui.muted}`}
          >
            Create
          </button>
        </div>
      </div>

      {/* Social OAuth providers */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { id: 'google' as const, label: 'Google', icon: <GoogleIcon /> },
          { id: 'github' as const, label: 'GitHub', icon: <GithubIcon /> },
          { id: 'apple' as const, label: 'Apple', icon: <AppleIcon /> }
        ].map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={busy || oauthBusy !== null}
            onClick={() => handleOAuth(p.id)}
            className={`py-2.5 px-2 rounded-xl text-[11px] font-bold border flex items-center justify-center gap-1.5 transition disabled:opacity-50 ${ui.border} ${
              ui.isDark ? 'bg-[#0E2B21] hover:border-[#7EE2B8]' : 'bg-white hover:border-[#0F3D2E]'
            }`}
          >
            {p.icon}
            <span>{oauthBusy === p.id ? '...' : p.label}</span>
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <div className={`h-px flex-1 ${ui.isDark ? 'bg-[#1E493A]' : 'bg-[#D7E2D4]'}`} />
        <span className={`text-[10px] font-semibold uppercase tracking-wider ${ui.muted}`}>or with email</span>
        <div className={`h-px flex-1 ${ui.isDark ? 'bg-[#1E493A]' : 'bg-[#D7E2D4]'}`} />
      </div>

      <form onSubmit={handleAuth} className="space-y-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          className={`w-full px-3 py-2.5 rounded-xl text-xs ${ui.input}`}
        />
        <div className="relative">
          <input
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min 6 characters)"
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            className={`w-full px-3 py-2.5 pr-14 rounded-xl text-xs ${ui.input}`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className={`absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold px-1.5 py-1 ${ui.muted}`}
          >
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>
        {inlineErr && <p className={`text-[11px] font-semibold ${ui.outflowText}`}>{inlineErr}</p>}
        <button type="submit" disabled={busy || oauthBusy !== null} className={`w-full py-2.5 rounded-xl text-xs disabled:opacity-50 ${ui.cta}`}>
          {busy ? 'Please wait...' : mode === 'signup' ? 'Create Free Account & Sync' : 'Sign In & Sync'}
        </button>
      </form>
    </div>
  );
}
