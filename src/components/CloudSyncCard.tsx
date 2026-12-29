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
    <div className={`p-4 rounded-2xl space-y-2.5 ${ui.surface}`}>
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
        <button type="submit" disabled={busy} className={`w-full py-2.5 rounded-xl text-xs disabled:opacity-50 ${ui.cta}`}>
          {busy ? 'Please wait...' : mode === 'signup' ? 'Create Free Account & Sync' : 'Sign In & Sync'}
        </button>
      </form>
    </div>
  );
}
