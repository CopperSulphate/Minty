import React, { useMemo, useState } from 'react';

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
  '#C98A0E',
  '#1F7A6E',
  '#B94A48',
  '#2B6CB0',
  '#6B46C1',
  '#2F855A',
  '#C05621'
];

function fmtShort(val: number, hide = false): string {
  if (hide) return '•••';
  const n = Number(val) || 0;
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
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
// 1. INTERACTIVE DONUT CHART (CATEGORIES / ASSET ALLOCATION)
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

  const clean = useMemo(
    () =>
      slices
        .filter((s) => Number(s.value) > 0)
        .sort((a, b) => b.value - a.value),
    [slices]
  );

  const total = useMemo(() => clean.reduce((s, x) => s + x.value, 0), [clean]);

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

  let cursor = 0;
  const segments = clean.map((item, idx) => {
    const pct = (item.value / total) * 100;
    const sweep = Math.max(0.8, (item.value / total) * 360);
    const start = cursor;
    const end = Math.min(359.99, cursor + sweep);
    cursor += sweep;
    return { ...item, pct, start, end, color: palette[idx % palette.length] };
  });

  const active = activeIdx !== null && segments[activeIdx] ? segments[activeIdx] : null;

  return (
    <div className={`rounded-3xl p-5 ${ui.card}`}>
      <div className="flex items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-extrabold">{title}</h3>
          {subtitle && <p className={`text-[11px] mt-0.5 ${ui.muted}`}>{subtitle}</p>}
        </div>
        <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${ui.surface} ${ui.muted}`}>
          Tap slice
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[164px,1fr] gap-5 items-center">
        <div className="relative mx-auto w-40 h-40">
          <svg viewBox="0 0 120 120" className="w-full h-full">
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
                  key={seg.label}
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
                  key={seg.label}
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
                key={seg.label}
                type="button"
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
                <div className={`h-1.5 rounded-full overflow-hidden mt-1.5 ${ui.surface}`}>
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
// 2. UNIFIED CASH-FLOW WATERFALL (INCOME -> SPEND -> EMI -> INVEST -> NET)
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
  const rows = [
    { label: 'Income', value: income, color: ui.isDark ? '#7EE2B8' : '#0F3D2E', prefix: '+' },
    { label: 'Essentials', value: essentials, color: ui.isDark ? '#E37B75' : '#B94A48', prefix: '-' },
    { label: 'Discretionary', value: discretionary, color: '#F2B134', prefix: '-' },
    { label: 'EMIs', value: emis, color: ui.isDark ? '#F6AD55' : '#C05621', prefix: '-' },
    { label: 'Investments', value: investments, color: ui.isDark ? '#63B3ED' : '#2B6CB0', prefix: '-' },
    {
      label: surplus >= 0 ? 'Unallocated Surplus' : 'Shortfall',
      value: Math.abs(surplus),
      color: surplus >= 0 ? (ui.isDark ? '#7EE2B8' : '#0F3D2E') : (ui.isDark ? '#E37B75' : '#B94A48'),
      prefix: surplus >= 0 ? '=' : '-'
    }
  ];

  const maxVal = Math.max(1, income, essentials + discretionary + emis + investments);

  return (
    <div className={`rounded-3xl p-5 space-y-3 ${ui.card}`}>
      <div>
        <h3 className="text-sm font-extrabold">Monthly Cash-Flow Breakdown</h3>
        <p className={`text-[11px] mt-0.5 ${ui.muted}`}>Income minus essentials, lifestyle, EMIs &amp; investments</p>
      </div>
      <div className="space-y-2.5">
        {rows.map((r) => {
          const pct = r.value === 0 ? 0 : Math.max(1.5, (r.value / maxVal) * 100);
          return (
            <div key={r.label} className="space-y-1">
              <div className="flex justify-between text-xs tabular-nums">
                <span className="font-semibold">{r.label}</span>
                <span className="font-bold">
                  {r.value === 0 ? '₹0' : `${r.prefix} ${fmtINR(r.value, hideBalances)}`}
                </span>
              </div>
              <div className={`h-2.5 rounded-full overflow-hidden ${ui.surface}`}>
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, pct)}%`, backgroundColor: r.color }}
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
// 3. INTERACTIVE SIP STACKED AREA CHART (WITH INFLATION-ADJUSTED REAL VALUE)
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
  if (!schedule || schedule.length === 0) return null;

  const w = 580;
  const h = 210;
  const padL = 52;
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
      const x = xFor(0);
      const y = yFor(schedule[0][key]);
      return `M ${padL} ${padT + innerH} L ${padL} ${y} L ${w - padR} ${y} L ${w - padR} ${padT + innerH} Z`;
    }
    const top = schedule.map((r, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(r[key]).toFixed(1)}`).join(' ');
    return `${top} L ${xFor(schedule.length - 1).toFixed(1)} ${padT + innerH} L ${xFor(0).toFixed(1)} ${padT + innerH} Z`;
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
          <span className={ui.amberText}>Today&apos;s Money: <strong>{fmtShort(sel.realValue, hideBalances)}</strong></span>
        </span>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto touch-pan-y select-none"
        role="img"
        aria-label="SIP compounding projection chart"
      >
        {/* Grid lines & Y ticks */}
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
                x={padL - 6}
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

        {/* Areas */}
        <path d={areaPath('estValue')} fill={ui.isDark ? 'rgba(126,226,184,0.16)' : 'rgba(15,61,46,0.12)'} />
        <path d={areaPath('cumulativePrincipal')} fill={ui.isDark ? 'rgba(143,176,162,0.22)' : 'rgba(75,103,92,0.18)'} />

        {/* Lines */}
        <path d={linePath('flatValue')} fill="none" stroke={ui.isDark ? '#4F7A68' : '#9FB3A6'} strokeWidth="1.75" strokeDasharray="4 4" />
        <path d={linePath('cumulativePrincipal')} fill="none" stroke={ui.isDark ? '#8FB0A2' : '#4B675C'} strokeWidth="2" />
        <path d={linePath('realValue')} fill="none" stroke={ui.isDark ? '#F2B134' : '#B87D0A'} strokeWidth="2.2" />
        <path d={linePath('estValue')} fill="none" stroke={ui.isDark ? '#7EE2B8' : '#0F3D2E'} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />

        {/* Active crosshair & dot */}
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

        {/* X ticks */}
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

        {/* Invisible hit targets for hover/tap scrubbing */}
        {schedule.map((r, i) => {
          const segW = schedule.length === 1 ? innerW : innerW / (schedule.length - 1);
          return (
            <rect
              key={`hit-${r.year}`}
              x={Math.max(padL, xFor(i) - segW / 2)}
              y={padT}
              width={segW}
              height={innerH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
              onClick={() => setHoverIdx(i)}
            />
          );
        })}
      </svg>

      <div className="flex flex-wrap gap-3 text-[10px] font-semibold">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-1 rounded-full" style={{ backgroundColor: ui.isDark ? '#7EE2B8' : '#0F3D2E' }} /> Step-Up Value
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-1 rounded-full" style={{ backgroundColor: ui.isDark ? '#F2B134' : '#B87D0A' }} /> Today&apos;s Money (Real)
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
// 4. EMI AMORTIZATION CURVE (BASELINE VS PREPAY)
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
    const r = Number(annualRate) / 100 / 12;
    const sim = (extra: number) => {
      let bal = Number(principal);
      const pts = [bal];
      for (let m = 0; m < 600 && bal > 1; m++) {
        const interest = bal * r;
        const payment = Number(monthlyEmi) + extra;
        if (payment <= interest) break;
        bal = Math.max(0, bal + interest - payment);
        pts.push(bal);
      }
      return pts;
    };
    const base = sim(0);
    const prepay = extraMonthly > 0 ? sim(extraMonthly) : base;
    return { base, prepay };
  }, [principal, annualRate, monthlyEmi, extraMonthly]);

  const maxMonths = Math.max(2, curves.base.length - 1);
  const w = 440;
  const h = 135;
  const padL = 48;
  const padR = 12;
  const padT = 10;
  const padB = 22;
  const iw = w - padL - padR;
  const ih = h - padT - padB;
  const xFor = (m: number) => padL + (m / maxMonths) * iw;
  const yFor = (b: number) => padT + ih - (b / Math.max(1, principal)) * ih;
  const toD = (arr: number[]) => arr.map((b, m) => `${m === 0 ? 'M' : 'L'} ${xFor(m).toFixed(1)} ${yFor(b).toFixed(1)}`).join(' ');

  return (
    <div className="pt-2">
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
            <text x={padL - 5} y={yFor(principal * t) + 3.5} textAnchor="end" fontSize="9" fill={ui.isDark ? '#8FB0A2' : '#4B675C'}>
              {fmtShort(principal * t, hideBalances)}
            </text>
          </g>
        ))}
        <path d={toD(curves.base)} fill="none" stroke={ui.isDark ? '#8FB0A2' : '#64748B'} strokeWidth="2" strokeDasharray={extraMonthly > 0 ? '4 3' : undefined} />
        {extraMonthly > 0 && (
          <path d={toD(curves.prepay)} fill="none" stroke={ui.isDark ? '#7EE2B8' : '#0F3D2E'} strokeWidth="2.5" strokeLinecap="round" />
        )}
        <text x={padL} y={h - 6} fontSize="9" fill={ui.isDark ? '#8FB0A2' : '#4B675C'}>Now</text>
        <text x={w - padR} y={h - 6} textAnchor="end" fontSize="9" fill={ui.isDark ? '#8FB0A2' : '#4B675C'}>
          {maxMonths} mo
        </text>
      </svg>
    </div>
  );
}

// ============================================================================
// 5. EMERGENCY FUND RUNWAY GAUGE (3M / 6M / 9M MILESTONES)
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
  const maxScale = Math.max(9, targetMonths);
  const clamped = Math.min(maxScale, Math.max(0, Number(monthsCovered) || 0));
  const startAngle = -90;
  const endAngle = startAngle + (clamped / maxScale) * 180;
  const color =
    clamped >= targetMonths
      ? (ui.isDark ? '#7EE2B8' : '#0F3D2E')
      : clamped >= 3
      ? (ui.isDark ? '#F2B134' : '#C98A0E')
      : (ui.isDark ? '#E37B75' : '#B94A48');

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 180 102" className="w-48 h-auto" role="img" aria-label={`Emergency fund runway ${clamped.toFixed(1)} months`}>
        <path
          d={getArcPath(90, 90, 68, -90, 90)}
          fill="none"
          stroke={ui.isDark ? '#14382B' : '#ECF2E8'}
          strokeWidth="14"
          strokeLinecap="round"
        />
        {clamped > 0 && (
          <path
            d={getArcPath(90, 90, 68, startAngle, Math.max(startAngle + 2, endAngle))}
            fill="none"
            stroke={color}
            strokeWidth="14"
            strokeLinecap="round"
          />
        )}
        <text x="90" y="72" textAnchor="middle" fontSize="22" fontWeight="800" fill={ui.isDark ? '#F2F7F4' : '#0F3D2E'}>
          {clamped.toFixed(1)}m
        </text>
        <text x="90" y="88" textAnchor="middle" fontSize="9.5" fontWeight="600" fill={ui.isDark ? '#8FB0A2' : '#4B675C'}>
          of {targetMonths}m target
        </text>
        <text x="16" y="100" fontSize="8.5" fill={ui.isDark ? '#8FB0A2' : '#4B675C'}>0m</text>
        <text x="90" y="14" textAnchor="middle" fontSize="8.5" fill={ui.isDark ? '#8FB0A2' : '#4B675C'}>{(maxScale / 2).toFixed(0)}m</text>
        <text x="164" y="100" textAnchor="end" fontSize="8.5" fill={ui.isDark ? '#8FB0A2' : '#4B675C'}>{maxScale}m</text>
      </svg>
    </div>
  );
}
