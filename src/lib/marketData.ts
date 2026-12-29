/**
 * Unified market data layer for Minty v1.4.0.
 * - Indian Mutual Funds: direct zero-auth fetch from https://api.mfapi.in
 * - Stocks & ETFs (NSE/BSE & global): proxied via free Supabase Edge Function `market-quote`
 * - Local caching with TTL keeps refreshes instant and respects free-tier limits.
 */

export type PeriodKey = '1D' | '3D' | '1W' | '1M' | '1Y' | '3Y' | '5Y';
export const PERIOD_KEYS: PeriodKey[] = ['1D', '3D', '1W', '1M', '1Y', '3Y', '5Y'];

export interface PricePoint {
  date: string; // YYYY-MM-DD
  price: number;
}

export interface MarketSeries {
  key: string; // "mf:122639" or "stock:ADANIPOWER.NS"
  kind: 'mf' | 'stock';
  symbolOrCode: string;
  name: string;
  exchange?: string;
  currency: string;
  currentPrice: number;
  prevClose: number;
  dayChange: number;
  dayChangePct: number;
  asOf: string; // YYYY-MM-DD
  fetchedAt: number; // epoch ms
  points: PricePoint[];
}

export interface StockSearchResult {
  symbol: string;
  name: string;
  exchange: string;
  quoteType: string;
}

export interface PeriodReturn {
  period: PeriodKey;
  change: number;
  pct: number;
  startDate: string;
  startPrice: number;
  endDate: string;
  endPrice: number;
}

const CACHE_KEY = 'minty_quote_cache_v1';
const STOCK_TTL_MS = 15 * 60 * 1000; // 15 min
const MF_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MAX_CACHED_ITEMS = 25;

function getEdgeUrl(): { url: string; apiKey: string } | null {
  const url = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const apiKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
  if (!url || !apiKey || url.includes('YOUR_PROJECT_REF')) return null;
  return { url, apiKey };
}

function readCache(): Record<string, MarketSeries> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function downsampleForCache(points: PricePoint[]): PricePoint[] {
  // Keep every daily point in the last 45 days; thin older points slightly if > 420 total
  if (points.length <= 420) return points;
  const recentCutoff = points.length - 45;
  const older = points.slice(0, recentCutoff);
  const recent = points.slice(recentCutoff);
  const step = Math.ceil(older.length / 360);
  const thinned: PricePoint[] = [];
  for (let i = 0; i < older.length; i += step) {
    thinned.push(older[i]);
  }
  if (older.length > 0 && thinned[thinned.length - 1]?.date !== older[older.length - 1].date) {
    thinned.push(older[older.length - 1]);
  }
  return [...thinned, ...recent];
}

function writeCacheEntry(series: MarketSeries) {
  try {
    const cache = readCache();
    cache[series.key] = { ...series, points: downsampleForCache(series.points) };
    const entries = Object.entries(cache).sort((a, b) => (b[1]?.fetchedAt || 0) - (a[1]?.fetchedAt || 0));
    const trimmed = Object.fromEntries(entries.slice(0, MAX_CACHED_ITEMS));
    localStorage.setItem(CACHE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}

export function getCachedSeries(key: string): MarketSeries | null {
  const cache = readCache();
  return cache[key] || null;
}

export function holdingMarketKey(inv: {
  type?: string;
  symbol?: string;
  schemeCode?: string | number;
}): string | null {
  if (inv?.schemeCode !== undefined && inv?.schemeCode !== null && String(inv.schemeCode).trim()) {
    return `mf:${String(inv.schemeCode).trim()}`;
  }
  if (inv?.symbol && String(inv.symbol).trim()) {
    return `stock:${String(inv.symbol).trim().toUpperCase()}`;
  }
  return null;
}

function ddMmYyyyToIso(d: string): string {
  const parts = d.split('-');
  if (parts.length !== 3) return d;
  return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
}

export async function searchStockSymbols(query: string): Promise<StockSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const cfg = getEdgeUrl();
  if (!cfg) return [];
  try {
    const res = await fetch(`${cfg.url}/functions/v1/market-quote`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.apiKey
      },
      body: JSON.stringify({ action: 'search', query: q }),
      signal: AbortSignal.timeout(9_000)
    });
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json?.results) ? json.results : [];
  } catch {
    return [];
  }
}

