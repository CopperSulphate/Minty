import React, { useEffect, useMemo, useState } from 'react';
import {
  MarketSeries,
  PERIOD_KEYS,
  PeriodKey,
  computePeriodReturns,
  fetchHoldingSeries,
  formatSignedPct,
  formatUnitPrice,
  holdingMarketKey,
  sliceSeriesForPeriod
} from '../lib/marketData';
import { invokeMintyAi } from '../lib/cloudSync';
import { getByokGeminiKey, invokeByokGemini } from '../lib/byokAi';

interface Holding {
  id: string;
  name: string;
  type: string;
  investedAmount: number;
  currentValue: number;
  isPledged?: boolean;
  symbol?: string;
  schemeCode?: string | number;
  units?: number;
  exchange?: string;
}

interface HoldingDetailModalProps {
  ui: Record<string, string>;
  holding: Holding;
  initialSeries: MarketSeries | null;
  onSeriesLoaded: (series: MarketSeries) => void;
  onClose: () => void;
  onEdit: (holding: Holding) => void;
  hideBalances: boolean;
  formatINR: (val: number, hide?: boolean) => string;
}

interface SentimentState {
  loading: boolean;
  text: string;
  sources: Array<{ uri: string; title?: string }>;
  error: string;
}

function formatShortDate(iso: string): string {
  if (!iso || iso.length < 10) return iso;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: y !== new Date().getFullYear() ? '2-digit' : undefined });
}

