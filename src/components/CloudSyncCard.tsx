import React, { useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface CloudSyncCardProps {
  ui: any;
  user: any;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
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
  const [busy, setBusy] = useState(false);

  if (!isSupabaseConfigured || !supabase) {
    return (
      <div className={`p-4 rounded-2xl space-y-1.5 ${ui.surface}`}>
        <p className="text-xs font-extrabold">Supabase Cloud Sync</p>
        <p className={`text-[11px] leading-relaxed ${ui.muted}`}>
          Running in local-only mode. Add <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
          <code className="font-mono">VITE_SUPABASE_PUBLISHABLE_KEY</code> to <code className="font-mono">.env</code> to
          enable free sync between desktop &amp; Android plus live Minty AI.
        </p>
      </div>
    );
  }

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) {
      showToast('Enter email and a 6+ character password', 'error');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        showToast('Account created! Check email if confirmation is enabled.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        showToast('Signed in — syncing Minty');
      }
      setPassword('');
    } catch (err: any) {
      showToast(err?.message || 'Authentication failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await supabase.auth.signOut();
      showToast('Signed out (local data kept on this device)');
    } finally {
      setBusy(false);
    }
  };

  if (user) {
    return (
      <div className={`p-4 rounded-2xl space-y-3 ${ui.surface}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-extrabold">Supabase Cloud Sync</p>
            <p className={`text-[11px] truncate ${ui.muted}`}>{user.email}</p>
            <p className={`text-[10px] mt-0.5 ${ui.muted}`}>
              {syncStatus === 'syncing'
                ? 'Syncing...'
                : syncStatus === 'error'
                ? 'Sync paused — offline or error'
                : lastSyncedAt
                ? `Last synced ${new Date(lastSyncedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`
                : 'Ready to sync'}
            </p>
          </div>
          <button
            onClick={handleSignOut}
            disabled={busy}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold ${ui.outflowBg}`}
          >
            Sign Out
          </button>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onSyncNow}
            disabled={syncStatus === 'syncing'}
            className={`flex-1 py-2 rounded-xl text-xs ${ui.cta}`}
          >
            Push Backup
          </button>
          <button
            onClick={onPullNow}
            disabled={syncStatus === 'syncing'}
            className={`flex-1 py-2 rounded-xl text-xs font-bold border ${ui.border}`}
          >
            Pull Cloud
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`p-4 rounded-2xl space-y-2.5 ${ui.surface}`}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-extrabold">Supabase Cloud Sync (Optional)</p>
        <div className="flex gap-1 text-[10px] font-bold">
          <button
            type="button"
            onClick={() => setMode('signin')}
            className={`px-2 py-0.5 rounded-full ${mode === 'signin' ? ui.cta : ui.muted}`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('signup')}
            className={`px-2 py-0.5 rounded-full ${mode === 'signup' ? ui.cta : ui.muted}`}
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
          className={`w-full px-3 py-2 rounded-xl text-xs ${ui.input}`}
        />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password (min 6 chars)"
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          className={`w-full px-3 py-2 rounded-xl text-xs ${ui.input}`}
        />
        <button type="submit" disabled={busy} className={`w-full py-2 rounded-xl text-xs ${ui.cta}`}>
          {busy ? 'Please wait...' : mode === 'signup' ? 'Create Free Account & Sync' : 'Sign In & Sync'}
        </button>
      </form>
    </div>
  );
}
