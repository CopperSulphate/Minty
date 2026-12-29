/**
 * Pure financial math for Minty v1.5.0:
 * - Combined Portfolio Timeline (calendar-aligned forward-fill across NSE/BSE & AMFI dates)
 * - Exact-date XIRR solver (Newton-Raphson with bisection fallback)
 * - Multi-Stock / Mutual Fund Historical SIP Backtest (next-trading-day execution, zero look-ahead bias)
 */
import type { MarketSeries, PricePoint } from './marketData';

export type TimelinePeriod = '1W' | '1M' | '3M' | '6M' | '1Y' | '3Y' | '5Y';
export const TIMELINE_PERIODS: TimelinePeriod[] = ['1W', '1M', '3M', '6M', '1Y', '3Y', '5Y'];

const PERIOD_DAYS: Record<TimelinePeriod, number> = {
  '1W': 7,
  '1M': 30,
  '3M': 91,
  '6M': 182,
  '1Y': 365,
  '3Y': 1095,
  '5Y': 1825
};

// WCAG-safe palettes (no green collision with Total Portfolio stroke)
export function getTotalColor(isDark: boolean): string {
  return isDark ? '#7EE2B8' : '#0F3D2E';
}

export function getInvestedColor(isDark: boolean): string {
  return isDark ? '#8FB0A2' : '#5C756A';
}

const DARK_SERIES_COLORS = ['#F2B134', '#60A5FA', '#F472B6', '#A78BFA', '#FB923C', '#2DD4BF', '#FACC15', '#E879F9'];
const LIGHT_SERIES_COLORS = ['#C27D0B', '#2563EB', '#DB2777', '#7C3AED', '#EA580C', '#0D9488', '#A16207', '#C026D3'];

export function getHoldingColor(index: number, isDark: boolean): string {
  const pal = isDark ? DARK_SERIES_COLORS : LIGHT_SERIES_COLORS;
  return pal[Math.abs(index) % pal.length];
}

function shiftIsoDays(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function daysBetweenIso(a: string, b: string): number {
  const t1 = Date.parse(`${a}T00:00:00Z`);
  const t2 = Date.parse(`${b}T00:00:00Z`);
  return (t2 - t1) / 86_400_000;
}

/**
 * Forward-fills a sorted PricePoint array onto a sorted target date grid.
 * Returns null entries only BEFORE the instrument's first ever recorded date.
 */
function alignForwardFill(points: PricePoint[], dates: string[]): Array<number | null> {
  const out: Array<number | null> = new Array(dates.length).fill(null);
  if (points.length === 0 || dates.length === 0) return out;
  let pi = 0;
  let lastPrice: number | null = null;
  for (let di = 0; di < dates.length; di++) {
    const d = dates[di];
    while (pi < points.length && points[pi].date <= d) {
      if (Number.isFinite(points[pi].price) && points[pi].price > 0) {
        lastPrice = points[pi].price;
      }
      pi++;
    }
    out[di] = lastPrice;
  }
  return out;
}

function computeMaxDrawdownPct(values: number[]): number {
  let peak = -Infinity;
  let maxDd = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (!Number.isFinite(v) || v <= 0) continue;
    if (v > peak) peak = v;
    if (peak > 0) {
      const dd = ((v - peak) / peak) * 100;
      if (dd < maxDd) maxDd = dd;
    }
  }
  return maxDd; // negative or 0
}

function downsampleIndices(len: number, maxPoints = 120): number[] {
  if (len <= maxPoints) {
    return Array.from({ length: len }, (_, i) => i);
  }
  const step = (len - 1) / (maxPoints - 1);
  const idx = new Set<number>();
  for (let i = 0; i < maxPoints; i++) {
    idx.add(Math.round(i * step));
  }
  idx.add(0);
  idx.add(len - 1);
  return Array.from(idx).sort((a, b) => a - b);
}

