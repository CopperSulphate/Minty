/**
 * Optional Bring-Your-Own Gemini API key support (device-local only).
 * Never synced to Supabase cloud and never committed to source control.
 */
const BYOK_STORAGE_KEY = 'minty_byok_gemini_key_v1';

export function getByokGeminiKey(): string {
  try {
    return (localStorage.getItem(BYOK_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setByokGeminiKey(key: string) {
  try {
    const trimmed = key.trim();
    if (trimmed) localStorage.setItem(BYOK_STORAGE_KEY, trimmed);
    else localStorage.removeItem(BYOK_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function invokeByokGemini(
  apiKey: string,
  payload: { systemInstruction: unknown; contents: unknown[]; webSearch: boolean }
): Promise<{ data: any; error?: string }> {
  try {
    const body: Record<string, unknown> = {
      systemInstruction: payload.systemInstruction,
      contents: payload.contents.slice(-12)
    };
    if (payload.webSearch) {
      body.tools = [{ google_search: {} }];
    }
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000)
      }
    );
    if (!res.ok) {
      return { data: null, error: `Your Gemini API key returned status ${res.status}.` };
    }
    const data = await res.json();
    return { data };
  } catch {
    return { data: null, error: 'Could not reach Gemini with your saved API key.' };
  }
}