function HoldingPriceChart({
  points,
  positive,
  currency,
  hideBalances,
  ui
}: {
  points: Array<{ date: string; price: number }>;
  positive: boolean;
  currency: string;
  hideBalances: boolean;
  ui: Record<string, string>;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (points.length < 2) {
    return (
      <div className={`h-44 rounded-2xl flex items-center justify-center text-xs ${ui.surface} ${ui.muted}`}>
        Not enough price history for this timeframe yet.
      </div>
    );
  }

  const w = 560;
  const h = 190;
  const padL = 8;
  const padR = 8;
  const padT = 18;
  const padB = 26;
  const prices = points.map((p) => p.price);
  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const span = Math.max(maxP - minP, minP * 0.005, 0.01);

  const coords = points.map((p, i) => {
    const x = padL + (i / (points.length - 1)) * (w - padL - padR);
    const y = padT + (1 - (p.price - minP) / span) * (h - padT - padB);
    return { x, y, ...p };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(h - padB).toFixed(1)} L${coords[0].x.toFixed(1)},${(h - padB).toFixed(1)} Z`;

  const stroke = positive ? '#1E8A63' : '#C94A48';
  const fillId = positive ? 'mintyPricePos' : 'mintyPriceNeg';
  const active = hoverIdx !== null && coords[hoverIdx] ? coords[hoverIdx] : coords[coords.length - 1];

  const handleMove = (clientX: number, rect: DOMRect) => {
    const rel = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const idx = Math.round(rel * (coords.length - 1));
    setHoverIdx(idx);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-xs tabular-nums px-1">
        <span className={`font-bold ${ui.muted}`}>{formatShortDate(active.date)}</span>
        <span className="font-extrabold">{formatUnitPrice(active.price, currency, hideBalances)}</span>
      </div>
      <div
        className={`rounded-2xl p-2 select-none touch-pan-y ${ui.surface}`}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="w-full h-44 block cursor-crosshair"
          onMouseMove={(e) => handleMove(e.clientX, e.currentTarget.getBoundingClientRect())}
          onTouchMove={(e) => {
            if (e.touches[0]) handleMove(e.touches[0].clientX, e.currentTarget.getBoundingClientRect());
          }}
        >
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill={`url(#${fillId})`} />
          <path d={linePath} fill="none" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <line
            x1={active.x}
            x2={active.x}
            y1={padT}
            y2={h - padB}
            stroke={stroke}
            strokeOpacity="0.35"
            strokeDasharray="3 3"
          />
          <circle cx={active.x} cy={active.y} r="4.5" fill={stroke} stroke="#ffffff" strokeWidth="1.5" />
          <text x={padL} y={h - 6} fontSize="10" fill="currentColor" opacity="0.55">
            {formatShortDate(points[0].date)}
          </text>
          <text x={w - padR} y={h - 6} fontSize="10" fill="currentColor" opacity="0.55" textAnchor="end">
            {formatShortDate(points[points.length - 1].date)}
          </text>
        </svg>
      </div>
    </div>
  );
}

export function HoldingDetailModal({
  ui,
  holding,
  initialSeries,
  onSeriesLoaded,
  onClose,
  onEdit,
  hideBalances,
  formatINR
}: HoldingDetailModalProps) {
  const [series, setSeries] = useState<MarketSeries | null>(initialSeries);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [period, setPeriod] = useState<PeriodKey>('1Y');
  const [sentiment, setSentiment] = useState<SentimentState>({
    loading: false,
    text: '',
    sources: [],
    error: ''
  });

  const marketKey = holdingMarketKey(holding);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    if (!marketKey) return;
    setLoadingQuote(true);
    setQuoteError('');
    fetchHoldingSeries(holding, false).then(({ series: loaded, error }) => {
      if (!active) return;
      if (loaded) {
        setSeries(loaded);
        onSeriesLoaded(loaded);
      }
      if (error && !loaded) setQuoteError(error);
      setLoadingQuote(false);
    });
    return () => {
      active = false;
    };
  }, [marketKey, holding.id]);

  const returnsMap = useMemo(() => computePeriodReturns(series), [series]);
  const activeReturn = returnsMap[period];
  const chartPoints = useMemo(() => sliceSeriesForPeriod(series?.points || [], period), [series, period]);
  const isPositive = activeReturn ? activeReturn.change >= 0 : (series?.dayChange || 0) >= 0;

  const units = Number(holding.units) || 0;
  const computedCurrent = series && units > 0 ? units * series.currentPrice : Number(holding.currentValue) || 0;
  const totalPnl = computedCurrent - (Number(holding.investedAmount) || 0);
  const totalPnlPct = holding.investedAmount > 0 ? (totalPnl / holding.investedAmount) * 100 : null;
  const avgBuy = units > 0 && holding.investedAmount > 0 ? holding.investedAmount / units : null;
  const dayMoveINR = series && units > 0 ? series.dayChange * units : null;

  const refreshQuote = async () => {
    if (!marketKey || loadingQuote) return;
    setLoadingQuote(true);
    setQuoteError('');
    const { series: loaded, error } = await fetchHoldingSeries(holding, true);
    if (loaded) {
      setSeries(loaded);
      onSeriesLoaded(loaded);
    }
    if (error) setQuoteError(error);
    setLoadingQuote(false);
  };

  const fetchSentiment = async () => {
    if (sentiment.loading) return;
    setSentiment({ loading: true, text: '', sources: [], error: '' });
    try {
      const label = holding.symbol
        ? `${holding.name} (${holding.symbol})`
        : holding.schemeCode
        ? `${holding.name} mutual fund (AMFI scheme ${holding.schemeCode})`
        : `${holding.name} (${holding.type}, India)`;

      const retSummary = PERIOD_KEYS.map((k) => {
        const r = returnsMap[k];
        return r ? `${k}: ${formatSignedPct(r.pct)}` : null;
      })
        .filter(Boolean)
        .join(', ');

      const sysPrompt = [
        'You are Minty, a calm, balanced Indian personal finance research assistant.',
        'Summarize recent news, analyst takes, key risks, and public internet sentiment about the requested stock or mutual fund using Google Search.',
        'Use concise bullet sections: **Recent Highlights**, **Bullish Views**, **Key Risks / Concerns**, and **Overall Internet Sentiment** (1 line: Positive / Mixed / Cautious with brief reason).',
        'Do not give personalized buy/sell recommendations. End with a single brief line: "Not financial advice — for research only."'
      ].join('\n');

      const userPrompt = `Summarize how ${label} is doing recently, what people and analysts are saying about it online, and key developments to watch.${retSummary ? ` Known recent returns: ${retSummary}.` : ''}`;

      const byokKey = getByokGeminiKey();
      const payload = {
        systemInstruction: { parts: [{ text: sysPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        webSearch: true
      };

      const { data: json, error: fnErr } = byokKey
        ? await invokeByokGemini(byokKey, payload)
        : await invokeMintyAi(payload);

      if (fnErr || !json) {
        setSentiment({
          loading: false,
          text: '',
          sources: [],
          error: fnErr || 'Could not load sentiment right now.'
        });
        return;
      }

      const candidate = json.candidates?.[0];
      const text =
        candidate?.content?.parts
          ?.map((p: { text?: string }) => p.text)
          .filter(Boolean)
          .join('\n') || 'No summary was returned.';
      const chunks = candidate?.groundingMetadata?.groundingChunks || [];
      const sources = chunks
        .map((c: { web?: { uri?: string; title?: string } }) => c.web)
        .filter((w: { uri?: string } | undefined): w is { uri: string; title?: string } =>
          Boolean(w && typeof w.uri === 'string' && /^https?:\/\//i.test(w.uri))
        )
        .slice(0, 5);

      setSentiment({ loading: false, text, sources, error: '' });
    } catch {
      setSentiment({
        loading: false,
        text: '',
        sources: [],
        error: 'Unable to fetch internet sentiment right now.'
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${holding.name} details`}
    >
      <div
        className={`w-full sm:max-w-2xl max-h-[90dvh] overflow-y-auto minty-modal-scroll rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-5 shadow-2xl ${ui.card}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${ui.surface}`}>{holding.type}</span>
              {(holding.symbol || holding.schemeCode) && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${ui.surface}`}>
                  {holding.symbol || `AMFI ${holding.schemeCode}`}
                </span>
              )}
              {series?.exchange && (
                <span className={`text-[10px] ${ui.muted}`}>{series.exchange}</span>
              )}
            </div>
            <h2 className="text-lg font-extrabold mt-1 leading-tight">{holding.name}</h2>
            {series && (
              <div className="flex flex-wrap items-baseline gap-2 mt-1 tabular-nums">
                <span className="text-xl font-extrabold">
                  {formatUnitPrice(series.currentPrice, series.currency, hideBalances)}
                </span>
                <span className={`text-xs font-bold ${series.dayChange >= 0 ? ui.accentText : ui.outflowText}`}>
                  {series.dayChange >= 0 ? '+' : ''}
                  {formatUnitPrice(series.dayChange, series.currency, hideBalances)} ({formatSignedPct(series.dayChangePct)}) today
                </span>
                <span className={`text-[10px] ${ui.muted}`}>as of {formatShortDate(series.asOf)}</span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {marketKey && (
              <button
                onClick={refreshQuote}
                disabled={loadingQuote}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold ${ui.surface} disabled:opacity-50`}
                title="Refresh quote"
              >
                {loadingQuote ? 'Refreshing...' : '↻ Refresh'}
              </button>
            )}
            <button
              onClick={() => {
                onClose();
                onEdit(holding);
              }}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold ${ui.surface}`}
            >
              Edit
            </button>
            <button
              onClick={onClose}
              aria-label="Close details"
              className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${ui.surface}`}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Position summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
          <div className={`rounded-2xl p-3 ${ui.surface}`}>
            <p className={`text-[10px] ${ui.muted}`}>Current Value</p>
            <p className="text-sm font-extrabold mt-0.5">{formatINR(computedCurrent, hideBalances)}</p>
          </div>
          <div className={`rounded-2xl p-3 ${ui.surface}`}>
            <p className={`text-[10px] ${ui.muted}`}>Invested</p>
            <p className="text-sm font-extrabold mt-0.5">{formatINR(holding.investedAmount, hideBalances)}</p>
          </div>
          <div className={`rounded-2xl p-3 ${ui.surface}`}>
            <p className={`text-[10px] ${ui.muted}`}>Total P&amp;L</p>
            <p className={`text-sm font-extrabold mt-0.5 ${totalPnl >= 0 ? ui.accentText : ui.outflowText}`}>
              {totalPnl >= 0 ? '+' : ''}
              {formatINR(totalPnl, hideBalances)}
              {totalPnlPct !== null && !hideBalances ? ` (${formatSignedPct(totalPnlPct)})` : ''}
            </p>
          </div>
          <div className={`rounded-2xl p-3 ${ui.surface}`}>
            <p className={`text-[10px] ${ui.muted}`}>{dayMoveINR !== null ? "Today's Move" : units > 0 ? 'Units / Avg' : 'Units'}</p>
            {dayMoveINR !== null ? (
              <p className={`text-sm font-extrabold mt-0.5 ${dayMoveINR >= 0 ? ui.accentText : ui.outflowText}`}>
                {dayMoveINR >= 0 ? '+' : ''}
                {formatINR(dayMoveINR, hideBalances)}
              </p>
            ) : (
              <p className="text-sm font-extrabold mt-0.5">
                {units > 0 ? `${units} · ${avgBuy ? formatUnitPrice(avgBuy, series?.currency || 'INR', hideBalances) : '—'}` : '—'}
              </p>
            )}
          </div>
        </div>

        {/* Period Returns & Chart */}
        {!marketKey ? (
          <div className={`rounded-2xl p-4 text-xs space-y-2 ${ui.surface}`}>
            <p className="font-bold">Link a live ticker or mutual fund scheme</p>
            <p className={ui.muted}>
              Tap <strong>Edit</strong> and search for this stock (e.g. <code>ADANIPOWER.NS</code>) or mutual fund scheme to unlock daily gain/loss tracking and 1D–5Y performance charts.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {quoteError && (
              <div className={`rounded-2xl px-3.5 py-2 text-xs ${ui.amberBadge}`}>{quoteError}</div>
            )}

            {/* 1D · 3D · 1W · 1M · 1Y · 3Y · 5Y Chips */}
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 tabular-nums">
              {PERIOD_KEYS.map((key) => {
                const r = returnsMap[key];
                const selected = period === key;
                const pos = r ? r.pct >= 0 : true;
                return (
                  <button
                    key={key}
                    onClick={() => setPeriod(key)}
                    className={`rounded-2xl px-2 py-2 text-center transition border ${
                      selected ? `${ui.cta} border-transparent` : `${ui.surface} ${ui.border}`
                    }`}
                  >
                    <p className={`text-[10px] font-bold ${selected ? 'opacity-90' : ui.muted}`}>{key}</p>
                    <p
                      className={`text-[11px] font-extrabold mt-0.5 ${
                        selected ? '' : r ? (pos ? ui.accentText : ui.outflowText) : ui.muted
                      }`}
                    >
                      {r ? formatSignedPct(r.pct) : loadingQuote ? '…' : '—'}
                    </p>
                  </button>
                );
              })}
            </div>

            {series ? (
              <HoldingPriceChart
                points={chartPoints}
                positive={isPositive}
                currency={series.currency}
                hideBalances={hideBalances}
                ui={ui}
              />
            ) : loadingQuote ? (
              <div className={`h-44 rounded-2xl flex items-center justify-center text-xs ${ui.surface} ${ui.muted}`}>
                Loading price history…
              </div>
            ) : null}

            <p className={`text-[10px] ${ui.muted}`}>
              {series?.kind === 'mf'
                ? 'Source: AMFI / mfapi.in (end-of-day NAV, published once per business day).'
                : 'Source: Delayed / end-of-day market data (not live intraday broker feeds).'}
            </p>
          </div>
        )}

        {/* AI News & Internet Sentiment */}
        <div className={`rounded-2xl p-4 space-y-3 border ${ui.border} ${ui.surface}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-extrabold">News &amp; Internet Sentiment</p>
              <p className={`text-[11px] ${ui.muted}`}>
                Live web-grounded summary of recent news, analyst takes, and public sentiment
              </p>
            </div>
            <button
              onClick={fetchSentiment}
              disabled={sentiment.loading}
              className={`px-4 py-2 rounded-full text-xs font-bold ${ui.cta} disabled:opacity-60`}
            >
              {sentiment.loading ? 'Searching web…' : sentiment.text ? '↻ Refresh Summary' : '✨ Summarize Sentiment'}
            </button>
          </div>

          {sentiment.error && (
            <p className={`text-xs ${ui.outflowText}`}>{sentiment.error}</p>
          )}

          {sentiment.text && (
            <div className="space-y-3 text-xs leading-relaxed whitespace-pre-wrap">
              <div>{sentiment.text}</div>
              {sentiment.sources.length > 0 && (
                <div className={`pt-2 border-t ${ui.border}`}>
                  <p className={`text-[10px] font-bold uppercase tracking-wider mb-1.5 ${ui.muted}`}>Sources</p>
                  <div className="flex flex-wrap gap-1.5">
                    {sentiment.sources.map((src, i) => (
                      <a
                        key={`${src.uri}-${i}`}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-full underline decoration-dotted ${ui.card}`}
                      >
                        {src.title ? src.title.slice(0, 38) : `Source ${i + 1}`} ↗
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
