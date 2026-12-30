import React, { useEffect, useMemo, useState } from 'react';
import {
  MarketSeries,
  fetchHoldingSeries,
  formatSignedPct,
  getCachedSeries,
  searchStockSymbols
} from '../lib/marketData';
import { searchMutualFunds } from '../lib/mfApi';
import {
  buildMultiStockSipBacktest,
  getHoldingColor,
  getInvestedColor,
  getTotalColor
} from '../lib/portfolioMath';
import { MultiLineSeries, MultiLineTimelineChart } from './MultiLineTimelineChart';

interface BacktestBasketItem {
  id: string;
  kind: 'stock' | 'mf';
  symbolOrCode: string;
  name: string;
  exchange?: string;
  monthlyAmount: number;
}

const STORAGE_KEY = 'minty_sip_backtest_v1';

const SAMPLE_BASKET: BacktestBasketItem[] = [
  { id: 'stock:ADANIPOWER.NS', kind: 'stock', symbolOrCode: 'ADANIPOWER.NS', name: 'Adani Power Ltd', exchange: 'NSE', monthlyAmount: 2000 },
  { id: 'stock:RELIANCE.NS', kind: 'stock', symbolOrCode: 'RELIANCE.NS', name: 'Reliance Industries', exchange: 'NSE', monthlyAmount: 2000 },
  { id: 'stock:NIFTYBEES.NS', kind: 'stock', symbolOrCode: 'NIFTYBEES.NS', name: 'Nippon India ETF Nifty BeES', exchange: 'NSE', monthlyAmount: 1000 }
];

interface SipBacktestPanelProps {
  ui: Record<string, string>;
  isDark: boolean;
  hideBalances: boolean;
  formatINR: (val: number, hide?: boolean) => string;
  formatShortINR: (val: number, hide?: boolean) => string;
}

function loadSavedBasket(): { items: BacktestBasketItem[]; years: 1 | 3 | 5 } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const years = parsed?.years === 1 || parsed?.years === 3 || parsed?.years === 5 ? parsed.years : 3;
      const items = Array.isArray(parsed?.items) ? parsed.items.slice(0, 8) : [];
      return { items, years };
    }
  } catch {
    // ignore storage errors
  }
  return { items: [], years: 3 };
}