/**
 * Exact-date XIRR solver using Newton-Raphson with bisection fallback.
 * Cashflows: negative = invested outflow, positive = terminal value.
 * Returns percentage (e.g., 14.25 for 14.25% p.a.) or null if < 1 year or non-convergent.
 */
export function computeXirr(
  cashflows: Array<{ date: string; amount: number }>,
  requireMinOneYear = true
): number | null {
  if (cashflows.length < 2) return null;
  const sorted = [...cashflows].sort((a, b) => a.date.localeCompare(b.date));
  const t0 = sorted[0].date;
  const totalDays = daysBetweenIso(t0, sorted[sorted.length - 1].date);
  if (requireMinOneYear && totalDays < 360) return null;
  if (totalDays <= 0) return null;

  const hasPos = sorted.some((c) => c.amount > 0);
  const hasNeg = sorted.some((c) => c.amount < 0);
  if (!hasPos || !hasNeg) return null;

  const times = sorted.map((c) => daysBetweenIso(t0, c.date) / 365.0);
  const amts = sorted.map((c) => c.amount);

  const npv = (rate: number) => {
    let sum = 0;
    for (let i = 0; i < amts.length; i++) {
      sum += amts[i] / Math.pow(1 + rate, times[i]);
    }
    return sum;
  };
  const dnpv = (rate: number) => {
    let sum = 0;
    for (let i = 0; i < amts.length; i++) {
      sum += (-times[i] * amts[i]) / Math.pow(1 + rate, times[i] + 1);
    }
    return sum;
  };

  // Try Newton-Raphson first
  let r = 0.12;
  for (let iter = 0; iter < 60; iter++) {
    const f = npv(r);
    const df = dnpv(r);
    if (!Number.isFinite(f) || !Number.isFinite(df) || Math.abs(df) < 1e-12) break;
    const next = r - f / df;
    if (!Number.isFinite(next) || next <= -0.99 || next > 20) break;
    if (Math.abs(next - r) < 1e-7) return Number((next * 100).toFixed(2));
    r = next;
  }

  // Fallback: Bisection over [-0.95, 5.0]
  let lo = -0.95;
  let hi = 5.0;
  let flo = npv(lo);
  let fhi = npv(hi);
  if (!Number.isFinite(flo) || !Number.isFinite(fhi) || flo * fhi > 0) return null;
  for (let iter = 0; iter < 80; iter++) {
    const mid = (lo + hi) / 2;
    const fmid = npv(mid);
    if (!Number.isFinite(fmid)) return null;
    if (Math.abs(fmid) < 1e-6 || hi - lo < 1e-7) {
      return Number((mid * 100).toFixed(2));
    }
    if (flo * fmid <= 0) {
      hi = mid;
      fhi = fmid;
    } else {
      lo = mid;
      flo = fmid;
    }
  }
  return null;
}

export interface PortfolioTimelineHoldingResult {
  id: string;
  label: string;
  symbolOrCode: string;
  units: number;
  currentValue: number;
  periodReturnPct: number;
  valuesINR: number[];
  pcts: number[];
  partialHistory: boolean;
}

export interface PortfolioTimelineResult {
  dates: string[];
  totalValuesINR: number[];
  totalPcts: number[];
  holdings: PortfolioTimelineHoldingResult[];
  startValue: number;
  endValue: number;
  changeINR: number;
  changePct: number;
  maxDrawdownPct: number;
  includedCount: number;
  partialCount: number;
}

