/**
 * Optional Bring-Your-Own Gemini API key support (device-local only).
 * Sent in x-goog-api-key header (never in URL query string).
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
      contents: payload.contents.slice(-12),
      generationConfig: { maxOutputTokens: 1200 }
    };
    if (payload.webSearch) {
      body.tools = [{ google_search: {} }];
    }
    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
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

export async function testByokGeminiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
  const trimmed = apiKey.trim();
  if (!trimmed) return { ok: false, message: 'Paste a key first.' };
  const res = await invokeByokGemini(trimmed, {
    systemInstruction: { parts: [{ text: 'Reply with OK.' }] },
    contents: [{ role: 'user', parts: [{ text: 'ping' }] }],
    webSearch: false
  });
  if (res.error) return { ok: false, message: res.error };
  return { ok: true, message: 'API key works!' };
}