export function SipBacktestPanel({
  ui,
  isDark,
  hideBalances,
  formatINR,
  formatShortINR
}: SipBacktestPanelProps) {
  const saved = useMemo(() => loadSavedBasket(), []);
  const [basket, setBasket] = useState<BacktestBasketItem[]>(saved.items);
  const [years, setYears] = useState<1 | 3 | 5>(saved.years);
  const [chartMode, setChartMode] = useState<'value' | 'pct'>('value');
  const [searchKind, setSearchKind] = useState<'stock' | 'mf'>('stock');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Array<{ kind: 'stock' | 'mf'; id: string; name: string; sub: string; exchange?: string }>>([]);
  const [searchError, setSearchError] = useState('');
  const [loadingMap, setLoadingMap] = useState<Record<string, boolean>>({});
  const [errorMap, setErrorMap] = useState<Record<string, string>>({});
  const [quotes, setQuotes] = useState<Record<string, MarketSeries>>(() => {
    const init: Record<string, MarketSeries> = {};
    saved.items.forEach((it) => {
      const c = getCachedSeries(it.id);
      if (c) init[it.id] = c;
    });
    return init;
  });

  // Persist basket & timeframe locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ items: basket, years }));
    } catch {
      // ignore storage errors
    }
  }, [basket, years]);

  // Fetch missing historical series automatically when basket changes
  useEffect(() => {
    let active = true;
    basket.forEach((it) => {
      if (quotes[it.id] || loadingMap[it.id]) return;
      setLoadingMap((prev) => ({ ...prev, [it.id]: true }));
      const req = it.kind === 'mf' ? { schemeCode: it.symbolOrCode } : { symbol: it.symbolOrCode };
      fetchHoldingSeries(req, false).then(({ series, error }) => {
        if (!active) return;
        setLoadingMap((prev) => ({ ...prev, [it.id]: false }));
        if (series) {
          setQuotes((prev) => ({ ...prev, [it.id]: series }));
          setErrorMap((prev) => ({ ...prev, [it.id]: '' }));
        } else if (error) {
          setErrorMap((prev) => ({ ...prev, [it.id]: error }));
        }
      });
    });
    return () => {
      active = false;
    };
  }, [basket.map((b) => b.id).join('|')]);

  const runSearch = async () => {
    const q = query.trim();
    if (q.length < 2) {
      setSearchError('Type at least 2 characters (e.g. Adani Power, TCS, Parag Parikh).');
      return;
    }
    setSearching(true);
    setSearchError('');
    setResults([]);
    try {
      if (searchKind === 'mf') {
        const res = await searchMutualFunds(q);
        setResults(res.map((r) => ({ kind: 'mf', id: String(r.schemeCode), name: r.schemeName, sub: `AMFI ${r.schemeCode}`, exchange: 'Mutual Fund' })));
        if (res.length === 0) setSearchError('No mutual funds matched.');
      } else {
        const res = await searchStockSymbols(q);
        setResults(res.map((r) => ({ kind: 'stock', id: r.symbol, name: r.name, sub: `${r.symbol} · ${r.exchange}`, exchange: r.exchange })));
        if (res.length === 0) setSearchError('No stocks or ETFs matched.');
      }
    } catch {
      setSearchError('Search is temporarily unavailable.');
    } finally {
      setSearching(false);
    }
  };

  const addItem = (r: { kind: 'stock' | 'mf'; id: string; name: string; exchange?: string }) => {
    const key = `${r.kind}:${r.id}`;
    setResults([]);
    setQuery('');
    setSearchError('');
    if (basket.some((b) => b.id === key)) return;
    if (basket.length >= 8) {
      setSearchError('Compare up to 8 stocks or funds at a time.');
      return;
    }
    setBasket((prev) => [
      ...prev,
      {
        id: key,
        kind: r.kind,
        symbolOrCode: r.id,
        name: r.name,
        exchange: r.exchange,
        monthlyAmount: 2000
      }
    ]);
  };

  const updateAmount = (id: string, raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, '');
    const amt = Math.min(500_000, Math.max(0, Number(cleaned) || 0));
    setBasket((prev) => prev.map((b) => (b.id === id ? { ...b, monthlyAmount: amt } : b)));
  };

  const removeItem = (id: string) => {
    setBasket((prev) => prev.filter((b) => b.id !== id));
  };

  const totalMonthlySip = basket.reduce((sum, b) => sum + (Number(b.monthlyAmount) || 0), 0);

  const backtest = useMemo(() => {
    const inputs = basket
      .filter((b) => Boolean(quotes[b.id]) && b.monthlyAmount > 0)
      .map((b) => ({
        id: b.id,
        name: b.name,
        symbolOrCode: b.symbolOrCode,
        kind: b.kind,
        monthlyAmount: b.monthlyAmount,
        series: quotes[b.id]
      }));
    return buildMultiStockSipBacktest(inputs, years);
  }, [basket, quotes, years]);

  const chartSeries: MultiLineSeries[] = useMemo(() => {
    if (!backtest) return [];
    const totalColor = getTotalColor(isDark);
    const invColor = getInvestedColor(isDark);
    if (chartMode === 'pct') {
      const totalPctValues = backtest.totalValueSeries.map((v, i) => {
        const inv = backtest.totalInvestedSeries[i];
        return inv > 0 ? Number((((v - inv) / inv) * 100).toFixed(2)) : 0;
      });
      return [
        {
          id: '__total__',
          label: 'Total Portfolio',
          color: totalColor,
          values: totalPctValues,
          kind: 'total' as const,
          defaultVisible: true
        },
        ...backtest.items.map((it, idx) => ({
          id: it.id,
          label: it.symbolOrCode,
          color: getHoldingColor(idx, isDark),
          values: it.valuesINR.map((v, i) => {
            const inv = it.investedINR[i];
            return inv > 0 ? Number((((v - inv) / inv) * 100).toFixed(2)) : 0;
          }),
          kind: 'holding' as const,
          defaultVisible: idx < 4
        }))
      ];
    }
    return [
      {
        id: '__total__',
        label: 'Total Portfolio',
        color: totalColor,
        values: backtest.totalValueSeries,
        kind: 'total' as const,
        defaultVisible: true
      },
      {
        id: '__invested__',
        label: 'Total Invested',
        color: invColor,
        values: backtest.totalInvestedSeries,
        kind: 'invested' as const,
        defaultVisible: true
      },
      ...backtest.items.map((it, idx) => ({
        id: it.id,
        label: it.symbolOrCode,
        color: getHoldingColor(idx, isDark),
        values: it.valuesINR,
        kind: 'holding' as const,
        defaultVisible: idx < 4
      }))
    ];
  }, [backtest, chartMode, isDark]);

  const anyLoading = basket.some((b) => loadingMap[b.id]);

  return (
    <div className="space-y-4">
      <div className={`rounded-3xl p-5 sm:p-6 space-y-4 ${ui.card}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold">Multi-Stock &amp; Fund SIP Backtest</h2>
            <p className={`text-xs ${ui.muted}`}>
              See how multiple stocks, ETFs, or mutual funds would have performed together with monthly SIPs
            </p>
          </div>
        </div>

        {/* Search & Add multiple stocks/funds */}
        <div className={`rounded-2xl p-3.5 space-y-2.5 ${ui.surface}`}>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSearchKind('stock');
                setResults([]);
                setSearchError('');
              }}
              className={`px-3 py-1 rounded-full text-[11px] font-bold ${searchKind === 'stock' ? ui.cta : ui.card}`}
            >
              Stocks / ETFs
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchKind('mf');
                setResults([]);
                setSearchError('');
              }}
              className={`px-3 py-1 rounded-full text-[11px] font-bold ${searchKind === 'mf' ? ui.cta : ui.card}`}
            >
              Mutual Funds
            </button>
            <span className={`text-[11px] ml-auto ${ui.muted}`}>
              {basket.length}/8 selected
            </span>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              placeholder={searchKind === 'stock' ? 'Add e.g. Adani Power, TCS, Reliance, Niftybees' : 'Add e.g. Parag Parikh Flexi Cap, Nifty 50 Index'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  runSearch();
                }
              }}
              className={`flex-1 px-3.5 py-2 rounded-xl text-xs ${ui.input}`}
            />
            <button
              type="button"
              onClick={runSearch}
              disabled={searching}
              className={`px-4 py-2 rounded-xl text-xs font-bold ${ui.cta} disabled:opacity-60`}
            >
              {searching ? '…' : 'Search'}
            </button>
          </div>

          {searchError && <p className={`text-[11px] ${ui.outflowText}`}>{searchError}</p>}
          {results.length > 0 && (
            <div className="max-h-44 overflow-y-auto space-y-1">
              {results.map((r) => (
                <button
                  key={`${r.kind}-${r.id}`}
                  type="button"
                  onClick={() => addItem(r)}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 hover:opacity-90 ${ui.card}`}
                >
                  <span className="font-bold truncate">{r.name}</span>
                  <span className={`text-[10px] shrink-0 ${ui.muted}`}>{r.sub}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Basket List or Zero-Friction Sample Nudge */}
        {basket.length === 0 ? (
          <div className={`rounded-2xl p-6 text-center space-y-3 border border-dashed ${ui.border}`}>
            <p className="text-sm font-bold">Compare multiple stocks or mutual funds in one graph</p>
            <p className={`text-xs max-w-md mx-auto ${ui.muted}`}>
              Search above to build your own basket, or start instantly with a sample ₹5,000/mo trio.
            </p>
            <button
              type="button"
              onClick={() => setBasket(SAMPLE_BASKET)}
              className={`px-5 py-2.5 rounded-full text-xs font-bold ${ui.cta}`}
            >
              ✨ Load Sample Basket (₹5,000/mo)
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className={`font-bold ${ui.muted}`}>
                Your SIP Basket · Total {formatINR(totalMonthlySip, hideBalances)}/month
              </span>
              <button
                type="button"
                onClick={() => setBasket([])}
                className={`text-[11px] underline ${ui.muted}`}
              >
                Clear all
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {basket.map((it, idx) => {
                const color = getHoldingColor(idx, isDark);
                const isLoading = loadingMap[it.id];
                const err = errorMap[it.id];
                return (
                  <div
                    key={it.id}
                    className={`rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2.5 border ${ui.border} ${ui.surface}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">{it.name}</p>
                        <p className={`text-[10px] ${err ? ui.outflowText : ui.muted}`}>
                          {it.symbolOrCode}
                          {isLoading ? ' · Loading history…' : err ? ` · ${err}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`text-[10px] ${ui.muted}`}>₹/mo</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={it.monthlyAmount === 0 ? '' : String(it.monthlyAmount)}
                        onChange={(e) => updateAmount(it.id, e.target.value)}
                        className={`w-20 px-2.5 py-1.5 rounded-lg text-xs font-bold text-right tabular-nums ${ui.input}`}
                        aria-label={`Monthly SIP for ${it.name}`}
                      />
                      <button
                        type="button"
                        onClick={() => removeItem(it.id)}
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${ui.muted} hover:text-[#B94A48]`}
                        aria-label={`Remove ${it.name}`}
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Results: Combined KPIs + Multi-Line Graph + Individual Breakdown */}
      {anyLoading && !backtest && (
        <div className={`rounded-3xl p-8 text-center text-xs ${ui.card} ${ui.muted}`}>
          Fetching historical price data and simulating monthly SIPs…
        </div>
      )}

      {backtest && (
        <div className="space-y-4">
          {/* Combined Summary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
            <div className={`rounded-3xl p-4 ${ui.card}`}>
              <p className={`text-[11px] ${ui.muted}`}>Total Invested</p>
              <p className="text-lg font-extrabold mt-0.5">{formatINR(backtest.summary.totalInvested, hideBalances)}</p>
              <p className={`text-[10px] ${ui.muted}`}>{backtest.summary.monthsActualMax} monthly SIPs</p>
            </div>
            <div className={`rounded-3xl p-4 ${ui.card}`}>
              <p className={`text-[11px] ${ui.muted}`}>Combined Value</p>
              <p className="text-lg font-extrabold mt-0.5">{formatINR(backtest.summary.currentValue, hideBalances)}</p>
              <p className={`text-[10px] ${ui.muted}`}>Max drawdown {backtest.summary.maxDrawdownPct.toFixed(1)}%</p>
            </div>
            <div className={`rounded-3xl p-4 ${ui.card}`}>
              <p className={`text-[11px] ${ui.muted}`}>Total Gain / Loss</p>
              <p className={`text-lg font-extrabold mt-0.5 ${backtest.summary.gainINR >= 0 ? ui.accentText : ui.outflowText}`}>
                {backtest.summary.gainINR >= 0 ? '+' : ''}
                {formatINR(backtest.summary.gainINR, hideBalances)}
              </p>
              <p className={`text-[10px] font-bold ${backtest.summary.gainPct >= 0 ? ui.accentText : ui.outflowText}`}>
                {formatSignedPct(backtest.summary.gainPct)} absolute
              </p>
            </div>
            <div className={`rounded-3xl p-4 ${ui.card}`}>
              <p className={`text-[11px] ${ui.muted}`}>Portfolio XIRR</p>
              <p className={`text-lg font-extrabold mt-0.5 ${backtest.summary.xirrPct !== null && backtest.summary.xirrPct >= 0 ? ui.accentText : ui.outflowText}`}>
                {backtest.summary.xirrPct !== null ? `${formatSignedPct(backtest.summary.xirrPct)} p.a.` : '—'}
              </p>
              <p className={`text-[10px] ${ui.muted}`}>Exact-date annualized</p>
            </div>
          </div>

          {/* Unified Multi-Line Chart Card */}
          <div className={`rounded-3xl p-5 sm:p-6 space-y-3 ${ui.card}`}>
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div>
                <h3 className="text-sm font-extrabold">Combined &amp; Individual Growth Timeline ({years}Y)</h3>
                <p className={`text-[11px] ${ui.muted}`}>
                  Drag or hover across the chart to inspect exact values on any date · Tap pills to show/hide lines
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className={`inline-flex p-0.5 rounded-full ${ui.surface}`}>
                  {([1, 3, 5] as Array<1 | 3 | 5>).map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => setYears(yr)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${years === yr ? ui.cta : ui.muted}`}
                    >
                      {yr}Y
                    </button>
                  ))}
                </div>
                <div className={`inline-flex p-0.5 rounded-full ${ui.surface}`}>
                  <button
                    type="button"
                    onClick={() => setChartMode('value')}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${chartMode === 'value' ? ui.cta : ui.muted}`}
                  >
                    ₹ Value
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('pct')}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${chartMode === 'pct' ? ui.cta : ui.muted}`}
                  >
                    % Return
                  </button>
                </div>
              </div>
            </div>

            <MultiLineTimelineChart
              ui={ui}
              dates={backtest.dates}
              series={chartSeries}
              mode={chartMode}
              hideBalances={hideBalances}
              formatINR={formatINR}
              formatShortINR={formatShortINR}
            />

            <p className={`text-[10px] ${ui.muted}`}>
              Hypothetical backtest executing on the next valid trading day&apos;s close/NAV (no look-ahead bias). Price return only — excludes stock dividends, brokerage, taxes, and exit loads. Past performance does not guarantee future returns.
            </p>
          </div>

          {/* Individual Holding Breakdown Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 tabular-nums">
            {backtest.items.map((it, idx) => (
              <div key={it.id} className={`rounded-3xl p-4 space-y-2 ${ui.card}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: getHoldingColor(idx, isDark) }}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold truncate">{it.name}</p>
                      <p className={`text-[10px] ${ui.muted}`}>
                        {it.symbolOrCode} · {formatINR(it.monthlyAmount, hideBalances)}/mo · {it.actualMonths} mos
                        {it.partialHistory ? ' (shorter history)' : ''}
                      </p>
                    </div>
                  </div>
                  <span className={`text-xs font-extrabold shrink-0 ${it.gainINR >= 0 ? ui.accentText : ui.outflowText}`}>
                    {it.xirrPct !== null ? `${formatSignedPct(it.xirrPct)} XIRR` : formatSignedPct(it.gainPct)}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                  <div className={`rounded-xl p-2 ${ui.surface}`}>
                    <p className={`text-[10px] ${ui.muted}`}>Invested</p>
                    <p className="font-bold">{formatINR(it.totalInvested, hideBalances)}</p>
                  </div>
                  <div className={`rounded-xl p-2 ${ui.surface}`}>
                    <p className={`text-[10px] ${ui.muted}`}>Value</p>
                    <p className="font-bold">{formatINR(it.currentValue, hideBalances)}</p>
                  </div>
                  <div className={`rounded-xl p-2 ${ui.surface}`}>
                    <p className={`text-[10px] ${ui.muted}`}>Gain/Loss</p>
                    <p className={`font-bold ${it.gainINR >= 0 ? ui.accentText : ui.outflowText}`}>
                      {it.gainINR >= 0 ? '+' : ''}
                      {formatINR(it.gainINR, hideBalances)}
                    </p>
                  </div>
                </div>
                <p className={`text-[10px] ${ui.muted}`}>
                  Accumulated: {it.units.toFixed(2)} units · Max drawdown: {it.maxDrawdownPct.toFixed(1)}%
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