export function buildPortfolioTimeline(
  items: Array<{ id: string; name: string; units: number; series: MarketSeries }>,
  period: TimelinePeriod
): PortfolioTimelineResult | null {
  const valid = items.filter((it) => it.units > 0 && it.series && it.series.points.length >= 2);
  if (valid.length === 0) return null;

  // Determine latest common/global end date
  const allDatesSet = new Set<string>();
  let latestDate = '';
  for (const it of valid) {
    const last = it.series.points[it.series.points.length - 1].date;
    if (last > latestDate) latestDate = last;
  }
  if (!latestDate) return null;

  const cutoff = shiftIsoDays(latestDate, -PERIOD_DAYS[period]);
  for (const it of valid) {
    for (const p of it.series.points) {
      if (p.date >= cutoff && p.date <= latestDate) {
        allDatesSet.add(p.date);
      }
    }
  }
  allDatesSet.add(latestDate);
  const fullDates = Array.from(allDatesSet).sort();
  if (fullDates.length < 2) return null;

  // Align each holding with forward-fill (never zero-fill missing days!)
  const alignedAll = valid.map((it) => {
    const firstEver = it.series.points[0].date;
    const partialHistory = firstEver > fullDates[0];
    const filled = alignForwardFill(it.series.points, fullDates);
    const values = filled.map((p) => (p === null ? 0 : p * it.units));
    const firstValidIdx = filled.findIndex((p) => p !== null && p > 0);
    return { item: it, filled, values, firstValidIdx, partialHistory };
  });

  // Use common overlap date if all holdings have history inside window; otherwise use fullDates & flag partial
  const allHaveStart = alignedAll.every((a) => a.firstValidIdx === 0);
  let startIdx = 0;
  if (!allHaveStart) {
    const maxFirst = Math.max(...alignedAll.map((a) => (a.firstValidIdx >= 0 ? a.firstValidIdx : 0)));
    // Only trim to common overlap if it preserves at least 50% of the window; otherwise keep full window and flag
    if (maxFirst < fullDates.length * 0.5) {
      startIdx = maxFirst;
    }
  }

  const trimmedDates = fullDates.slice(startIdx);
  const sampleIdx = downsampleIndices(trimmedDates.length, 110);
  const dates = sampleIdx.map((i) => trimmedDates[i]);

  const rawTotalValues: number[] = trimmedDates.map((_, di) => {
    const absDi = startIdx + di;
    let sum = 0;
    for (const a of alignedAll) {
      sum += a.values[absDi] || 0;
    }
    return Number(sum.toFixed(2));
  });

  const startValue = rawTotalValues[0] || 0;
  const endValue = rawTotalValues[rawTotalValues.length - 1] || 0;
  const totalValuesINR = sampleIdx.map((i) => rawTotalValues[i]);
  const totalPcts = totalValuesINR.map((v) => (startValue > 0 ? Number((((v - startValue) / startValue) * 100).toFixed(2)) : 0));

  const holdings: PortfolioTimelineHoldingResult[] = alignedAll
    .map((a) => {
      const fullVals = trimmedDates.map((_, di) => Number((a.values[startIdx + di] || 0).toFixed(2)));
      const sampledVals = sampleIdx.map((i) => fullVals[i]);
      const baseVal = sampledVals.find((v) => v > 0) || 0;
      const pcts = sampledVals.map((v) => (baseVal > 0 && v > 0 ? Number((((v - baseVal) / baseVal) * 100).toFixed(2)) : 0));
      const endVal = sampledVals[sampledVals.length - 1] || 0;
      return {
        id: a.item.id,
        label: a.item.name,
        symbolOrCode: a.item.series.symbolOrCode,
        units: a.item.units,
        currentValue: endVal,
        periodReturnPct: baseVal > 0 ? Number((((endVal - baseVal) / baseVal) * 100).toFixed(2)) : 0,
        valuesINR: sampledVals,
        pcts,
        partialHistory: a.partialHistory
      };
    })
    .sort((a, b) => b.currentValue - a.currentValue);

  return {
    dates,
    totalValuesINR,
    totalPcts,
    holdings,
    startValue,
    endValue,
    changeINR: endValue - startValue,
    changePct: startValue > 0 ? ((endValue - startValue) / startValue) * 100 : 0,
    maxDrawdownPct: Number(computeMaxDrawdownPct(rawTotalValues).toFixed(2)),
    includedCount: holdings.length,
    partialCount: holdings.filter((h) => h.partialHistory).length
  };
}

export interface SipBacktestInput {
  id: string;
  name: string;
  symbolOrCode: string;
  kind: 'mf' | 'stock';
  monthlyAmount: number;
  series: MarketSeries;
}

