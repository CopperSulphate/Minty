import React, { useEffect, useMemo, useState } from 'react';
import { formatSignedPct } from '../lib/marketData';

export interface MultiLineSeries {
  id: string;
  label: string;
  color: string;
  values: number[];
  kind?: 'total' | 'invested' | 'holding';
  defaultVisible?: boolean;
}

interface MultiLineTimelineChartProps {
  ui: Record<string, string>;
  dates: string[];
  series: MultiLineSeries[];
  mode: 'value' | 'pct';
  hideBalances: boolean;
  formatINR: (val: number, hide?: boolean) => string;
  formatShortINR: (val: number, hide?: boolean) => string;
  emptyLabel?: string;
}

function formatAxisDate(iso: string): string {
  if (!iso || iso.length < 10) return iso;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const curY = new Date().getFullYear();
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: y !== curY ? '2-digit' : undefined
  });
}

export function MultiLineTimelineChart({
  ui,
  dates,
  series,
  mode,
  hideBalances,
  formatINR,
  formatShortINR,
  emptyLabel = 'Not enough historical data yet.'
}: MultiLineTimelineChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => {
    const init = new Set<string>();
    series.forEach((s) => {
      if (s.defaultVisible === false) init.add(s.id);
    });
    return init;
  });

  // Sync default visibility when series IDs change substantially
  const seriesSig = useMemo(() => series.map((s) => s.id).join('|'), [series]);
  useEffect(() => {
    setHiddenIds((prev) => {
      const validIds = new Set(series.map((s) => s.id));
      const next = new Set<string>();
      prev.forEach((id) => {
        if (validIds.has(id)) next.add(id);
      });
      // For newly added series beyond defaultVisible=false, respect default
      series.forEach((s) => {
        if (s.defaultVisible === false && !prev.has(s.id) && series.filter((x) => x.kind === 'holding').length > 4) {
          next.add(s.id);
        }
      });
      return next;
    });
    setHoverIdx(null);
  }, [seriesSig]);

  const visibleSeries = useMemo(
    () => series.filter((s) => !hiddenIds.has(s.id) && s.values.length === dates.length),
    [series, hiddenIds, dates.length]
  );

  const toggleSeries = (id: string) => {
    setHiddenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (visibleSeries.length > 1) next.add(id); // always keep at least 1 line visible
      return next;
    });
  };

  const resetAll = () => setHiddenIds(new Set());

  if (dates.length < 2 || series.length === 0) {
    return (
      <div className={`h-52 rounded-2xl flex items-center justify-center text-xs ${ui.surface} ${ui.muted}`}>
        {emptyLabel}
      </div>
    );
  }

  // Compute Y scale across ALL visible series
  let minY = Infinity;
  let maxY = -Infinity;
  visibleSeries.forEach((s) => {
    s.values.forEach((v) => {
      if (Number.isFinite(v)) {
        if (v < minY) minY = v;
        if (v > maxY) maxY = v;
      }
    });
  });
  if (mode === 'pct') {
    minY = Math.min(minY, 0);
    maxY = Math.max(maxY, 0);
  }
  if (!Number.isFinite(minY) || !Number.isFinite(maxY)) {
    minY = 0;
    maxY = 1;
  }
  const padSpan = Math.max((maxY - minY) * 0.08, mode === 'pct' ? 1 : Math.max(Math.abs(maxY) * 0.02, 10));
  const yMin = minY - (mode === 'value' && minY >= 0 ? Math.min(padSpan, minY) : padSpan);
  const yMax = maxY + padSpan;
  const ySpan = Math.max(yMax - yMin, 1);

  const w = 640;
  const h = 230;
  const padL = 56;
  const padR = 14;
  const padT = 16;
  const padB = 26;

  const toX = (idx: number) => padL + (idx / (dates.length - 1)) * (w - padL - padR);
  const toY = (val: number) => padT + (1 - (val - yMin) / ySpan) * (h - padT - padB);

  const activeIdx = hoverIdx !== null && hoverIdx >= 0 && hoverIdx < dates.length ? hoverIdx : dates.length - 1;
  const activeX = toX(activeIdx);

  const yTicks = [yMin, yMin + ySpan / 2, yMax];

  const handlePointer = (clientX: number, rect: DOMRect) => {
    const plotLeft = rect.left + (padL / w) * rect.width;
    const plotWidth = ((w - padL - padR) / w) * rect.width;
    const rel = Math.min(1, Math.max(0, (clientX - plotLeft) / Math.max(1, plotWidth)));
    setHoverIdx(Math.round(rel * (dates.length - 1)));
  };

  // Fixed readout strip sorted descending (capped at 5 rows + "+N more")
  const readoutRows = [...visibleSeries]
    .map((s) => ({ ...s, val: s.values[activeIdx] }))
    .sort((a, b) => (a.kind === 'total' ? -1 : b.kind === 'total' ? 1 : b.val - a.val));
  const shownReadout = readoutRows.slice(0, 5);
  const hiddenReadoutCount = Math.max(0, readoutRows.length - shownReadout.length);

  const totalLine = visibleSeries.find((s) => s.kind === 'total');

  return (
    <div className="space-y-2.5">
      {/* Pinned readout strip above SVG (avoids finger occlusion on mobile) */}
      <div className={`rounded-2xl px-3 py-2 text-[11px] tabular-nums ${ui.surface}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`font-extrabold ${ui.muted}`}>
            {formatAxisDate(dates[activeIdx])}
            {hoverIdx === null ? ' (latest)' : ''}
          </span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {shownReadout.map((row) => (
              <span key={row.id} className="inline-flex items-center gap-1.5 font-bold">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: row.color }}
                />
                <span className={`truncate max-w-[96px] ${ui.muted}`}>{row.label}</span>
                <span>
                  {mode === 'pct'
                    ? formatSignedPct(row.val)
                    : formatINR(row.val, hideBalances)}
                </span>
              </span>
            ))}
            {hiddenReadoutCount > 0 && (
              <span className={ui.muted}>+{hiddenReadoutCount} more</span>
            )}
          </div>
        </div>
      </div>

      {/* SVG Plot */}
      <div
        className={`rounded-2xl p-2 select-none touch-pan-y ${ui.surface}`}
        onPointerLeave={() => setHoverIdx(null)}
      >
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="w-full h-56 block cursor-crosshair"
          onPointerMove={(e) => handlePointer(e.clientX, e.currentTarget.getBoundingClientRect())}
          onPointerDown={(e) => handlePointer(e.clientX, e.currentTarget.getBoundingClientRect())}
        >
          <defs>
            {totalLine && (
              <linearGradient id={`mintyMultiTotalFill-${totalLine.id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={totalLine.color} stopOpacity="0.22" />
                <stop offset="100%" stopColor={totalLine.color} stopOpacity="0.0" />
              </linearGradient>
            )}
          </defs>

          {/* Horizontal gridlines + Y labels */}
          {yTicks.map((tick, i) => {
            const ty = toY(tick);
            return (
              <g key={i}>
                <line
                  x1={padL}
                  x2={w - padR}
                  y1={ty}
                  y2={ty}
                  stroke="currentColor"
                  strokeOpacity="0.1"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 6}
                  y={ty + 3.5}
                  fontSize="10"
                  fill="currentColor"
                  opacity="0.58"
                  textAnchor="end"
                >
                  {mode === 'pct' ? formatSignedPct(tick) : formatShortINR(tick, hideBalances)}
                </text>
              </g>
            );
          })}

          {/* 0% baseline in pct mode */}
          {mode === 'pct' && yMin < 0 && yMax > 0 && (
            <line
              x1={padL}
              x2={w - padR}
              y1={toY(0)}
              y2={toY(0)}
              stroke="currentColor"
              strokeOpacity="0.3"
            />
          )}

          {/* Area fill under Total Portfolio */}
          {totalLine && (
            <path
              d={`${totalLine.values
                .map((v, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`)
                .join(' ')} L${toX(dates.length - 1).toFixed(1)},${(h - padB).toFixed(1)} L${padL.toFixed(1)},${(h - padB).toFixed(1)} Z`}
              fill={`url(#mintyMultiTotalFill-${totalLine.id})`}
            />
          )}

          {/* Plot holding lines first, then invested dashed, then total on top */}
          {[...visibleSeries]
            .sort((a, b) => {
              const rank = (k?: string) => (k === 'holding' ? 0 : k === 'invested' ? 1 : 2);
              return rank(a.kind) - rank(b.kind);
            })
            .map((s) => {
              const path = s.values
                .map((v, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`)
                .join(' ');
              const isTotal = s.kind === 'total';
              const isInvested = s.kind === 'invested';
              return (
                <path
                  key={s.id}
                  d={path}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={isTotal ? 2.75 : isInvested ? 1.75 : 1.6}
                  strokeOpacity={isTotal ? 1 : isInvested ? 0.85 : 0.82}
                  strokeDasharray={isInvested ? '4 4' : undefined}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}

          {/* Scrub crosshair */}
          <line
            x1={activeX}
            x2={activeX}
            y1={padT}
            y2={h - padB}
            stroke="currentColor"
            strokeOpacity="0.28"
            strokeDasharray="3 3"
          />

          {/* Dots at active index */}
          {visibleSeries.map((s) => {
            const val = s.values[activeIdx];
            if (!Number.isFinite(val)) return null;
            return (
              <circle
                key={`dot-${s.id}`}
                cx={activeX}
                cy={toY(val)}
                r={s.kind === 'total' ? 4.5 : 3.5}
                fill={s.color}
                stroke="#ffffff"
                strokeWidth="1.4"
              />
            );
          })}

          {/* X Axis labels */}
          <text x={padL} y={h - 6} fontSize="10" fill="currentColor" opacity="0.58">
            {formatAxisDate(dates[0])}
          </text>
          <text x={(padL + w - padR) / 2} y={h - 6} fontSize="10" fill="currentColor" opacity="0.58" textAnchor="middle">
            {formatAxisDate(dates[Math.floor(dates.length / 2)])}
          </text>
          <text x={w - padR} y={h - 6} fontSize="10" fill="currentColor" opacity="0.58" textAnchor="end">
            {formatAxisDate(dates[dates.length - 1])}
          </text>
        </svg>
      </div>

      {/* Interactive Legend Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {series.map((s) => {
          const isHidden = hiddenIds.has(s.id);
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => toggleSeries(s.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 border transition ${
                isHidden
                  ? `${ui.surface} ${ui.border} opacity-45`
                  : `${ui.card} ${ui.border}`
              }`}
              title={isHidden ? `Show ${s.label}` : `Hide ${s.label}`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{
                  backgroundColor: s.kind === 'invested' ? 'transparent' : s.color,
                  border: s.kind === 'invested' ? `2px dashed ${s.color}` : 'none'
                }}
              />
              <span className="truncate max-w-[140px]">{s.label}</span>
            </button>
          );
        })}
        {hiddenIds.size > 0 && (
          <button
            type="button"
            onClick={resetAll}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold underline ${ui.muted}`}
          >
            Show all
          </button>
        )}
      </div>
    </div>
  );
}
