import { supabase } from './supabase';

const SYNC_META_KEY = 'minty_sync_meta_v1';

export interface SyncMeta {
  lastSyncedAt: string | null;
  localUpdatedAt: string | null;
  dirty: boolean;
}

export function getSyncMeta(): SyncMeta {
  try {
    const raw = localStorage.getItem(SYNC_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        lastSyncedAt: parsed?.lastSyncedAt ?? null,
        localUpdatedAt: parsed?.localUpdatedAt ?? null,
        dirty: Boolean(parsed?.dirty)
      };
    }
  } catch {
    // ignore storage errors
  }
  return { lastSyncedAt: null, localUpdatedAt: null, dirty: false };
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
 * Strips device-local lock settings before syncing or exporting backups so a
 * PIN set on mobile never locks a user out of their desktop browser (or vice versa).
 */
export function stripLocalOnlyFields(state: Record<string, any>) {
  const profile = state?.profile ? { ...state.profile } : {};
  delete profile.appLockEnabled;
  delete profile.pinHash;
  return { ...state, profile };
}

/**
 * Preserves the current device's local lock settings when applying cloud state
 * or restoring a backup file.
 */
export function mergeCloudWithLocalLock(
  cloudData: Record<string, any>,
  localData: Record<string, any>,
  emptyState: Record<string, any>
) {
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

export async function pullCloudState(
  userId: string
): Promise<{ data: Record<string, any> | null; updatedAt: string | null; error?: string }> {
  if (!supabase) return { data: null, updatedAt: null, error: 'Cloud sync is not configured in this build.' };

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

export async function pushCloudState(
  userId: string,
  state: Record<string, any>
): Promise<{ updatedAt: string | null; error?: string }> {
  if (!supabase) return { updatedAt: null, error: 'Cloud sync is not configured in this build.' };
  if (state?.isDemo) return { updatedAt: null, error: 'Demo mode data is never synced to the cloud.' };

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
}): Promise<{ data: any; error?: string; code?: 'not_configured' | 'not_signed_in' | 'error' }> {
  if (!supabase) {
    return {
      data: null,
      code: 'not_configured',
      error: 'Live Minty AI is not configured in this build.'
    };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData?.session) {
    return {
      data: null,
      code: 'not_signed_in',
      error: 'Sign in under Settings → Cloud Sync to turn on live Minty AI.'
    };
  }

  const { data, error } = await supabase.functions.invoke('minty-chat', {
    body: payload
  });

  if (error) {
    return {
      data: null,
      code: 'error',
      error: 'Live Minty AI is temporarily unavailable (add GEMINI_API_KEY in Supabase Edge Function Secrets to enable it).'
    };
  }
  return { data };
}
