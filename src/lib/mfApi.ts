/**
 * Free, zero-auth Indian Mutual Fund NAV lookup via api.mfapi.in.
 */
export interface MfSchemeResult {
  schemeCode: number;
  schemeName: string;
}

export async function searchMutualFunds(query: string): Promise<MfSchemeResult[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  const res = await fetch(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(q)}`, {
    signal: AbortSignal.timeout(8_000)
  });
  if (!res.ok) return [];
  const list = await res.json();
  return Array.isArray(list) ? list.slice(0, 8) : [];
}

export async function fetchLatestNav(schemeCode: number | string): Promise<{ nav: number; date: string; name: string } | null> {
  const res = await fetch(`https://api.mfapi.in/mf/${encodeURIComponent(String(schemeCode))}`, {
    signal: AbortSignal.timeout(8_000)
  });
  if (!res.ok) return null;
  const json = await res.json();
  const latest = json?.data?.[0];
  const nav = Number(latest?.nav);
  if (!Number.isFinite(nav) || nav <= 0) return null;
  return {
    nav,
    date: String(latest?.date || ''),
    name: String(json?.meta?.scheme_name || '')
  };
}