export interface SipBacktestItemResult {
  id: string;
  name: string;
  symbolOrCode: string;
  monthlyAmount: number;
  totalInvested: number;
  currentValue: number;
  units: number;
  gainINR: number;
  gainPct: number;
  xirrPct: number | null;
  maxDrawdownPct: number;
  actualMonths: number;
  partialHistory: boolean;
  valuesINR: number[];
  investedINR: number[];
}

export interface SipBacktestResult {
  dates: string[];
  totalInvestedSeries: number[];
  totalValueSeries: number[];
  items: SipBacktestItemResult[];
  summary: {
    totalInvested: number;
    currentValue: number;
    gainINR: number;
    gainPct: number;
    xirrPct: number | null;
    maxDrawdownPct: number;
    monthsTarget: number;
    monthsActualMax: number;
  };
}

/**
 * Finds the first trading day index ON OR AFTER targetIso (holiday roll-forward, NO look-ahead bias).
 */
function findNextTradingIndex(dates: string[], targetIso: string): number {
  for (let i = 0; i < dates.length; i++) {
    if (dates[i] >= targetIso) return i;
  }
  return -1;
}

export function buildMultiStockSipBacktest(
  inputs: SipBacktestInput[],
  years: 1 | 3 | 5
): SipBacktestResult | null {
  const valid = inputs.filter((it) => it.monthlyAmount > 0 && it.series && it.series.points.length >= 2);
  if (valid.length === 0) return null;

  let latestDate = '';
  for (const it of valid) {
    const last = it.series.points[it.series.points.length - 1].date;
    if (last > latestDate) latestDate = last;
  }
  if (!latestDate) return null;

  const monthsTarget = years * 12;
  const startCutoff = shiftIsoDays(latestDate, -(years * 365 + 5));

  // Build unified sorted date grid
  const dateSet = new Set<string>();
  for (const it of valid) {
    for (const p of it.series.points) {
      if (p.date >= startCutoff && p.date <= latestDate) {
        dateSet.add(p.date);
      }
    }
  }
  dateSet.add(latestDate);
  const fullDates = Array.from(dateSet).sort();
  if (fullDates.length < 2) return null;

  // Generate target monthly SIP dates (rolling backward from latestDate's month)
  const [endY, endM] = latestDate.split('-').map(Number);
  const sipTargetDates: string[] = [];
  for (let k = monthsTarget - 1; k >= 0; k--) {
    const d = new Date(Date.UTC(endY, endM - 1 - k, 1));
    sipTargetDates.push(d.toISOString().slice(0, 10));
  }

  const combinedValuesFull = new Array<number>(fullDates.length).fill(0);
  const combinedInvestedFull = new Array<number>(fullDates.length).fill(0);
  const combinedCashflows: Array<{ date: string; amount: number }> = [];

  const perItemFull = valid.map((it) => {
    const filled = alignForwardFill(it.series.points, fullDates);
    const firstEverDate = it.series.points[0].date;
    const partialHistory = firstEverDate > sipTargetDates[0];

    const unitsByDay = new Array<number>(fullDates.length).fill(0);
    const investedByDay = new Array<number>(fullDates.length).fill(0);
    const itemCashflows: Array<{ date: string; amount: number }> = [];

    let cumUnits = 0;
    let cumInvested = 0;
    let actualMonths = 0;

    // Schedule SIP purchases on the NEXT valid trading day >= target date
    const buyMap = new Map<number, number>();
    for (const target of sipTargetDates) {
      if (target < firstEverDate) continue;
      const idx = findNextTradingIndex(fullDates, target);
      if (idx >= 0 && filled[idx] && filled[idx]! > 0) {
        buyMap.set(idx, (buyMap.get(idx) || 0) + it.monthlyAmount);
      }
    }

    for (let di = 0; di < fullDates.length; di++) {
      const buyAmt = buyMap.get(di);
      if (buyAmt && filled[di] && filled[di]! > 0) {
        cumUnits += buyAmt / filled[di]!;
        cumInvested += buyAmt;
        actualMonths += 1;
        itemCashflows.push({ date: fullDates[di], amount: -buyAmt });
        combinedCashflows.push({ date: fullDates[di], amount: -buyAmt });
      }
      unitsByDay[di] = cumUnits;
      investedByDay[di] = cumInvested;
    }

    const valueByDay = fullDates.map((_, di) => {
      const p = filled[di];
      const v = p && unitsByDay[di] > 0 ? unitsByDay[di] * p : 0;
      combinedValuesFull[di] += v;
      combinedInvestedFull[di] += investedByDay[di];
      return Number(v.toFixed(2));
    });

    const endValue = valueByDay[valueByDay.length - 1] || 0;
    if (endValue > 0) {
      itemCashflows.push({ date: latestDate, amount: endValue });
    }

    // Track drawdown on wealth ratio (value / invested - 1) scaled simply to portfolio value peaks after first 3 mos
    const ddSlice = valueByDay.slice(Math.min(20, valueByDay.length - 1));
    const maxDd = computeMaxDrawdownPct(ddSlice);

    return {
      input: it,
      valueByDay,
      investedByDay,
      totalInvested: cumInvested,
      currentValue: endValue,
      units: cumUnits,
      gainINR: endValue - cumInvested,
      gainPct: cumInvested > 0 ? ((endValue - cumInvested) / cumInvested) * 100 : 0,
      xirrPct: computeXirr(itemCashflows, years >= 1),
      maxDrawdownPct: Number(maxDd.toFixed(2)),
      actualMonths,
      partialHistory
    };
  });

  const totalInvested = combinedInvestedFull[combinedInvestedFull.length - 1] || 0;
  const currentValue = combinedValuesFull[combinedValuesFull.length - 1] || 0;
  if (currentValue > 0) {
    combinedCashflows.push({ date: latestDate, amount: currentValue });
  }

  const sampleIdx = downsampleIndices(fullDates.length, 110);
  const dates = sampleIdx.map((i) => fullDates[i]);
  const totalInvestedSeries = sampleIdx.map((i) => Number(combinedInvestedFull[i].toFixed(2)));
  const totalValueSeries = sampleIdx.map((i) => Number(combinedValuesFull[i].toFixed(2)));

  const items: SipBacktestItemResult[] = perItemFull
    .map((p) => ({
      id: p.input.id,
      name: p.input.name,
      symbolOrCode: p.input.symbolOrCode,
      monthlyAmount: p.input.monthlyAmount,
      totalInvested: p.totalInvested,
      currentValue: p.currentValue,
      units: Number(p.units.toFixed(4)),
      gainINR: p.gainINR,
      gainPct: Number(p.gainPct.toFixed(2)),
      xirrPct: p.xirrPct,
      maxDrawdownPct: p.maxDrawdownPct,
      actualMonths: p.actualMonths,
      partialHistory: p.partialHistory,
      valuesINR: sampleIdx.map((i) => p.valueByDay[i]),
      investedINR: sampleIdx.map((i) => p.investedByDay[i])
    }))
    .sort((a, b) => b.currentValue - a.currentValue);

  const combinedDd = computeMaxDrawdownPct(
    combinedValuesFull.slice(Math.min(20, combinedValuesFull.length - 1))
  );

  return {
    dates,
    totalInvestedSeries,
    totalValueSeries,
    items,
    summary: {
      totalInvested,
      currentValue,
      gainINR: currentValue - totalInvested,
      gainPct: totalInvested > 0 ? ((currentValue - totalInvested) / totalInvested) * 100 : 0,
      xirrPct: computeXirr(combinedCashflows, years >= 1),
      maxDrawdownPct: Number(combinedDd.toFixed(2)),
      monthsTarget,
      monthsActualMax: Math.max(...items.map((x) => x.actualMonths), 0)
    }
  };
}