export async function fetchStockSeries(
  symbol: string,
  force = false
): Promise<{ series: MarketSeries | null; error?: string }> {
  const sym = symbol.trim().toUpperCase();
  if (!sym) return { series: null, error: 'Missing ticker symbol.' };
  const key = `stock:${sym}`;
  const cached = getCachedSeries(key);
  if (!force && cached && Date.now() - cached.fetchedAt < STOCK_TTL_MS) {
    return { series: cached };
  }

  const cfg = getEdgeUrl();
  if (!cfg) {
    return { series: cached, error: 'Live stock quotes are not configured in this build.' };
  }

  try {
    const res = await fetch(`${cfg.url}/functions/v1/market-quote`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.apiKey
      },
      body: JSON.stringify({ action: 'history', symbol: sym }),
      signal: AbortSignal.timeout(12_000)
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !Array.isArray(json?.points) || json.points.length === 0) {
      return { series: cached, error: json?.error || `Could not fetch quote for ${sym}.` };
    }
    const series: MarketSeries = {
      key,
      kind: 'stock',
      symbolOrCode: String(json.symbol || sym),
      name: String(json.name || sym),
      exchange: String(json.exchange || ''),
      currency: String(json.currency || 'INR'),
      currentPrice: Number(json.currentPrice),
      prevClose: Number(json.prevClose),
      dayChange: Number(json.dayChange),
      dayChangePct: Number(json.dayChangePct),
      asOf: String(json.asOf || json.points[json.points.length - 1].date),
      fetchedAt: Date.now(),
      points: json.points
    };
    writeCacheEntry(series);
    return { series };
  } catch {
    return { series: cached, error: `Could not reach market data for ${sym}.` };
  }
}

export async function fetchMutualFundSeries(
  schemeCode: string | number,
  force = false
): Promise<{ series: MarketSeries | null; error?: string }> {
  const code = String(schemeCode).trim();
  if (!code) return { series: null, error: 'Missing scheme code.' };
  const key = `mf:${code}`;
  const cached = getCachedSeries(key);
  if (!force && cached && Date.now() - cached.fetchedAt < MF_TTL_MS) {
    return { series: cached };
  }

  try {
    const res = await fetch(`https://api.mfapi.in/mf/${encodeURIComponent(code)}`, {
      signal: AbortSignal.timeout(12_000)
    });
    if (!res.ok) {
      return { series: cached, error: `NAV API returned ${res.status}.` };
    }
    const json = await res.json();
    const rawList: Array<{ date?: string; nav?: string }> = Array.isArray(json?.data) ? json.data : [];
    const cutoffDate = new Date();
    cutoffDate.setFullYear(cutoffDate.getFullYear() - 5);
    cutoffDate.setDate(cutoffDate.getDate() - 20);
    const cutoffIso = cutoffDate.toISOString().slice(0, 10);

    const points: PricePoint[] = [];
    for (const row of rawList) {
      const nav = Number(row?.nav);
      const iso = row?.date ? ddMmYyyyToIso(String(row.date)) : '';
      if (!iso || !Number.isFinite(nav) || nav <= 0) continue;
      if (iso < cutoffIso && points.length > 5) break; // mfapi.in is newest-first
      points.push({ date: iso, price: Number(nav.toFixed(4)) });
    }
    points.sort((a, b) => a.date.localeCompare(b.date));
    if (points.length === 0) {
      return { series: cached, error: 'No NAV history available for this fund.' };
    }

    const latest = points[points.length - 1];
    const prev = points.length >= 2 ? points[points.length - 2] : latest;
    const dayChange = latest.price - prev.price;
    const dayChangePct = prev.price > 0 ? (dayChange / prev.price) * 100 : 0;

    const series: MarketSeries = {
      key,
      kind: 'mf',
      symbolOrCode: code,
      name: String(json?.meta?.scheme_name || `Scheme ${code}`),
      exchange: String(json?.meta?.fund_house || 'Mutual Fund'),
      currency: 'INR',
      currentPrice: latest.price,
      prevClose: prev.price,
      dayChange: Number(dayChange.toFixed(4)),
      dayChangePct: Number(dayChangePct.toFixed(4)),
      asOf: latest.date,
      fetchedAt: Date.now(),
      points
    };
    writeCacheEntry(series);
    return { series };
  } catch {
    return { series: cached, error: 'Could not reach api.mfapi.in right now.' };
  }
}

