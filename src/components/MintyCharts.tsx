import React, { useEffect, useMemo, useState } from 'react';

const CHART_PALETTE = [
  '#7EE2B8',
  '#F2B134',
  '#38B2AC',
  '#E37B75',
  '#63B3ED',
  '#B794F4',
  '#68D391',
  '#F6AD55'
];

const LIGHT_PALETTE = [
  '#0F3D2E',
  '#B87D0A',
  '#1F7A6E',
  '#B94A48',
  '#2B6CB0',
  '#6B46C1',
  '#2F855A',
  '#C05621'
];

function fmtShort(val: number, hide = false): string {
  if (hide) return '₹•••';
  const n = Number(val) || 0;
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 9950000) return `${sign}₹${(abs / 10000000).toFixed(abs >= 100000000 ? 1 : 2)}Cr`;
  if (abs >= 99950) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(abs % 1000 === 0 ? 0 : 1)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

function fmtINR(val: number, hide = false): string {
  if (hide) return '₹ •••••';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Math.round(Number(val) || 0));
}

function getArcPath(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(rad(startAngle));
  const y1 = cy + r * Math.sin(rad(startAngle));
  const x2 = cx + r * Math.cos(rad(endAngle));
  const y2 = cy + r * Math.sin(rad(endAngle));
  const large = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

// ============================================================================
// 1. INTERACTIVE DONUT CHART (NORMALIZED <=360°, OTHER ROLLUP, A11Y)
// ============================================================================
export interface DonutSlice {
  label: string;
  value: number;
  tag?: string;
}

export function InteractiveDonut({
  ui,
  title,
  subtitle,
  slices,
  hideBalances = false,
  centerLabel = 'Total',
  emptyText = 'No data to chart yet.'
}: {
  ui: any;
  title: string;
  subtitle?: string;
  slices: DonutSlice[];
  hideBalances?: boolean;
  centerLabel?: string;
  emptyText?: string;
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const palette = ui.isDark ? CHART_PALETTE : LIGHT_PALETTE;

  const clean = useMemo(() => {
    const sorted = slices
      .filter((s) => Number(s.value) > 0)
      .sort((a, b) => b.value - a.value);
    if (sorted.length <= 7) return sorted;
    const top = sorted.slice(0, 6);
    const otherVal = sorted.slice(6).reduce((sum, item) => sum + Number(item.value), 0);
    return [...top, { label: 'Other', value: otherVal }];
  }, [slices]);

  const total = useMemo(() => clean.reduce((s, x) => s + Number(x.value), 0), [clean]);

  // Reset selected slice whenever the dataset changes (e.g. month switch)
  useEffect(() => {
    setActiveIdx(null);
  }, [total, clean.length]);

  if (clean.length === 0 || total <= 0) {
    return (
      <div className={`rounded-3xl p-5 ${ui.card}`}>
        <h3 className="text-sm font-extrabold">{title}</h3>
        {subtitle && <p className={`text-[11px] mt-0.5 ${ui.muted}`}>{subtitle}</p>}
        <p className={`text-xs mt-4 py-6 text-center rounded-2xl border border-dashed ${ui.border} ${ui.muted}`}>
          {emptyText}
        </p>
      </div>
    );
  }

  // Strictly proportional sweep so cumulative angles never exceed 360°
  let cursor = 0;
  const segments = clean.map((item, idx) => {
    const pct = (item.value / total) * 100;
    const rawSweep = (item.value / total) * 359.98;
    const start = cursor;
    const end = idx === clean.length - 1 ? 359.98 : Math.min(359.98, cursor + Math.max(0.2, rawSweep));
    cursor = Math.max(cursor, end);
    return { ...item, pct, start, end: Math.max(start + 0.1, end), color: palette[idx % palette.length] };
  });

  const active = activeIdx !== null && segments[activeIdx] ? segments[activeIdx] : null;

  return (
    <div className={`rounded-3xl p-5 ${ui.card}`}>
      <div className="flex items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-extrabold">{title}</h3>
          {subtitle && <p className={`text-[11px] mt-0.5 ${ui.muted}`}>{subtitle}</p>}
        </div>
        {segments.length > 1 && (
          <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${ui.surface} ${ui.muted}`}>
            Tap slice
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[164px,1fr] gap-5 items-center">
        <div className="relative mx-auto w-40 h-40">
          <svg
            viewBox="0 0 120 120"
            className="w-full h-full"
            role="img"
            aria-label={`${title}: ${fmtShort(total, hideBalances)} across ${segments.length} categories`}
          >
            <circle
              cx="60"
              cy="60"
              r="46"
              fill="none"
              stroke={ui.isDark ? '#14382B' : '#ECF2E8'}
              strokeWidth="16"
            />
            {segments.map((seg, idx) => {
              const isSelected = activeIdx === idx;
              const dimmed = activeIdx !== null && !isSelected;
              return segments.length === 1 ? (
                <circle
                  key={`${idx}-${seg.label}`}
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={isSelected ? '19' : '16'}
                  className="cursor-pointer transition-all duration-200"
                  onClick={() => setActiveIdx(isSelected ? null : idx)}
                />
              ) : (
                <path
                  key={`${idx}-${seg.label}`}
                  d={getArcPath(60, 60, 46, seg.start, seg.end)}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={isSelected ? '19' : '16'}
                  strokeLinecap="butt"
                  opacity={dimmed ? 0.3 : 1}
                  className="cursor-pointer transition-all duration-200"
                  onClick={() => setActiveIdx(isSelected ? null : idx)}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
            <span className={`text-[10px] font-semibold truncate max-w-[92px] ${ui.muted}`}>
              {active ? active.label : centerLabel}
            </span>
            <span className="text-sm font-extrabold tabular-nums">
              {fmtShort(active ? active.value : total, hideBalances)}
            </span>
            {active && (
              <span className={`text-[10px] font-bold tabular-nums ${ui.accentText}`}>
                {active.pct.toFixed(1)}%
              </span>
            )}
          </div>
        </div>

        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {segments.map((seg, idx) => {
            const isSelected = activeIdx === idx;
            return (
              <button
                key={`${idx}-${seg.label}`}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setActiveIdx(isSelected ? null : idx)}
                className={`w-full text-left px-2.5 py-2 rounded-xl transition ${
                  isSelected ? ui.surface : 'hover:opacity-85'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 min-w-0 font-semibold">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                    <span className="truncate">{seg.label}</span>
                    {seg.tag && (
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${ui.surface} ${ui.muted}`}>
                        {seg.tag}
                      </span>
                    )}
                  </span>
                  <span className="font-bold tabular-nums shrink-0">
                    {fmtINR(seg.value, hideBalances)}{' '}
                    <span className={`text-[10px] font-medium ${ui.muted}`}>({seg.pct.toFixed(0)}%)</span>
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={Math.round(seg.pct)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className={`h-1.5 rounded-full overflow-hidden mt-1.5 ${ui.surface}`}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, seg.pct)}%`, backgroundColor: seg.color }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. MONTHLY CASH-FLOW BREAKDOWN (WITH % OF INCOME & PRIVACY MASKING)
// ============================================================================
export function CashFlowWaterfall({
  ui,
  income,
  essentials,
  discretionary,
  emis,
  investments,
  hideBalances = false
}: {
  ui: any;
  income: number;
  essentials: number;
  discretionary: number;
  emis: number;
  investments: number;
  hideBalances?: boolean;
}) {
  const surplus = income - essentials - discretionary - emis - investments;
  const totalOut = essentials + discretionary + emis + investments;
  const base = Math.max(1, income, totalOut);

  const rows = [
    { label: 'Income', value: income, color: ui.isDark ? '#7EE2B8' : '#0F3D2E', prefix: '+', pct: income > 0 ? 100 : 0 },
    { label: 'Essentials', value: essentials, color: ui.isDark ? '#E37B75' : '#B94A48', prefix: '-', pct: income > 0 ? (essentials / income) * 100 : 0 },
    { label: 'Discretionary', value: discretionary, color: ui.isDark ? '#F2B134' : '#B87D0A', prefix: '-', pct: income > 0 ? (discretionary / income) * 100 : 0 },
    { label: 'EMIs', value: emis, color: ui.isDark ? '#F6AD55' : '#C05621', prefix: '-', pct: income > 0 ? (emis / income) * 100 : 0 },
    { label: 'Investments', value: investments, color: ui.isDark ? '#63B3ED' : '#2B6CB0', prefix: '-', pct: income > 0 ? (investments / income) * 100 : 0 },
    {
      label: surplus >= 0 ? 'Unallocated Surplus' : 'Shortfall',
      value: Math.abs(surplus),
      color: surplus >= 0 ? (ui.isDark ? '#7EE2B8' : '#0F3D2E') : (ui.isDark ? '#E37B75' : '#B94A48'),
      prefix: surplus >= 0 ? '=' : '-',
      pct: income > 0 ? (Math.abs(surplus) / income) * 100 : 0
    }
  ];

  return (
    <div className={`rounded-3xl p-5 space-y-3 ${ui.card}`}>
      <div>
        <h3 className="text-sm font-extrabold">Monthly Cash-Flow Breakdown</h3>
        <p className={`text-[11px] mt-0.5 ${ui.muted}`}>Income minus essentials, lifestyle, EMIs &amp; investments</p>
      </div>
      <div className="space-y-2.5">
        {rows.map((r) => {
          const barPct = r.value === 0 ? 0 : Math.max(1.5, (r.value / base) * 100);
          return (
            <div key={r.label} className="space-y-1">
              <div className="flex justify-between gap-2 text-xs tabular-nums">
                <span className="font-semibold">
                  {r.label}{' '}
                  {income > 0 && r.label !== 'Income' && (
                    <span className={`text-[10px] font-medium ${ui.muted}`}>({r.pct.toFixed(0)}%)</span>
                  )}
                </span>
                <span className="font-bold">
                  {hideBalances
                    ? fmtINR(r.value, true)
                    : r.value === 0
                    ? '₹0'
                    : `${r.prefix} ${fmtINR(r.value, false)}`}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={r.label}
                aria-valuenow={Math.round(barPct)}
                aria-valuemin={0}
                aria-valuemax={100}
                className={`h-2.5 rounded-full overflow-hidden ${ui.surface}`}
              >
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, barPct)}%`, backgroundColor: r.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// 3. INTERACTIVE SIP AREA CHART (TOUCH + POINTER SCRUBBING, SAFE PADDING)
// ============================================================================
export function SipAreaChart({
  ui,
  schedule,
  hideBalances = false
}: {
  ui: any;
  schedule: Array<{
    year: number;
    cumulativePrincipal: number;
    estValue: number;
    realValue: number;
    flatValue: number;
  }>;
  hideBalances?: boolean;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    setHoverIdx(null);
  }, [schedule.length]);

  if (!schedule || schedule.length === 0) return null;

  const w = 580;
  const h = 216;
  const padL = 62;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const maxVal = Math.max(1, ...schedule.map((r) => Math.max(r.estValue, r.flatValue, r.cumulativePrincipal)));
  const xFor = (i: number) =>
    schedule.length === 1 ? padL + innerW / 2 : padL + (i / (schedule.length - 1)) * innerW;
  const yFor = (v: number) => padT + innerH - (v / maxVal) * innerH;

  const linePath = (key: 'estValue' | 'cumulativePrincipal' | 'realValue' | 'flatValue') =>
    schedule.map((r, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(r[key]).toFixed(1)}`).join(' ');

  const areaPath = (key: 'estValue' | 'cumulativePrincipal') => {
    if (schedule.length === 1) {
      const y = yFor(schedule[0][key]);
      return `M ${padL} ${padT + innerH} L ${padL} ${y} L ${w - padR} ${y} L ${w - padR} ${padT + innerH} Z`;
    }
    const top = schedule.map((r, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(r[key]).toFixed(1)}`).join(' ');
    return `${top} L ${xFor(schedule.length - 1).toFixed(1)} ${padT + innerH} L ${xFor(0).toFixed(1)} ${padT + innerH} Z`;
  };

  const handlePointerAt = (clientX: number, rect: DOMRect) => {
    if (schedule.length <= 1) return setHoverIdx(0);
    const svgX = ((clientX - rect.left) / rect.width) * w;
    const ratio = Math.max(0, Math.min(1, (svgX - padL) / innerW));
    setHoverIdx(Math.round(ratio * (schedule.length - 1)));
  };

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const selIdx = hoverIdx !== null && schedule[hoverIdx] ? hoverIdx : schedule.length - 1;
  const sel = schedule[selIdx];

  return (
    <div className="space-y-2.5">
      <div className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl text-[11px] tabular-nums ${ui.surface}`}>
        <span className="font-extrabold">Year {sel.year}</span>
        <span className="flex flex-wrap gap-x-3 gap-y-0.5">
          <span>Invested: <strong>{fmtShort(sel.cumulativePrincipal, hideBalances)}</strong></span>
          <span className={ui.accentText}>Est. Value: <strong>{fmtShort(sel.estValue, hideBalances)}</strong></span>
          <span className={ui.amberText}>Real: <strong>{fmtShort(sel.realValue, hideBalances)}</strong></span>
          <span className={ui.muted}>Flat: <strong>{fmtShort(sel.flatValue, hideBalances)}</strong></span>
        </span>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto touch-pan-y select-none cursor-crosshair"
        role="img"
        aria-label="SIP compounding projection chart"
        onMouseMove={(e) => handlePointerAt(e.clientX, e.currentTarget.getBoundingClientRect())}
        onTouchMove={(e) => {
          if (e.touches[0]) handlePointerAt(e.touches[0].clientX, e.currentTarget.getBoundingClientRect());
        }}
        onTouchStart={(e) => {
          if (e.touches[0]) handlePointerAt(e.touches[0].clientX, e.currentTarget.getBoundingClientRect());
        }}
        onClick={(e) => handlePointerAt(e.clientX, e.currentTarget.getBoundingClientRect())}
      >
        {yTicks.map((t) => {
          const val = maxVal * t;
          const y = yFor(val);
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke={ui.isDark ? '#1E493A' : '#DCE7DB'}
                strokeWidth="1"
                strokeDasharray={t === 0 ? undefined : '3 3'}
              />
              <text
                x={padL - 7}
                y={y + 3.5}
                textAnchor="end"
                fontSize="9.5"
                fill={ui.isDark ? '#8FB0A2' : '#4B675C'}
              >
                {fmtShort(val, hideBalances)}
              </text>
            </g>
          );
        })}

        <path d={areaPath('estValue')} fill={ui.isDark ? 'rgba(126,226,184,0.16)' : 'rgba(15,61,46,0.12)'} />
        <path d={areaPath('cumulativePrincipal')} fill={ui.isDark ? 'rgba(143,176,162,0.22)' : 'rgba(75,103,92,0.18)'} />

        <path d={linePath('flatValue')} fill="none" stroke={ui.isDark ? '#4F7A68' : '#9FB3A6'} strokeWidth="1.75" strokeDasharray="4 4" />
        <path d={linePath('cumulativePrincipal')} fill="none" stroke={ui.isDark ? '#8FB0A2' : '#4B675C'} strokeWidth="2" />
        <path d={linePath('realValue')} fill="none" stroke={ui.isDark ? '#F2B134' : '#B87D0A'} strokeWidth="2.2" />
        <path d={linePath('estValue')} fill="none" stroke={ui.isDark ? '#7EE2B8' : '#0F3D2E'} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />

        <line
          x1={xFor(selIdx)}
          y1={padT}
          x2={xFor(selIdx)}
          y2={padT + innerH}
          stroke={ui.isDark ? '#7EE2B8' : '#0F3D2E'}
          strokeWidth="1"
          strokeDasharray="3 3"
          opacity="0.55"
        />
        <circle cx={xFor(selIdx)} cy={yFor(sel.estValue)} r="4.5" fill={ui.isDark ? '#7EE2B8' : '#0F3D2E'} />
        <circle cx={xFor(selIdx)} cy={yFor(sel.realValue)} r="3.5" fill={ui.isDark ? '#F2B134' : '#B87D0A'} />
        <circle cx={xFor(selIdx)} cy={yFor(sel.cumulativePrincipal)} r="3" fill={ui.isDark ? '#8FB0A2' : '#4B675C'} />

        {schedule.map((r, i) => {
          const show =
            schedule.length <= 10 ||
            i === 0 ||
            i === schedule.length - 1 ||
            i % Math.ceil(schedule.length / 6) === 0;
          if (!show) return null;
          return (
            <text
              key={r.year}
              x={xFor(i)}
              y={h - 8}
              textAnchor="middle"
              fontSize="9.5"
              fill={ui.isDark ? '#8FB0A2' : '#4B675C'}
            >
              Y{r.year}
            </text>
          );
        })}
      </svg>

      <div className="flex flex-wrap gap-3 text-[10px] font-semibold">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-1 rounded-full" style={{ backgroundColor: ui.isDark ? '#7EE2B8' : '#0F3D2E' }} /> Step-Up Value
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-1 rounded-full" style={{ backgroundColor: ui.isDark ? '#F2B134' : '#B87D0A' }} /> Today&apos;s Money
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-1 rounded-full" style={{ backgroundColor: ui.isDark ? '#8FB0A2' : '#4B675C' }} /> Invested
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 border-t-2 border-dashed" style={{ borderColor: ui.isDark ? '#4F7A68' : '#9FB3A6' }} /> Flat SIP
        </span>
      </div>
    </div>
  );
}

// ============================================================================
// 4. EMI AMORTIZATION CURVE (SAFE ON 0% RATE, PRINCIPAL <= 0 & INFEASIBLE EMI)
// ============================================================================
export function EmiAmortizationChart({
  ui,
  principal,
  annualRate,
  monthlyEmi,
  extraMonthly = 0,
  hideBalances = false
}: {
  ui: any;
  principal: number;
  annualRate: number;
  monthlyEmi: number;
  extraMonthly?: number;
  hideBalances?: boolean;
}) {
  const curves = useMemo(() => {
    const p = Number(principal) || 0;
    const r = Math.max(0, Number(annualRate) || 0) / 100 / 12;
    if (p <= 0 || Number(monthlyEmi) <= 0) return { base: [], prepay: [], infeasible: false };
    const sim = (extra: number) => {
      let bal = p;
      const pts = [bal];
      for (let m = 0; m < 600 && bal > 1; m++) {
        const interest = bal * r;
        const payment = Number(monthlyEmi) + extra;
        if (payment <= interest) return { pts, infeasible: true };
        bal = Math.max(0, bal + interest - payment);
        pts.push(bal);
      }
      return { pts, infeasible: false };
    };
    const base = sim(0);
    const prepay = extraMonthly > 0 ? sim(extraMonthly) : base;
    return { base: base.pts, prepay: prepay.pts, infeasible: base.infeasible };
  }, [principal, annualRate, monthlyEmi, extraMonthly]);

  if (curves.base.length <= 1 || curves.infeasible) {
    return null;
  }

  const maxMonths = Math.max(1, curves.base.length - 1, curves.prepay.length - 1);
  const w = 440;
  const h = 148;
  const padL = 56;
  const padR = 14;
  const padT = 10;
  const padB = 22;
  const iw = w - padL - padR;
  const ih = h - padT - padB;
  const xFor = (m: number) => padL + (m / maxMonths) * iw;
  const yFor = (b: number) => padT + ih - (b / Math.max(1, principal)) * ih;
  const toD = (arr: number[]) => arr.map((b, m) => `${m === 0 ? 'M' : 'L'} ${xFor(m).toFixed(1)} ${yFor(b).toFixed(1)}`).join(' ');

  return (
    <div className="pt-2 space-y-1.5">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="EMI balance amortization curve">
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line
              x1={padL}
              y1={yFor(principal * t)}
              x2={w - padR}
              y2={yFor(principal * t)}
              stroke={ui.isDark ? '#1E493A' : '#DCE7DB'}
              strokeDasharray={t === 0 ? undefined : '3 3'}
            />
            <text x={padL - 6} y={yFor(principal * t) + 3.5} textAnchor="end" fontSize="9" fill={ui.isDark ? '#8FB0A2' : '#4B675C'}>
              {fmtShort(principal * t, hideBalances)}
            </text>
          </g>
        ))}
        <path
          d={toD(curves.base)}
          fill="none"
          stroke={ui.isDark ? '#8FB0A2' : '#64748B'}
          strokeWidth="2"
          strokeDasharray={extraMonthly > 0 ? '4 3' : undefined}
        />
        {extraMonthly > 0 && curves.prepay.length > 1 && (
          <path
            d={toD(curves.prepay)}
            fill="none"
            stroke={ui.isDark ? '#7EE2B8' : '#0F3D2E'}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        )}
        <text x={padL} y={h - 6} fontSize="9" fill={ui.isDark ? '#8FB0A2' : '#4B675C'}>Now</text>
        <text x={padL + iw / 2} y={h - 6} textAnchor="middle" fontSize="9" fill={ui.isDark ? '#8FB0A2' : '#4B675C'}>
          {Math.round(maxMonths / 2)} mo
        </text>
        <text x={w - padR} y={h - 6} textAnchor="end" fontSize="9" fill={ui.isDark ? '#8FB0A2' : '#4B675C'}>
          {maxMonths} mo
        </text>
      </svg>
      <div className="flex flex-wrap gap-3 text-[10px] font-semibold px-1">
        <span className="flex items-center gap-1.5">
          <span className="w-3 border-t-2 border-dashed" style={{ borderColor: ui.isDark ? '#8FB0A2' : '#64748B' }} /> Current pace ({curves.base.length - 1} mo)
        </span>
        {extraMonthly > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-1 rounded-full" style={{ backgroundColor: ui.isDark ? '#7EE2B8' : '#0F3D2E' }} /> With prepay ({curves.prepay.length - 1} mo)
          </span>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 5. EMERGENCY FUND RUNWAY GAUGE (UNCAPPED READOUT + EXACT MIDPOINT + TICKS)
// ============================================================================
export function EmergencyRunwayGauge({
  ui,
  monthsCovered,
  targetMonths = 6
}: {
  ui: any;
  monthsCovered: number;
  targetMonths?: number;
}) {
  const actual = Math.max(0, Number(monthsCovered) || 0);
  const maxScale = Math.max(9, targetMonths);
  const clamped = Math.min(maxScale, actual);
  const startAngle = -90;
  const endAngle = startAngle + (clamped / maxScale) * 180;
  const midpoint = maxScale / 2;
  const midLabel = Number.isInteger(midpoint) ? `${midpoint}m` : `${midpoint.toFixed(1)}m`;

  const color =
    actual >= targetMonths
      ? (ui.isDark ? '#7EE2B8' : '#0F3D2E')
      : actual >= 3
      ? (ui.isDark ? '#F2B134' : '#B87D0A')
      : (ui.isDark ? '#E37B75' : '#B94A48');

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 200 116"
        className="w-52 h-auto"
        role="img"
        aria-label={`Emergency fund runway ${actual.toFixed(1)} months of ${targetMonths} month target`}
      >
        <path
          d={getArcPath(100, 96, 68, -90, 90)}
          fill="none"
          stroke={ui.isDark ? '#14382B' : '#ECF2E8'}
          strokeWidth="14"
          strokeLinecap="round"
        />
        {clamped > 0 && (
          <path
            d={getArcPath(100, 96, 68, startAngle, Math.max(startAngle + 2, endAngle))}
            fill="none"
            stroke={color}
            strokeWidth="14"
            strokeLinecap="round"
          />
        )}
        <text x="100" y="76" textAnchor="middle" fontSize="22" fontWeight="800" fill={ui.isDark ? '#F2F7F4' : '#0F3D2E'}>
          {actual.toFixed(1)}m
        </text>
        <text x="100" y="94" textAnchor="middle" fontSize="10" fontWeight="600" fill={ui.isDark ? '#8FB0A2' : '#4B675C'}>
          of {targetMonths}m target
        </text>
        <text x="22" y="112" fontSize="9" fill={ui.isDark ? '#8FB0A2' : '#4B675C'}>0m</text>
        <text x="100" y="13" textAnchor="middle" fontSize="9" fill={ui.isDark ? '#8FB0A2' : '#4B675C'}>{midLabel}</text>
        <text x="178" y="112" textAnchor="end" fontSize="9" fill={ui.isDark ? '#8FB0A2' : '#4B675C'}>{maxScale}m+</text>
      </svg>
    </div>
  );
}
