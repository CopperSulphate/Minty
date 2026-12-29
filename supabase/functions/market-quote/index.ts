import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

const SYMBOL_RE = /^[A-Z0-9.\-^=]{1,20}$/i;
const YF_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; MintyApp/1.4; +https://github.com/CopperSulphate/Minty)',
  Accept: 'application/json'
};

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=300'
    }
  });
}

async function fetchYahoo(path: string, timeoutMs = 9000): Promise<Response> {
  const hosts = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];
  let lastErr: unknown = null;
  for (const host of hosts) {
    try {
      const res = await fetch(`${host}${path}`, {
        headers: YF_HEADERS,
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (res.ok) return res;
      lastErr = new Error(`Yahoo returned ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error('Unable to reach market data provider');
}

function toIsoDate(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  return d.toISOString().slice(0, 10);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  let body: { action?: string; query?: string; symbol?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400);
  }

  const action = String(body?.action || '').trim();

  if (action === 'search') {
    const query = String(body?.query || '').trim().slice(0, 60);
    if (query.length < 2) {
      return jsonResponse({ results: [] }, 200);
    }
    try {
      const res = await fetchYahoo(
        `/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=10&newsCount=0&listsCount=0`
      );
      const json = await res.json();
      const rawQuotes = Array.isArray(json?.quotes) ? json.quotes : [];
      const mapped = rawQuotes
        .filter((q: Record<string, unknown>) => typeof q?.symbol === 'string' && SYMBOL_RE.test(q.symbol))
        .map((q: Record<string, unknown>) => {
          const symbol = String(q.symbol);
          const exchange = String(q.exchDisp || q.exchange || '');
          return {
            symbol,
            name: String(q.longname || q.shortname || symbol),
            exchange,
            quoteType: String(q.quoteType || 'EQUITY')
          };
        })
        .sort((a: { symbol: string }, b: { symbol: string }) => {
          const score = (s: string) => (s.endsWith('.NS') ? 0 : s.endsWith('.BO') ? 1 : 2);
          return score(a.symbol) - score(b.symbol);
        })
        .slice(0, 8);

      return jsonResponse({ results: mapped }, 200);
    } catch {
      return jsonResponse({ error: 'Market search is temporarily unavailable.' }, 502);
    }
  }

  if (action === 'history') {
    const symbol = String(body?.symbol || '').trim().toUpperCase();
    if (!SYMBOL_RE.test(symbol)) {
      return jsonResponse({ error: 'Invalid ticker symbol.' }, 400);
    }
    try {
      const res = await fetchYahoo(
        `/v8/finance/chart/${encodeURIComponent(symbol)}?range=5y&interval=1d&includePrePost=false`
      );
      const json = await res.json();
      const result = json?.chart?.result?.[0];
      if (!result) {
        return jsonResponse({ error: `No chart data found for ${symbol}.` }, 404);
      }
      const meta = result.meta || {};
      const timestamps: number[] = Array.isArray(result.timestamp) ? result.timestamp : [];
      const closes: Array<number | null> = Array.isArray(result.indicators?.quote?.[0]?.close)
        ? result.indicators.quote[0].close
        : [];

      // Deduplicate by YYYY-MM-DD keeping latest valid close for each trading day
      const byDate = new Map<string, number>();
      for (let i = 0; i < timestamps.length; i++) {
        const ts = Number(timestamps[i]);
        const c = Number(closes[i]);
        if (Number.isFinite(ts) && Number.isFinite(c) && c > 0) {
          byDate.set(toIsoDate(ts), Number(c.toFixed(4)));
        }
      }

      const points = Array.from(byDate.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, price]) => ({ date, price }));

      if (points.length === 0) {
        return jsonResponse({ error: `No price history available for ${symbol}.` }, 404);
      }

      const lastPoint = points[points.length - 1];
      const prevPoint = points.length >= 2 ? points[points.length - 2] : null;
      const regularPrice = Number(meta.regularMarketPrice);
      const currentPrice = Number.isFinite(regularPrice) && regularPrice > 0 ? regularPrice : lastPoint.price;
      const prevClose = prevPoint ? prevPoint.price : Number(meta.chartPreviousClose) || currentPrice;
      const dayChange = currentPrice - prevClose;
      const dayChangePct = prevClose > 0 ? (dayChange / prevClose) * 100 : 0;

      // Ensure last point reflects regular market price if newer
      if (Math.abs(currentPrice - lastPoint.price) > 0.0001) {
        const marketTs = Number(meta.regularMarketTime);
        const marketDate = Number.isFinite(marketTs) && marketTs > 0 ? toIsoDate(marketTs) : lastPoint.date;
        if (marketDate === lastPoint.date) {
          points[points.length - 1] = { date: marketDate, price: Number(currentPrice.toFixed(4)) };
        } else if (marketDate > lastPoint.date) {
          points.push({ date: marketDate, price: Number(currentPrice.toFixed(4)) });
        }
      }

      return jsonResponse(
        {
          symbol: String(meta.symbol || symbol),
          name: String(meta.longName || meta.shortName || symbol),
          currency: String(meta.currency || 'INR'),
          exchange: String(meta.fullExchangeName || meta.exchangeName || ''),
          currentPrice: Number(currentPrice.toFixed(4)),
          prevClose: Number(prevClose.toFixed(4)),
          dayChange: Number(dayChange.toFixed(4)),
          dayChangePct: Number(dayChangePct.toFixed(4)),
          asOf: points[points.length - 1].date,
          points
        },
        200
      );
    } catch {
      return jsonResponse({ error: `Could not fetch market history for ${symbol}.` }, 502);
    }
  }

  return jsonResponse({ error: 'Unsupported action. Use "search" or "history".' }, 400);
});