export async function fetchHoldingSeries(
  inv: { symbol?: string; schemeCode?: string | number },
  force = false
): Promise<{ series: MarketSeries | null; error?: string }> {
  if (inv?.schemeCode !== undefined && inv?.schemeCode !== null && String(inv.schemeCode).trim()) {
    return fetchMutualFundSeries(inv.schemeCode, force);
  }
  if (inv?.symbol && String(inv.symbol).trim()) {
    return fetchStockSeries(inv.symbol, force);
  }
  return { series: null, error: 'Not linked to a live ticker or mutual fund scheme.' };
}

function shiftIsoDays(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function findPointOnOrBefore(points: PricePoint[], targetIso: string): PricePoint | null {
  let candidate: PricePoint | null = null;
  for (let i = 0; i < points.length; i++) {
    if (points[i].date <= targetIso) candidate = points[i];
    else break;
  }
  return candidate;
}

const PERIOD_DAYS: Record<PeriodKey, number> = {
  '1D': 1,
  '3D': 3,
  '1W': 7,
  '1M': 30,
  '1Y': 365,
  '3Y': 1095,
  '5Y': 1825
};

export function computePeriodReturns(series: MarketSeries | null): Record<PeriodKey, PeriodReturn> {
  const empty: Record<PeriodKey, PeriodReturn> = {
    '1D': null,
    '3D': null,
    '1W': null,
    '1M': null,
    '1Y': null,
    '3Y': null,
    '5Y': null
  };
  if (!series || series.points.length === 0) return empty;
  const pts = series.points;
  const end = pts[pts.length - 1];
  const endPrice = series.currentPrice;

  // 1D: exact previous trading day close -> current price
  if (series.prevClose > 0) {
    empty['1D'] = {
      period: '1D',
      change: endPrice - series.prevClose,
      pct: ((endPrice - series.prevClose) / series.prevClose) * 100,
      startDate: pts.length >= 2 ? pts[pts.length - 2].date : end.date,
      startPrice: series.prevClose,
      endDate: end.date,
      endPrice
    };
  }

  const others: PeriodKey[] = ['3D', '1W', '1M', '1Y', '3Y', '5Y'];
  for (const period of others) {
    const days = PERIOD_DAYS[period];
    const targetIso = shiftIsoDays(end.date, -days);
    let start = findPointOnOrBefore(pts, targetIso);

    // Allow minor tolerance for 1Y/3Y/5Y around weekends/holidays or slightly younger funds
    if (!start && days >= 365 && pts.length >= 2) {
      const firstDate = Date.parse(pts[0].date);
      const targetTime = Date.parse(targetIso);
      if (Number.isFinite(firstDate) && Number.isFinite(targetTime) && Math.abs(firstDate - targetTime) <= 20 * 86400_000) {
        start = pts[0];
      }
    }
    if (start && start.price > 0) {
      empty[period] = {
        period,
        change: endPrice - start.price,
        pct: ((endPrice - start.price) / start.price) * 100,
        startDate: start.date,
        startPrice: start.price,
        endDate: end.date,
        endPrice
      };
    }
  }
  return empty;
}

export function sliceSeriesForPeriod(points: PricePoint[], period: PeriodKey): PricePoint[] {
  if (!points || points.length === 0) return [];
  if (period === '1D') {
    // Show last 5 trading days for visual clarity of the daily move
    return points.slice(-Math.min(5, points.length));
  }
  if (period === '3D') {
    return points.slice(-Math.min(7, points.length));
  }
  const endDate = points[points.length - 1].date;
  const target = shiftIsoDays(endDate, -PERIOD_DAYS[period]);
  const sliced = points.filter((p) => p.date >= target);
  if (sliced.length >= 2) return sliced;
  return points.slice(-Math.min(2, points.length));
}

export function formatUnitPrice(price: number, currency = 'INR', hide = false): string {
  if (hide) return currency === 'USD' ? '$•••' : '₹•••';
  if (!Number.isFinite(price)) return '—';
  const sign = price < 0 ? '-' : '';
  const symbol = currency === 'USD' ? '$' : '₹';
  return `${sign}${symbol}${Math.abs(price).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: Math.abs(price) < 100 ? 3 : 2
  })}`;
}

export function formatSignedPct(pct: number | null | undefined): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return '—';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}
