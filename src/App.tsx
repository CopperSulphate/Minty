import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { supabase } from './lib/supabase';
import {
  getSyncMeta,
  setSyncMeta,
  stripLocalOnlyFields,
  mergeCloudWithLocalLock,
  pullCloudState,
  pushCloudState,
  invokeMintyAi
} from './lib/cloudSync';
import {
  exportTextFile,
  tryBiometricUnlock,
  updateNativeStatusBar,
  initNativeShell,
  closeExternalBrowser,
  NATIVE_OAUTH_REDIRECT
} from './lib/platform';
import { CloudSyncCard } from './components/CloudSyncCard';
import {
  InteractiveDonut,
  CashFlowWaterfall,
  SipAreaChart,
  EmiAmortizationChart,
  EmergencyRunwayGauge
} from './components/MintyCharts';
import { RecurringCard, isRecurringPostedForMonth, markRecurringPosted } from './components/RecurringCard';
import { buildDemoState } from './lib/demoData';
import { getByokGeminiKey, setByokGeminiKey, invokeByokGemini, testByokGeminiKey } from './lib/byokAi';
import { parseCsvTransactions } from './lib/csvImport';
import { searchMutualFunds } from './lib/mfApi';
import { HoldingDetailModal } from './components/HoldingDetailModal';
import { MultiLineTimelineChart } from './components/MultiLineTimelineChart';
import { SipBacktestPanel } from './components/SipBacktestPanel';
import {
  TIMELINE_PERIODS,
  buildPortfolioTimeline,
  getHoldingColor,
  getTotalColor
} from './lib/portfolioMath';
import {
  searchStockSymbols,
  fetchHoldingSeries,
  getCachedSeries,
  holdingMarketKey,
  formatSignedPct,
  formatUnitPrice
} from './lib/marketData';

// ============================================================================
// INLINE SVG ICONS (REACT 18 NATIVE — ZERO EXTERNAL ICON VERSION MISMATCH)
// ============================================================================
const SvgIcon = ({ className = 'w-4 h-4', children, ...props }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
    {...props}
  >
    {children}
  </svg>
);

const Home = (p) => <SvgIcon {...p}><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5Z" /></SvgIcon>;
const ArrowLeftRight = (p) => <SvgIcon {...p}><path d="M8 3 4 7l4 4" /><path d="M4 7h16" /><path d="m16 21 4-4-4-4" /><path d="M20 17H4" /></SvgIcon>;
const Plus = (p) => <SvgIcon {...p}><path d="M12 5v14" /><path d="M5 12h14" /></SvgIcon>;
const TrendingUp = (p) => <SvgIcon {...p}><polyline points="22 7 13.5 15.5 8.5 10.5 2 17" /><polyline points="16 7 22 7 22 13" /></SvgIcon>;
const Sparkles = (p) => <SvgIcon {...p}><path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" /><path d="M19 16v4" /><path d="M17 18h4" /></SvgIcon>;
const Eye = (p) => <SvgIcon {...p}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></SvgIcon>;
const EyeOff = (p) => <SvgIcon {...p}><path d="M9.9 4.2A10.9 10.9 0 0 1 12 4c6.5 0 10 8 10 8a18.5 18.5 0 0 1-3.2 4.3" /><path d="M6.6 6.6A18.3 18.3 0 0 0 2 12s3.5 8 10 8a10.4 10.4 0 0 0 5.4-1.6" /><line x1="2" y1="2" x2="22" y2="22" /></SvgIcon>;
const Sun = (p) => <SvgIcon {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41" /></SvgIcon>;
const Moon = (p) => <SvgIcon {...p}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></SvgIcon>;
const Monitor = (p) => <SvgIcon {...p}><rect x="2" y="3" width="20" height="14" rx="2" /><path d="M8 21h8" /><path d="M12 17v4" /></SvgIcon>;
const Settings = (p) => <SvgIcon {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" /></SvgIcon>;
const ChevronLeft = (p) => <SvgIcon {...p}><path d="m15 18-6-6 6-6" /></SvgIcon>;
const ChevronRight = (p) => <SvgIcon {...p}><path d="m9 18 6-6-6-6" /></SvgIcon>;
const ChevronDown = (p) => <SvgIcon {...p}><path d="m6 9 6 6 6-6" /></SvgIcon>;
const Lock = (p) => <SvgIcon {...p}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></SvgIcon>;
const ShieldCheck = (p) => <SvgIcon {...p}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" /><path d="m9 12 2 2 4-4" /></SvgIcon>;
const Search = (p) => <SvgIcon {...p}><circle cx="11" cy="11" r="7" /><path d="m21 21-4.35-4.35" /></SvgIcon>;
const Trash2 = (p) => <SvgIcon {...p}><path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /></SvgIcon>;
const Edit3 = (p) => <SvgIcon {...p}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></SvgIcon>;
const Download = (p) => <SvgIcon {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></SvgIcon>;
const Upload = (p) => <SvgIcon {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></SvgIcon>;
const RotateCcw = (p) => <SvgIcon {...p}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></SvgIcon>;
const Send = (p) => <SvgIcon {...p}><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></SvgIcon>;
const Globe = (p) => <SvgIcon {...p}><circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z" /></SvgIcon>;
const WifiOff = (p) => <SvgIcon {...p}><line x1="2" y1="2" x2="22" y2="22" /><path d="M8.5 16.5a5 5 0 0 1 7 0" /><path d="M5 13a10 10 0 0 1 5.2-2.7" /><path d="M16.7 11.4A10 10 0 0 1 19 13" /><line x1="12" y1="20" x2="12.01" y2="20" /></SvgIcon>;
const X = (p) => <SvgIcon {...p}><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></SvgIcon>;
const AlertCircle = (p) => <SvgIcon {...p}><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></SvgIcon>;
const Calendar = (p) => <SvgIcon {...p}><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></SvgIcon>;
const Fingerprint = (p) => <SvgIcon {...p}><path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" /><path d="M14 13.12c0 2.38 0 6.38-1 8.88" /><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" /><path d="M2 12a10 10 0 0 1 18-6" /><path d="M2 16h.01" /><path d="M21.8 16c.2-2 .131-5.354 0-6" /><path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" /><path d="M8.65 22c.21-.66.45-1.32.57-2" /><path d="M9 6.8a6 6 0 0 1 9 5.2v2" /></SvgIcon>;
const CheckCircle2 = (p) => <SvgIcon {...p}><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></SvgIcon>;
const Target = (p) => <SvgIcon {...p}><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" /></SvgIcon>;
const Calculator = (p) => <SvgIcon {...p}><rect x="4" y="2" width="16" height="20" rx="2" /><line x1="8" y1="6" x2="16" y2="6" /><line x1="8" y1="10" x2="8.01" y2="10" /><line x1="12" y1="10" x2="12.01" y2="10" /><line x1="16" y1="10" x2="16.01" y2="10" /><line x1="8" y1="14" x2="8.01" y2="14" /><line x1="12" y1="14" x2="12.01" y2="14" /><line x1="16" y1="14" x2="16.01" y2="14" /><line x1="8" y1="18" x2="8.01" y2="18" /><line x1="12" y1="18" x2="16" y2="18" /></SvgIcon>;

// ============================================================================
// CONSTANTS & DEFAULTS (ZERO HARDCODED PERSONAL DATA)
// ============================================================================
const STORAGE_KEY = 'minty_os_v3';

const DEFAULT_CATEGORIES = [
  // Essential expense categories
  { name: 'Rent', type: 'expense', essential: true },
  { name: 'Groceries', type: 'expense', essential: true },
  { name: 'Utilities', type: 'expense', essential: true },
  { name: 'Transport', type: 'expense', essential: true },
  { name: 'Health', type: 'expense', essential: true },
  { name: 'EMIs', type: 'expense', essential: true },
  { name: 'Insurance', type: 'expense', essential: true },
  { name: 'Family Support', type: 'expense', essential: true },
  // Non-essential expense categories
  { name: 'Dining', type: 'expense', essential: false },
  { name: 'Food & Lunch', type: 'expense', essential: false },
  { name: 'Shopping', type: 'expense', essential: false },
  { name: 'Personal Care', type: 'expense', essential: false },
  { name: 'Entertainment', type: 'expense', essential: false },
  { name: 'Subscriptions', type: 'expense', essential: false },
  { name: 'Travel', type: 'expense', essential: false },
  { name: 'Miscellaneous', type: 'expense', essential: false },
  // Flow categories
  { name: 'Investments', type: 'investment', essential: false },
  { name: 'Income', type: 'income', essential: false }
];

const PAYMENT_METHODS = ['UPI', 'Cash', 'Debit Card', 'Credit Card', 'Net Banking', 'Auto-Debit'];

const ASSET_TYPES = [
  'Mutual Funds',
  'Stocks',
  'ETFs',
  'FD',
  'PPF',
  'EPF',
  'Gold',
  'Cash / Savings'
];

const INSURANCE_TYPES = [
  'Employer Health',
  'Personal Health',
  'Super Top-Up',
  'Term Life',
  'Other'
];

const DEFAULT_CHECKLIST = [
  { id: 'c1', label: 'Verified exact sum insured & room-rent / co-pay limits', checked: false },
  { id: 'c2', label: 'Confirmed whether dependents / parents are covered', checked: false },
  { id: 'c3', label: 'Evaluated personal health cover independent of employer', checked: false },
  { id: 'c4', label: 'Assessed term life insurance need if dependents exist', checked: false }
];

function getCurrentYYYYMM() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getCurrentDateStr() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getEmptyState() {
  return {
    version: 3,
    profile: {
      onboarded: false,
      name: '',
      monthlyIncome: 0,
      salaryDay: 1,
      bankBalance: 0,
      monthlyBuffer: 0,
      essentialBaselineFallback: 0,
      emergencyLookback: 6,
      emergencyTargetMonths: 6,
      hideBalances: false,
      theme: 'light',
      includeBankInEmergency: true,
      autoUpdateBankBalance: false,
      appLockEnabled: false,
      pinHash: ''
    },
    categories: DEFAULT_CATEGORIES,
    transactions: [],
    investments: [],
    emis: [],
    goals: [],
    insurance: [],
    insuranceChecklist: DEFAULT_CHECKLIST,
    recurring: [],
    budgets: {},
    budgetRollover: false,
    chatHistory: []
  };
}

// ============================================================================
// UTILITIES: INR FORMATTING, DATES, CRYPTO & FINANCIAL MATH
// ============================================================================
const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0
});

function formatINR(amount, hide = false) {
  if (hide) return '₹ •••••';
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₹0';
  return inrFormatter.format(Math.round(num));
}

function formatShortINR(amount, hide = false) {
  if (hide) return '₹•••';
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₹0';
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(abs % 1000 === 0 ? 0 : 1)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

function shiftMonth(yyyyMm, delta) {
  const [y, m] = yyyyMm.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(yyyyMm, short = false) {
  const [y, m] = yyyyMm.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-IN', { month: short ? 'short' : 'short', year: short ? undefined : 'numeric' });
}

function getTrailingMonths(endYYYYMM, count) {
  const arr = [];
  for (let i = count - 1; i >= 0; i--) {
    arr.push(shiftMonth(endYYYYMM, -i));
  }
  return arr;
}

function addMonthsToYearMonth(yearMonth, monthsToAdd) {
  if (!yearMonth || !yearMonth.includes('-')) return '—';
  const [y, m] = yearMonth.split('-').map(Number);
  const d = new Date(y, m - 1 + Math.max(0, monthsToAdd - 1), 1);
  return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

function monthsBetweenNowAnd(dateStr) {
  if (!dateStr) return 12;
  const now = new Date();
  const target = new Date(dateStr);
  if (Number.isNaN(target.getTime())) return 12;
  const diff = (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth());
  return Math.max(1, diff);
}

function classifyHorizon(dateStr) {
  const m = monthsBetweenNowAnd(dateStr);
  if (m <= 36) return { label: 'Short-term (0–3 yrs)', key: 'short' };
  if (m <= 60) return { label: 'Medium-term (3–5 yrs)', key: 'medium' };
  return { label: 'Long-term (5+ yrs)', key: 'long' };
}

function getHorizonGuidance(key) {
  if (key === 'short') {
    return 'Prioritise capital preservation & liquidity (High-yield savings, RD, Liquid / Ultra-Short Debt). Avoid equity funds for goals under 3 years.';
  }
  if (key === 'medium') {
    return 'Balance stability with moderate growth (Short-duration debt, Conservative Hybrid, or Arbitrage funds).';
  }
  return 'Suited for long-term inflation-beating compounding (Diversified Equity Index / Large & Midcap SIP) with periodic rebalancing.';
}

function clampDayForMonth(day, year, monthZeroIndexed) {
  const daysInMonth = new Date(year, monthZeroIndexed + 1, 0).getDate();
  return Math.min(daysInMonth, Math.max(1, Number(day) || 1));
}

function getDaysUntilSalary(salaryDay) {
  const now = new Date();
  const desiredDay = Math.min(31, Math.max(1, Number(salaryDay) || 1));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let targetDay = clampDayForMonth(desiredDay, now.getFullYear(), now.getMonth());
  let target = new Date(now.getFullYear(), now.getMonth(), targetDay);
  if (target <= today) {
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    targetDay = clampDayForMonth(desiredDay, nextMonth.getFullYear(), nextMonth.getMonth());
    target = new Date(nextMonth.getFullYear(), nextMonth.getMonth(), targetDay);
  }
  const diffMs = target.getTime() - today.getTime();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

function isDueBeforeSalary(dueDay, salaryDay) {
  const now = new Date();
  const nowDay = now.getDate();
  const d = clampDayForMonth(Math.min(31, Math.max(1, Number(dueDay) || 1)), now.getFullYear(), now.getMonth());
  const s = clampDayForMonth(Math.min(31, Math.max(1, Number(salaryDay) || 1)), now.getFullYear(), now.getMonth());
  if (nowDay < s) {
    return d >= nowDay && d < s;
  }
  return d >= nowDay || d < s;
}

async function hashPin(pin) {
  const salted = `minty_os_v3_salt_${pin}`;
  if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
    try {
      const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(salted));
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // fallback below
    }
  }
  // Safe deterministic fallback hash
  let h = 2166136261;
  for (let i = 0; i < salted.length; i++) {
    h ^= salted.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fb_${(h >>> 0).toString(16)}`;
}

// Compute Step-Up SIP with year-by-year principal increment & inflation-adjusted value
function computeStepUpSip(monthlySip, stepUpPct, returnPct, years, inflationPct) {
  const r = returnPct / 100 / 12;
  const step = stepUpPct / 100;
  const inf = inflationPct / 100;
  let balanceStep = 0;
  let balanceFlat = 0;
  let totalPrincipalStep = 0;
  let totalPrincipalFlat = 0;
  const schedule = [];

  for (let yr = 1; yr <= years; yr++) {
    const curMonthly = monthlySip * Math.pow(1 + step, yr - 1);
    const prevMonthly = yr === 1 ? monthlySip : monthlySip * Math.pow(1 + step, yr - 2);
    const yearlyPrincipal = curMonthly * 12;
    const yearlyIncrement = yr === 1 ? 0 : yearlyPrincipal - prevMonthly * 12;

    for (let m = 1; m <= 12; m++) {
      balanceStep = (balanceStep + curMonthly) * (1 + r);
      balanceFlat = (balanceFlat + monthlySip) * (1 + r);
    }

    totalPrincipalStep += yearlyPrincipal;
    totalPrincipalFlat += monthlySip * 12;
    const realValue = balanceStep / Math.pow(1 + inf, yr);

    schedule.push({
      year: yr,
      monthlySip: Math.round(curMonthly),
      yearlyPrincipal: Math.round(yearlyPrincipal),
      principalIncrement: Math.round(yearlyIncrement),
      cumulativePrincipal: Math.round(totalPrincipalStep),
      estValue: Math.round(balanceStep),
      flatValue: Math.round(balanceFlat),
      realValue: Math.round(realValue)
    });
  }

  return {
    schedule,
    totalInvested: Math.round(totalPrincipalStep),
    projectedCorpus: Math.round(balanceStep),
    estimatedGains: Math.round(balanceStep - totalPrincipalStep),
    realCorpus: Math.round(balanceStep / Math.pow(1 + inf, years)),
    flatCorpus: Math.round(balanceFlat),
    extraFromStepUp: Math.round(balanceStep - balanceFlat)
  };
}

// Helper: Credit Card & Cash entries do not directly move bank balance
function affectsBankBalance(entry) {
  if (!entry) return false;
  return entry.paymentMethod !== 'Credit Card' && entry.paymentMethod !== 'Cash';
}

// Compute EMI principal/interest split & prepayment savings (handles 0% rate & infeasible EMI)
function computeEmiPrepayment(principal, annualRate, monthlyEmi, remainingMonths, extraMonthly = 0) {
  if (!principal || principal <= 0 || remainingMonths <= 0 || monthlyEmi <= 0) {
    return null;
  }
  const r = Math.max(0, Number(annualRate) || 0) / 100 / 12;
  const simulate = (extra) => {
    let bal = Number(principal);
    let totalInterest = 0;
    let months = 0;
    const maxIter = Math.max(remainingMonths * 2, 600);
    while (bal > 0.5 && months < maxIter) {
      const interest = bal * r;
      let payment = monthlyEmi + extra;
      if (payment <= interest) {
        return { months: remainingMonths, totalInterest: interest * remainingMonths, infeasible: true };
      }
      if (bal + interest < payment) {
        payment = bal + interest;
      }
      totalInterest += interest;
      bal = bal + interest - payment;
      months++;
    }
    return { months, totalInterest, infeasible: false };
  };

  const base = simulate(0);
  const withExtra = simulate(extraMonthly);
  const firstMonthInterest = principal * r;
  const firstMonthPrincipal = Math.max(0, monthlyEmi - firstMonthInterest);

  return {
    firstMonthPrincipal: Math.round(firstMonthPrincipal),
    firstMonthInterest: Math.round(firstMonthInterest),
    baseMonths: base.months,
    baseInterest: Math.round(base.totalInterest),
    newMonths: withExtra.months,
    newInterest: Math.round(withExtra.totalInterest),
    interestSaved: Math.max(0, Math.round(base.totalInterest - withExtra.totalInterest)),
    monthsSaved: Math.max(0, base.months - withExtra.months),
    infeasible: Boolean(base.infeasible)
  };
}

// Safe arithmetic expression evaluator (no eval / Function)
function evaluateMathExpression(rawExpr) {
  if (!rawExpr || typeof rawExpr !== 'string') return 0;
  const cleaned = rawExpr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/\s+/g, '');
  if (!cleaned) return 0;

  // Tokenize numbers and operators
  const tokens = [];
  let numBuf = '';
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      numBuf += ch;
    } else if ('+-*/%'.includes(ch)) {
      if (numBuf !== '') {
        const parsed = parseFloat(numBuf);
        if (!Number.isFinite(parsed)) return 0;
        tokens.push(parsed);
        numBuf = '';
      }
      if (ch === '%') {
        if (tokens.length > 0 && typeof tokens[tokens.length - 1] === 'number') {
          tokens[tokens.length - 1] = tokens[tokens.length - 1] / 100;
        }
      } else if (tokens.length > 0 && typeof tokens[tokens.length - 1] === 'number') {
        tokens.push(ch);
      } else if (ch === '-' && tokens.length === 0) {
        numBuf = '-';
      }
    }
  }
  if (numBuf !== '' && numBuf !== '-') {
    const parsed = parseFloat(numBuf);
    if (Number.isFinite(parsed)) tokens.push(parsed);
  }
  // Drop trailing operator
  while (tokens.length > 0 && typeof tokens[tokens.length - 1] === 'string') {
    tokens.pop();
  }
  if (tokens.length === 0) return 0;

  // First pass: * and /
  const pass1 = [tokens[0]];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const next = tokens[i + 1];
    if (op === '*' || op === '/') {
      const prev = pass1.pop();
      pass1.push(op === '*' ? prev * next : next === 0 ? 0 : prev / next);
    } else {
      pass1.push(op, next);
    }
  }

  // Second pass: + and -
  let result = pass1[0];
  for (let i = 1; i < pass1.length; i += 2) {
    const op = pass1[i];
    const next = pass1[i + 1];
    result = op === '+' ? result + next : result - next;
  }

  return Number.isFinite(result) ? Math.max(0, Math.round(result * 100) / 100) : 0;
}

// ============================================================================
// BESPOKE SVG LOGO (EXACT SPEC)
// ============================================================================
function MintyLogo({ size = 36, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-label="Minty logo"
    >
      {/* Flat deep forest rounded-square background */}
      <rect width="100" height="100" rx="24" fill="#0F3D2E" />
      {/* Asymmetrical fresh mint leaf tilted ~30° upward */}
      <path
        d="M27 72 C 18 52, 32 25, 70 26 C 72 56, 48 76, 27 72 Z"
        fill="#7EE2B8"
      />
      {/* Stem in fresh mint */}
      <path d="M21 79 L29 70" stroke="#7EE2B8" strokeWidth="4.2" strokeLinecap="round" />
      {/* Negative-space central line-graph vein: rise -> small dip -> climb to tip */}
      <path
        d="M26 73 L43 53 L50 58 L69 27"
        stroke="#0F3D2E"
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Three alternating negative-space side veins from turning points */}
      <path d="M43 53 L35 39" stroke="#0F3D2E" strokeWidth="3.1" strokeLinecap="round" />
      <path d="M50 58 L61 55" stroke="#0F3D2E" strokeWidth="3.1" strokeLinecap="round" />
      <path d="M59 42 L51 31" stroke="#0F3D2E" strokeWidth="3.1" strokeLinecap="round" />
      {/* Single marigold goal/bud circle just beyond the tip */}
      <circle cx="77" cy="19" r="5.5" fill="#F2B134" />
    </svg>
  );
}

// ============================================================================
// FLUID ANIMATIONS & MANROPE FONT STYLE BLOCK
// ============================================================================
function MintyStyles({ isDark = false }) {
  const sbThumb = isDark ? 'rgba(126, 226, 184, 0.22)' : 'rgba(15, 61, 46, 0.18)';
  const sbThumbHover = isDark ? 'rgba(126, 226, 184, 0.45)' : 'rgba(15, 61, 46, 0.36)';
  const sliderTrack = isDark ? '#14382B' : '#DCE7DB';
  const sliderThumb = isDark ? '#7EE2B8' : '#0F3D2E';
  const sliderThumbRing = isDark ? 'rgba(126, 226, 184, 0.28)' : 'rgba(15, 61, 46, 0.22)';

  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap');

      body, .minty-font {
        font-family: 'Manrope', -apple-system, BlinkMacSystemFont, sans-serif;
      }

      /* Calm, Minimal Overlay-Style Scrollbars */
      * {
        scrollbar-width: thin;
        scrollbar-color: ${sbThumb} transparent;
      }
      *::-webkit-scrollbar {
        width: 5px;
        height: 5px;
      }
      *::-webkit-scrollbar-track {
        background: transparent;
      }
      *::-webkit-scrollbar-thumb {
        background: ${sbThumb};
        border-radius: 9999px;
      }
      *::-webkit-scrollbar-thumb:hover {
        background: ${sbThumbHover};
      }
      *::-webkit-scrollbar-button {
        display: none;
        width: 0;
        height: 0;
      }
      .minty-modal-scroll {
        scrollbar-width: thin;
        scrollbar-color: ${sbThumb} transparent;
        overscroll-behavior: contain;
      }
      .minty-modal-scroll::-webkit-scrollbar {
        width: 4px;
      }
      .minty-modal-scroll::-webkit-scrollbar-track {
        background: transparent;
        margin: 4px 0 12px 0;
      }

      /* Theme-Matched Range Sliders */
      input[type="range"] {
        -webkit-appearance: none;
        appearance: none;
        background: transparent;
        height: 22px;
        cursor: pointer;
      }
      input[type="range"]:focus-visible {
        outline: 2px solid #7EE2B8;
        outline-offset: 2px;
      }
      input[type="range"]::-webkit-slider-runnable-track {
        height: 6px;
        border-radius: 9999px;
        background: ${sliderTrack};
      }
      input[type="range"]::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 18px;
        height: 18px;
        border-radius: 9999px;
        background: ${sliderThumb};
        border: 2.5px solid ${isDark ? '#071913' : '#F6F8F3'};
        margin-top: -6px;
        box-shadow: 0 0 0 3px ${sliderThumbRing};
        transition: transform 0.15s ease, box-shadow 0.15s ease;
      }
      input[type="range"]::-webkit-slider-thumb:hover {
        transform: scale(1.12);
      }
      input[type="range"]::-moz-range-track {
        height: 6px;
        border-radius: 9999px;
        background: ${sliderTrack};
      }
      input[type="range"]::-moz-range-thumb {
        width: 18px;
        height: 18px;
        border-radius: 9999px;
        background: ${sliderThumb};
        border: 2.5px solid ${isDark ? '#071913' : '#F6F8F3'};
        box-shadow: 0 0 0 3px ${sliderThumbRing};
        transition: transform 0.15s ease;
      }
      input[type="range"].minty-slider-marigold::-webkit-slider-thumb {
        background: #F2B134;
        box-shadow: 0 0 0 3px rgba(242, 177, 52, 0.28);
      }
      input[type="range"].minty-slider-marigold::-moz-range-thumb {
        background: #F2B134;
        box-shadow: 0 0 0 3px rgba(242, 177, 52, 0.28);
      }

      @keyframes mintyFadeUp {
        from { opacity: 0; transform: translateY(10px); }
        to { opacity: 1; transform: translateY(0); }
      }

      @keyframes mintySheetIn {
        from { opacity: 0; transform: translateY(28px) scale(0.98); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      @keyframes veinDraw {
        from { stroke-dashoffset: 1000; }
        to { stroke-dashoffset: 0; }
      }

      @keyframes branchPop {
        0% { opacity: 0; transform: scale(0.86); }
        100% { opacity: 1; transform: scale(1); }
      }

      @keyframes pulseDot {
        0%, 100% { transform: scale(1); opacity: 0.45; }
        50% { transform: scale(1.75); opacity: 0; }
      }

      .animate-minty-fade {
        animation: mintyFadeUp 0.38s cubic-bezier(0.22, 1, 0.36, 1) both;
      }

      .animate-minty-sheet {
        animation: mintySheetIn 0.36s cubic-bezier(0.22, 1, 0.36, 1) both;
      }

      .vein-path {
        stroke-dasharray: 1000;
        stroke-dashoffset: 1000;
        animation: veinDraw 1.05s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }

      .branch-pop {
        animation: branchPop 0.42s cubic-bezier(0.22, 1, 0.36, 1) both;
      }

      .pulse-ring {
        transform-box: fill-box;
        transform-origin: center;
        animation: pulseDot 2.2s ease-out infinite;
      }

      .minty-accordion {
        display: grid;
        grid-template-rows: 0fr;
        transition: grid-template-rows 0.32s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .minty-accordion[data-open="true"] {
        grid-template-rows: 1fr;
      }
      .minty-accordion > div {
        overflow: hidden;
      }

      .minty-hero-light {
        background: linear-gradient(135deg, #0F3D2E 0%, #154E3B 58%, #0C3226 100%);
      }
      .minty-hero-dark {
        background: linear-gradient(135deg, #0E2F24 0%, #123B2D 60%, #0B251C 100%);
      }

      @media (prefers-reduced-motion: reduce) {
        .animate-minty-fade,
        .animate-minty-sheet,
        .vein-path,
        .branch-pop,
        .pulse-ring {
          animation: none !important;
          stroke-dashoffset: 0 !important;
          opacity: 1 !important;
          transform: none !important;
        }
        .minty-accordion {
          transition: none !important;
        }
      }
    `}</style>
  );
}

// ============================================================================
// THEME TOKENS
// ============================================================================
function getTheme(isDark) {
  return {
    isDark,
    canvas: isDark ? 'bg-[#071913] text-[#F2F7F4]' : 'bg-[#F6F8F3] text-[#0F3D2E]',
    header: isDark ? 'bg-[#071913]/85 border-[#1E493A]' : 'bg-[#F6F8F3]/85 border-[#D7E2D4]',
    card: isDark
      ? 'bg-[#0E2B21] border border-[#1E493A] shadow-lg shadow-black/25'
      : 'bg-[#FFFFFF] border border-[#D7E2D4]/90 shadow-sm shadow-[#0F3D2E]/[0.04]',
    cardInteractive: isDark
      ? 'hover:border-[#2F6E57] hover:bg-[#113529]'
      : 'hover:border-[#B8CEBF] hover:shadow-md hover:shadow-[#0F3D2E]/[0.06]',
    surface: isDark ? 'bg-[#14382B]' : 'bg-[#ECF2E8]',
    input: isDark
      ? 'bg-[#14382B] border border-[#1E493A] text-[#F2F7F4] placeholder-[#8FB0A2]/70 focus:border-[#7EE2B8]'
      : 'bg-[#FFFFFF] border border-[#D7E2D4] text-[#0F3D2E] placeholder-[#4B675C]/60 focus:border-[#0F3D2E]',
    muted: isDark ? 'text-[#8FB0A2]' : 'text-[#4B675C]',
    border: isDark ? 'border-[#1E493A]' : 'border-[#D7E2D4]',
    accentText: isDark ? 'text-[#7EE2B8]' : 'text-[#0F3D2E]',
    amberText: isDark ? 'text-[#F2B134]' : 'text-[#9A6A08]',
    amberBadge: isDark ? 'bg-[#F2B134]/15 text-[#F2B134]' : 'bg-[#F2B134]/18 text-[#8A5A00]',
    outflowText: isDark ? 'text-[#E37B75]' : 'text-[#B94A48]',
    outflowBg: isDark ? 'bg-[#E37B75]/15 text-[#E37B75]' : 'bg-[#B94A48]/10 text-[#B94A48]',
    cta: isDark
      ? 'bg-[#7EE2B8] hover:bg-[#93E8C5] text-[#071913] font-bold shadow-sm shadow-[#7EE2B8]/20'
      : 'bg-[#0F3D2E] hover:bg-[#17523F] text-[#F6F8F3] font-bold shadow-sm shadow-[#0F3D2E]/15',
    dock: isDark ? 'bg-[#0E2B21]/[0.92] border-[#1E493A]' : 'bg-[#FFFFFF]/[0.92] border-[#D7E2D4]'
  };
}

// ============================================================================
// SAFE MARKDOWN + MINTY-ACTION + MINTY-CHART RENDERER
// ============================================================================
function renderInline(text, ui) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**') && p.length > 4) {
      return <strong key={i} className="font-bold">{p.slice(2, -2)}</strong>;
    }
    if (p.startsWith('`') && p.endsWith('`') && p.length > 2) {
      return (
        <code key={i} className={`px-1.5 py-0.5 rounded text-[12px] font-mono tabular-nums ${ui.surface}`}>
          {p.slice(1, -1)}
        </code>
      );
    }
    if (p.startsWith('*') && p.endsWith('*') && p.length > 2) {
      return <em key={i} className="italic">{p.slice(1, -1)}</em>;
    }
    return <React.Fragment key={i}>{p}</React.Fragment>;
  });
}

