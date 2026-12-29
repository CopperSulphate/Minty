import { supabase } from './supabase';

const SYNC_META_KEY = 'minty_sync_meta_v1';

export interface SyncMeta {
  lastSyncedAt: string | null;
  localUpdatedAt: string | null;
}

export function getSyncMeta(): SyncMeta {
  try {
    const raw = localStorage.getItem(SYNC_META_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
  return { lastSyncedAt: null, localUpdatedAt: null };
}

export function setSyncMeta(patch: Partial<SyncMeta>) {
  try {
    const next = { ...getSyncMeta(), ...patch };
    localStorage.setItem(SYNC_META_KEY, JSON.stringify(next));
    return next;
  } catch {
    return getSyncMeta();
  }
}

/**
 * Strips device-local lock settings before syncing so a PIN set on mobile
 * never locks a user out of their desktop browser (or vice versa).
 */
export function stripLocalOnlyFields(state: Record<string, any>) {
  const profile = state?.profile ? { ...state.profile } : {};
  delete profile.appLockEnabled;
  delete profile.pinHash;
  return { ...state, profile };
}

/**
 * Preserves the current device's local lock settings when applying cloud state.
 */
export function mergeCloudWithLocalLock(cloudData: Record<string, any>, localData: Record<string, any>, emptyState: Record<string, any>) {
  const localProfile = localData?.profile ?? {};
  const cloudProfile = cloudData?.profile ?? {};
  return {
    ...emptyState,
    ...cloudData,
    profile: {
      ...emptyState.profile,
      ...cloudProfile,
      appLockEnabled: Boolean(localProfile.appLockEnabled),
      pinHash: localProfile.pinHash || ''
    }
  };
}

export async function pullCloudState(userId: string): Promise<{ data: Record<string, any> | null; updatedAt: string | null; error?: string }> {
  if (!supabase) return { data: null, updatedAt: null, error: 'Supabase not configured' };

  const { data, error } = await supabase
    .from('user_state')
    .select('data, updated_at')
    .eq('user_id', userId)
    .maybeSingle()
    .abortSignal(AbortSignal.timeout(10_000));

  if (error) return { data: null, updatedAt: null, error: error.message };
  if (!data) return { data: null, updatedAt: null };
  return { data: data.data as Record<string, any>, updatedAt: data.updated_at as string };
}

export async function pushCloudState(userId: string, state: Record<string, any>): Promise<{ updatedAt: string | null; error?: string }> {
  if (!supabase) return { updatedAt: null, error: 'Supabase not configured' };

  const sanitized = stripLocalOnlyFields(state);
  const { data, error } = await supabase
    .from('user_state')
    .upsert(
      {
        user_id: userId,
        data: sanitized,
        schema_version: state?.version || 3
      },
      { onConflict: 'user_id' }
    )
    .select('updated_at')
    .single()
    .abortSignal(AbortSignal.timeout(10_000));

  if (error) return { updatedAt: null, error: error.message };
  return { updatedAt: data?.updated_at ?? new Date().toISOString() };
}

export async function invokeMintyAi(payload: {
  systemInstruction: unknown;
  contents: unknown[];
  webSearch: boolean;
}): Promise<{ data: any; error?: string }> {
  if (!supabase) return { data: null, error: 'Supabase not configured' };

  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData?.session) {
    return { data: null, error: 'Sign in via Settings → Cloud Sync to use live Minty AI.' };
  }

  const { data, error } = await supabase.functions.invoke('minty-chat', {
    body: payload
  });

  if (error) return { data: null, error: error.message };
  return { data };
}