function MiniAiChart({ chart, ui, hideBalances }) {
  if (!chart || !Array.isArray(chart.items) || chart.items.length === 0) return null;
  const maxVal = Math.max(1, ...chart.items.map((it) => Math.abs(Number(it.value) || 0)));
  const unit = chart.unit || 'inr';
  const formatVal = (val) => {
    const n = Number(val) || 0;
    if (unit === 'pct') return `${n.toFixed(1)}%`;
    if (unit === 'months') return `${n.toFixed(1)} mo`;
    if (unit === 'num') return n.toLocaleString('en-IN');
    return formatINR(n, hideBalances);
  };
  const colorMap = {
    mint: ui.isDark ? '#7EE2B8' : '#0F3D2E',
    marigold: ui.isDark ? '#F2B134' : '#C98A0E',
    forest: ui.isDark ? '#8FB0A2' : '#1F7A6E',
    coral: ui.isDark ? '#E37B75' : '#B94A48'
  };
  return (
    <div className={`my-2.5 p-3 rounded-2xl border ${ui.border} ${ui.isDark ? 'bg-[#0E2B21]' : 'bg-[#FFFFFF]'}`}>
      {chart.title && <p className="text-xs font-bold mb-2">{chart.title}</p>}
      <div className="space-y-2">
        {chart.items.map((item, idx) => {
          const raw = Number(item.value) || 0;
          const v = Math.abs(raw);
          const pct = v === 0 ? 0 : Math.max(1.5, (v / maxVal) * 100);
          const fill = raw < 0 ? colorMap.coral : colorMap[item.color] || colorMap.mint;
          return (
            <div key={idx}>
              <div className="flex justify-between text-[11px] mb-1 tabular-nums">
                <span className={ui.muted}>{item.label}</span>
                <span className="font-bold">{formatVal(raw)}</span>
              </div>
              <div className={`h-2 rounded-full overflow-hidden ${ui.surface}`}>
                <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, backgroundColor: fill }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AiMessageBody({ content, ui, hideBalances, msgIndex, onConfirmAction, onDismissAction, actionStatuses }) {
  // Parse fenced minty-action and minty-chart blocks
  const segments = [];
  const regex = /```(minty-action|minty-chart)\s*\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;
  let blockIdx = 0;

  while ((match = regex.exec(content || '')) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: 'md', text: content.slice(lastIndex, match.index) });
    }
    try {
      const parsed = JSON.parse(match[2].trim());
      segments.push({ kind: match[1], data: parsed, key: `${msgIndex}_${blockIdx++}` });
    } catch {
      // ignore malformed JSON block
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < (content || '').length) {
    segments.push({ kind: 'md', text: content.slice(lastIndex) });
  }

  return (
    <div className="space-y-2 text-sm leading-relaxed break-words whitespace-normal min-w-0">
      {segments.map((seg, i) => {
        if (seg.kind === 'minty-chart') {
          return <MiniAiChart key={i} chart={seg.data} ui={ui} hideBalances={hideBalances} />;
        }
        if (seg.kind === 'minty-action') {
          const status = actionStatuses[seg.key];
          return (
            <div key={i} className={`my-2.5 p-3.5 rounded-2xl border border-[#F2B134]/60 ${ui.isDark ? 'bg-[#0E2B21]' : 'bg-[#FFFDF5]'}`}>
              <div className={`flex items-center gap-1.5 text-[11px] font-bold mb-1 ${ui.amberText}`}>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Proposed Action — Confirmation Required</span>
              </div>
              <p className="text-xs font-semibold mb-2.5">{seg.data?.summary || seg.data?.type}</p>
              {status === 'saved' ? (
                <span className={`inline-flex items-center gap-1 text-xs font-bold ${ui.accentText}`}>
                  <CheckCircle2 className="w-3.5 h-3.5" /> Saved to Minty
                </span>
              ) : status === 'dismissed' ? (
                <span className={`text-xs ${ui.muted}`}>Dismissed</span>
              ) : (
                <div className="flex gap-2">
                  <button
                    onClick={() => onConfirmAction(seg.key, seg.data)}
                    className={`px-3.5 py-1.5 rounded-full text-xs active:scale-[0.97] transition ${ui.cta}`}
                  >
                    Confirm & Save
                  </button>
                  <button
                    onClick={() => onDismissAction(seg.key)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold ${ui.surface}`}
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          );
        }

        // Render Markdown segment
        const lines = seg.text.split('\n');
        const blocks = [];
        let list = [];
        let listType = null;
        const flush = () => {
          if (list.length) {
            blocks.push({ type: listType, items: list });
            list = [];
            listType = null;
          }
        };
        lines.forEach((raw) => {
          const line = raw.trim();
          if (!line) {
            flush();
            return;
          }
          if (line.startsWith('### ')) {
            flush();
            blocks.push({ type: 'h3', text: line.slice(4) });
          } else if (line.startsWith('## ')) {
            flush();
            blocks.push({ type: 'h2', text: line.slice(3) });
          } else if (/^[-*•]\s+/.test(line)) {
            if (listType !== 'ul') {
              flush();
              listType = 'ul';
            }
            list.push(line.replace(/^[-*•]\s+/, ''));
          } else if (/^\d+\.\s+/.test(line)) {
            if (listType !== 'ol') {
              flush();
              listType = 'ol';
            }
            list.push(line.replace(/^\d+\.\s+/, ''));
          } else {
            flush();
            blocks.push({ type: 'p', text: line });
          }
        });
        flush();

        return (
          <div key={i} className="space-y-2">
            {blocks.map((b, bi) => {
              if (b.type === 'h2') return <h3 key={bi} className="text-base font-extrabold pt-1">{renderInline(b.text, ui)}</h3>;
              if (b.type === 'h3') return <h4 key={bi} className={`text-sm font-bold pt-0.5 ${ui.accentText}`}>{renderInline(b.text, ui)}</h4>;
              if (b.type === 'ul') {
                return (
                  <ul key={bi} className="list-disc pl-4 space-y-1 marker:text-[#7EE2B8]">
                    {b.items.map((it, ii) => <li key={ii} className="break-words">{renderInline(it, ui)}</li>)}
                  </ul>
                );
              }
              if (b.type === 'ol') {
                return (
                  <ol key={bi} className="list-decimal pl-5 space-y-1 marker:font-bold">
                    {b.items.map((it, ii) => <li key={ii} className="break-words">{renderInline(it, ui)}</li>)}
                  </ol>
                );
              }
              return <p key={bi} className="break-words">{renderInline(b.text, ui)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

// ============================================================================
// MAIN APP SHELL
// ============================================================================
export default function App() {
  const [data, setData] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.profile) {
          return { ...getEmptyState(), ...parsed, profile: { ...getEmptyState().profile, ...parsed.profile } };
        }
      }
    } catch {
      // ignore corrupted storage
    }
    return getEmptyState();
  });

  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)').matches : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore quota errors
    }
  }, [data]);

  const themePref = data.profile.theme || 'light';
  const isDark = themePref === 'dark' || (themePref === 'system' && systemDark);
  const ui = useMemo(() => getTheme(isDark), [isDark]);
  const hideBalances = Boolean(data.profile.hideBalances);

  // Navigation & Lock State
  const [selectedMonth, setSelectedMonth] = useState(getCurrentYYYYMM);
  const [activeTab, setActiveTab] = useState('home');
  const [txSubTab, setTxSubTab] = useState('ledger');
  const [investSubTab, setInvestSubTab] = useState('portfolio');
  const [addOpen, setAddOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isLocked, setIsLocked] = useState(() => Boolean(data.profile.appLockEnabled && data.profile.pinHash));
  const [toast, setToast] = useState(null);
  const [authUser, setAuthUser] = useState(null);
  const [syncStatus, setSyncStatus] = useState('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState(() => getSyncMeta().lastSyncedAt);
  const skipNextPushRef = useRef(false);
  const pauseSyncRef = useRef(false);
  const dataRef = useRef(data);
  const toastTimerRef = useRef(null);
  const backHandlerRef = useRef(() => false);
  const initialPullDoneRef = useRef(false);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    backHandlerRef.current = () => {
      if (addOpen) {
        setAddOpen(false);
        setEditingTx(null);
        return true;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return true;
      }
      if (activeTab !== 'home') {
        setActiveTab('home');
        return true;
      }
      return false;
    };
  }, [addOpen, settingsOpen, activeTab]);

  // Native Android status bar sync with theme
  useEffect(() => {
    updateNativeStatusBar(isDark);
  }, [isDark]);

  // Register Android hardware back button & OAuth deep-link listener once on mount
  useEffect(() => {
    let cleanup = () => {};
    const handleDeepLink = async (rawUrl) => {
      if (!rawUrl || !rawUrl.startsWith(NATIVE_OAUTH_REDIRECT) || !supabase) return;
      await closeExternalBrowser();
      try {
        const parsed = new URL(rawUrl);
        const code = parsed.searchParams.get('code');
        const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
          showToast('Signed in — syncing Minty');
        } else if (accessToken && refreshToken) {
          const { error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken
          });
          if (error) throw error;
          showToast('Signed in — syncing Minty');
        }
      } catch {
        showToast('Could not finish sign-in. Please try again.', 'error');
      }
    };
    initNativeShell(() => backHandlerRef.current(), handleDeepLink).then((fn) => {
      cleanup = fn;
    });
    return () => {
      cleanup();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = useCallback((msg, type = 'success', undoAction = null) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ msg, type, undoAction });
    toastTimerRef.current = setTimeout(() => setToast(null), undoAction ? 5200 : type === 'error' ? 4500 : 2800);
  }, []);

  const updateProfile = useCallback((patch) => {
    setData((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }));
  }, []);

  const pullFromCloud = useCallback(async (userId, silent = false) => {
    if (!userId) return;
    setSyncStatus('syncing');
    const res = await pullCloudState(userId);
    if (res.error) {
      setSyncStatus('error');
      if (!silent) showToast(res.error, 'error');
      return;
    }
    const meta = getSyncMeta();
    const cloudNewer =
      res.updatedAt &&
      (!meta.lastSyncedAt || new Date(res.updatedAt).getTime() > new Date(meta.lastSyncedAt).getTime());

    if (res.data && res.data.profile) {
      // Protect offline local edits from silent overwrite
      if (silent && meta.dirty && cloudNewer) {
        setSyncStatus('conflict');
        showToast('Both devices changed — open Settings → Sync to choose.', 'error');
        return;
      }
      skipNextPushRef.current = true;
      setData((prev) => mergeCloudWithLocalLock(res.data, prev, getEmptyState()));
      setSyncMeta({ lastSyncedAt: res.updatedAt, dirty: false });
      setLastSyncedAt(res.updatedAt);
      setSyncStatus('synced');
      if (!silent) showToast('Restored from cloud');
    } else {
      const pushed = dataRef.current?.isDemo
        ? { error: 'demo_skipped', updatedAt: null }
        : await pushCloudState(userId, dataRef.current);
      if (pushed.error === 'demo_skipped') {
        setSyncStatus('idle');
      } else if (pushed.error) {
        setSyncStatus('error');
      } else {
        setSyncMeta({ lastSyncedAt: pushed.updatedAt, dirty: false });
        setLastSyncedAt(pushed.updatedAt);
        setSyncStatus('synced');
        if (!silent) showToast('Initial cloud backup created');
      }
    }
  }, [showToast]);

  const pushToCloud = useCallback(async (userId, stateToPush, silent = false) => {
    if (!userId) return;
    if (stateToPush?.isDemo) {
      if (!silent) showToast('Exit Demo mode before backing up to cloud', 'error');
      return;
    }
    setSyncStatus('syncing');
    const res = await pushCloudState(userId, stateToPush);
    if (res.error) {
      setSyncStatus('error');
      if (!silent) showToast(res.error, 'error');
      return;
    }
    setSyncMeta({ lastSyncedAt: res.updatedAt, dirty: false });
    setLastSyncedAt(res.updatedAt);
    setSyncStatus('synced');
    if (!silent) showToast('Backed up to cloud');
  }, [showToast]);

  // Listen for Supabase Auth session changes (avoid duplicate initial pulls)
  useEffect(() => {
    if (!supabase) return;
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const u = session?.user ?? null;
      setAuthUser(u);
      if ((event === 'INITIAL_SESSION' || event === 'SIGNED_IN') && u && !initialPullDoneRef.current) {
        initialPullDoneRef.current = true;
        pullFromCloud(u.id, true);
      }
      if (event === 'SIGNED_OUT') {
        initialPullDoneRef.current = false;
        setSyncStatus('idle');
      }
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, [pullFromCloud]);

  // Debounced offline-first auto-push when signed in (never sync Demo Mode)
  useEffect(() => {
    if (data?.isDemo) return;
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }
    if (pauseSyncRef.current) {
      pauseSyncRef.current = false;
      return;
    }
    setSyncMeta({ dirty: true, localUpdatedAt: new Date().toISOString() });
    if (!authUser || !supabase) return;
    const timer = setTimeout(() => {
      pushToCloud(authUser.id, data, true);
    }, 1800);
    return () => clearTimeout(timer);
  }, [data, authUser, pushToCloud]);

  // Auto-post due recurring rules marked autoPost: true on app open
  useEffect(() => {
    const today = new Date();
    const curMonth = getCurrentYYYYMM();
    const dueAuto = (data.recurring || []).filter((it) => {
      if (!it.autoPost) return false;
      if (isRecurringPostedForMonth(it, curMonth)) return false;
      const clamped = clampDayForMonth(it.day, today.getFullYear(), today.getMonth());
      return today.getDate() >= clamped;
    });
    if (dueAuto.length === 0) return;

    setData((prev) => {
      let bankDelta = 0;
      const newTxs = dueAuto.map((it, idx) => {
        const clamped = clampDayForMonth(it.day, today.getFullYear(), today.getMonth());
        const txObj = {
          id: `tx_auto_${Date.now()}_${idx}_${it.id}`,
          type: it.type,
          category: it.category,
          amount: Number(it.amount),
          paymentMethod: it.paymentMethod || 'Auto-Debit',
          date: `${curMonth}-${String(clamped).padStart(2, '0')}`,
          note: `${it.title} (Auto)`,
          isEssential: Boolean((prev.categories || DEFAULT_CATEGORIES).find((c) => c.name === it.category)?.essential)
        };
        if (affectsBankBalance(txObj)) {
          bankDelta += it.type === 'income' ? Number(it.amount) : -Number(it.amount);
        }
        return txObj;
      });
      const ids = new Set(dueAuto.map((d) => d.id));
      return {
        ...prev,
        profile: prev.profile.autoUpdateBankBalance
          ? { ...prev.profile, bankBalance: Math.round((Number(prev.profile.bankBalance || 0) + bankDelta) * 100) / 100 }
          : prev.profile,
        transactions: [...newTxs, ...prev.transactions],
        recurring: (prev.recurring || []).map((x) => (ids.has(x.id) ? markRecurringPosted(x, curMonth) : x))
      };
    });
    showToast(`Auto-posted ${dueAuto.length} due recurring entr${dueAuto.length === 1 ? 'y' : 'ies'}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const categoryMap = useMemo(() => {
    const map = {};
    (data.categories || DEFAULT_CATEGORIES).forEach((c) => {
      map[c.name] = c;
    });
    return map;
  }, [data.categories]);

  // ==========================================================================
  // CORE METRICS: STRICT MONTHLY FILTERING (FIX #1) & ROLLING EF (FIX #2)
  // ==========================================================================
  const metrics = useMemo(() => {
    const txInMonth = data.transactions.filter((t) => (t.date || '').slice(0, 7) === selectedMonth);

    const monthIncome = txInMonth
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + Number(t.amount || 0), 0);

    const monthExpenses = txInMonth
      .filter((t) => t.type === 'expense' && t.category !== 'Investments')
      .reduce((s, t) => s + Number(t.amount || 0), 0);

    const monthInvestments = txInMonth
      .filter((t) => t.type === 'investment' || t.category === 'Investments')
      .reduce((s, t) => s + Number(t.amount || 0), 0);

    const monthEMIs = txInMonth
      .filter((t) => t.type === 'expense' && t.category === 'EMIs')
      .reduce((s, t) => s + Number(t.amount || 0), 0);

    const monthSurplus = monthIncome - monthExpenses - monthInvestments;
    const takeHomeRef = monthIncome > 0 ? monthIncome : Number(data.profile.monthlyIncome || 0);
    const savingsRate = takeHomeRef > 0 ? ((monthSurplus + monthInvestments) / takeHomeRef) * 100 : 0;

    // Category spend strictly for selectedMonth
    const monthCategorySpend = {};
    txInMonth
      .filter((t) => t.type === 'expense' && t.category !== 'Investments')
      .forEach((t) => {
        monthCategorySpend[t.category] = (monthCategorySpend[t.category] || 0) + Number(t.amount || 0);
      });

    // Trailing 6-month cash flow directly from real transactions
    const trailing6 = getTrailingMonths(selectedMonth, 6);
    const cashFlow6M = trailing6.map((ym) => {
      const mTx = data.transactions.filter((t) => (t.date || '').slice(0, 7) === ym);
      const inc = mTx.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount || 0), 0);
      const exp = mTx.filter((t) => t.type === 'expense' && t.category !== 'Investments').reduce((s, t) => s + Number(t.amount || 0), 0);
      const inv = mTx.filter((t) => t.type === 'investment' || t.category === 'Investments').reduce((s, t) => s + Number(t.amount || 0), 0);
      const emi = mTx.filter((t) => t.type === 'expense' && t.category === 'EMIs').reduce((s, t) => s + Number(t.amount || 0), 0);
      return {
        ym,
        label: formatMonthLabel(ym, true),
        income: inc,
        expenses: exp,
        investments: inv,
        emis: emi,
        saved: inc - exp,
        hasLogs: mTx.length > 0
      };
    });
    const prevMonthStats = cashFlow6M.length >= 2 ? cashFlow6M[cashFlow6M.length - 2] : null;

    // Assets & Liabilities
    const totalAssets = data.investments.reduce((s, i) => s + Number(i.currentValue || 0), 0);
    const totalInvested = data.investments.reduce((s, i) => s + Number(i.investedAmount || 0), 0);
    const pledgedAssets = data.investments
      .filter((i) => i.isPledged)
      .reduce((s, i) => s + Number(i.currentValue || 0), 0);
    const liquidCashAssets = data.investments
      .filter((i) => !i.isPledged && i.type === 'Cash / Savings')
      .reduce((s, i) => s + Number(i.currentValue || 0), 0);

    const activeEmis = data.emis.filter((e) => Number(e.completedMonths || 0) < Number(e.tenureMonths || 0));
    const monthlyEmiCommitment = activeEmis.reduce((s, e) => s + Number(e.monthlyEmi || 0), 0);
    const remainingEmiLiability = activeEmis.reduce(
      (s, e) => s + Math.max(0, Number(e.tenureMonths || 0) - Number(e.completedMonths || 0)) * Number(e.monthlyEmi || 0),
      0
    );

    const netWorth = totalAssets + Number(data.profile.bankBalance || 0) - remainingEmiLiability;

    // Safe to spend until next salary day
    const daysToSalary = getDaysUntilSalary(data.profile.salaryDay);
    const unpaidUpcomingEmis = activeEmis
      .filter((e) => isDueBeforeSalary(e.dueDay, data.profile.salaryDay))
      .reduce((s, e) => s + Number(e.monthlyEmi || 0), 0);
    const bankOrCash = Number(data.profile.bankBalance || 0);
    const buffer = Number(data.profile.monthlyBuffer || 0);
    const safeToSpend = bankOrCash - unpaidUpcomingEmis - buffer;

    // EMI share of take-home
    const emiSharePct = takeHomeRef > 0 ? (monthlyEmiCommitment / takeHomeRef) * 100 : 0;

    // Emergency Fund: Rolling 3-Mo or 6-Mo Average across DISTINCT active months
    const lookback = Number(data.profile.emergencyLookback || 6);
    const lookbackMonths = getTrailingMonths(selectedMonth, lookback);
    const lookbackSet = new Set(lookbackMonths);
    const essentialByMonth = {};
    data.transactions.forEach((t) => {
      if (t.type !== 'expense') return;
      const ym = (t.date || '').slice(0, 7);
      if (!lookbackSet.has(ym)) return;
      const cat = categoryMap[t.category];
      if (cat?.essential || t.isEssential) {
        essentialByMonth[ym] = (essentialByMonth[ym] || 0) + Number(t.amount || 0);
      }
    });
    const activeEssentialMonths = Object.keys(essentialByMonth).length;
    const totalEssentialWindow = Object.values(essentialByMonth).reduce((s, v) => s + v, 0);
    let monthlyEssentialAvg = 0;
    let efBasisLabel = 'No essential expenses logged yet';
    if (activeEssentialMonths > 0) {
      monthlyEssentialAvg = totalEssentialWindow / activeEssentialMonths;
      efBasisLabel = `Avg of ${activeEssentialMonths} active month${activeEssentialMonths === 1 ? '' : 's'} (last ${lookback} mo)`;
    } else if (Number(data.profile.essentialBaselineFallback || 0) > 0) {
      monthlyEssentialAvg = Number(data.profile.essentialBaselineFallback);
      efBasisLabel = 'Manual estimate — log essentials for live average';
    }

    const accessibleEmergencyCash = liquidCashAssets + (data.profile.includeBankInEmergency ? bankOrCash : 0);
    const efTargetMonths = Number(data.profile.emergencyTargetMonths || 6);
    const efTargetAmount = monthlyEssentialAvg * efTargetMonths;
    const efMonthsCovered = monthlyEssentialAvg > 0 ? accessibleEmergencyCash / monthlyEssentialAvg : 0;

    return {
      txInMonth,
      monthIncome,
      monthExpenses,
      monthInvestments,
      monthEMIs,
      monthSurplus,
      takeHomeRef,
      savingsRate,
      monthCategorySpend,
      cashFlow6M,
      prevMonthStats,
      totalAssets,
      totalInvested,
      pledgedAssets,
      liquidCashAssets,
      activeEmis,
      monthlyEmiCommitment,
      remainingEmiLiability,
      netWorth,
      daysToSalary,
      unpaidUpcomingEmis,
      safeToSpend,
      emiSharePct,
      monthlyEssentialAvg,
      activeEssentialMonths,
      efBasisLabel,
      accessibleEmergencyCash,
      efTargetAmount,
      efTargetMonths,
      efMonthsCovered
    };
  }, [data, selectedMonth, categoryMap]);

  // Save Transaction handler (optionally syncs bankBalance delta)
  const handleSaveTransaction = (tx) => {
    setData((prev) => {
      const oldTx = prev.transactions.find((item) => item.id === tx.id);
      const next = oldTx
        ? prev.transactions.map((item) => (item.id === tx.id ? tx : item))
        : [{ ...tx, id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` }, ...prev.transactions];

      let nextProfile = prev.profile;
      if (prev.profile.autoUpdateBankBalance) {
        const signed = (entry) => {
          if (!affectsBankBalance(entry)) return 0;
          const amt = Number(entry.amount) || 0;
          return entry.type === 'income' ? amt : -amt;
        };
        const delta = signed(tx) - signed(oldTx);
        if (delta !== 0) {
          nextProfile = {
            ...prev.profile,
            bankBalance: Math.round((Number(prev.profile.bankBalance || 0) + delta) * 100) / 100
          };
        }
      }
      return { ...prev, profile: nextProfile, transactions: next };
    });
    setAddOpen(false);
    setEditingTx(null);
    showToast(tx.id ? 'Transaction updated' : 'Logged to Minty');
  };

  // Onboarding gate
  if (!data.profile.onboarded) {
    return (
      <div className={`min-h-screen minty-font transition-colors duration-300 ${ui.canvas}`}>
        <MintyStyles isDark={isDark} />
        <OnboardingFlow
          ui={ui}
          profile={data.profile}
          onUpdateTheme={(t) => updateProfile({ theme: t })}
          onComplete={(profilePatch) => {
            setData((prev) => ({
              ...prev,
              profile: { ...prev.profile, ...profilePatch, onboarded: true }
            }));
            showToast('Welcome to Minty!');
          }}
          onRestoreJson={(parsed) => {
            setData({ ...getEmptyState(), ...parsed, profile: { ...getEmptyState().profile, ...parsed.profile, onboarded: true } });
            showToast('Backup restored!');
          }}
          onExploreDemo={() => {
            const demo = buildDemoState(getCurrentYYYYMM());
            setData({ ...getEmptyState(), ...demo, profile: { ...getEmptyState().profile, ...demo.profile, theme: data.profile.theme } });
            showToast('Demo mode active — sample data loaded');
          }}
        />
      </div>
    );
  }

  // App Lock Screen
  if (isLocked && data.profile.appLockEnabled && data.profile.pinHash) {
    return (
      <div className={`min-h-screen minty-font transition-colors duration-300 ${ui.canvas}`}>
        <MintyStyles isDark={isDark} />
        <AppLockScreen
          ui={ui}
          pinHash={data.profile.pinHash}
          onUnlock={() => setIsLocked(false)}
        />
      </div>
    );
  }

  const navItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
    { id: 'add', label: 'Add', icon: Plus, isCta: true },
    { id: 'invest', label: 'Invest', icon: TrendingUp },
    { id: 'ai', label: 'Minty AI', icon: Sparkles }
  ];

  return (
    <div className={`min-h-screen minty-font transition-colors duration-300 pb-28 md:pb-12 ${ui.canvas}`}>
      <MintyStyles isDark={isDark} />

      {/* Persistent Frosted Single-Row Header */}
      <header className={`sticky top-0 z-30 backdrop-blur-xl border-b transition-colors duration-300 minty-safe-top ${ui.header}`}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2.5">
          {/* Brand */}
          <button
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2.5 text-left active:scale-[0.97] transition shrink-0"
          >
            <MintyLogo size={34} />
            <div className="hidden sm:block">
              <p className="text-base font-extrabold tracking-tight leading-none">Minty</p>
              <p className={`text-[10px] font-medium mt-0.5 ${ui.muted}`}>Money, refreshed.</p>
            </div>
          </button>

          {/* Desktop Inline Pill Nav (single sleek row) */}
          <nav className={`hidden md:inline-flex items-center gap-1 p-1 rounded-full border ${ui.border} ${ui.surface}`}>
            {navItems.map((item) => {
              const Icon = item.icon;
              if (item.isCta) {
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setEditingTx(null);
                      setAddOpen(true);
                    }}
                    className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs active:scale-[0.97] transition ${ui.cta}`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              }
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition active:scale-[0.97] ${
                    active
                      ? isDark
                        ? 'bg-[#0E2B21] text-[#7EE2B8] shadow-sm'
                        : 'bg-[#FFFFFF] text-[#0F3D2E] shadow-sm'
                      : `${ui.muted} hover:opacity-80`
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Control: Single Profile & Preferences Button */}
          <button
            onClick={() => setSettingsOpen(true)}
            className={`relative w-9 h-9 rounded-full flex items-center justify-center font-extrabold text-xs transition active:scale-95 shrink-0 border ${ui.border} ${
              isDark
                ? 'bg-[#14382B] text-[#7EE2B8] hover:bg-[#194737]'
                : 'bg-[#ECF2E8] text-[#0F3D2E] hover:bg-[#E1ECE0]'
            }`}
            title="Profile & Settings"
            aria-label="Open profile and settings"
          >
            {(data.profile.name || '').trim()
              ? (data.profile.name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0].toUpperCase()).join('')
              : (
                <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <line x1="4" y1="8" x2="20" y2="8" />
                  <circle cx="9" cy="8" r="2" fill="currentColor" />
                  <line x1="4" y1="16" x2="20" y2="16" />
                  <circle cx="15" cy="16" r="2" fill="currentColor" />
                </svg>
              )}
            {authUser && (
              <span
                aria-label={`Sync status: ${syncStatus}`}
                className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ${isDark ? 'ring-[#071913]' : 'ring-[#F6F8F3]'} ${
                  syncStatus === 'syncing'
                    ? 'bg-[#F2B134] animate-pulse'
                    : syncStatus === 'conflict'
                    ? 'bg-[#F2B134]'
                    : syncStatus === 'error'
                    ? 'bg-[#E37B75]'
                    : 'bg-[#7EE2B8]'
                }`}
              />
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main key={activeTab} className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 animate-minty-fade">
        {data.isDemo && (
          <div className={`mb-4 px-4 py-2.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${ui.border} ${ui.amberBadge}`}>
            <span className="font-bold">Demo mode — exploring sample data</span>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && !window.confirm('Clear demo data and start fresh with your own numbers?')) return;
                pauseSyncRef.current = true;
                setSyncMeta({ dirty: false });
                setData({ ...getEmptyState(), profile: { ...getEmptyState().profile, theme: data.profile.theme, onboarded: true } });
                showToast('Demo data cleared — ready for your numbers');
              }}
              className={`px-3 py-1 rounded-full text-[11px] font-bold ${ui.cta}`}
            >
              Start Fresh
            </button>
          </div>
        )}
        {/* Month Switcher Bar (mobile & desktop, clean row) */}
        {(activeTab === 'home' || activeTab === 'transactions') && (
          <div className="flex items-center justify-end mb-3">
            <div className={`inline-flex items-center gap-1 px-2 py-1 rounded-full border ${ui.border} ${ui.card}`}>
              <button
                onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
                className="p-1.5 rounded-full hover:opacity-75 active:scale-95 transition"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-bold px-2 tabular-nums min-w-[78px] text-center">
                {formatMonthLabel(selectedMonth)}
              </span>
              <button
                onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
                className="p-1.5 rounded-full hover:opacity-75 active:scale-95 transition"
                aria-label="Next month"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
        {activeTab === 'home' && (
          <HomeView
            ui={ui}
            data={data}
            metrics={metrics}
            selectedMonth={selectedMonth}
            hideBalances={hideBalances}
            onToggleHideBalances={() => updateProfile({ hideBalances: !hideBalances })}
            onAdd={() => {
              setEditingTx(null);
              setAddOpen(true);
            }}
            onNavigate={(tab, sub) => {
              setActiveTab(tab);
              if (tab === 'transactions' && sub) setTxSubTab(sub);
              if (tab === 'invest' && sub) setInvestSubTab(sub);
            }}
          />
        )}

        {activeTab === 'transactions' && (
          <TransactionsView
            ui={ui}
            data={data}
            setData={setData}
            metrics={metrics}
            selectedMonth={selectedMonth}
            hideBalances={hideBalances}
            subTab={txSubTab}
            setSubTab={setTxSubTab}
            onEditTx={(tx) => {
              setEditingTx(tx);
              setAddOpen(true);
            }}
            onAdd={() => {
              setEditingTx(null);
              setAddOpen(true);
            }}
            showToast={showToast}
          />
        )}

        {activeTab === 'invest' && (
          <InvestView
            ui={ui}
            data={data}
            setData={setData}
            metrics={metrics}
            hideBalances={hideBalances}
            subTab={investSubTab}
            setSubTab={setInvestSubTab}
            updateProfile={updateProfile}
            showToast={showToast}
          />
        )}

        {activeTab === 'ai' && (
          <MintyAiView
            ui={ui}
            data={data}
            setData={setData}
            metrics={metrics}
            selectedMonth={selectedMonth}
            hideBalances={hideBalances}
            showToast={showToast}
          />
        )}
      </main>

      {/* Mobile Floating Frosted Bottom Dock */}
      <nav className={`md:hidden fixed minty-dock-safe left-3 right-3 z-30 backdrop-blur-xl border rounded-full px-2 py-1.5 shadow-xl shadow-black/15 transition-colors duration-300 ${ui.dock}`}>
        <div className="grid grid-cols-5 gap-1 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            if (item.isCta) {
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setEditingTx(null);
                    setAddOpen(true);
                  }}
                  className={`-mt-4 flex items-center justify-center w-12 h-12 mx-auto rounded-full shadow-lg ring-4 active:scale-95 transition ${
                    isDark ? 'ring-[#071913]' : 'ring-[#F6F8F3]'
                  } ${ui.cta}`}
                  aria-label="Add transaction"
                >
                  <Icon className="w-5 h-5" />
                </button>
              );
            }
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-full text-[10px] font-bold transition active:scale-95 ${
                  active
                    ? isDark
                      ? 'bg-[#7EE2B8]/15 text-[#7EE2B8]'
                      : 'bg-[#0F3D2E]/[0.08] text-[#0F3D2E]'
                    : ui.muted
                }`}
              >
                <Icon className="w-4 h-4 mb-0.5" />
                <span className="truncate max-w-full">{item.label === 'Transactions' ? 'Txns' : item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* 3-Tap Add Sheet */}
      {addOpen && (
        <QuickAddSheet
          ui={ui}
          categories={data.categories || DEFAULT_CATEGORIES}
          editingTx={editingTx}
          defaultDate={getCurrentDateStr()}
          onAddCategory={(newCat) => {
            const exists = (data.categories || DEFAULT_CATEGORIES).some(
              (c) => c.name.toLowerCase() === newCat.name.toLowerCase() && c.type === newCat.type
            );
            if (exists) {
              showToast('Category already exists', 'error');
              return false;
            }
            setData((prev) => ({
              ...prev,
              categories: [...(prev.categories || DEFAULT_CATEGORIES), newCat]
            }));
            showToast(`Added "${newCat.name}"`);
            return true;
          }}
          onClose={() => {
            setAddOpen(false);
            setEditingTx(null);
          }}
          onSave={handleSaveTransaction}
        />
      )}

      {/* Settings / Lock / Backup Modal */}
      {settingsOpen && (
        <SettingsModal
          ui={ui}
          data={data}
          setData={setData}
          selectedMonth={selectedMonth}
          updateProfile={updateProfile}
          onResetLocal={() => {
            pauseSyncRef.current = true;
            setSyncMeta({ dirty: false });
            setData(getEmptyState());
          }}
          authUser={authUser}
          syncStatus={syncStatus}
          lastSyncedAt={lastSyncedAt}
          onSyncNow={() => authUser && pushToCloud(authUser.id, data, false)}
          onPullNow={() => authUser && pullFromCloud(authUser.id, false)}
          onLockNow={() => {
            setSettingsOpen(false);
            setIsLocked(true);
          }}
          onClose={() => setSettingsOpen(false)}
          showToast={showToast}
        />
      )}

      {/* Toast (with optional Undo button) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed minty-toast-safe right-4 z-50 px-4 py-2.5 rounded-2xl text-xs font-bold shadow-lg flex items-center gap-2.5 animate-minty-fade ${
            toast.type === 'error' ? 'bg-[#B94A48] text-white' : 'bg-[#0F3D2E] text-[#7EE2B8] border border-[#7EE2B8]/30'
          }`}
        >
          {toast.type === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{toast.msg}</span>
          {toast.undoAction && (
            <button
              type="button"
              onClick={() => {
                toast.undoAction();
                if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
                setToast(null);
              }}
              className="px-2 py-0.5 rounded-full bg-[#7EE2B8] text-[#071913] text-[10px] font-extrabold shrink-0"
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// ONBOARDING FLOW (EMPTY STATE, ZERO HARDCODED PERSONAL DATA)
// ============================================================================
function OnboardingFlow({ ui, profile, onUpdateTheme, onComplete, onRestoreJson, onExploreDemo }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(profile.name || '');
  const [incomeDraft, setIncomeDraft] = useState('');
  const [salaryDayDraft, setSalaryDayDraft] = useState('');
  const [bankDraft, setBankDraft] = useState('');
  const [bufferDraft, setBufferDraft] = useState('');
  const [essentialDraft, setEssentialDraft] = useState('');
  const fileRef = useRef(null);

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (parsed && parsed.profile && Array.isArray(parsed.transactions)) {
          onRestoreJson(parsed);
        }
      } catch {
        // ignore invalid file
      }
    };
    reader.readAsText(file);
  };

  const finish = () => {
    const sDay = Math.min(31, Math.max(1, Number(salaryDayDraft) || 1));
    onComplete({
      name: name.trim(),
      monthlyIncome: Math.max(0, Number(incomeDraft) || 0),
      salaryDay: sDay,
      bankBalance: Math.max(0, Number(bankDraft) || 0),
      monthlyBuffer: Math.max(0, Number(bufferDraft) || 0),
      essentialBaselineFallback: Math.max(0, Number(essentialDraft) || 0)
    });
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className={`w-full max-w-lg rounded-3xl p-6 sm:p-8 animate-minty-sheet ${ui.card}`}>
        {/* Progress dots */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <MintyLogo size={38} />
            <div>
              <h1 className="text-lg font-extrabold tracking-tight leading-none">Minty</h1>
              <p className={`text-[11px] mt-0.5 ${ui.muted}`}>Money, refreshed, and growing patiently.</p>
            </div>
          </div>
          <div className="flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  step === i ? 'w-6 bg-[#F2B134]' : `w-2 ${ui.surface}`
                }`}
              />
            ))}
          </div>
        </div>

        {step === 0 && (
          <div className="space-y-5 animate-minty-fade">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight">Track your money with clarity.</h2>
              <p className={`text-sm mt-2 leading-relaxed ${ui.muted}`}>
                See what’s safe to spend, follow your goals, and keep everything private on your device—with optional sync across phone and laptop.
              </p>
            </div>

            <div>
              <label className={`text-xs font-bold block mb-1.5 ${ui.muted}`}>First name (optional)</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="How should Minty greet you?"
                className={`w-full px-4 py-3 rounded-2xl text-sm focus:outline-none ${ui.input}`}
              />
            </div>

            <div>
              <label className={`text-xs font-bold block mb-1.5 ${ui.muted}`}>Appearance</label>
              <div className={`grid grid-cols-3 gap-1.5 p-1 rounded-2xl ${ui.surface}`}>
                {[
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'system', label: 'System', icon: Monitor }
                ].map((t) => {
                  const Icon = t.icon;
                  const active = profile.theme === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => onUpdateTheme(t.id)}
                      className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                        active ? ui.cta : ui.muted
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" /> {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button onClick={() => setStep(1)} className={`w-full py-3 rounded-2xl text-sm active:scale-[0.98] transition ${ui.cta}`}>
              Continue
            </button>
            <button
              type="button"
              onClick={onExploreDemo}
              className={`w-full py-2.5 rounded-2xl text-xs font-bold border transition ${ui.border} ${ui.muted}`}
            >
              Explore with sample data
            </button>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4 animate-minty-fade">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight">Your monthly numbers (optional)</h2>
              <p className={`text-xs mt-1 ${ui.muted}`}>Skip anything you like — you can update these anytime in Settings.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className={`text-xs font-semibold block mb-1 ${ui.muted}`}>Monthly take-home (₹)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={incomeDraft}
                  onChange={(e) => setIncomeDraft(e.target.value.replace(/[^0-9.]/g, ''))}
                  placeholder="Optional"
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-sm tabular-nums focus:outline-none ${ui.input}`}
                />
              </div>
              <div>
                <label className={`text-xs font-semibold block mb-1 ${ui.muted}`}>Salary day (1–31)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={salaryDayDraft}
                  onChange={(e) => setSalaryDayDraft(e.target.value.replace(/[^0-9]/g, '').slice(0, 2))}
                  onBlur={() => {
                    if (salaryDayDraft !== '') {
                      setSalaryDayDraft(String(Math.min(31, Math.max(1, Number(salaryDayDraft) || 1))));
                    }
                  }}
                  placeholder="e.g. 1"
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-sm tabular-nums focus:outline-none ${ui.input}`}
                />
              </div>
              <div>
                <label className={`text-xs font-semibold block mb-1 ${ui.muted}`}>Current bank balance (₹)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={bankDraft}
                  onChange={(e) => setBankDraft(e.target.value.replace(/[^0-9.]/g, ''))}
                  placeholder="Optional"
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-sm tabular-nums focus:outline-none ${ui.input}`}
                />
              </div>
              <div>
                <label className={`text-xs font-semibold block mb-1 ${ui.muted}`}>Monthly safety buffer (₹)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={bufferDraft}
                  onChange={(e) => setBufferDraft(e.target.value.replace(/[^0-9.]/g, ''))}
                  placeholder="Optional"
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-sm tabular-nums focus:outline-none ${ui.input}`}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={`text-xs font-semibold block mb-1 ${ui.muted}`}>Estimated monthly essentials (₹, optional)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={essentialDraft}
                  onChange={(e) => setEssentialDraft(e.target.value.replace(/[^0-9.]/g, ''))}
                  placeholder="Estimated monthly essentials for your Emergency Fund"
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-sm tabular-nums focus:outline-none ${ui.input}`}
                />
              </div>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button onClick={() => setStep(0)} className={`px-4 py-3 rounded-2xl text-sm font-bold ${ui.surface}`}>
                Back
              </button>
              <button onClick={() => setStep(2)} className={`flex-1 py-3 rounded-2xl text-sm active:scale-[0.98] transition ${ui.cta}`}>
                Next
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5 animate-minty-fade">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight">You’re all set.</h2>
              <p className={`text-xs mt-1 leading-relaxed ${ui.muted}`}>
                Start fresh by adding your first expense, investment, or goal—or bring back an existing Minty backup.
              </p>
            </div>

            <button onClick={finish} className={`w-full py-3.5 rounded-2xl text-sm active:scale-[0.98] transition ${ui.cta}`}>
              Open Minty
            </button>

            <button
              onClick={() => fileRef.current?.click()}
              className={`w-full py-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 transition ${ui.surface}`}
            >
              <Upload className="w-4 h-4" /> Restore backup
            </button>
            <input ref={fileRef} type="file" accept=".json" onChange={handleFile} className="hidden" />

            <button onClick={() => setStep(1)} className={`w-full text-xs font-semibold ${ui.muted}`}>
              ← Back to monthly numbers
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// APP LOCK SCREEN (4-DIGIT PIN + WEBAUTHN ATTEMPT)
// ============================================================================
function AppLockScreen({ ui, pinHash, onUnlock }) {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');

  const tryPin = async (val) => {
    const h = await hashPin(val);
    if (h === pinHash) {
      onUnlock();
    } else {
      setErr('Incorrect PIN. Please try again.');
      setPin('');
    }
  };

  const tryBiometric = async () => {
    const result = await tryBiometricUnlock('Unlock Minty to view your finances');
    if (result.ok) {
      onUnlock();
    } else {
      setErr(result.message || 'Biometric prompt cancelled or unavailable. Use your PIN.');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className={`w-full max-w-sm rounded-3xl p-7 text-center animate-minty-sheet ${ui.card}`}>
        <div className="flex justify-center mb-4">
          <MintyLogo size={52} />
        </div>
        <h1 className="text-xl font-extrabold">Minty is Locked</h1>
        <p className={`text-xs mt-1 mb-5 ${ui.muted}`}>Enter your 4-digit PIN to view your finances.</p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (pin.length === 4) tryPin(pin);
          }}
          className="space-y-3"
        >
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={pin}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '').slice(0, 4);
              setPin(v);
              setErr('');
              if (v.length === 4) tryPin(v);
            }}
            placeholder="••••"
            className={`w-full px-4 py-3 rounded-2xl text-center text-2xl tracking-[0.5em] font-extrabold tabular-nums focus:outline-none ${ui.input}`}
            autoFocus
          />
          {err && <p className={`text-xs font-semibold ${ui.outflowText}`}>{err}</p>}
          <button type="submit" className={`w-full py-3 rounded-2xl text-sm ${ui.cta}`}>
            Unlock
          </button>
        </form>

        <button
          onClick={tryBiometric}
          className={`mt-3 w-full py-2.5 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 ${ui.surface}`}
        >
          <Fingerprint className={`w-4 h-4 ${ui.accentText}`} /> Unlock with Biometrics
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// TAB 1: HOME (SAFE TO SPEND + NET WORTH VEIN + MONEY HEALTH)
// ============================================================================
function HomeView({ ui, data, metrics, selectedMonth, hideBalances, onToggleHideBalances, onAdd, onNavigate }) {
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState(null);

  const prev = metrics.prevMonthStats;
  const formatDelta = (curr, previous, invert = false) => {
    if (!prev || !prev.hasLogs || previous <= 0) return null;
    const diffPct = ((curr - previous) / previous) * 100;
    if (Math.abs(diffPct) < 0.5) return { text: 'Same as last mo', positive: true };
    const good = invert ? diffPct < 0 : diffPct > 0;
    return {
      text: `${diffPct > 0 ? '↑' : '↓'} ${Math.abs(diffPct).toFixed(0)}% vs ${prev.label}`,
      positive: good
    };
  };

  const branches = [
    {
      label: 'Income',
      value: metrics.monthIncome,
      dot: ui.isDark ? '#7EE2B8' : '#0F3D2E',
      tint: ui.isDark ? 'bg-[#7EE2B8]/10 text-[#7EE2B8]' : 'bg-[#0F3D2E]/[0.07] text-[#0F3D2E]',
      delta: formatDelta(metrics.monthIncome, prev?.income ?? 0, false),
      tab: 'transactions',
      sub: 'ledger',
      icon: TrendingUp
    },
    {
      label: 'Expenses',
      value: metrics.monthExpenses,
      dot: ui.isDark ? '#E37B75' : '#B94A48',
      tint: ui.isDark ? 'bg-[#E37B75]/12 text-[#E37B75]' : 'bg-[#B94A48]/[0.08] text-[#B94A48]',
      delta: formatDelta(metrics.monthExpenses, prev?.expenses ?? 0, true),
      tab: 'transactions',
      sub: 'ledger',
      icon: ArrowLeftRight
    },
    {
      label: 'Investments',
      value: metrics.monthInvestments,
      dot: '#7EE2B8',
      tint: 'bg-[#7EE2B8]/15 text-[#0F3D2E] dark:text-[#7EE2B8]',
      delta: formatDelta(metrics.monthInvestments, prev?.investments ?? 0, false),
      tab: 'invest',
      sub: 'portfolio',
      icon: Sparkles
    },
    {
      label: 'EMIs',
      value: metrics.monthEMIs,
      dot: '#F2B134',
      tint: 'bg-[#F2B134]/15 text-[#9A6A08]',
      delta: formatDelta(metrics.monthEMIs, prev?.emis ?? 0, true),
      tab: 'transactions',
      sub: 'emis',
      icon: Calendar
    }
  ];

  // Real 6-month cash flow bar chart scaling
  const flowSeries = metrics.cashFlow6M || [];
  const hasAnyFlowLogs = flowSeries.some((m) => m.hasLogs);
  const maxFlowVal = Math.max(
    1,
    ...flowSeries.map((m) => Math.max(m.income, m.expenses + m.investments))
  );
  const activeBarIdx = hoveredMonthIdx !== null ? hoveredMonthIdx : flowSeries.length - 1;
  const activeBar = flowSeries[activeBarIdx] || null;

  // Semantic health indicator statuses
  const savingsStatus =
    metrics.takeHomeRef <= 0
      ? { label: 'No income', bar: 'bg-[#7EE2B8]', badge: ui.surface }
      : metrics.savingsRate >= 20
      ? { label: 'Healthy', bar: 'bg-[#7EE2B8]', badge: ui.isDark ? 'bg-[#7EE2B8]/15 text-[#7EE2B8]' : 'bg-[#0F3D2E]/10 text-[#0F3D2E]' }
      : metrics.savingsRate >= 10
      ? { label: 'Building', bar: 'bg-[#F2B134]', badge: ui.amberBadge }
      : { label: 'Low', bar: 'bg-[#E37B75]', badge: ui.outflowBg };

  const emiStatus =
    metrics.takeHomeRef <= 0
      ? { label: 'No income', bar: 'bg-[#F2B134]', badge: ui.surface }
      : metrics.emiSharePct <= 25
      ? { label: 'Light', bar: 'bg-[#7EE2B8]', badge: ui.isDark ? 'bg-[#7EE2B8]/15 text-[#7EE2B8]' : 'bg-[#0F3D2E]/10 text-[#0F3D2E]' }
      : metrics.emiSharePct <= 40
      ? { label: 'Watch', bar: 'bg-[#F2B134]', badge: ui.amberBadge }
      : { label: 'Heavy', bar: 'bg-[#E37B75]', badge: ui.outflowBg };

  const efPct = metrics.efTargetMonths > 0 ? Math.min(100, (metrics.efMonthsCovered / metrics.efTargetMonths) * 100) : 0;
  const efStatus =
    metrics.monthlyEssentialAvg <= 0
      ? { label: 'Set baseline', bar: 'bg-[#7EE2B8]', badge: ui.surface }
      : efPct >= 100
      ? { label: 'Funded', bar: 'bg-[#7EE2B8]', badge: ui.isDark ? 'bg-[#7EE2B8]/15 text-[#7EE2B8]' : 'bg-[#0F3D2E]/10 text-[#0F3D2E]' }
      : efPct >= 50
      ? { label: 'Halfway', bar: 'bg-[#F2B134]', badge: ui.amberBadge }
      : { label: 'Priority', bar: 'bg-[#E37B75]', badge: ui.outflowBg };

  const isCompletelyEmpty =
    data.transactions.length === 0 &&
    data.investments.length === 0 &&
    data.emis.length === 0 &&
    data.goals.length === 0;

  return (
    <div className="space-y-5">
      {/* Greeting */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {data.profile.name ? `Hi, ${data.profile.name}` : 'Overview'}
          </h1>
          <p className={`text-xs sm:text-sm ${ui.muted}`}>
            <span className="font-bold">{formatMonthLabel(selectedMonth)}</span> snapshot
          </p>
        </div>
        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold tabular-nums ${ui.amberBadge}`}>
          <Calendar className="w-3.5 h-3.5" /> Salary in {metrics.daysToSalary} day{metrics.daysToSalary === 1 ? '' : 's'}
        </span>
      </div>

      {/* Elevated Hero Card: Safe to spend until salary day */}
      <div
        className={`relative overflow-hidden rounded-3xl p-6 sm:p-8 text-[#F2F7F4] shadow-xl ${
          ui.isDark
            ? 'minty-hero-dark border border-[#245946] shadow-black/35'
            : 'minty-hero-light shadow-[#0F3D2E]/20'
        }`}
      >
        {/* Subtle ambient radial glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 w-64 h-64 rounded-full opacity-20 blur-3xl bg-[#7EE2B8]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-10 w-56 h-56 rounded-full opacity-10 blur-3xl bg-[#F2B134]"
        />

        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#A9D6C3]">
              Safe to spend until salary day
            </p>
            <div className="flex items-center gap-3 mt-1.5">
              <p className={`text-4xl sm:text-5xl font-extrabold tracking-tight tabular-nums ${metrics.safeToSpend < 0 ? 'text-[#FF9E99]' : 'text-white'}`}>
                {formatINR(metrics.safeToSpend, hideBalances)}
              </p>
              <button
                type="button"
                onClick={onToggleHideBalances}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-[#A9D6C3] hover:text-white transition active:scale-95"
                title={hideBalances ? 'Show balances' : 'Hide balances'}
                aria-label={hideBalances ? 'Show balances' : 'Hide balances'}
              >
                {hideBalances ? <EyeOff className="w-4 h-4 text-[#F2B134]" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button
              onClick={() => setBreakdownOpen((v) => !v)}
              className="mt-2.5 inline-flex items-center gap-1 text-xs font-bold text-[#7EE2B8] hover:text-[#9BEBC9] transition"
            >
              <span>{breakdownOpen ? 'Hide calculation' : 'See calculation breakdown'}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-300 ${breakdownOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={onAdd}
              className="px-5 py-2.5 rounded-full text-xs font-bold bg-[#7EE2B8] hover:bg-[#93E8C5] text-[#071913] active:scale-[0.97] transition flex items-center gap-1.5 shadow-md shadow-black/15"
            >
              <Plus className="w-4 h-4" /> Log Entry
            </button>
            <button
              onClick={() => onNavigate('invest', 'sip')}
              className="px-4 py-2.5 rounded-full text-xs font-bold bg-white/10 hover:bg-white/15 border border-white/15 text-white transition active:scale-[0.97]"
            >
              Step-Up SIP
            </button>
          </div>
        </div>

        <div className="relative minty-accordion" data-open={breakdownOpen}>
          <div>
            <div className="mt-5 pt-4 border-t border-white/12 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs tabular-nums">
              <div className="p-3.5 rounded-2xl bg-white/[0.08] border border-white/10">
                <p className="text-[#A9D6C3]">Liquid Bank Balance</p>
                <p className="text-sm font-extrabold text-white mt-0.5">{formatINR(data.profile.bankBalance, hideBalances)}</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-white/[0.08] border border-white/10">
                <p className="text-[#A9D6C3]">Upcoming Unpaid EMIs</p>
                <p className="text-sm font-extrabold text-[#FF9E99] mt-0.5">−{formatINR(metrics.unpaidUpcomingEmis, hideBalances)}</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-white/[0.08] border border-white/10">
                <p className="text-[#A9D6C3]">Safety Buffer</p>
                <p className="text-sm font-extrabold text-[#F2B134] mt-0.5">−{formatINR(data.profile.monthlyBuffer, hideBalances)}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Real 6-Month Cash Flow + Net Worth Card */}
      <div className={`rounded-3xl p-6 ${ui.card}`}>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <p className={`text-[11px] font-bold uppercase tracking-wider ${ui.muted}`}>Net Worth (Assets − Loans)</p>
            <p className="text-2xl sm:text-3xl font-extrabold tabular-nums mt-0.5">{formatINR(metrics.netWorth, hideBalances)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {metrics.pledgedAssets > 0 && (
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#F2B134]/15 text-[#F2B134]">
                Includes {formatINR(metrics.pledgedAssets, hideBalances)} pledged
              </span>
            )}
            <div className={`inline-flex items-center gap-3 px-3 py-1.5 rounded-full text-[10px] font-bold ${ui.surface}`}>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#7EE2B8]" /> Inflow</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#F2B134]" /> Outflow + Invest</span>
            </div>
          </div>
        </div>

        {/* Real Interactive 6-Month Bar Chart */}
        {hasAnyFlowLogs ? (
          <div className="space-y-3">
            <div className={`rounded-2xl p-4 border ${ui.border} ${ui.isDark ? 'bg-[#0A2018]' : 'bg-[#F8FAF6]'}`}>
              <div className="grid grid-cols-6 gap-2 sm:gap-4 items-end h-32">
                {flowSeries.map((m, idx) => {
                  const incPct = m.income > 0 ? Math.max(8, (m.income / maxFlowVal) * 100) : 0;
                  const outTotal = m.expenses + m.investments;
                  const outPct = outTotal > 0 ? Math.max(8, (outTotal / maxFlowVal) * 100) : 0;
                  const isActive = idx === activeBarIdx;
                  return (
                    <button
                      key={m.ym}
                      type="button"
                      onMouseEnter={() => setHoveredMonthIdx(idx)}
                      onFocus={() => setHoveredMonthIdx(idx)}
                      onClick={() => setHoveredMonthIdx(idx)}
                      className={`group flex flex-col items-center gap-2 h-full justify-end rounded-xl px-1 pt-1 transition ${
                        isActive ? (ui.isDark ? 'bg-white/[0.04]' : 'bg-[#0F3D2E]/[0.04]') : 'opacity-75 hover:opacity-100'
                      }`}
                      aria-label={`${m.label}: Income ${formatINR(m.income, hideBalances)}, Outflow ${formatINR(outTotal, hideBalances)}`}
                    >
                      <div className="w-full flex items-end justify-center gap-1 h-24">
                        <div
                          className="w-2.5 sm:w-4 rounded-t-md bg-[#7EE2B8] transition-all duration-500 ease-out"
                          style={{ height: `${incPct}%`, minHeight: m.income > 0 ? '4px' : '0px' }}
                        />
                        <div
                          className="w-2.5 sm:w-4 rounded-t-md bg-[#F2B134] transition-all duration-500 ease-out"
                          style={{ height: `${outPct}%`, minHeight: outTotal > 0 ? '4px' : '0px' }}
                        />
                      </div>
                      <span className={`text-[10px] font-bold ${isActive ? ui.accentText : ui.muted}`}>{m.label}</span>
                    </button>
                  );
                })}
              </div>
              {activeBar && (
                <div className={`mt-3 pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums ${ui.border}`}>
                  <span className="font-extrabold">{activeBar.label}</span>
                  <div className="flex flex-wrap gap-3">
                    <span className={ui.muted}>In <strong className={ui.accentText}>{formatShortINR(activeBar.income, hideBalances)}</strong></span>
                    <span className={ui.muted}>Spend <strong className={ui.outflowText}>{formatShortINR(activeBar.expenses, hideBalances)}</strong></span>
                    <span className={ui.muted}>Invest <strong>{formatShortINR(activeBar.investments, hideBalances)}</strong></span>
                    <span className={ui.muted}>
                      Net <strong className={activeBar.saved - activeBar.investments >= 0 ? ui.accentText : ui.outflowText}>
                        {formatShortINR(activeBar.saved - activeBar.investments, hideBalances)}
                      </strong>
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className={`rounded-2xl p-6 border border-dashed text-center ${ui.border} ${ui.isDark ? 'bg-[#0A2018]/60' : 'bg-[#F8FAF6]'}`}>
            <p className={`text-xs font-semibold ${ui.muted}`}>
              Your real 6-month cash flow chart will appear here automatically once you log transactions.
            </p>
          </div>
        )}

        {/* 4 Interactive Branches */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4 tabular-nums">
          {branches.map((b, i) => {
            const Icon = b.icon;
            return (
              <button
                key={b.label}
                onClick={() => onNavigate(b.tab, b.sub)}
                style={{ animationDelay: `${i * 55}ms` }}
                className={`text-left p-4 rounded-2xl border border-transparent branch-pop active:scale-[0.97] transition ${ui.surface} ${ui.cardInteractive}`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className={`text-xs font-bold ${ui.muted}`}>{b.label}</span>
                  <span className={`w-7 h-7 rounded-xl flex items-center justify-center ${ui.isDark ? 'bg-white/[0.06]' : 'bg-white/80'}`}>
                    <Icon className="w-3.5 h-3.5" style={{ color: b.dot }} />
                  </span>
                </div>
                <p className="text-lg sm:text-xl font-extrabold">{formatINR(b.value, hideBalances)}</p>
                {b.delta && (
                  <p className={`text-[10px] font-bold mt-1 ${b.delta.positive ? (ui.isDark ? 'text-[#7EE2B8]' : 'text-[#1E6B4F]') : ui.outflowText}`}>
                    {b.delta.text}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Money Health (3 Color-Coded Indicators with Target Ticks) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 tabular-nums">
        <div className={`rounded-3xl p-5 ${ui.card}`}>
          <div className="flex items-center justify-between gap-2">
            <p className={`text-[11px] font-bold uppercase tracking-wider ${ui.muted}`}>Savings Rate</p>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${savingsStatus.badge}`}>
              {savingsStatus.label}
            </span>
          </div>
          <p className="text-2xl font-extrabold mt-1">
            {metrics.takeHomeRef > 0 ? `${metrics.savingsRate.toFixed(1)}%` : '—'}
          </p>
          <div className={`relative h-2.5 rounded-full overflow-hidden mt-3 ${ui.surface}`}>
            <div
              className={`h-full rounded-full transition-all duration-700 ease-out ${savingsStatus.bar}`}
              style={{ width: `${Math.max(0, Math.min(100, metrics.savingsRate))}%` }}
            />
            <span title="20% healthy benchmark" className={`absolute top-0 bottom-0 left-[20%] w-0.5 ${ui.isDark ? 'bg-white/40' : 'bg-[#0F3D2E]/30'}`} />
          </div>
          <p className={`text-[11px] mt-2 ${ui.muted}`}>
            Surplus + investments · target 20%+
          </p>
        </div>

        <div className={`rounded-3xl p-5 ${ui.card}`}>
          <div className="flex items-center justify-between gap-2">
            <p className={`text-[11px] font-bold uppercase tracking-wider ${ui.muted}`}>EMI Share</p>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${emiStatus.badge}`}>
              {emiStatus.label}
            </span>
          </div>
          <p className="text-2xl font-extrabold mt-1">
            {metrics.takeHomeRef > 0 ? `${metrics.emiSharePct.toFixed(1)}%` : '—'}
          </p>
          <div className={`relative h-2.5 rounded-full overflow-hidden mt-3 ${ui.surface}`}>
            <div
              className={`h-full rounded-full transition-all duration-700 ease-out ${emiStatus.bar}`}
              style={{ width: `${Math.max(0, Math.min(100, metrics.emiSharePct))}%` }}
            />
            <span title="40% threshold" className={`absolute top-0 bottom-0 left-[40%] w-0.5 ${ui.isDark ? 'bg-white/40' : 'bg-[#0F3D2E]/30'}`} />
          </div>
          <p className={`text-[11px] mt-2 ${ui.muted}`}>
            {formatINR(metrics.monthlyEmiCommitment, hideBalances)} / mo · {metrics.activeEmis.length} active
          </p>
        </div>

        <button
          onClick={() => onNavigate('invest', 'goals')}
          className={`text-left rounded-3xl p-5 active:scale-[0.99] transition ${ui.card} ${ui.cardInteractive}`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className={`text-[11px] font-bold uppercase tracking-wider ${ui.muted}`}>Emergency Fund</p>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${efStatus.badge}`}>
              {efStatus.label}
            </span>
          </div>
          <p className="text-2xl font-extrabold mt-1">
            {metrics.monthlyEssentialAvg > 0 ? `${metrics.efMonthsCovered.toFixed(1)} mo` : '—'}
          </p>
          <div className={`h-2.5 rounded-full overflow-hidden mt-3 ${ui.surface}`}>
            <div
              className={`h-full rounded-full transition-all duration-700 ease-out ${efStatus.bar}`}
              style={{ width: `${efPct}%` }}
            />
          </div>
          <p className={`text-[11px] mt-2 ${ui.muted}`}>{metrics.efBasisLabel}</p>
        </button>
      </div>

      {/* Category Spending Donut (new visual using metrics.monthCategorySpend) */}
      <InteractiveDonut
        ui={ui}
        title={`Spending by Category · ${formatMonthLabel(selectedMonth, true)}`}
        subtitle="Breakdown of expenses recorded this month"
        centerLabel="Total Spend"
        hideBalances={hideBalances}
        emptyText="Log expenses this month to see where your money goes."
        slices={Object.entries(metrics.monthCategorySpend || {}).map(([label, value]) => ({
          label,
          value: Number(value) || 0,
          tag: (data.categories || DEFAULT_CATEGORIES).find((c) => c.name === label)?.essential ? 'Essential' : undefined
        }))}
      />

      {/* Quick-Start Empty State Launchpad */}
      {isCompletelyEmpty && (
        <div className={`rounded-3xl p-6 text-center space-y-3 ${ui.card}`}>
          <p className="text-sm font-extrabold">Start tracking in 3 taps</p>
          <p className={`text-xs max-w-md mx-auto ${ui.muted}`}>
            Add your first entry below to populate your cash flow chart, savings rate, and rolling emergency fund.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <button onClick={onAdd} className={`px-4 py-2 rounded-full text-xs active:scale-95 transition ${ui.cta}`}>
              + Log Income or Expense
            </button>
            <button onClick={() => onNavigate('invest', 'portfolio')} className={`px-4 py-2 rounded-full text-xs font-bold transition ${ui.surface}`}>
              + Add Investment
            </button>
            <button onClick={() => onNavigate('transactions', 'emis')} className={`px-4 py-2 rounded-full text-xs font-bold transition ${ui.surface}`}>
              + Add EMI
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// TAB 2: TRANSACTIONS (LEDGER | BUDGETS | EMIs | CASH FLOW & REPORTS)
// ============================================================================
function TransactionsView({ ui, data, setData, metrics, selectedMonth, hideBalances, subTab, setSubTab, onEditTx, onAdd, showToast }) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [newCatName, setNewCatName] = useState('');
  const [newCatEssential, setNewCatEssential] = useState(false);

  const monthLedger = useMemo(() => {
    const q = search.trim().toLowerCase();
    return metrics.txInMonth
      .filter((t) => catFilter === 'All' || t.category === catFilter)
      .filter((t) => !q || t.category.toLowerCase().includes(q) || (t.note || '').toLowerCase().includes(q) || (t.paymentMethod || '').toLowerCase().includes(q))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [metrics.txInMonth, catFilter, search]);

  const tabs = [
    { id: 'ledger', label: 'Ledger' },
    { id: 'budgets', label: 'Budgets' },
    { id: 'emis', label: 'EMIs' },
    { id: 'cashflow', label: 'Cash Flow' }
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Transactions</h1>
          <p className={`text-xs sm:text-sm ${ui.muted}`}>{formatMonthLabel(selectedMonth)} activity</p>
        </div>
        <div className={`inline-flex p-1 rounded-full overflow-x-auto max-w-full ${ui.surface}`}>
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
                subTab === t.id ? ui.cta : ui.muted
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'ledger' && (
        <div className="space-y-4">
          <RecurringCard
            ui={ui}
            items={data.recurring || []}
            categories={data.categories || DEFAULT_CATEGORIES}
            paymentMethods={PAYMENT_METHODS}
            selectedMonth={selectedMonth}
            hideBalances={hideBalances}
            formatINR={formatINR}
            showToast={showToast}
            onSaveItems={(next) => setData((prev) => ({ ...prev, recurring: next }))}
            onPostOne={(it) => {
              const clamped = clampDayForMonth(it.day, Number(selectedMonth.slice(0, 4)), Number(selectedMonth.slice(5, 7)) - 1);
              const date = `${selectedMonth}-${String(clamped).padStart(2, '0')}`;
              setData((prev) => {
                const newTx = {
                  id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  type: it.type,
                  category: it.category,
                  amount: Number(it.amount),
                  paymentMethod: it.paymentMethod || 'Auto-Debit',
                  date,
                  note: it.title,
                  isEssential: Boolean((prev.categories || DEFAULT_CATEGORIES).find((c) => c.name === it.category)?.essential)
                };
                const delta = affectsBankBalance(newTx) ? (it.type === 'income' ? Number(it.amount) : -Number(it.amount)) : 0;
                return {
                  ...prev,
                  profile: prev.profile.autoUpdateBankBalance && delta !== 0
                    ? { ...prev.profile, bankBalance: Math.round((Number(prev.profile.bankBalance || 0) + delta) * 100) / 100 }
                    : prev.profile,
                  transactions: [newTx, ...prev.transactions],
                  recurring: (prev.recurring || []).map((x) => (x.id === it.id ? markRecurringPosted(x, selectedMonth) : x))
                };
              });
              showToast(`Posted "${it.title}"`);
            }}
            onPostAllDue={(dueList) => {
              setData((prev) => {
                const year = Number(selectedMonth.slice(0, 4));
                const monthIdx = Number(selectedMonth.slice(5, 7)) - 1;
                let bankDelta = 0;
                const newTxs = dueList.map((it, idx) => {
                  const clamped = clampDayForMonth(it.day, year, monthIdx);
                  const txObj = {
                    id: `tx_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
                    type: it.type,
                    category: it.category,
                    amount: Number(it.amount),
                    paymentMethod: it.paymentMethod || 'Auto-Debit',
                    date: `${selectedMonth}-${String(clamped).padStart(2, '0')}`,
                    note: it.title,
                    isEssential: Boolean((prev.categories || DEFAULT_CATEGORIES).find((c) => c.name === it.category)?.essential)
                  };
                  if (affectsBankBalance(txObj)) {
                    bankDelta += it.type === 'income' ? Number(it.amount) : -Number(it.amount);
                  }
                  return txObj;
                });
                const dueIds = new Set(dueList.map((d) => d.id));
                return {
                  ...prev,
                  profile: prev.profile.autoUpdateBankBalance && bankDelta !== 0
                    ? { ...prev.profile, bankBalance: Math.round((Number(prev.profile.bankBalance || 0) + bankDelta) * 100) / 100 }
                    : prev.profile,
                  transactions: [...newTxs, ...prev.transactions],
                  recurring: (prev.recurring || []).map((x) => (dueIds.has(x.id) ? markRecurringPosted(x, selectedMonth) : x))
                };
              });
              showToast(`Posted ${dueList.length} recurring entries`);
            }}
          />

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className={`w-4 h-4 absolute left-3.5 top-3 ${ui.muted}`} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search category, note, or method..."
                className={`w-full pl-10 pr-4 py-2.5 rounded-2xl text-xs focus:outline-none ${ui.input}`}
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className={`px-3.5 py-2.5 rounded-2xl text-xs font-semibold ${ui.input}`}
            >
              <option value="All">All Categories</option>
              {(data.categories || DEFAULT_CATEGORIES).map((c) => (
                <option key={c.name} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className={`rounded-3xl p-4 space-y-2 ${ui.card}`}>
            {monthLedger.map((t) => (
              <div key={t.id} className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl ${ui.surface}`}>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">{t.category}</p>
                  <p className={`text-[11px] truncate ${ui.muted}`}>
                    {t.date} · {t.paymentMethod}{t.note ? ` · ${t.note}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 tabular-nums">
                  <span className={`text-sm font-extrabold ${t.type === 'income' ? ui.accentText : ui.outflowText}`}>
                    {t.type === 'income' ? '+' : '−'}{formatINR(t.amount, hideBalances)}
                  </span>
                  <button onClick={() => onEditTx(t)} className={`p-1.5 rounded-xl ${ui.muted} hover:opacity-100`} aria-label="Edit">
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      const deletedTx = t;
                      const delta = affectsBankBalance(t) ? (t.type === 'income' ? -Number(t.amount || 0) : Number(t.amount || 0)) : 0;
                      setData((prev) => ({
                        ...prev,
                        profile: prev.profile.autoUpdateBankBalance && delta !== 0
                          ? { ...prev.profile, bankBalance: Math.round((Number(prev.profile.bankBalance || 0) + delta) * 100) / 100 }
                          : prev.profile,
                        transactions: prev.transactions.filter((x) => x.id !== t.id)
                      }));
                      showToast('Transaction deleted', 'success', () => {
                        setData((prev) => ({
                          ...prev,
                          profile: prev.profile.autoUpdateBankBalance && delta !== 0
                            ? { ...prev.profile, bankBalance: Math.round((Number(prev.profile.bankBalance || 0) - delta) * 100) / 100 }
                            : prev.profile,
                          transactions: [deletedTx, ...prev.transactions]
                        }));
                      });
                    }}
                    className={`p-2 rounded-xl ${ui.muted} hover:text-[#B94A48]`}
                    aria-label="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {monthLedger.length === 0 && (
              <div className="text-center py-10 space-y-2">
                <p className="text-sm font-bold">No entries in {formatMonthLabel(selectedMonth)}</p>
                <p className={`text-xs ${ui.muted}`}>Log your first transaction for this month to see it here.</p>
                <button onClick={onAdd} className={`mt-2 px-4 py-2 rounded-full text-xs ${ui.cta}`}>+ Add Entry</button>
              </div>
            )}
          </div>

          {/* Add Custom Category */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = newCatName.trim();
              if (!trimmed) return;
              if ((data.categories || []).some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
                showToast('Category already exists', 'error');
                return;
              }
              setData((prev) => ({
                ...prev,
                categories: [...(prev.categories || DEFAULT_CATEGORIES), { name: trimmed, type: 'expense', essential: newCatEssential }]
              }));
              setNewCatName('');
              showToast(`Added "${trimmed}"`);
            }}
            className={`rounded-2xl p-3.5 flex flex-wrap items-center gap-2.5 ${ui.card}`}
          >
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New custom category..."
              className={`flex-1 min-w-[160px] px-3.5 py-2 rounded-xl text-xs focus:outline-none ${ui.input}`}
            />
            <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={newCatEssential}
                onChange={(e) => setNewCatEssential(e.target.checked)}
                className="accent-[#0F3D2E]"
              />
              Essential
            </label>
            <button type="submit" className={`px-4 py-2 rounded-xl text-xs ${ui.cta}`}>Add Category</button>
          </form>
        </div>
      )}

      {subTab === 'budgets' && (
        <BudgetsSubTab
          ui={ui}
          data={data}
          setData={setData}
          metrics={metrics}
          selectedMonth={selectedMonth}
          hideBalances={hideBalances}
        />
      )}

      {subTab === 'emis' && (
        <EmisSubTab
          ui={ui}
          data={data}
          setData={setData}
          hideBalances={hideBalances}
          showToast={showToast}
        />
      )}

      {subTab === 'cashflow' && (
        <CashFlowSubTab
          ui={ui}
          data={data}
          metrics={metrics}
          hideBalances={hideBalances}
          onAdd={onAdd}
        />
      )}
    </div>
  );
}

function BudgetsSubTab({ ui, data, setData, metrics, selectedMonth, hideBalances }) {
  const expenseCats = (data.categories || DEFAULT_CATEGORIES).filter((c) => c.type === 'expense');
  const [drafts, setDrafts] = useState({});

  return (
    <div className="space-y-4">
      <div className={`rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2 ${ui.card}`}>
        <p className={`text-xs ${ui.muted}`}>
          Showing spending for <strong className={ui.accentText}>{formatMonthLabel(selectedMonth)}</strong>
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 tabular-nums">
        {expenseCats.map((cat) => {
          const limit = Number(data.budgets[cat.name] || 0);
          const actual = Number(metrics.monthCategorySpend[cat.name] || 0);
          const pct = limit > 0 ? Math.min(100, (actual / limit) * 100) : 0;
          const over = limit > 0 && actual > limit;
          const val = drafts[cat.name] !== undefined ? drafts[cat.name] : limit > 0 ? String(limit) : '';
          return (
            <div key={cat.name} className={`rounded-3xl p-4 ${ui.card}`}>
              <div className="flex items-center justify-between gap-2 mb-2">
                <div>
                  <span className="text-sm font-bold">{cat.name}</span>
                  {cat.essential && <span className={`ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full ${ui.surface}`}>Essential</span>}
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  value={val}
                  placeholder="Limit ₹"
                  onChange={(e) => setDrafts((d) => ({ ...d, [cat.name]: e.target.value.replace(/[^0-9]/g, '') }))}
                  onBlur={() => {
                    const num = Math.max(0, Number(drafts[cat.name] ?? val) || 0);
                    setData((prev) => ({ ...prev, budgets: { ...prev.budgets, [cat.name]: num } }));
                    setDrafts((d) => {
                      const next = { ...d };
                      delete next[cat.name];
                      return next;
                    });
                  }}
                  className={`w-24 px-2.5 py-1 rounded-xl text-xs font-bold text-right focus:outline-none ${ui.input}`}
                />
              </div>
              <div className={`h-2 rounded-full overflow-hidden mb-2 ${ui.surface}`}>
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{ width: `${pct}%`, backgroundColor: over ? '#B94A48' : '#7EE2B8' }}
                />
              </div>
              <div className="flex justify-between text-xs">
                <span className={ui.muted}>Spent: {formatINR(actual, hideBalances)}</span>
                <span className={over ? `font-bold ${ui.outflowText}` : ui.muted}>
                  {limit === 0 ? 'No limit set' : over ? `Over by ${formatINR(actual - limit, hideBalances)}` : `${formatINR(limit - actual, hideBalances)} left`}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EmisSubTab({ ui, data, setData, hideBalances, showToast }) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    name: '',
    monthlyEmi: '',
    startDate: getCurrentYYYYMM(),
    tenureMonths: '',
    completedMonths: '0',
    dueDay: '5',
    principal: '',
    annualRate: ''
  });
  const [prepayMap, setPrepayMap] = useState({});

  const addEmi = (e) => {
    e.preventDefault();
    if (!form.name.trim() || !Number(form.monthlyEmi) || !Number(form.tenureMonths)) return;
    const item = {
      id: editingId || `emi_${Date.now()}`,
      name: form.name.trim(),
      monthlyEmi: Number(form.monthlyEmi),
      startDate: form.startDate || getCurrentYYYYMM(),
      tenureMonths: Math.max(1, Number(form.tenureMonths)),
      completedMonths: Math.min(Math.max(1, Number(form.tenureMonths)), Math.max(0, Number(form.completedMonths) || 0)),
      dueDay: Math.min(31, Math.max(1, Number(form.dueDay) || 1)),
      principal: form.principal !== '' ? Number(form.principal) : null,
      annualRate: form.annualRate !== '' ? Number(form.annualRate) : null
    };
    setData((prev) => ({
      ...prev,
      emis: editingId ? prev.emis.map((x) => (x.id === editingId ? item : x)) : [...prev.emis, item]
    }));
    setForm({ name: '', monthlyEmi: '', startDate: getCurrentYYYYMM(), tenureMonths: '', completedMonths: '0', dueDay: '5', principal: '', annualRate: '' });
    setEditingId(null);
    setFormOpen(false);
    showToast(editingId ? 'EMI updated' : 'EMI added');
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          onClick={() => {
            if (formOpen) {
              setEditingId(null);
              setForm({ name: '', monthlyEmi: '', startDate: getCurrentYYYYMM(), tenureMonths: '', completedMonths: '0', dueDay: '5', principal: '', annualRate: '' });
            }
            setFormOpen((v) => !v);
          }}
          className={`px-4 py-2 rounded-full text-xs ${ui.cta}`}
        >
          {formOpen ? 'Close Form' : '+ Add EMI'}
        </button>
      </div>

      {formOpen && (
        <form onSubmit={addEmi} className={`rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 animate-minty-fade ${ui.card}`}>
          <input type="text" placeholder="EMI Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={`px-3.5 py-2 rounded-xl text-xs ${ui.input}`} required />
          <input type="text" inputMode="numeric" placeholder="Monthly EMI (₹)" value={form.monthlyEmi} onChange={(e) => setForm({ ...form, monthlyEmi: e.target.value.replace(/[^0-9.]/g, '') })} className={`px-3.5 py-2 rounded-xl text-xs tabular-nums ${ui.input}`} required />
          <input type="month" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className={`px-3.5 py-2 rounded-xl text-xs ${ui.input}`} />
          <input type="text" inputMode="numeric" placeholder="Tenure (months)" value={form.tenureMonths} onChange={(e) => setForm({ ...form, tenureMonths: e.target.value.replace(/[^0-9]/g, '') })} className={`px-3.5 py-2 rounded-xl text-xs tabular-nums ${ui.input}`} required />
          <input type="text" inputMode="numeric" placeholder="Completed months" value={form.completedMonths} onChange={(e) => setForm({ ...form, completedMonths: e.target.value.replace(/[^0-9]/g, '') })} className={`px-3.5 py-2 rounded-xl text-xs tabular-nums ${ui.input}`} />
          <input type="text" inputMode="numeric" placeholder="Due day (1–31)" value={form.dueDay} onChange={(e) => setForm({ ...form, dueDay: e.target.value.replace(/[^0-9]/g, '').slice(0, 2) })} className={`px-3.5 py-2 rounded-xl text-xs tabular-nums ${ui.input}`} />
          <input type="text" inputMode="numeric" placeholder="Principal ₹ (optional)" value={form.principal} onChange={(e) => setForm({ ...form, principal: e.target.value.replace(/[^0-9.]/g, '') })} className={`px-3.5 py-2 rounded-xl text-xs tabular-nums ${ui.input}`} />
          <input type="text" inputMode="decimal" placeholder="Annual Rate % (optional)" value={form.annualRate} onChange={(e) => setForm({ ...form, annualRate: e.target.value.replace(/[^0-9.]/g, '') })} className={`px-3.5 py-2 rounded-xl text-xs tabular-nums ${ui.input}`} />
          <button type="submit" className={`sm:col-span-2 lg:col-span-4 py-2.5 rounded-xl text-xs ${ui.cta}`}>{editingId ? 'Update EMI' : 'Save EMI'}</button>
        </form>
      )}

      {data.emis.length === 0 ? (
        <div className={`rounded-3xl p-10 text-center ${ui.card}`}>
          <p className="text-sm font-bold">No active EMIs tracked</p>
          <p className={`text-xs mt-1 ${ui.muted}`}>Add any ongoing loan or EMI to track payoff dates and prepayment savings.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.emis.map((e) => {
            const remaining = Math.max(0, Number(e.tenureMonths) - Number(e.completedMonths));
            const pct = e.tenureMonths > 0 ? Math.min(100, (e.completedMonths / e.tenureMonths) * 100) : 0;
            const extra = Number(prepayMap[e.id] || 0);
            const prepay = computeEmiPrepayment(e.principal, e.annualRate, e.monthlyEmi, remaining, extra);

            return (
              <div key={e.id} className={`rounded-3xl p-5 space-y-3 tabular-nums ${ui.card}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-extrabold">{e.name}</h3>
                    <span className={`inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${ui.amberBadge}`}>
                      Payoff: {addMonthsToYearMonth(e.startDate, e.tenureMonths)} · Due {e.dueDay}th
                    </span>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-extrabold">{formatINR(e.monthlyEmi, hideBalances)}/mo</p>
                    <div className="flex justify-end gap-3 mt-0.5">
                      <button
                        onClick={() => {
                          setEditingId(e.id);
                          setForm({
                            name: e.name,
                            monthlyEmi: String(e.monthlyEmi),
                            startDate: e.startDate || getCurrentYYYYMM(),
                            tenureMonths: String(e.tenureMonths),
                            completedMonths: String(e.completedMonths || 0),
                            dueDay: String(e.dueDay || 1),
                            principal: e.principal != null ? String(e.principal) : '',
                            annualRate: e.annualRate != null ? String(e.annualRate) : ''
                          });
                          setFormOpen(true);
                        }}
                        className={`text-[11px] font-semibold ${ui.muted} hover:opacity-100`}
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => {
                          setData((prev) => ({ ...prev, emis: prev.emis.filter((x) => x.id !== e.id) }));
                          showToast('EMI removed');
                        }}
                        className={`text-[11px] font-semibold ${ui.outflowText}`}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>

                <div className={`h-2 rounded-full overflow-hidden ${ui.surface}`}>
                  <div className="h-full rounded-full bg-[#F2B134] transition-all duration-700" style={{ width: `${pct}%` }} />
                </div>

                <div className="flex justify-between text-xs">
                  <span className={ui.muted}>{e.completedMonths} / {e.tenureMonths} paid</span>
                  <button
                    disabled={remaining === 0}
                    onClick={() =>
                      setData((prev) => ({
                        ...prev,
                        emis: prev.emis.map((x) => (x.id === e.id ? { ...x, completedMonths: x.completedMonths + 1 } : x))
                      }))
                    }
                    className={`font-bold disabled:opacity-40 ${ui.accentText}`}
                  >
                    + Mark 1 Paid
                  </button>
                </div>

                {prepay ? (
                  prepay.infeasible ? (
                    <div className={`p-3.5 rounded-2xl ${ui.outflowBg}`}>
                      <p className="text-[11px] font-bold">
                        Monthly EMI does not cover first-month interest ({formatINR(prepay.firstMonthInterest, hideBalances)}). Double-check principal or rate.
                      </p>
                    </div>
                  ) : (
                    <div className={`p-3.5 rounded-2xl space-y-2 ${ui.surface}`}>
                      <div className="flex justify-between text-[11px]">
                        <span className={ui.muted}>Principal / Interest split (mo 1)</span>
                        <span className="font-bold">
                          {formatINR(prepay.firstMonthPrincipal, hideBalances)} / {formatINR(prepay.firstMonthInterest, hideBalances)}
                        </span>
                      </div>
                      <EmiAmortizationChart
                        ui={ui}
                        principal={e.principal}
                        annualRate={e.annualRate}
                        monthlyEmi={e.monthlyEmi}
                        extraMonthly={extra}
                        hideBalances={hideBalances}
                      />
                      <div>
                        <div className="flex justify-between text-[11px] mb-1">
                          <span>Extra Prepay / mo</span>
                          <span className={`font-bold ${ui.amberText}`}>{formatINR(extra, hideBalances)}</span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max={Math.max(1000, e.monthlyEmi * 2)}
                          step="500"
                          value={extra}
                          onChange={(ev) => setPrepayMap((m) => ({ ...m, [e.id]: Number(ev.target.value) }))}
                          className="w-full minty-slider-marigold"
                        />
                      </div>
                      {extra > 0 && (
                        <p className={`text-[11px] font-bold ${ui.accentText}`}>
                          Saves {formatINR(prepay.interestSaved, hideBalances)} interest &amp; {prepay.monthsSaved} month{prepay.monthsSaved === 1 ? '' : 's'}!
                        </p>
                      )}
                    </div>
                  )
                ) : (
                  <p className={`text-[11px] italic ${ui.muted}`}>Enter principal & rate to view split & prepayment savings.</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CashFlowSubTab({ ui, data, metrics, hideBalances, onAdd }) {
  const anyLogs = metrics.cashFlow6M.some((m) => m.hasLogs);
  const maxVal = Math.max(1, ...metrics.cashFlow6M.flatMap((m) => [m.income, m.expenses + m.investments]));

  if (!anyLogs) {
    return (
      <div className={`rounded-3xl p-10 text-center ${ui.card}`}>
        <p className="text-sm font-bold">No transactions across the last 6 months</p>
        <p className={`text-xs mt-1 ${ui.muted}`}>Your cash flow chart appears automatically as you log entries.</p>
        <button onClick={onAdd} className={`mt-4 px-5 py-2 rounded-full text-xs ${ui.cta}`}>+ Log First Entry</button>
      </div>
    );
  }

  // Use real user categories (including custom Essential categories) and NEVER double-subtract EMIs!
  const catLookup = {};
  (data?.categories || DEFAULT_CATEGORIES).forEach((c) => {
    catLookup[c.name] = Boolean(c.essential);
  });
  let pureEssentials = 0;
  let discretionarySpend = 0;
  Object.entries(metrics.monthCategorySpend || {}).forEach(([cat, amt]) => {
    const val = Number(amt) || 0;
    if (cat === 'EMIs') return;
    if (catLookup[cat]) pureEssentials += val;
    else discretionarySpend += val;
  });

  return (
    <div className="space-y-4">
      <CashFlowWaterfall
        ui={ui}
        income={metrics.monthIncome}
        essentials={pureEssentials}
        discretionary={discretionarySpend}
        emis={metrics.monthEMIs}
        investments={metrics.monthInvestments}
        hideBalances={hideBalances}
      />

      <div className={`rounded-3xl p-6 ${ui.card}`}>
        <h2 className="text-base font-extrabold mb-1">Trailing 6-Month Cash Flow</h2>
        <p className={`text-xs mb-6 ${ui.muted}`}>Income vs total outflow (expenses + investments)</p>
        <div className="grid grid-cols-6 gap-2 sm:gap-4 items-end h-52 tabular-nums">
          {metrics.cashFlow6M.map((m) => {
            const totalOut = m.expenses + m.investments;
            const incH = m.income > 0 ? Math.max(2, (m.income / maxVal) * 100) : 0;
            const outH = totalOut > 0 ? Math.max(2, (totalOut / maxVal) * 100) : 0;
            return (
              <div key={m.ym} className="flex flex-col items-center h-full justify-end">
                <div className="w-full flex items-end justify-center gap-1 flex-1">
                  <div className="w-1/2 max-w-[20px] rounded-t-lg bg-[#7EE2B8] transition-all duration-700" style={{ height: `${incH}%` }} />
                  <div className="w-1/2 max-w-[20px] rounded-t-lg bg-[#F2B134] transition-all duration-700" style={{ height: `${outH}%` }} />
                </div>
                <span className={`text-[11px] font-bold mt-2 ${ui.muted}`}>{m.label}</span>
                <span className={`text-[9px] hidden sm:block ${ui.muted}`}>{m.hasLogs ? formatShortINR(m.income - totalOut, hideBalances) : '—'}</span>
              </div>
            );
          })}
        </div>
        <div className="flex justify-center gap-5 mt-5 text-xs font-semibold">
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#7EE2B8]" /> Income</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#F2B134]" /> Outflow + Invest</span>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// TAB 4: INVEST (PORTFOLIO | SIP STUDIO | GOALS & EF | INSURANCE)
// ============================================================================
function InvestView({ ui, data, setData, metrics, hideBalances, subTab, setSubTab, updateProfile, showToast }) {
  const tabs = [
    { id: 'portfolio', label: 'Portfolio' },
    { id: 'sip', label: 'SIP Studio' },
    { id: 'goals', label: 'Goals & EF' },
    { id: 'insurance', label: 'Insurance' }
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Invest</h1>
          <p className={`text-xs sm:text-sm ${ui.muted}`}>Portfolio timeline, multi-stock SIP backtest, Goals &amp; Emergency Fund</p>
        </div>
        <div className={`inline-flex p-1 rounded-full overflow-x-auto max-w-full ${ui.surface}`}>
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${subTab === t.id ? ui.cta : ui.muted}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'portfolio' && <PortfolioSubTab ui={ui} data={data} setData={setData} metrics={metrics} hideBalances={hideBalances} showToast={showToast} />}
      {subTab === 'sip' && <SipStudioSubTab ui={ui} hideBalances={hideBalances} />}
      {subTab === 'goals' && <GoalsEfSubTab ui={ui} data={data} setData={setData} metrics={metrics} hideBalances={hideBalances} updateProfile={updateProfile} showToast={showToast} />}
      {subTab === 'insurance' && <InsuranceSubTab ui={ui} data={data} setData={setData} hideBalances={hideBalances} showToast={showToast} />}
    </div>
  );
}

function PortfolioSubTab({ ui, data, setData, metrics, hideBalances, showToast }) {
  const emptyForm = {
    name: '',
    type: 'Mutual Funds',
    investedAmount: '',
    currentValue: '',
    isPledged: false,
    symbol: '',
    schemeCode: '',
    units: '',
    exchange: ''
  };
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResults, setLookupResults] = useState([]);
  const [lookupError, setLookupError] = useState('');
  const [quotes, setQuotes] = useState(() => {
    const init = {};
    (data.investments || []).forEach((inv) => {
      const k = holdingMarketKey(inv);
      if (k) {
        const cached = getCachedSeries(k);
        if (cached) init[k] = cached;
      }
    });
    return init;
  });
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [selectedHoldingId, setSelectedHoldingId] = useState(null);
  const [timelinePeriod, setTimelinePeriod] = useState('1Y');
  const [timelineMode, setTimelineMode] = useState('value');

  const isLinkableType = form.type === 'Mutual Funds' || form.type === 'Stocks' || form.type === 'ETFs';
  const linkedInvestments = useMemo(
    () => (data.investments || []).filter((inv) => Boolean(holdingMarketKey(inv))),
    [data.investments]
  );

  const refreshAllQuotes = useCallback(
    async (force = false) => {
      const linked = (data.investments || []).filter((inv) => Boolean(holdingMarketKey(inv)));
      if (linked.length === 0) return;
      if (force) setRefreshingAll(true);
      let updatedCount = 0;
      const updates = {};
      await Promise.all(
        linked.map(async (inv) => {
          const { series } = await fetchHoldingSeries(inv, force);
          if (series) {
            updates[series.key] = series;
            updatedCount += 1;
          }
        })
      );
      if (Object.keys(updates).length > 0) {
        setQuotes((prev) => ({ ...prev, ...updates }));
        // Keep stored currentValue synced when units are present
        setData((prev) => {
          let changed = false;
          const nextInvs = (prev.investments || []).map((inv) => {
            const k = holdingMarketKey(inv);
            const q = k ? updates[k] : null;
            const u = Number(inv.units) || 0;
            if (q && u > 0) {
              const liveVal = Math.round(u * q.currentPrice);
              if (Math.abs(liveVal - Number(inv.currentValue || 0)) >= 1) {
                changed = true;
                return { ...inv, currentValue: liveVal };
              }
            }
            return inv;
          });
          return changed ? { ...prev, investments: nextInvs } : prev;
        });
      }
      if (force) {
        setRefreshingAll(false);
        showToast(updatedCount > 0 ? `Updated ${updatedCount} live quote${updatedCount > 1 ? 's' : ''}` : 'Could not refresh quotes right now');
      }
    },
    [data.investments, setData, showToast]
  );

  useEffect(() => {
    refreshAllQuotes(false);
  }, [linkedInvestments.length]);

  const runLookup = async () => {
    const q = lookupQuery.trim();
    if (q.length < 2) {
      setLookupError('Type at least 2 characters (e.g. Adani Power or Parag Parikh).');
      return;
    }
    setLookupLoading(true);
    setLookupError('');
    setLookupResults([]);
    try {
      if (form.type === 'Mutual Funds') {
        const res = await searchMutualFunds(q);
        setLookupResults(res.map((r) => ({ kind: 'mf', id: String(r.schemeCode), name: r.schemeName, sub: `AMFI ${r.schemeCode}` })));
        if (res.length === 0) setLookupError('No mutual fund schemes found.');
      } else {
        const res = await searchStockSymbols(q);
        setLookupResults(res.map((r) => ({ kind: 'stock', id: r.symbol, name: r.name, sub: `${r.symbol} · ${r.exchange}`, exchange: r.exchange })));
        if (res.length === 0) setLookupError('No matching stocks/ETFs found.');
      }
    } catch {
      setLookupError('Search unavailable right now.');
    } finally {
      setLookupLoading(false);
    }
  };

  const selectLookupResult = async (res) => {
    setLookupResults([]);
    setLookupQuery('');
    setLookupError('');
    const nextPatch =
      res.kind === 'mf'
        ? { name: form.name.trim() || res.name, schemeCode: res.id, symbol: '', exchange: 'Mutual Fund' }
        : { name: res.name, symbol: res.id, schemeCode: '', exchange: res.exchange || '' };
    setForm((prev) => ({ ...prev, ...nextPatch }));
    const { series } = await fetchHoldingSeries(nextPatch, false);
    if (series) {
      setQuotes((prev) => ({ ...prev, [series.key]: series }));
      setForm((prev) => {
        const u = Number(prev.units) || 0;
        return u > 0 ? { ...prev, currentValue: String(Math.round(u * series.currentPrice)) } : prev;
      });
      showToast(`Linked ${res.kind === 'mf' ? `AMFI ${res.id}` : res.id}`);
    }
  };

  const openEdit = (inv) => {
    setEditingId(inv.id);
    setForm({
      name: inv.name,
      type: inv.type,
      investedAmount: String(inv.investedAmount ?? ''),
      currentValue: String(inv.currentValue ?? ''),
      isPledged: Boolean(inv.isPledged),
      symbol: inv.symbol || '',
      schemeCode: inv.schemeCode ? String(inv.schemeCode) : '',
      units: inv.units ? String(inv.units) : '',
      exchange: inv.exchange || ''
    });
    setLookupResults([]);
    setLookupError('');
    setLookupQuery('');
    setFormOpen(true);
  };

  const addHolding = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const unitsNum = Math.max(0, Number(form.units) || 0);
    const activeKey = holdingMarketKey({
      symbol: isLinkableType ? form.symbol : '',
      schemeCode: isLinkableType ? form.schemeCode : ''
    });
    const activeQuote = activeKey ? quotes[activeKey] : null;
    const manualCurrent = Math.max(0, Number(form.currentValue) || 0);
    const computedCurrent = manualCurrent > 0 ? manualCurrent : activeQuote && unitsNum > 0 ? Math.round(unitsNum * activeQuote.currentPrice) : 0;

    const item = {
      id: editingId || `inv_${Date.now()}`,
      name: form.name.trim(),
      type: form.type,
      investedAmount: Math.max(0, Number(form.investedAmount) || 0),
      currentValue: computedCurrent,
      isPledged: Boolean(form.isPledged),
      ...(form.symbol.trim() && form.type !== 'Mutual Funds' ? { symbol: form.symbol.trim().toUpperCase() } : {}),
      ...(form.schemeCode.trim() && form.type === 'Mutual Funds' ? { schemeCode: form.schemeCode.trim() } : {}),
      ...(unitsNum > 0 ? { units: unitsNum } : {}),
      ...(form.exchange.trim() ? { exchange: form.exchange.trim() } : {})
    };
    setData((prev) => ({
      ...prev,
      investments: editingId ? prev.investments.map((x) => (x.id === editingId ? item : x)) : [...prev.investments, item]
    }));
    setForm(emptyForm);
    setEditingId(null);
    setLookupResults([]);
    setLookupQuery('');
    setFormOpen(false);
    showToast(editingId ? 'Holding updated' : 'Holding added');
    if (activeKey && !activeQuote) {
      fetchHoldingSeries(item, false).then(({ series }) => {
        if (series) setQuotes((prev) => ({ ...prev, [series.key]: series }));
      });
    }
  };

  const gain = metrics.totalAssets - metrics.totalInvested;

  // Portfolio total daily move across all linked holdings with units
  const portfolioDayMove = useMemo(() => {
    let move = 0;
    let base = 0;
    let count = 0;
    (data.investments || []).forEach((inv) => {
      const k = holdingMarketKey(inv);
      const q = k ? quotes[k] : null;
      const u = Number(inv.units) || 0;
      if (q && u > 0 && Number.isFinite(q.dayChange)) {
        move += q.dayChange * u;
        base += q.prevClose * u;
        count += 1;
      }
    });
    return count > 0 ? { move, pct: base > 0 ? (move / base) * 100 : 0, count } : null;
  }, [data.investments, quotes]);

  const selectedHolding = selectedHoldingId
    ? (data.investments || []).find((x) => x.id === selectedHoldingId) || null
    : null;

  const portfolioTimeline = useMemo(() => {
    const items = (data.investments || [])
      .map((inv) => {
        const k = holdingMarketKey(inv);
        const s = k ? quotes[k] : null;
        const u = Number(inv.units) || 0;
        return s && u > 0 ? { id: inv.id, name: inv.name, units: u, series: s } : null;
      })
      .filter(Boolean);
    return buildPortfolioTimeline(items, timelinePeriod);
  }, [data.investments, quotes, timelinePeriod]);

  const timelineSeries = useMemo(() => {
    if (!portfolioTimeline) return [];
    const totalColor = getTotalColor(Boolean(ui.isDark));
    const isPct = timelineMode === 'pct';
    return [
      {
        id: '__total__',
        label: 'Total Portfolio',
        color: totalColor,
        values: isPct ? portfolioTimeline.totalPcts : portfolioTimeline.totalValuesINR,
        kind: 'total',
        defaultVisible: true
      },
      ...portfolioTimeline.holdings.map((h, idx) => ({
        id: h.id,
        label: h.symbolOrCode || h.label,
        color: getHoldingColor(idx, Boolean(ui.isDark)),
        values: isPct ? h.pcts : h.valuesINR,
        kind: 'holding',
        defaultVisible: isPct ? idx < 4 : portfolioTimeline.holdings.length <= 4 && idx < 4
      }))
    ];
  }, [portfolioTimeline, timelineMode, ui.isDark]);

  return (
    <div className="space-y-4">
      <div className={`grid grid-cols-1 ${portfolioDayMove ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'} gap-3 tabular-nums`}>
        <div className={`rounded-3xl p-4 ${ui.card}`}><p className={`text-xs ${ui.muted}`}>Amount Invested</p><p className="text-xl font-extrabold mt-0.5">{formatINR(metrics.totalInvested, hideBalances)}</p></div>
        <div className={`rounded-3xl p-4 ${ui.card}`}><p className={`text-xs ${ui.muted}`}>Current Value</p><p className="text-xl font-extrabold mt-0.5">{formatINR(metrics.totalAssets, hideBalances)}</p></div>
        <div className={`rounded-3xl p-4 ${ui.card}`}><p className={`text-xs ${ui.muted}`}>Total Gain / Loss</p><p className={`text-xl font-extrabold mt-0.5 ${gain >= 0 ? ui.accentText : ui.outflowText}`}>{gain >= 0 ? '+' : ''}{formatINR(gain, hideBalances)}</p></div>
        {portfolioDayMove && (
          <div className={`rounded-3xl p-4 ${ui.card}`}>
            <p className={`text-xs ${ui.muted}`}>Today&apos;s Move ({portfolioDayMove.count} live)</p>
            <p className={`text-xl font-extrabold mt-0.5 ${portfolioDayMove.move >= 0 ? ui.accentText : ui.outflowText}`}>
              {portfolioDayMove.move >= 0 ? '+' : ''}{formatINR(portfolioDayMove.move, hideBalances)}
              {!hideBalances && <span className="text-xs font-bold ml-1.5">({formatSignedPct(portfolioDayMove.pct)})</span>}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {linkedInvestments.length > 0 && (
          <button
            onClick={() => refreshAllQuotes(true)}
            disabled={refreshingAll}
            className={`px-3.5 py-2 rounded-full text-xs font-bold ${ui.surface} disabled:opacity-50`}
          >
            {refreshingAll ? 'Refreshing…' : '↻ Refresh Live Prices'}
          </button>
        )}
        <button
          onClick={() => {
            if (formOpen) {
              setEditingId(null);
              setForm(emptyForm);
              setLookupResults([]);
              setLookupError('');
            }
            setFormOpen((v) => !v);
          }}
          className={`px-4 py-2 rounded-full text-xs ${ui.cta}`}
        >
          {formOpen ? 'Close' : '+ Add Holding'}
        </button>
      </div>

      {formOpen && (
        <form onSubmit={addHolding} className={`rounded-3xl p-5 space-y-3 animate-minty-fade ${ui.card}`}>
          {isLinkableType && (
            <div className={`rounded-2xl p-3 space-y-2 ${ui.surface}`}>
              <p className="text-[11px] font-bold">
                Optional: Link live {form.type === 'Mutual Funds' ? 'AMFI Mutual Fund' : 'NSE/BSE Stock or ETF'} for daily moves &amp; 1D–5Y charts
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder={form.type === 'Mutual Funds' ? 'Search e.g. Parag Parikh Flexi Cap' : 'Search e.g. Adani Power, Reliance, Niftybees'}
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      runLookup();
                    }
                  }}
                  className={`flex-1 px-3.5 py-2 rounded-xl text-xs ${ui.input}`}
                />
                <button
                  type="button"
                  onClick={runLookup}
                  disabled={lookupLoading}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold ${ui.cta} disabled:opacity-60`}
                >
                  {lookupLoading ? '…' : 'Search'}
                </button>
              </div>
              {lookupError && <p className={`text-[11px] ${ui.outflowText}`}>{lookupError}</p>}
              {lookupResults.length > 0 && (
                <div className="max-h-44 overflow-y-auto space-y-1 pt-1">
                  {lookupResults.map((r) => (
                    <button
                      key={`${r.kind}-${r.id}`}
                      type="button"
                      onClick={() => selectLookupResult(r)}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 hover:opacity-90 ${ui.card}`}
                    >
                      <span className="font-bold truncate">{r.name}</span>
                      <span className={`text-[10px] shrink-0 ${ui.muted}`}>{r.sub}</span>
                    </button>
                  ))}
                </div>
              )}
              {(form.symbol || form.schemeCode) && (
                <div className="flex items-center justify-between gap-2 text-[11px] pt-0.5">
                  <span className={`font-bold ${ui.accentText}`}>
                    Linked: {form.symbol || `AMFI ${form.schemeCode}`}
                    {quotes[holdingMarketKey(form)] ? ` · ${formatUnitPrice(quotes[holdingMarketKey(form)].currentPrice, quotes[holdingMarketKey(form)].currency)}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, symbol: '', schemeCode: '', exchange: '' }))}
                    className={`underline ${ui.muted}`}
                  >
                    Unlink
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input type="text" placeholder="Name (e.g. Adani Power)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={`px-3.5 py-2 rounded-xl text-xs ${ui.input}`} required />
            <select
              value={form.type}
              onChange={(e) => {
                setForm({ ...form, type: e.target.value, symbol: '', schemeCode: '', exchange: '' });
                setLookupResults([]);
                setLookupError('');
              }}
              className={`px-3.5 py-2 rounded-xl text-xs ${ui.input}`}
            >
              {ASSET_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
            <input
              type="text"
              inputMode="decimal"
              placeholder={form.type === 'Mutual Funds' ? 'Units (optional)' : 'Shares / Qty (optional)'}
              value={form.units}
              onChange={(e) => {
                const v = e.target.value.replace(/[^0-9.]/g, '');
                const k = holdingMarketKey(form);
                const q = k ? quotes[k] : null;
                const u = Number(v) || 0;
                setForm((prev) => ({
                  ...prev,
                  units: v,
                  ...(q && u > 0 ? { currentValue: String(Math.round(u * q.currentPrice)) } : {})
                }));
              }}
              className={`px-3.5 py-2 rounded-xl text-xs tabular-nums ${ui.input}`}
            />
            <input type="text" inputMode="numeric" placeholder="Invested (₹)" value={form.investedAmount} onChange={(e) => setForm({ ...form, investedAmount: e.target.value.replace(/[^0-9.]/g, '') })} className={`px-3.5 py-2 rounded-xl text-xs tabular-nums ${ui.input}`} />
            <input type="text" inputMode="numeric" placeholder="Current Value (₹)" value={form.currentValue} onChange={(e) => setForm({ ...form, currentValue: e.target.value.replace(/[^0-9.]/g, '') })} className={`px-3.5 py-2 rounded-xl text-xs tabular-nums ${ui.input}`} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input type="checkbox" checked={form.isPledged} onChange={(e) => setForm({ ...form, isPledged: e.target.checked })} className="accent-[#F2B134]" />
              Pledged as Collateral (excluded from emergency cash)
            </label>
            <button type="submit" className={`px-6 py-2.5 rounded-xl text-xs ${ui.cta}`}>{editingId ? 'Update Holding' : 'Save Holding'}</button>
          </div>
        </form>
      )}

      {data.investments.length === 0 ? (
        <div className={`rounded-3xl p-10 text-center ${ui.card}`}>
          <p className="text-sm font-bold">No holdings added yet</p>
          <p className={`text-xs mt-1 ${ui.muted}`}>Track Mutual Funds, Stocks, ETFs, FD, PPF, EPF, Gold, and Cash separately.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {portfolioTimeline && (
            <div className={`rounded-3xl p-5 sm:p-6 space-y-3.5 ${ui.card}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold">Portfolio Performance Timeline</h3>
                  <div className="flex flex-wrap items-baseline gap-2 mt-0.5 tabular-nums">
                    <span className={`text-xs font-extrabold ${portfolioTimeline.changeINR >= 0 ? ui.accentText : ui.outflowText}`}>
                      {portfolioTimeline.changeINR >= 0 ? '+' : ''}
                      {formatINR(portfolioTimeline.changeINR, hideBalances)} ({formatSignedPct(portfolioTimeline.changePct)})
                    </span>
                    <span className={`text-[11px] ${ui.muted}`}>
                      over {timelinePeriod} · {portfolioTimeline.includedCount} linked · Max drawdown {portfolioTimeline.maxDrawdownPct.toFixed(1)}%
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setTimelineMode('value')}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold ${timelineMode === 'value' ? ui.cta : ui.surface}`}
                  >
                    ₹ Value
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimelineMode('pct')}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold ${timelineMode === 'pct' ? ui.cta : ui.surface}`}
                  >
                    % Compare
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {TIMELINE_PERIODS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setTimelinePeriod(p)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${timelinePeriod === p ? ui.cta : ui.surface}`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              <MultiLineTimelineChart
                ui={ui}
                dates={portfolioTimeline.dates}
                series={timelineSeries}
                mode={timelineMode}
                hideBalances={hideBalances}
                formatINR={formatINR}
                formatShortINR={formatShortINR}
              />

              <p className={`text-[10px] ${ui.muted}`}>
                Backcast of current linked holdings (units × delayed close/NAV) with holiday forward-fill. Excludes past trade dates &amp; stock dividends.
                {portfolioTimeline.partialCount > 0 ? ` ${portfolioTimeline.partialCount} holding(s) have shorter price history in this window.` : ''}
              </p>
            </div>
          )}

          <InteractiveDonut
            ui={ui}
            title="Asset Allocation"
            subtitle="Distribution of your current portfolio value"
            centerLabel="Portfolio"
            hideBalances={hideBalances}
            slices={Object.entries(
              data.investments.reduce((acc, inv) => {
                acc[inv.type] = (acc[inv.type] || 0) + (Number(inv.currentValue) || 0);
                return acc;
              }, {})
            ).map(([label, value]) => ({ label, value: Number(value) || 0 }))}
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 tabular-nums">
            {data.investments.map((inv) => {
              const pnl = Number(inv.currentValue) - Number(inv.investedAmount);
              const k = holdingMarketKey(inv);
              const q = k ? quotes[k] : null;
              const u = Number(inv.units) || 0;
              const dayMove = q && u > 0 ? q.dayChange * u : null;
              return (
                <div
                  key={inv.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedHoldingId(inv.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedHoldingId(inv.id);
                    }
                  }}
                  className={`rounded-3xl p-5 flex items-center justify-between gap-3 cursor-pointer transition hover:scale-[1.005] ${ui.card}`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${ui.surface}`}>{inv.type}</span>
                      {(inv.symbol || inv.schemeCode) && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${ui.surface}`}>
                          {inv.symbol || `AMFI ${inv.schemeCode}`}
                        </span>
                      )}
                      {inv.isPledged && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${ui.amberBadge}`}>
                          <Lock className="w-2.5 h-2.5" /> Pledged
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-extrabold mt-1 truncate">{inv.name}</p>
                    <p className={`text-[11px] ${ui.muted}`}>
                      Invested: {formatINR(inv.investedAmount, hideBalances)}
                      {u > 0 ? ` · ${u} units` : ''}
                    </p>
                    {q && (
                      <p className={`text-[11px] font-bold mt-0.5 ${q.dayChange >= 0 ? ui.accentText : ui.outflowText}`}>
                        {dayMove !== null ? `${dayMove >= 0 ? '+' : ''}${formatINR(dayMove, hideBalances)} ` : ''}
                        ({formatSignedPct(q.dayChangePct)}) today
                      </p>
                    )}
                    {!q && (
                      <p className={`text-[10px] mt-0.5 ${ui.muted}`}>Tap for insights &amp; sentiment ›</p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-base font-extrabold">{formatINR(inv.currentValue, hideBalances)}</p>
                    <p className={`text-[11px] font-bold ${pnl >= 0 ? ui.accentText : ui.outflowText}`}>{pnl >= 0 ? '+' : ''}{formatINR(pnl, hideBalances)}</p>
                    <div className="flex justify-end gap-1 mt-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openEdit(inv);
                        }}
                        className={`text-[11px] font-semibold px-2 py-1 rounded-lg ${ui.muted} hover:opacity-100`}
                      >
                        Edit
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setData((prev) => ({ ...prev, investments: prev.investments.filter((x) => x.id !== inv.id) }));
                          showToast('Holding removed');
                        }}
                        className={`text-[11px] font-semibold px-2 py-1 rounded-lg ${ui.muted} hover:text-[#B94A48]`}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {selectedHolding && (
        <HoldingDetailModal
          ui={ui}
          holding={selectedHolding}
          initialSeries={(() => {
            const k = holdingMarketKey(selectedHolding);
            return k ? quotes[k] || null : null;
          })()}
          onSeriesLoaded={(series) => setQuotes((prev) => ({ ...prev, [series.key]: series }))}
          onClose={() => setSelectedHoldingId(null)}
          onEdit={(h) => openEdit(h)}
          hideBalances={hideBalances}
          formatINR={formatINR}
        />
      )}
    </div>
  );
}

// ============================================================================
// BLUR-SAFE STEP-UP SIP STUDIO (FIX #4)
// ============================================================================
function SipStudioSubTab({ ui, hideBalances }) {
  const [studioMode, setStudioMode] = useState('backtest');
  const [monthlySip, setMonthlySip] = useState(5000);
  const [returnPct, setReturnPct] = useState(12);
  const [years, setYears] = useState(10);
  const [stepUpPct, setStepUpPct] = useState(10);
  const [inflationPct, setInflationPct] = useState(6);

  // Decoupled string drafts — NEVER clamped on keystroke!
  const [amountDraft, setAmountDraft] = useState('5000');
  const [returnDraft, setReturnDraft] = useState('12');
  const [yearsDraft, setYearsDraft] = useState('10');
  const [stepUpDraft, setStepUpDraft] = useState('10');
  const [inflationDraft, setInflationDraft] = useState('6');

  const commitNumber = (raw, min, max, setter, draftSetter) => {
    const num = Number(raw);
    const clamped = Number.isFinite(num) ? Math.min(max, Math.max(min, num)) : min;
    setter(clamped);
    draftSetter(String(clamped));
  };

  // Safe non-destructive preview while typing
  const previewSip = Math.max(500, Number(amountDraft) || monthlySip);
  const previewReturn = Math.min(30, Math.max(1, Number(returnDraft) || returnPct));
  const previewYears = Math.min(40, Math.max(1, Number(yearsDraft) || years));
  const previewStepUp = Math.min(50, Math.max(0, Number(stepUpDraft) >= 0 && stepUpDraft !== '' ? Number(stepUpDraft) : stepUpPct));
  const previewInflation = Math.min(15, Math.max(0, Number(inflationDraft) >= 0 && inflationDraft !== '' ? Number(inflationDraft) : inflationPct));

  const sim = useMemo(
    () => computeStepUpSip(previewSip, previewStepUp, previewReturn, previewYears, previewInflation),
    [previewSip, previewStepUp, previewReturn, previewYears, previewInflation]
  );

  // Build animated SVG polyline for Growing Sprig chart
  const chartW = 560;
  const chartH = 160;
  const maxY = Math.max(1, sim.projectedCorpus);
  const toPoints = (key) =>
    sim.schedule
      .map((row, idx) => {
        const x = sim.schedule.length === 1 ? chartW : (idx / (sim.schedule.length - 1)) * (chartW - 24) + 12;
        const y = chartH - 16 - (row[key] / maxY) * (chartH - 36);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const lastRow = sim.schedule[sim.schedule.length - 1];
  const tipX = chartW - 12;
  const tipY = chartH - 16 - ((lastRow?.estValue || 0) / maxY) * (chartH - 36);

  return (
    <div className="space-y-5">
      <div className={`inline-flex p-1 rounded-full ${ui.surface}`}>
        <button
          type="button"
          onClick={() => setStudioMode('backtest')}
          className={`px-4 py-1.5 rounded-full text-xs font-bold transition ${studioMode === 'backtest' ? ui.cta : ui.muted}`}
        >
          Multi-Stock / MF Backtest
        </button>
        <button
          type="button"
          onClick={() => setStudioMode('projection')}
          className={`px-4 py-1.5 rounded-full text-xs font-bold transition ${studioMode === 'projection' ? ui.cta : ui.muted}`}
        >
          Projection Calculator
        </button>
      </div>

      {studioMode === 'backtest' ? (
        <SipBacktestPanel
          ui={ui}
          isDark={Boolean(ui.isDark)}
          hideBalances={hideBalances}
          formatINR={formatINR}
          formatShortINR={formatShortINR}
        />
      ) : (
      <>
      <div className={`rounded-3xl p-6 space-y-5 ${ui.card}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold">Step-Up SIP Studio</h2>
            <p className={`text-xs ${ui.muted}`}>Blur-safe typing · Drag sliders or type freely</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[0, 5, 10, 15, 20, 25].map((p) => (
              <button
                key={p}
                onClick={() => {
                  setStepUpPct(p);
                  setStepUpDraft(String(p));
                }}
                className={`px-3 py-1 rounded-full text-xs font-bold transition ${previewStepUp === p ? ui.cta : ui.surface}`}
              >
                +{p}%/yr
              </button>
            ))}
          </div>
        </div>

        {/* Inputs with blur-safe string drafting */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5 tabular-nums">
          <div>
            <label className={`text-[11px] font-bold block mb-1 ${ui.muted}`}>Monthly SIP (₹)</label>
            <input
              type="text"
              inputMode="numeric"
              value={amountDraft}
              onChange={(e) => setAmountDraft(e.target.value.replace(/[^0-9]/g, ''))}
              onBlur={() => commitNumber(amountDraft, 500, 500000, setMonthlySip, setAmountDraft)}
              onKeyDown={(e) => e.key === 'Enter' && commitNumber(amountDraft, 500, 500000, setMonthlySip, setAmountDraft)}
              className={`w-full px-3 py-2 rounded-xl text-sm font-bold focus:outline-none ${ui.input}`}
            />
            {amountDraft !== '' && Number(amountDraft) < 500 && (
              <p className="text-[10px] text-[#F2B134] mt-0.5">Min ₹500 applied on blur</p>
            )}
          </div>
          <div>
            <label className={`text-[11px] font-bold block mb-1 ${ui.muted}`}>Return (% p.a.)</label>
            <input
              type="text"
              inputMode="decimal"
              value={returnDraft}
              onChange={(e) => setReturnDraft(e.target.value.replace(/[^0-9.]/g, ''))}
              onBlur={() => commitNumber(returnDraft, 1, 30, setReturnPct, setReturnDraft)}
              className={`w-full px-3 py-2 rounded-xl text-sm font-bold focus:outline-none ${ui.input}`}
            />
          </div>
          <div>
            <label className={`text-[11px] font-bold block mb-1 ${ui.muted}`}>Years</label>
            <input
              type="text"
              inputMode="numeric"
              value={yearsDraft}
              onChange={(e) => setYearsDraft(e.target.value.replace(/[^0-9]/g, ''))}
              onBlur={() => commitNumber(yearsDraft, 1, 40, setYears, setYearsDraft)}
              className={`w-full px-3 py-2 rounded-xl text-sm font-bold focus:outline-none ${ui.input}`}
            />
          </div>
          <div>
            <label className={`text-[11px] font-bold block mb-1 ${ui.muted}`}>Step-Up (%/yr)</label>
            <input
              type="text"
              inputMode="decimal"
              value={stepUpDraft}
              onChange={(e) => setStepUpDraft(e.target.value.replace(/[^0-9.]/g, ''))}
              onBlur={() => commitNumber(stepUpDraft, 0, 50, setStepUpPct, setStepUpDraft)}
              className={`w-full px-3 py-2 rounded-xl text-sm font-bold focus:outline-none ${ui.input}`}
            />
          </div>
          <div>
            <label className={`text-[11px] font-bold block mb-1 ${ui.muted}`}>Inflation (%)</label>
            <input
              type="text"
              inputMode="decimal"
              value={inflationDraft}
              onChange={(e) => setInflationDraft(e.target.value.replace(/[^0-9.]/g, ''))}
              onBlur={() => commitNumber(inflationDraft, 0, 15, setInflationPct, setInflationDraft)}
              className={`w-full px-3 py-2 rounded-xl text-sm font-bold focus:outline-none ${ui.input}`}
            />
          </div>
        </div>

        {/* Sliders synced */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="flex justify-between text-[11px] font-semibold mb-1"><span>Tenure</span><span>{previewYears} yrs</span></div>
            <input type="range" min="1" max="40" value={previewYears} onChange={(e) => { setYears(Number(e.target.value)); setYearsDraft(e.target.value); }} className="w-full" />
          </div>
          <div>
            <div className="flex justify-between text-[11px] font-semibold mb-1"><span>Annual Step-Up</span><span>{previewStepUp}%</span></div>
            <input type="range" min="0" max="50" value={previewStepUp} onChange={(e) => { setStepUpPct(Number(e.target.value)); setStepUpDraft(e.target.value); }} className="w-full minty-slider-marigold" />
          </div>
        </div>

        {/* Output Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
          <div className={`p-4 rounded-2xl ${ui.surface}`}>
            <p className={`text-[11px] ${ui.muted}`}>Total Invested</p>
            <p className="text-lg font-extrabold mt-0.5">{formatINR(sim.totalInvested, hideBalances)}</p>
          </div>
          <div className={`p-4 rounded-2xl ${ui.surface}`}>
            <p className={`text-[11px] ${ui.muted}`}>Estimated Gains</p>
            <p className={`text-lg font-extrabold mt-0.5 ${ui.accentText}`}>{formatINR(sim.estimatedGains, hideBalances)}</p>
          </div>
          <div className={`p-4 rounded-2xl ${ui.surface}`}>
            <p className={`text-[11px] ${ui.muted}`}>Projected Corpus</p>
            <p className="text-lg font-extrabold mt-0.5">{formatINR(sim.projectedCorpus, hideBalances)}</p>
          </div>
          <div className={`p-4 rounded-2xl border border-[#F2B134]/40 ${ui.surface}`}>
            <p className={`text-[11px] font-bold ${ui.amberText}`}>Today’s Money</p>
            <p className="text-lg font-extrabold mt-0.5">{formatINR(sim.realCorpus, hideBalances)}</p>
          </div>
        </div>

        {/* Interactive Stacked Area Chart (includes inflation-adjusted Real Value line) */}
        <div className={`rounded-2xl p-3.5 ${ui.surface}`}>
          <SipAreaChart ui={ui} schedule={sim.schedule} hideBalances={hideBalances} />
        </div>
        <p className={`text-[11px] italic ${ui.muted}`}>
          Hypothetical projection only — market-linked returns are not guaranteed.
        </p>
      </div>

      {/* Year-by-Year Principal Increment Table */}
      <div className={`rounded-3xl p-5 overflow-x-auto tabular-nums ${ui.card}`}>
        <h3 className="text-sm font-extrabold mb-3">Year-by-Year Principal Increment Schedule</h3>
        <table className="w-full text-xs text-left min-w-[600px]">
          <thead>
            <tr className={`border-b ${ui.border} ${ui.muted}`}>
              <th className="py-2 pr-3">Year</th>
              <th className="py-2 px-3">Monthly SIP</th>
              <th className="py-2 px-3">Annual Invested</th>
              <th className="py-2 px-3">Principal Increment</th>
              <th className="py-2 px-3">Cumulative</th>
              <th className="py-2 px-3 text-right">Est. Value</th>
              <th className="py-2 pl-3 text-right">Today’s Money</th>
            </tr>
          </thead>
          <tbody>
            {sim.schedule.map((row) => (
              <tr key={row.year} className={`border-b last:border-0 ${ui.border}`}>
                <td className="py-2 pr-3 font-bold">Yr {row.year}</td>
                <td className="py-2 px-3">{formatINR(row.monthlySip, hideBalances)}</td>
                <td className="py-2 px-3">{formatINR(row.yearlyPrincipal, hideBalances)}</td>
                <td className={`py-2 px-3 font-bold ${row.principalIncrement > 0 ? ui.accentText : ui.muted}`}>
                  {row.principalIncrement > 0 ? `+${formatINR(row.principalIncrement, hideBalances)}` : 'Base'}
                </td>
                <td className="py-2 px-3">{formatINR(row.cumulativePrincipal, hideBalances)}</td>
                <td className="py-2 px-3 text-right font-extrabold">{formatINR(row.estValue, hideBalances)}</td>
                <td className={`py-2 pl-3 text-right font-bold ${ui.amberText}`}>{formatINR(row.realValue, hideBalances)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </>
      )}
    </div>
  );
}

// ============================================================================
// GOALS & ROLLING EMERGENCY FUND SUB-TAB
// ============================================================================
function GoalsEfSubTab({ ui, data, setData, metrics, hideBalances, updateProfile, showToast }) {
  const [monthlySave, setMonthlySave] = useState(5000);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ name: '', targetAmount: '', savedAmount: '0', targetDate: '', priority: 'High' });

  const addGoal = (e) => {
    e.preventDefault();
    if (!form.name.trim() || !Number(form.targetAmount)) return;
    const item = {
      id: editingId || `goal_${Date.now()}`,
      name: form.name.trim(),
      targetAmount: Math.max(0, Number(form.targetAmount)),
      savedAmount: Math.max(0, Number(form.savedAmount) || 0),
      targetDate: form.targetDate || '',
      priority: form.priority
    };
    setData((prev) => ({
      ...prev,
      goals: editingId ? prev.goals.map((x) => (x.id === editingId ? item : x)) : [...prev.goals, item]
    }));
    setForm({ name: '', targetAmount: '', savedAmount: '0', targetDate: '', priority: 'High' });
    setEditingId(null);
    setFormOpen(false);
    showToast(editingId ? 'Goal updated' : 'Goal created');
  };

  const efTargets = [3, 6, 9].map((m) => {
    const target = metrics.monthlyEssentialAvg * m;
    const shortfall = Math.max(0, target - metrics.accessibleEmergencyCash);
    const monthsNeeded = monthlySave > 0 ? Math.ceil(shortfall / monthlySave) : 0;
    const pct = target > 0 ? Math.min(100, (metrics.accessibleEmergencyCash / target) * 100) : 0;
    return { months: m, target, shortfall, monthsNeeded, pct };
  });

  return (
    <div className="space-y-5">
      {/* Rolling Emergency Fund Card */}
      <div className={`rounded-3xl p-6 space-y-4 ${ui.card}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold">Emergency Fund Planner</h2>
            <p className={`text-xs mt-0.5 ${ui.muted}`}>{metrics.efBasisLabel}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className={`inline-flex p-1 rounded-full text-[11px] font-bold ${ui.surface}`}>
              {[3, 6].map((lb) => (
                <button
                  key={lb}
                  onClick={() => updateProfile({ emergencyLookback: lb })}
                  className={`px-2.5 py-1 rounded-full transition ${
                    Number(data.profile.emergencyLookback || 6) === lb ? ui.cta : ui.muted
                  }`}
                >
                  {lb}M avg
                </button>
              ))}
            </div>
            <div className={`inline-flex p-1 rounded-full text-[11px] font-bold ${ui.surface}`}>
              {[3, 6, 9].map((tm) => (
                <button
                  key={tm}
                  onClick={() => updateProfile({ emergencyTargetMonths: tm })}
                  className={`px-2.5 py-1 rounded-full transition ${
                    Number(data.profile.emergencyTargetMonths || 6) === tm ? 'bg-[#F2B134] text-[#071913]' : ui.muted
                  }`}
                >
                  {tm}M goal
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
          <div className={`p-3.5 rounded-2xl ${ui.surface}`}>
            <p className={`text-[11px] ${ui.muted}`}>Accessible Emergency Cash</p>
            <p className="text-lg font-extrabold mt-0.5">{formatINR(metrics.accessibleEmergencyCash, hideBalances)}</p>
          </div>
          <div className={`p-3.5 rounded-2xl ${ui.surface}`}>
            <p className={`text-[11px] ${ui.muted}`}>Essential Monthly Avg</p>
            <p className="text-lg font-extrabold mt-0.5">{formatINR(metrics.monthlyEssentialAvg, hideBalances)}</p>
          </div>
          <div className={`p-3.5 rounded-2xl ${ui.surface}`}>
            <p className={`text-[11px] ${ui.muted}`}>Current Runway</p>
            <p className={`text-lg font-extrabold mt-0.5 ${ui.accentText}`}>
              {metrics.monthlyEssentialAvg > 0 ? `${metrics.efMonthsCovered.toFixed(1)} months` : '—'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <label className="flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(data.profile.includeBankInEmergency)}
              onChange={(e) => updateProfile({ includeBankInEmergency: e.target.checked })}
              className="accent-[#7EE2B8]"
            />
            <span>Include bank balance in accessible emergency cash</span>
          </label>
          {metrics.pledgedAssets > 0 && (
            <span className="text-[11px] font-bold text-[#F2B134]">
              {formatINR(metrics.pledgedAssets, hideBalances)} pledged collateral excluded
            </span>
          )}
        </div>

        <div>
          <div className="flex justify-between text-xs font-bold mb-1 tabular-nums">
            <span>Planned Monthly Contribution</span>
            <span className={ui.accentText}>{formatINR(monthlySave, hideBalances)} / mo</span>
          </div>
          <input
            type="range"
            min="1000"
            max="50000"
            step="1000"
            value={monthlySave}
            onChange={(e) => setMonthlySave(Number(e.target.value))}
            className="w-full"
          />
        </div>

        <EmergencyRunwayGauge
          ui={ui}
          monthsCovered={metrics.efMonthsCovered}
          targetMonths={metrics.efTargetMonths}
        />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 tabular-nums">
          {efTargets.map((t) => (
            <div key={t.months} className={`p-4 rounded-2xl border ${Number(data.profile.emergencyTargetMonths) === t.months ? 'border-[#F2B134]' : ui.border} ${ui.surface}`}>
              <div className="flex justify-between items-baseline">
                <span className="text-xs font-extrabold">{t.months}-Month Target</span>
                <span className={`text-xs font-bold ${ui.amberText}`}>{t.pct.toFixed(0)}%</span>
              </div>
              <p className="text-base font-extrabold mt-1">{formatINR(t.target, hideBalances)}</p>
              <div className={`h-1.5 rounded-full overflow-hidden my-2 ${ui.isDark ? 'bg-[#0E2B21]' : 'bg-white'}`}>
                <div className="h-full rounded-full bg-[#7EE2B8] transition-all duration-700" style={{ width: `${t.pct}%` }} />
              </div>
              <p className={`text-[11px] ${ui.muted}`}>
                {t.target === 0
                  ? 'Log essentials or set fallback'
                  : t.shortfall === 0
                  ? 'Target achieved!'
                  : `${formatINR(t.shortfall, hideBalances)} left · ~${t.monthsNeeded} mo`}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Financial Goals */}
      <div className="flex items-center justify-between">
        <h2 className="text-base font-extrabold flex items-center gap-2"><Target className="w-4 h-4 text-[#F2B134]" /> Financial Goals</h2>
        <button
          onClick={() => {
            if (formOpen) {
              setEditingId(null);
              setForm({ name: '', targetAmount: '', savedAmount: '0', targetDate: '', priority: 'High' });
            }
            setFormOpen((v) => !v);
          }}
          className={`px-4 py-2 rounded-full text-xs ${ui.cta}`}
        >
          {formOpen ? 'Close' : '+ Add Goal'}
        </button>
      </div>

      {formOpen && (
        <form onSubmit={addGoal} className={`rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 animate-minty-fade ${ui.card}`}>
          <input type="text" placeholder="Goal Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={`px-3.5 py-2 rounded-xl text-xs ${ui.input}`} required />
          <input type="text" inputMode="numeric" placeholder="Target ₹" value={form.targetAmount} onChange={(e) => setForm({ ...form, targetAmount: e.target.value.replace(/[^0-9.]/g, '') })} className={`px-3.5 py-2 rounded-xl text-xs tabular-nums ${ui.input}`} required />
          <input type="text" inputMode="numeric" placeholder="Saved so far ₹" value={form.savedAmount} onChange={(e) => setForm({ ...form, savedAmount: e.target.value.replace(/[^0-9.]/g, '') })} className={`px-3.5 py-2 rounded-xl text-xs tabular-nums ${ui.input}`} />
          <input type="date" value={form.targetDate} onChange={(e) => setForm({ ...form, targetDate: e.target.value })} className={`px-3.5 py-2 rounded-xl text-xs ${ui.input}`} />
          <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className={`px-3.5 py-2 rounded-xl text-xs ${ui.input}`}>
            <option>High</option>
            <option>Medium</option>
            <option>Low</option>
          </select>
          <button type="submit" className={`sm:col-span-2 lg:col-span-5 py-2.5 rounded-xl text-xs ${ui.cta}`}>{editingId ? 'Update Goal' : 'Save Goal'}</button>
        </form>
      )}

      {data.goals.length === 0 ? (
        <div className={`rounded-3xl p-10 text-center ${ui.card}`}>
          <p className="text-sm font-bold">No financial goals added yet</p>
          <p className={`text-xs mt-1 ${ui.muted}`}>Create short-, medium-, or long-term goals to track monthly required savings and horizon-appropriate vehicles.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 tabular-nums">
          {data.goals.map((g) => {
            const horizon = classifyHorizon(g.targetDate);
            const monthsLeft = monthsBetweenNowAnd(g.targetDate);
            const remaining = Math.max(0, Number(g.targetAmount) - Number(g.savedAmount));
            const monthlyReq = remaining / monthsLeft;
            const pct = g.targetAmount > 0 ? Math.min(100, (g.savedAmount / g.targetAmount) * 100) : 0;

            return (
              <div key={g.id} className={`rounded-3xl p-5 space-y-3 ${ui.card}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${ui.amberBadge}`}>{g.priority}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${ui.surface}`}>{horizon.label}</span>
                    </div>
                    <h3 className="text-base font-extrabold mt-1">{g.name}</h3>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        setEditingId(g.id);
                        setForm({
                          name: g.name,
                          targetAmount: String(g.targetAmount ?? ''),
                          savedAmount: String(g.savedAmount ?? '0'),
                          targetDate: g.targetDate || '',
                          priority: g.priority || 'Medium'
                        });
                        setFormOpen(true);
                      }}
                      className={`p-1.5 rounded-xl ${ui.muted} hover:opacity-100`}
                      aria-label="Edit goal"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        setData((prev) => ({ ...prev, goals: prev.goals.filter((x) => x.id !== g.id) }));
                        showToast('Goal removed');
                      }}
                      className={`p-1.5 rounded-xl ${ui.muted} hover:text-[#B94A48]`}
                      aria-label="Delete goal"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex justify-between text-xs">
                  <span className="font-bold">{formatINR(g.savedAmount, hideBalances)} / {formatINR(g.targetAmount, hideBalances)}</span>
                  <span className={`font-bold ${ui.accentText}`}>{pct.toFixed(0)}%</span>
                </div>

                <div className={`h-2 rounded-full overflow-hidden ${ui.surface}`}>
                  <div className="h-full rounded-full bg-[#7EE2B8] transition-all duration-700" style={{ width: `${pct}%` }} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className={ui.muted}>
                    Req: <strong>{formatINR(monthlyReq, hideBalances)}/mo</strong>{g.targetDate ? ` · Due ${g.targetDate}` : ''}
                  </span>
                  <div className="flex gap-1.5">
                    {[1000, 5000].map((inc) => (
                      <button
                        key={inc}
                        onClick={() =>
                          setData((prev) => ({
                            ...prev,
                            goals: prev.goals.map((x) => (x.id === g.id ? { ...x, savedAmount: Number(x.savedAmount || 0) + inc } : x))
                          }))
                        }
                        className={`px-2.5 py-1 rounded-full font-bold ${ui.surface}`}
                      >
                        +₹{inc.toLocaleString('en-IN')}
                      </button>
                    ))}
                  </div>
                </div>

                <p className={`text-[11px] p-3 rounded-2xl ${ui.surface} ${ui.muted}`}>
                  {getHorizonGuidance(horizon.key)}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// INSURANCE & ADEQUACY CHECKLIST SUB-TAB
// ============================================================================
function InsuranceSubTab({ ui, data, setData, hideBalances, showToast }) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ type: 'Employer Health', insurer: '', coverage: '', premium: '', renewalDate: '', notes: '' });

  const addPolicy = (e) => {
    e.preventDefault();
    if (!form.insurer.trim()) return;
    const item = {
      id: editingId || `ins_${Date.now()}`,
      type: form.type,
      insurer: form.insurer.trim(),
      coverage: Math.max(0, Number(form.coverage) || 0),
      premium: Math.max(0, Number(form.premium) || 0),
      renewalDate: form.renewalDate,
      notes: form.notes.trim()
    };
    setData((prev) => ({
      ...prev,
      insurance: editingId ? prev.insurance.map((x) => (x.id === editingId ? item : x)) : [...prev.insurance, item]
    }));
    setForm({ type: 'Employer Health', insurer: '', coverage: '', premium: '', renewalDate: '', notes: '' });
    setEditingId(null);
    setFormOpen(false);
    showToast(editingId ? 'Policy updated' : 'Policy saved');
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-extrabold flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-[#7EE2B8]" /> Insurance Policies</h2>
        <button
          onClick={() => {
            if (formOpen) {
              setEditingId(null);
              setForm({ type: 'Employer Health', insurer: '', coverage: '', premium: '', renewalDate: '', notes: '' });
            }
            setFormOpen((v) => !v);
          }}
          className={`px-4 py-2 rounded-full text-xs ${ui.cta}`}
        >
          {formOpen ? 'Close' : '+ Add Policy'}
        </button>
      </div>

      {formOpen && (
        <form onSubmit={addPolicy} className={`rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 animate-minty-fade ${ui.card}`}>
          <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className={`px-3.5 py-2 rounded-xl text-xs ${ui.input}`}>
            {INSURANCE_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
          <input type="text" placeholder="Insurer / Provider" value={form.insurer} onChange={(e) => setForm({ ...form, insurer: e.target.value })} className={`px-3.5 py-2 rounded-xl text-xs ${ui.input}`} required />
          <input type="text" inputMode="numeric" placeholder="Coverage (₹)" value={form.coverage} onChange={(e) => setForm({ ...form, coverage: e.target.value.replace(/[^0-9.]/g, '') })} className={`px-3.5 py-2 rounded-xl text-xs tabular-nums ${ui.input}`} />
          <input type="text" inputMode="numeric" placeholder="Annual Premium (₹)" value={form.premium} onChange={(e) => setForm({ ...form, premium: e.target.value.replace(/[^0-9.]/g, '') })} className={`px-3.5 py-2 rounded-xl text-xs tabular-nums ${ui.input}`} />
          <input type="date" value={form.renewalDate} onChange={(e) => setForm({ ...form, renewalDate: e.target.value })} className={`px-3.5 py-2 rounded-xl text-xs ${ui.input}`} />
          <input type="text" placeholder="Room rent / co-pay / dependents" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={`px-3.5 py-2 rounded-xl text-xs ${ui.input}`} />
          <button type="submit" className={`sm:col-span-2 lg:col-span-3 py-2.5 rounded-xl text-xs ${ui.cta}`}>{editingId ? 'Update Policy' : 'Save Policy'}</button>
        </form>
      )}

      {data.insurance.length === 0 ? (
        <div className={`rounded-3xl p-8 text-center ${ui.card}`}>
          <p className="text-sm font-bold">No insurance policies tracked yet</p>
          <p className={`text-xs mt-1 ${ui.muted}`}>Record employer health cover, personal health, super top-up, or term life policies.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 tabular-nums">
          {data.insurance.map((p) => (
            <div key={p.id} className={`rounded-3xl p-5 space-y-2 ${ui.card}`}>
              <div className="flex justify-between items-start gap-2">
                <div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${ui.surface}`}>{p.type}</span>
                  <h3 className="text-base font-extrabold mt-1">{p.insurer}</h3>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      setEditingId(p.id);
                      setForm({
                        type: p.type || 'Employer Health',
                        insurer: p.insurer || '',
                        coverage: String(p.coverage ?? ''),
                        premium: String(p.premium ?? ''),
                        renewalDate: p.renewalDate || '',
                        notes: p.notes || ''
                      });
                      setFormOpen(true);
                    }}
                    className={`p-1.5 rounded-xl ${ui.muted} hover:opacity-100`}
                    aria-label="Edit policy"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      setData((prev) => ({ ...prev, insurance: prev.insurance.filter((x) => x.id !== p.id) }));
                      showToast('Policy removed');
                    }}
                    className={`p-1.5 rounded-xl ${ui.muted} hover:text-[#B94A48]`}
                    aria-label="Delete policy"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="flex justify-between text-xs">
                <span>Cover: <strong>{formatINR(p.coverage, hideBalances)}</strong></span>
                <span>Premium: <strong>{formatINR(p.premium, hideBalances)}/yr</strong></span>
              </div>
              {p.renewalDate && <p className={`text-[11px] font-bold ${ui.amberText}`}>Renewal: {p.renewalDate}</p>}
              {p.notes && <p className={`text-[11px] ${ui.muted}`}>{p.notes}</p>}
            </div>
          ))}
        </div>
      )}

      {/* Adequacy Checklist */}
      <div className={`rounded-3xl p-5 space-y-3 ${ui.card}`}>
        <h3 className="text-sm font-extrabold">Coverage Adequacy Checklist</h3>
        <div className="space-y-2">
          {(data.insuranceChecklist || DEFAULT_CHECKLIST).map((item) => (
            <label key={item.id} className={`flex items-center gap-3 p-3 rounded-2xl cursor-pointer ${ui.surface}`}>
              <input
                type="checkbox"
                checked={Boolean(item.checked)}
                onChange={() =>
                  setData((prev) => ({
                    ...prev,
                    insuranceChecklist: (prev.insuranceChecklist || DEFAULT_CHECKLIST).map((x) =>
                      x.id === item.id ? { ...x, checked: !x.checked } : x
                    )
                  }))
                }
                className="accent-[#7EE2B8]"
              />
              <span className={`text-xs font-semibold ${item.checked ? 'line-through opacity-60' : ''}`}>{item.label}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// TAB 5: MINTY AI (MULTI-TURN MEMORY + GOOGLE SEARCH + CONFIRMATION ACTIONS)
// ============================================================================
function MintyAiView({ ui, data, setData, metrics, selectedMonth, hideBalances, showToast }) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [offlineMode, setOfflineMode] = useState(false);
  const [webSearch, setWebSearch] = useState(true);
  const [shareContext, setShareContext] = useState(true);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [actionStatuses, setActionStatuses] = useState({});
  const scrollRef = useRef(null);

  const contextSnapshot = useMemo(() => ({
    month: selectedMonth,
    bankBalanceINR: Number(data.profile.bankBalance || 0),
    monthlyTakeHomeINR: metrics.takeHomeRef,
    safeToSpendINR: metrics.safeToSpend,
    monthIncomeINR: metrics.monthIncome,
    monthExpensesINR: metrics.monthExpenses,
    monthInvestmentsINR: metrics.monthInvestments,
    monthSurplusINR: metrics.monthSurplus,
    savingsRatePct: Number(metrics.savingsRate.toFixed(1)),
    netWorthINR: metrics.netWorth,
    activeEmisCount: metrics.activeEmis.length,
    monthlyEmiINR: metrics.monthlyEmiCommitment,
    emiSharePct: Number(metrics.emiSharePct.toFixed(1)),
    emergencyCashINR: metrics.accessibleEmergencyCash,
    essentialMonthlyAvgINR: Math.round(metrics.monthlyEssentialAvg),
    emergencyMonthsCovered: Number(metrics.efMonthsCovered.toFixed(1)),
    pledgedAssetsINR: metrics.pledgedAssets,
    goalsCount: data.goals.length
  }), [data.profile.bankBalance, data.goals.length, metrics, selectedMonth]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [data.chatHistory, loading]);

  const handleConfirmAction = (key, payload) => {
    if (!payload || !payload.type) {
      showToast('Invalid AI action — nothing saved', 'error');
      return;
    }
    let saved = false;
    const amt = Number(payload.amount);
    const targetAmt = Number(payload.targetAmount);

    if (payload.type === 'add_transaction' && Number.isFinite(amt) && amt > 0) {
      const safeType = ['expense', 'income', 'investment'].includes(payload.txType) ? payload.txType : 'expense';
      const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(payload.date || '') ? payload.date : getCurrentDateStr();
      const newTx = {
        id: `tx_${Date.now()}`,
        type: safeType,
        category: typeof payload.category === 'string' && payload.category.trim() ? payload.category.trim().slice(0, 40) : 'Miscellaneous',
        amount: amt,
        paymentMethod: PAYMENT_METHODS.includes(payload.paymentMethod) ? payload.paymentMethod : 'UPI',
        date: safeDate,
        note: typeof payload.note === 'string' ? payload.note.slice(0, 120) : 'Added via Minty AI',
        isEssential: false
      };
      const delta = affectsBankBalance(newTx) ? (safeType === 'income' ? amt : -amt) : 0;
      setData((prev) => ({
        ...prev,
        profile: prev.profile.autoUpdateBankBalance && delta !== 0
          ? { ...prev.profile, bankBalance: Math.round((Number(prev.profile.bankBalance || 0) + delta) * 100) / 100 }
          : prev.profile,
        transactions: [newTx, ...prev.transactions],
        aiActionStatuses: { ...(prev.aiActionStatuses || {}), [key]: 'saved' }
      }));
      saved = true;
      showToast('Transaction saved');
    } else if (payload.type === 'add_goal' && typeof payload.name === 'string' && payload.name.trim() && Number.isFinite(targetAmt) && targetAmt > 0) {
      setData((prev) => ({
        ...prev,
        goals: [
          ...prev.goals,
          {
            id: `goal_${Date.now()}`,
            name: payload.name.trim().slice(0, 60),
            targetAmount: targetAmt,
            savedAmount: Number.isFinite(Number(payload.savedAmount)) ? Math.max(0, Number(payload.savedAmount)) : 0,
            targetDate: /^\d{4}-\d{2}-\d{2}$/.test(payload.targetDate || '') ? payload.targetDate : '',
            priority: ['High', 'Medium', 'Low'].includes(payload.priority) ? payload.priority : 'Medium'
          }
        ],
        aiActionStatuses: { ...(prev.aiActionStatuses || {}), [key]: 'saved' }
      }));
      saved = true;
      showToast('Goal saved');
    }

    if (saved) {
      setActionStatuses((s) => ({ ...s, [key]: 'saved' }));
    } else {
      showToast('Could not save this action — check the amount or details', 'error');
    }
  };

  const buildOfflineReply = (q, noteText) => {
    const numMatch = q.match(/₹?\s*([\d,]{3,})/);
    const cost = numMatch ? Number(numMatch[1].replace(/,/g, '')) : 0;
    const lines = [
      `### Local Snapshot (${formatMonthLabel(selectedMonth)})`,
      `- **Safe to spend:** ${formatINR(metrics.safeToSpend, hideBalances)}`,
      `- **Monthly Surplus:** ${formatINR(metrics.monthSurplus, hideBalances)} | **Savings Rate:** ${metrics.savingsRate.toFixed(1)}%`,
      `- **Emergency Fund:** ${formatINR(metrics.accessibleEmergencyCash, hideBalances)} (${metrics.efMonthsCovered.toFixed(1)} months covered vs ${metrics.efTargetMonths}-mo target)`
    ];
    if (cost > 0) {
      const afterBuy = metrics.accessibleEmergencyCash - cost;
      lines.push(
        '',
        `### Affordability Check for ${formatINR(cost)}`,
        `- Buying outright leaves **${formatINR(afterBuy, hideBalances)}** in accessible cash.`,
        afterBuy < metrics.monthlyEssentialAvg * 3
          ? `- **Caution:** This would dip below a 3-month emergency buffer (${formatINR(metrics.monthlyEssentialAvg * 3, hideBalances)}). Consider saving monthly into a short-term goal instead.`
          : `- **Feasible:** You remain above a 3-month emergency buffer after this purchase.`
      );
    }
    lines.push('', `*${noteText || 'Offline mode is on — turn it off for live AI analysis & web search.'}*`);
    return lines.join('\n');
  };

  const sendMessage = async (promptText) => {
    const text = (promptText ?? input).trim();
    if (!text || loading) return;
    setInput('');

    const userMsg = { role: 'user', content: text, ts: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) };
    const updatedHistory = [...(data.chatHistory || []), userMsg];
    setData((prev) => ({ ...prev, chatHistory: [...(prev.chatHistory || []), userMsg] }));

    if (offlineMode) {
      const reply = { role: 'assistant', content: buildOfflineReply(text), ts: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }), offline: true };
      setData((prev) => ({ ...prev, chatHistory: [...(prev.chatHistory || []), reply] }));
      return;
    }

    setLoading(true);
    try {
      const sysPrompt = [
        'You are Minty AI, a calm, precise Indian personal finance analyst.',
        'Always format currency in INR (₹) using Indian comma grouping, show the math behind your answer, and never fabricate live NAVs or returns.',
        'Distinguish historical performance from hypothetical projections. Never recommend equity mutual funds for goals under 3 years.',
        'If the user asks to log a transaction or create a goal, NEVER assume it is saved—include a fenced ```minty-action JSON block with {"type":"add_goal"|"add_transaction","summary":"...","name":"...","targetAmount":0} so the user can confirm.',
        'When comparing 2-4 numeric values, you may include a ```minty-chart JSON block with {"title":"...","unit":"inr"|"pct"|"months"|"num","items":[{"label":"...","value":1000,"color":"mint"|"marigold"|"forest"|"coral"}]}.',
        shareContext ? `User local financial snapshot (shared with permission): ${JSON.stringify(contextSnapshot)}` : 'User chose not to share portfolio numbers; answer using general Indian personal finance principles.'
      ].join('\n');

      const contents = updatedHistory.slice(-12).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));

      const byokKey = getByokGeminiKey();
      const { data: json, error: fnErr } = byokKey
        ? await invokeByokGemini(byokKey, {
            systemInstruction: { parts: [{ text: sysPrompt }] },
            contents,
            webSearch
          })
        : await invokeMintyAi({
            systemInstruction: { parts: [{ text: sysPrompt }] },
            contents,
            webSearch
          });

      if (fnErr || !json) throw new Error(fnErr || 'Minty AI could not connect.');
      const candidate = json.candidates?.[0];
      const replyText = candidate?.content?.parts?.map((p) => p.text).filter(Boolean).join('\n') || buildOfflineReply(text, 'Live reply was empty — showing local estimate.');
      const chunks = candidate?.groundingMetadata?.groundingChunks || [];
      const sources = chunks
        .map((c) => c.web)
        .filter((w) => w && typeof w.uri === 'string' && /^https?:\/\//i.test(w.uri))
        .slice(0, 4);

      const aiMsg = {
        role: 'assistant',
        content: replyText,
        sources,
        searched: webSearch && sources.length > 0,
        ts: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      };
      setData((prev) => ({ ...prev, chatHistory: [...(prev.chatHistory || []), aiMsg] }));
    } catch (err) {
      const reason = err?.message || 'Could not reach live Minty AI right now — showing local estimate.';
      const fallback = {
        role: 'assistant',
        content: buildOfflineReply(text, reason),
        ts: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        offline: true
      };
      setData((prev) => ({ ...prev, chatHistory: [...(prev.chatHistory || []), fallback] }));
    } finally {
      setLoading(false);
    }
  };

  const suggestions = [
    'Can I afford a ₹60,000 phone?',
    'How is my savings rate this month?',
    'What if I step up a ₹5,000 SIP by 10% for 10 years?',
    'What are the latest RBI repo rate updates?'
  ];

  return (
    <div className={`rounded-3xl overflow-hidden flex flex-col h-[calc(100dvh-11.5rem)] min-h-[460px] ${ui.card}`}>
      {/* Controls Header */}
      <div className={`px-4 sm:px-5 py-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 ${ui.border}`}>
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#F2B134]" />
          <span className="text-sm font-extrabold">Minty AI</span>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${offlineMode ? ui.amberBadge : ui.surface}`}>
            {offlineMode ? 'Offline' : 'Live AI'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          <button
            onClick={() => setWebSearch((v) => !v)}
            disabled={offlineMode}
            className={`px-2.5 py-1 rounded-full flex items-center gap-1 transition disabled:opacity-40 ${webSearch && !offlineMode ? ui.cta : ui.surface}`}
          >
            <Globe className="w-3 h-3" /> Web Search
          </button>
          <button
            onClick={() => setShareContext((v) => !v)}
            className={`px-2.5 py-1 rounded-full transition ${shareContext ? ui.amberBadge : ui.surface}`}
          >
            {shareContext ? 'Data: Shared' : 'Data: Hidden'}
          </button>
          <button onClick={() => setReviewOpen((v) => !v)} className={`px-2.5 py-1 rounded-full ${reviewOpen ? ui.cta : ui.surface}`}>
            What AI sees
          </button>
          <button
            onClick={() => setOfflineMode((v) => !v)}
            className={`px-2.5 py-1 rounded-full flex items-center gap-1 ${offlineMode ? 'bg-[#F2B134] text-[#071913]' : ui.surface}`}
          >
            <WifiOff className="w-3 h-3" /> Offline
          </button>
          {(data.chatHistory || []).length > 0 && (
            <button
              onClick={() => {
                if (typeof window !== 'undefined' && !window.confirm('Clear your entire Minty AI chat history?')) return;
                setData((prev) => ({ ...prev, chatHistory: [], aiActionStatuses: {} }));
                showToast('Chat cleared');
              }}
              className={`p-2 rounded-full ${ui.surface} ${ui.muted}`}
              title="Clear chat"
              aria-label="Clear chat history"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Friendly Summary Drawer (No Raw JSON) */}
      {reviewOpen && (
        <div className={`px-4 sm:px-5 py-3 border-b max-h-52 overflow-y-auto shrink-0 ${ui.border} ${ui.surface}`}>
          <div className="flex items-center justify-between mb-2">
            <p className="text-[11px] font-bold">
              {shareContext ? `Shared with Minty AI for ${selectedMonth}:` : 'Context is OFF — Minty AI cannot see your numbers.'}
            </p>
            <button onClick={() => setReviewOpen(false)} className={`p-1 rounded-full ${ui.muted}`} aria-label="Close summary">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {shareContext && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 text-[11px]">
              {[
                { label: 'Bank Balance', val: formatINR(contextSnapshot.bankBalanceINR, hideBalances) },
                { label: 'Safe to Spend', val: formatINR(contextSnapshot.safeToSpendINR, hideBalances) },
                { label: 'Take-Home', val: formatINR(contextSnapshot.monthlyTakeHomeINR, hideBalances) },
                { label: 'Net Worth', val: formatINR(contextSnapshot.netWorthINR, hideBalances) },
                { label: 'Income', val: formatINR(contextSnapshot.monthIncomeINR, hideBalances) },
                { label: 'Expenses', val: formatINR(contextSnapshot.monthExpensesINR, hideBalances) },
                { label: 'Investments', val: formatINR(contextSnapshot.monthInvestmentsINR, hideBalances) },
                { label: 'Surplus', val: formatINR(contextSnapshot.monthSurplusINR, hideBalances) },
                { label: 'Savings Rate', val: `${contextSnapshot.savingsRatePct}%` },
                { label: 'Emergency Cash', val: `${formatINR(contextSnapshot.emergencyCashINR, hideBalances)} (${contextSnapshot.emergencyMonthsCovered} mo)` },
                { label: 'Active EMIs', val: `${contextSnapshot.activeEmisCount} · ${formatINR(contextSnapshot.monthlyEmiINR, hideBalances)}/mo` },
                { label: 'Goals Tracked', val: `${contextSnapshot.goalsCount}` }
              ].map((item) => (
                <div key={item.label} className={`rounded-xl px-2.5 py-2 border ${ui.border} ${ui.isDark ? 'bg-[#0E2B21]' : 'bg-white'}`}>
                  <p className={`text-[10px] font-medium ${ui.muted}`}>{item.label}</p>
                  <p className="font-bold tabular-nums mt-0.5 truncate">{item.val}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Scrollable Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5">
        {(data.chatHistory || []).length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-2 py-8">
            <MintyLogo size={44} />
            <h2 className="text-base font-extrabold">Ask Minty AI anything</h2>
            <p className={`text-xs ${ui.muted}`}>
              Remembers your conversation for follow-ups, grounds live market questions with Google Search, and always asks before saving any change.
            </p>
          </div>
        ) : (
          (data.chatHistory || []).map((msg, idx) => {
            const isUser = msg.role === 'user';
            return (
              <div key={idx} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`min-w-0 max-w-[88%] sm:max-w-[82%] rounded-2xl px-4 py-3 break-words ${
                    isUser ? ui.cta : `${ui.surface}`
                  }`}
                >
                  {isUser ? (
                    <p className="text-sm font-semibold break-words whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <>
                      <AiMessageBody
                        content={msg.content}
                        ui={ui}
                        hideBalances={hideBalances}
                        msgIndex={idx}
                        onConfirmAction={handleConfirmAction}
                        onDismissAction={(k) => {
                          setActionStatuses((s) => ({ ...s, [k]: 'dismissed' }));
                          setData((prev) => ({
                            ...prev,
                            aiActionStatuses: { ...(prev.aiActionStatuses || {}), [k]: 'dismissed' }
                          }));
                        }}
                        actionStatuses={{ ...actionStatuses, ...(data.aiActionStatuses || {}) }}
                      />
                      {msg.sources && msg.sources.length > 0 && (
                        <div className={`mt-2.5 pt-2 border-t flex flex-wrap gap-1.5 ${ui.border}`}>
                          <span className={`text-[10px] font-bold flex items-center gap-1 mr-1 ${ui.amberText}`}>
                            <Globe className="w-3 h-3" /> Sources:
                          </span>
                          {msg.sources.map((s, si) => (
                            <a
                              key={si}
                              href={s.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full underline truncate max-w-[180px] ${ui.card}`}
                            >
                              {s.title || s.uri}
                            </a>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                  <p className={`text-[10px] mt-1.5 opacity-65 text-right tabular-nums`}>{msg.ts}</p>
                </div>
              </div>
            );
          })
        )}

        {loading && (
          <div className="flex justify-start">
            <div className={`px-4 py-2.5 rounded-2xl text-xs font-bold animate-pulse ${ui.surface}`}>
              Minty AI is thinking…
            </div>
          </div>
        )}
      </div>

      {/* Footer: Suggestions + Input */}
      <div className={`px-4 sm:px-5 py-3 border-t space-y-2.5 shrink-0 ${ui.border}`}>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {suggestions.map((s) => (
            <button
              key={s}
              onClick={() => sendMessage(s)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 transition ${ui.surface} hover:opacity-80`}
            >
              {s}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Minty AI about your finances..."
            className={`flex-1 min-w-0 px-4 py-2.5 rounded-2xl text-xs sm:text-sm focus:outline-none ${ui.input}`}
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className={`px-4 py-2.5 rounded-2xl flex items-center justify-center disabled:opacity-40 transition ${ui.cta}`}
            aria-label="Send"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 3-TAP QUICK ENTRY SHEET (WITH BUILT-IN CALCULATOR & INLINE CATEGORY CREATOR)
// ============================================================================
function QuickAddSheet({ ui, categories, editingTx, defaultDate, onAddCategory, onClose, onSave }) {
  const [type, setType] = useState(editingTx?.type || 'expense');
  const [category, setCategory] = useState(editingTx?.category || 'Groceries');
  const [expr, setExpr] = useState(editingTx?.amount ? String(editingTx.amount) : '');
  const [calcOpen, setCalcOpen] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState(editingTx?.paymentMethod || 'UPI');
  const [date, setDate] = useState(editingTx?.date || defaultDate);
  const [note, setNote] = useState(editingTx?.note || '');
  const [moreOpen, setMoreOpen] = useState(Boolean(editingTx?.note));

  // Inline custom category creator state
  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatEssential, setNewCatEssential] = useState(false);

  const filteredCats = categories.filter((c) => {
    if (type === 'income') return c.type === 'income';
    if (type === 'investment') return c.type === 'investment';
    return c.type === 'expense';
  });

  const computedAmount = useMemo(() => evaluateMathExpression(expr), [expr]);
  const hasOperator = /[+\-×÷*/%]/.test(expr);

  const appendCalcToken = (tok) => {
    if (tok === 'C') {
      setExpr('');
      return;
    }
    if (tok === '⌫') {
      setExpr((prev) => prev.slice(0, -1));
      return;
    }
    if (tok === '=') {
      const val = evaluateMathExpression(expr);
      setExpr(val > 0 ? String(val) : '');
      return;
    }
    const isOp = ['+', '−', '×', '÷', '%'].includes(tok);
    setExpr((prev) => {
      if (isOp) {
        if (!prev) return prev;
        if (['+', '−', '×', '÷', '-', '*', '/'].includes(prev.slice(-1))) {
          return prev.slice(0, -1) + tok;
        }
        return prev + tok;
      }
      if (tok === '.') {
        const lastSegment = prev.split(/[+\-×÷*/%−]/).pop() || '';
        if (lastSegment.includes('.')) return prev;
        return prev + (lastSegment === '' ? '0.' : '.');
      }
      return prev + tok;
    });
  };

  const handleChipAdd = (chip) => {
    setExpr((prev) => {
      const cur = evaluateMathExpression(prev);
      return String(cur + chip);
    });
  };

  const handleAmountKeyDown = (e) => {
    if (e.key === 'Enter' && hasOperator) {
      e.preventDefault();
      const val = evaluateMathExpression(expr);
      setExpr(val > 0 ? String(val) : '');
    }
  };

  const handleCreateCategory = () => {
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    const ok = onAddCategory({
      name: trimmed,
      type,
      essential: type === 'expense' ? newCatEssential : false
    });
    if (ok) {
      setCategory(trimmed);
      setNewCatName('');
      setNewCatEssential(false);
      setAddingCat(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const amt = evaluateMathExpression(expr);
    if (!amt || amt <= 0) return;
    const catMeta = categories.find((c) => c.name === category);
    onSave({
      id: editingTx?.id || null,
      type,
      category: category || (type === 'income' ? 'Income' : type === 'investment' ? 'Investments' : 'Miscellaneous'),
      amount: amt,
      paymentMethod,
      date,
      note: note.trim(),
      isEssential: Boolean(catMeta?.essential)
    });
  };

  const calcRows = [
    ['C', '⌫', '%', '÷'],
    ['7', '8', '9', '×'],
    ['4', '5', '6', '−'],
    ['1', '2', '3', '+'],
    ['00', '0', '.', '=']
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={editingTx ? 'Edit Entry' : 'Add Entry'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl animate-minty-sheet max-h-[92dvh] flex flex-col overflow-hidden ${ui.card}`}>
        {/* Sticky Header */}
        <div className={`flex items-center justify-between px-6 pt-5 pb-3 border-b shrink-0 ${ui.border}`}>
          <h3 className="text-base font-extrabold">{editingTx ? 'Edit Entry' : 'Add Entry'}</h3>
          <button onClick={onClose} className={`p-2 rounded-full ${ui.surface}`} aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form id="minty-quick-entry-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* Type Switch */}
          <div className={`grid grid-cols-3 p-1 rounded-full ${ui.surface}`}>
            {['expense', 'income', 'investment'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setType(t);
                  setAddingCat(false);
                  if (t === 'income') setCategory('Income');
                  else if (t === 'investment') setCategory('Investments');
                  else setCategory('Groceries');
                }}
                className={`py-1.5 rounded-full text-xs font-bold capitalize transition ${type === t ? ui.cta : ui.muted}`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Amount Display + Calculator Toggle */}
          <div className={`rounded-2xl p-3.5 border ${ui.border} ${ui.surface}`}>
            <div className="flex items-center justify-between mb-1">
              <span className={`text-[11px] font-semibold tabular-nums truncate ${ui.muted}`}>
                {hasOperator ? expr : 'Amount (INR)'}
              </span>
              <button
                type="button"
                onClick={() => setCalcOpen((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition ${
                  calcOpen ? ui.amberBadge : `${ui.muted} hover:opacity-80`
                }`}
                title="Toggle built-in calculator"
              >
                <Calculator className="w-3 h-3" />
                <span>{calcOpen ? 'Hide Calc' : 'Calculator'}</span>
              </button>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <input
                type="text"
                inputMode={calcOpen ? 'none' : 'decimal'}
                value={expr}
                onChange={(e) => setExpr(e.target.value.replace(/[^0-9.+\-×÷*/%−]/g, ''))}
                onKeyDown={handleAmountKeyDown}
                placeholder="0"
                aria-label="Amount in INR"
                className="w-full bg-transparent text-2xl font-extrabold tabular-nums focus:outline-none"
                required
              />
              {hasOperator && (
                <span className={`text-sm font-extrabold tabular-nums shrink-0 ${ui.accentText}`}>
                  = {formatINR(computedAmount)}
                </span>
              )}
            </div>

            {/* Quick-add Chips */}
            <div className="flex flex-wrap gap-1.5 mt-2.5">
              {[100, 500, 1000, 5000].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleChipAdd(chip)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums border ${ui.border} ${
                    ui.isDark ? 'bg-[#0E2B21] hover:border-[#7EE2B8]' : 'bg-white hover:border-[#0F3D2E]'
                  } transition`}
                >
                  +₹{chip.toLocaleString('en-IN')}
                </button>
              ))}
            </div>
          </div>

          {/* Built-in Calculator Keypad (Open by default) */}
          <div className="minty-accordion" data-open={calcOpen}>
            <div>
              <div className="grid grid-cols-4 gap-1.5 pt-0.5 tabular-nums">
                {calcRows.flat().map((key) => {
                  const isEq = key === '=';
                  const isOp = ['÷', '×', '−', '+', '%'].includes(key);
                  const isClear = key === 'C' || key === '⌫';
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => appendCalcToken(key)}
                      className={`h-10 rounded-xl text-sm font-extrabold active:scale-95 transition ${
                        isEq
                          ? 'bg-[#F2B134] text-[#071913] hover:brightness-105'
                          : isOp
                          ? ui.isDark
                            ? 'bg-[#173F31] text-[#7EE2B8] hover:bg-[#1E503F]'
                            : 'bg-[#DCE9DF] text-[#0F3D2E] hover:bg-[#CEE0D2]'
                          : isClear
                          ? ui.outflowBg
                          : `${ui.surface} hover:opacity-85`
                      }`}
                    >
                      {key}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Category Pills + Inline "+ Add Category" */}
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
              {filteredCats.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => setCategory(c.name)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${category === c.name ? ui.cta : ui.surface}`}
                >
                  {c.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setAddingCat((v) => !v)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border border-dashed transition ${
                  addingCat
                    ? 'border-[#F2B134] text-[#F2B134]'
                    : `${ui.border} ${ui.accentText} hover:opacity-80`
                }`}
              >
                + Add Category
              </button>
            </div>

            {addingCat && (
              <div className={`p-3 rounded-2xl space-y-2 border ${ui.border} ${ui.surface} animate-minty-fade`}>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCreateCategory();
                      }
                    }}
                    placeholder={`New ${type} category name...`}
                    className={`flex-1 min-w-0 px-3 py-1.5 rounded-xl text-xs focus:outline-none ${ui.input}`}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={handleCreateCategory}
                    className={`px-3 py-1.5 rounded-xl text-xs ${ui.cta}`}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingCat(false);
                      setNewCatName('');
                    }}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold ${ui.muted}`}
                  >
                    Cancel
                  </button>
                </div>
                {type === 'expense' && (
                  <label className="flex items-center gap-2 text-[11px] font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newCatEssential}
                      onChange={(e) => setNewCatEssential(e.target.checked)}
                      className="accent-[#7EE2B8]"
                    />
                    <span>Count as Essential (used for Emergency Fund rolling average)</span>
                  </label>
                )}
              </div>
            )}
          </div>

          {/* Payment Method Pills */}
          <div className="flex flex-wrap gap-1.5">
            {PAYMENT_METHODS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPaymentMethod(m)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold transition ${paymentMethod === m ? 'bg-[#F2B134] text-[#071913]' : ui.surface}`}
              >
                {m}
              </button>
            ))}
          </div>

          {/* Optional Date & Note */}
          <button type="button" onClick={() => setMoreOpen((v) => !v)} className={`text-xs font-bold flex items-center gap-1 ${ui.muted}`}>
            <span>{moreOpen ? 'Hide date / note' : 'Add date or note (optional)'}</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
          </button>

          <div className="minty-accordion" data-open={moreOpen}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`px-3 py-2 rounded-xl text-xs ${ui.input}`} />
              <input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note..." className={`px-3 py-2 rounded-xl text-xs ${ui.input}`} />
            </div>
          </div>
        </form>

        {/* Sticky Footer */}
        <div className={`px-6 py-3.5 border-t shrink-0 minty-safe-bottom ${ui.border}`}>
          <button
            type="submit"
            form="minty-quick-entry-form"
            disabled={computedAmount <= 0}
            className={`w-full py-3 rounded-2xl text-sm active:scale-[0.98] transition disabled:opacity-40 ${ui.cta}`}
          >
            {editingTx ? 'Save Changes' : `Log Entry${computedAmount > 0 ? ` · ${formatINR(computedAmount)}` : ''}`}
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// SETTINGS, LOCK, BACKUP & CSV MODAL
// ============================================================================
function SettingsModal({
  ui,
  data,
  setData,
  selectedMonth,
  updateProfile,
  onResetLocal,
  authUser,
  syncStatus,
  lastSyncedAt,
  onSyncNow,
  onPullNow,
  onLockNow,
  onClose,
  showToast
}) {
  const fileRef = useRef(null);
  const [section, setSection] = useState('menu');
  const [newPin, setNewPin] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const csvCell = (val) => {
    let s = String(val ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };

  const exportJson = async () => {
    const safeBackup = stripLocalOnlyFields(data);
    const ok = await exportTextFile(
      `Minty_Backup_${getCurrentDateStr()}.json`,
      JSON.stringify(safeBackup, null, 2),
      'application/json'
    );
    showToast(ok ? 'JSON backup exported' : 'Could not export backup', ok ? 'success' : 'error');
  };

  const exportCsv = async (scope) => {
    const list = scope === 'month' ? data.transactions.filter((t) => (t.date || '').slice(0, 7) === selectedMonth) : data.transactions;
    const headers = ['Date', 'Type', 'Category', 'Amount_INR', 'PaymentMethod', 'Note'];
    const rows = list.map((t) => [csvCell(t.date), csvCell(t.type), csvCell(t.category), Number(t.amount) || 0, csvCell(t.paymentMethod || ''), csvCell(t.note || '')]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const ok = await exportTextFile(
      `Minty_Transactions_${scope === 'month' ? selectedMonth : 'All'}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
    showToast(ok ? 'CSV exported' : 'Could not export CSV', ok ? 'success' : 'error');
  };

  const restoreJson = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (parsed && parsed.profile && Array.isArray(parsed.transactions)) {
          setData((prev) => ({
            ...mergeCloudWithLocalLock(parsed, prev, getEmptyState()),
            profile: { ...mergeCloudWithLocalLock(parsed, prev, getEmptyState()).profile, onboarded: true }
          }));
          showToast(`Restored ${parsed.transactions.length} transactions`);
        } else {
          showToast('Invalid Minty backup file', 'error');
        }
      } catch {
        showToast('Could not parse JSON', 'error');
      }
    };
    reader.readAsText(file);
  };

  const savePin = async () => {
    if (newPin.length !== 4) {
      showToast('Enter a 4-digit PIN', 'error');
      return;
    }
    const h = await hashPin(newPin);
    updateProfile({ appLockEnabled: true, pinHash: h });
    setNewPin('');
    showToast('4-digit PIN enabled');
  };

  const themePref = data.profile.theme || 'light';
  const hideBalances = Boolean(data.profile.hideBalances);
  const displayName = (data.profile.name || '').trim() || 'Minty Member';
  const initials = (data.profile.name || '').trim()
    ? (data.profile.name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0].toUpperCase()).join('')
    : 'M';

  const sectionTitles = {
    menu: 'Profile & Settings',
    general: 'Preferences',
    sync: 'Cloud Sync & AI',
    security: 'Account & Security',
    data: 'Data & Privacy'
  };

  const menuItems = [
    {
      id: 'security',
      title: 'Account & Security',
      subtitle: data.profile.appLockEnabled ? '4-digit PIN & biometrics ON' : 'Set up PIN & biometric lock',
      icon: Lock
    },
    {
      id: 'general',
      title: 'Preferences',
      subtitle: `Salary day ${data.profile.salaryDay || 1} · Bank balance & buffer`,
      icon: Settings
    },
    {
      id: 'sync',
      title: 'Cloud Sync & AI',
      subtitle: authUser ? `Synced as ${authUser.email}` : 'Google, GitHub, email & AI key',
      icon: Sparkles
    },
    {
      id: 'data',
      title: 'Data & Privacy',
      subtitle: 'Export JSON, CSV, restore & reset',
      icon: ShieldCheck
    }
  ];

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const [byokDraft, setByokDraft] = useState(() => getByokGeminiKey());
  const [byokTesting, setByokTesting] = useState(false);
  const csvImportRef = useRef(null);

  const handleImportCsv = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const { added, skippedDuplicates } = parseCsvTransactions(String(ev.target.result || ''), data.transactions);
      if (added.length === 0) {
        showToast(skippedDuplicates > 0 ? `All ${skippedDuplicates} entries already imported` : 'No valid transactions found in CSV', 'error');
        return;
      }
      setData((prev) => ({
        ...prev,
        transactions: [...added, ...prev.transactions]
      }));
      showToast(`Imported ${added.length} transactions${skippedDuplicates ? ` (${skippedDuplicates} dupes skipped)` : ''}`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Profile and Settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`w-full sm:max-w-md max-h-[88dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl animate-minty-sheet ${ui.card}`}>
        {/* Pinned Top Navigation Row */}
        <div className={`px-5 sm:px-6 pt-5 sm:pt-6 pb-3 flex items-center justify-between shrink-0 border-b ${ui.border}`}>
          <button
            type="button"
            onClick={() => (section === 'menu' ? onClose() : setSection('menu'))}
            className="inline-flex items-center gap-2 text-sm font-extrabold hover:opacity-80 transition py-1"
          >
            {section !== 'menu' && <ChevronLeft className="w-5 h-5" />}
            <span>{sectionTitles[section] || 'Profile & Settings'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-full ${ui.surface}`}
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Inner Scrollable Content (cleanly clipped inside rounded corners) */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4 minty-safe-bottom minty-modal-scroll">

        {/* Main Profile & Settings Menu */}
        {section === 'menu' && (
          <div className="space-y-4 animate-minty-fade">
            {/* Profile Identity Card */}
            <div className="flex items-center gap-3.5 px-1 py-1">
              <div className={`w-14 h-14 rounded-full flex items-center justify-center text-lg font-extrabold shrink-0 ${
                ui.isDark ? 'bg-[#14382B] text-[#7EE2B8]' : 'bg-[#0F3D2E] text-[#7EE2B8]'
              }`}>
                {initials}
              </div>
              <div className="min-w-0">
                <p className="text-base font-extrabold truncate">{displayName}</p>
                <p className={`text-xs truncate ${ui.muted}`}>
                  {authUser ? authUser.email : 'Tap Preferences to personalize'}
                </p>
                <span className={`inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  authUser ? 'bg-[#7EE2B8]/20 text-[#0F3D2E]' : ui.surface
                } ${ui.isDark && authUser ? 'text-[#7EE2B8]' : ''}`}>
                  {authUser ? 'Cloud Synced' : 'Minty'}
                </span>
              </div>
            </div>

            {/* App Theme Card */}
            <div className={`p-3.5 rounded-2xl border space-y-2.5 ${ui.border} ${ui.surface}`}>
              <p className="text-xs font-extrabold px-0.5">App Theme</p>
              <div className={`grid grid-cols-3 gap-1.5 p-1 rounded-xl ${ui.isDark ? 'bg-[#0E2B21]' : 'bg-white/70'}`}>
                {[
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'system', label: 'System', icon: Monitor }
                ].map((t) => {
                  const Icon = t.icon;
                  const active = themePref === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => updateProfile({ theme: t.id })}
                      className={`py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition ${
                        active ? ui.cta : ui.muted
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" /> {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Grouped Preference Rows */}
            <div className="space-y-2">
              {/* Instant Privacy Toggle Row */}
              <div className={`px-4 py-3.5 rounded-2xl border flex items-center justify-between gap-3 ${ui.border} ${ui.surface}`}>
                <div className="flex items-center gap-3 min-w-0">
                  {hideBalances ? <EyeOff className="w-4 h-4 shrink-0 text-[#F2B134]" /> : <Eye className="w-4 h-4 shrink-0" />}
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold">Hide Balances</p>
                    <p className={`text-[10px] ${ui.muted}`}>Mask amounts across all screens</p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={hideBalances}
                  onClick={() => updateProfile({ hideBalances: !hideBalances })}
                  className={`w-11 h-6 rounded-full p-0.5 transition shrink-0 ${
                    hideBalances ? 'bg-[#0F3D2E]' : ui.isDark ? 'bg-[#0E2B21]' : 'bg-[#CBD5E1]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                      hideBalances ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {menuItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className={`w-full text-left px-4 py-3.5 rounded-2xl border flex items-center justify-between gap-3 transition active:scale-[0.99] ${ui.border} ${ui.surface} hover:opacity-90`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold">{item.title}</p>
                        <p className={`text-[10px] truncate ${ui.muted}`}>{item.subtitle}</p>
                      </div>
                    </div>
                    <ChevronRight className={`w-4 h-4 shrink-0 ${ui.muted}`} />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {section === 'general' && (
          <div className={`p-4 rounded-2xl grid grid-cols-1 sm:grid-cols-2 gap-3 animate-minty-fade ${ui.surface}`}>
            <div className="sm:col-span-2">
              <label className={`text-[10px] font-bold block mb-1 ${ui.muted}`}>Display Name</label>
              <input type="text" defaultValue={data.profile.name || ''} placeholder="Optional first name" onBlur={(e) => updateProfile({ name: e.target.value.trim() })} className={`w-full px-3 py-2 rounded-xl text-xs font-bold ${ui.input}`} />
            </div>
            <div>
              <label className={`text-[10px] font-bold block mb-1 ${ui.muted}`}>Bank Balance (₹)</label>
              <input type="text" inputMode="numeric" defaultValue={data.profile.bankBalance || ''} onBlur={(e) => updateProfile({ bankBalance: Math.max(0, Number(e.target.value.replace(/[^0-9.]/g, '')) || 0) })} className={`w-full px-3 py-2 rounded-xl text-xs font-bold tabular-nums ${ui.input}`} />
            </div>
            <div>
              <label className={`text-[10px] font-bold block mb-1 ${ui.muted}`}>Monthly Buffer (₹)</label>
              <input type="text" inputMode="numeric" defaultValue={data.profile.monthlyBuffer || ''} onBlur={(e) => updateProfile({ monthlyBuffer: Math.max(0, Number(e.target.value.replace(/[^0-9.]/g, '')) || 0) })} className={`w-full px-3 py-2 rounded-xl text-xs font-bold tabular-nums ${ui.input}`} />
            </div>
            <div>
              <label className={`text-[10px] font-bold block mb-1 ${ui.muted}`}>Salary Day (1–31)</label>
              <input type="text" inputMode="numeric" defaultValue={data.profile.salaryDay || 1} onBlur={(e) => updateProfile({ salaryDay: Math.min(31, Math.max(1, Number(e.target.value) || 1)) })} className={`w-full px-3 py-2 rounded-xl text-xs font-bold tabular-nums ${ui.input}`} />
            </div>
            <div>
              <label className={`text-[10px] font-bold block mb-1 ${ui.muted}`}>Estimated Monthly Essentials (₹)</label>
              <input type="text" inputMode="numeric" defaultValue={data.profile.essentialBaselineFallback || ''} onBlur={(e) => updateProfile({ essentialBaselineFallback: Math.max(0, Number(e.target.value.replace(/[^0-9.]/g, '')) || 0) })} className={`w-full px-3 py-2 rounded-xl text-xs font-bold tabular-nums ${ui.input}`} />
            </div>
            <label className={`sm:col-span-2 flex items-center justify-between gap-3 pt-2 border-t text-xs font-semibold cursor-pointer ${ui.border}`}>
              <span>Auto-update bank balance when logging entries</span>
              <input
                type="checkbox"
                checked={Boolean(data.profile.autoUpdateBankBalance)}
                onChange={(e) => updateProfile({ autoUpdateBankBalance: e.target.checked })}
                className="accent-[#7EE2B8] w-4 h-4"
              />
            </label>
          </div>
        )}

        {section === 'sync' && (
          <div className="space-y-3 animate-minty-fade">
            <CloudSyncCard
              ui={ui}
              user={authUser}
              syncStatus={syncStatus}
              lastSyncedAt={lastSyncedAt}
              onSyncNow={onSyncNow}
              onPullNow={onPullNow}
              showToast={showToast}
            />
            <div className={`p-4 rounded-2xl space-y-2.5 ${ui.surface}`}>
              <p className="text-xs font-extrabold">Own Gemini API Key (Optional)</p>
              <p className={`text-[11px] ${ui.muted}`}>
                Stored only on this device (never synced). Lets you use live Minty AI even without signing in.
              </p>
              <input
                type="password"
                value={byokDraft}
                onChange={(e) => setByokDraft(e.target.value)}
                placeholder="Paste Google AI Studio key..."
                aria-label="Gemini API key"
                className={`w-full px-3 py-2 rounded-xl text-xs ${ui.input}`}
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setByokGeminiKey(byokDraft);
                    showToast(byokDraft.trim() ? 'Gemini key saved on this device' : 'Gemini key cleared');
                  }}
                  className={`flex-1 py-2 rounded-xl text-xs ${ui.cta}`}
                >
                  Save Key
                </button>
                <button
                  type="button"
                  disabled={byokTesting || !byokDraft.trim()}
                  onClick={async () => {
                    setByokTesting(true);
                    const res = await testByokGeminiKey(byokDraft);
                    setByokTesting(false);
                    showToast(res.message, res.ok ? 'success' : 'error');
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border disabled:opacity-50 ${ui.border}`}
                >
                  {byokTesting ? 'Testing...' : 'Test'}
                </button>
                {byokDraft && (
                  <button
                    type="button"
                    onClick={() => {
                      setByokDraft('');
                      setByokGeminiKey('');
                      showToast('Gemini key cleared');
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-bold ${ui.outflowBg}`}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {section === 'security' && (
          <div className={`p-4 rounded-2xl space-y-3 animate-minty-fade ${ui.surface}`}>
            <div>
              <p className="text-xs font-extrabold flex items-center gap-1.5"><Lock className="w-3.5 h-3.5 text-[#F2B134]" /> App Lock (4-Digit PIN)</p>
              <p className={`text-[11px] mt-1 ${ui.muted}`}>Stored per device so mobile and desktop stay independent. Supports fingerprint or face unlock on Android.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="Set 4-digit PIN"
                className={`w-36 px-3 py-2 rounded-xl text-xs font-bold ${ui.input}`}
              />
              <button onClick={savePin} className={`px-4 py-2 rounded-xl text-xs ${ui.cta}`}>Save PIN</button>
              {data.profile.appLockEnabled && (
                <>
                  <button onClick={onLockNow} className="px-4 py-2 rounded-xl text-xs font-bold bg-[#F2B134] text-[#071913]">Lock Now</button>
                  <button onClick={() => { updateProfile({ appLockEnabled: false, pinHash: '' }); showToast('PIN disabled'); }} className={`px-3 py-2 rounded-xl text-xs font-bold ${ui.outflowBg}`}>Disable</button>
                </>
              )}
            </div>
          </div>
        )}

        {section === 'data' && (
          <div className="space-y-4 animate-minty-fade">
            <div className="grid grid-cols-2 gap-2.5">
              <button onClick={exportJson} className={`py-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 ${ui.cta}`}><Download className="w-3.5 h-3.5" /> Export JSON Backup</button>
              <button onClick={() => fileRef.current?.click()} className={`py-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 ${ui.surface}`}><Upload className="w-3.5 h-3.5" /> Restore JSON</button>
              <button onClick={() => exportCsv('month')} className={`py-3 rounded-2xl text-xs font-bold ${ui.surface}`}>Export CSV ({formatMonthLabel(selectedMonth, true)})</button>
              <button onClick={() => exportCsv('all')} className={`py-3 rounded-2xl text-xs font-bold ${ui.surface}`}>Export CSV (All)</button>
              <button onClick={() => csvImportRef.current?.click()} className={`col-span-2 py-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 border ${ui.border} ${ui.surface}`}><Upload className="w-3.5 h-3.5" /> Import Bank Statement (CSV)</button>
              <input ref={csvImportRef} type="file" accept=".csv,text/csv" onChange={handleImportCsv} className="hidden" />
              <input ref={fileRef} type="file" accept=".json" onChange={restoreJson} className="hidden" />
            </div>

            <div className={`p-4 rounded-2xl border flex items-center justify-between gap-2 ${ui.border}`}>
              <div>
                <p className={`text-xs font-bold ${ui.outflowText}`}>Danger Zone</p>
                <p className={`text-[11px] ${ui.muted}`}>Clear all local transactions, assets &amp; goals</p>
              </div>
              {!confirmReset ? (
                <button onClick={() => setConfirmReset(true)} className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 ${ui.outflowBg}`}>
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              ) : (
                <div className="flex gap-1.5">
                  <button
                    onClick={() => {
                      onResetLocal();
                      setConfirmReset(false);
                      onClose();
                      showToast('Local data cleared (cloud backup untouched)');
                    }}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-[#B94A48] text-white"
                  >
                    Confirm
                  </button>
                  <button onClick={() => setConfirmReset(false)} className={`px-3 py-2 rounded-xl text-xs font-bold ${ui.surface}`}>Cancel</button>
                </div>
              )}
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}