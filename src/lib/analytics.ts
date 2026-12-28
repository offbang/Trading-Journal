import type {
  Account,
  DailyJournal,
  DateRangePreset,
  DerivedTrade,
  DrawdownSummary,
  EquityPoint,
  Filters,
  GroupStat,
  GuardrailAlert,
  Insight,
  MetricMode,
  MistakeCost,
  RuleAdherence,
  RuleDef,
  Session,
  Side,
  Trade,
  WeeklyJournal,
} from '../types';
import {
  addDaysKey,
  cleanSymbol,
  dayKeyOf,
  displaySymbol,
  formatDayKey,
  formatDateTime,
  formatDuration,
  formatR,
  getZonedParts,
  hasMistakeTag,
  isForexPair,
  isMetal,
  mistakeLabel,
  money,
  normalizeTag,
  round,
  sessionForHour,
  setupLabel,
  tagLabel,
  todayKey,
  weekdayName,
  weekdayOfDayKey,
} from './format';
import { SESSION_NAMES } from './constants';

export const FILTER_NONE = '__none__';
export const FILTER_UNTAGGED = '__untagged__';

/* ------------------------------------------------------------------ */
/* Trade derivation                                                    */
/* ------------------------------------------------------------------ */

export function contractSizeFor(symbol: string): number {
  if (symbol.startsWith('XAU')) return 100;
  if (symbol.startsWith('XAG')) return 5000;
  if (isForexPair(symbol)) return 100_000;
  return 1;
}

const USD_INDICATIVE: Record<string, number> = {
  USD: 1,
  EUR: 1.08,
  GBP: 1.27,
  AUD: 0.66,
  NZD: 0.6,
  JPY: 0.0067,
  CHF: 1.12,
  CAD: 0.73,
  SGD: 0.74,
  HKD: 0.128,
  AED: 0.272,
  ZAR: 0.054,
};

function quoteCurrencyOf(symbol: string): string {
  if (isForexPair(symbol)) return symbol.slice(3, 6);
  if (isMetal(symbol)) return symbol.slice(3, 6) || 'USD';
  if (/^[A-Z]{3,6}USD$/.test(symbol)) return 'USD';
  return 'USD';
}

/** Approximate conversion of a quote-currency amount into the account currency. */
export function quoteToAccount(amount: number, symbol: string, exitPrice: number, accountCurrency: string): number {
  const quote = quoteCurrencyOf(symbol);
  if (quote === accountCurrency) return amount;
  const base = isForexPair(symbol) ? symbol.slice(0, 3) : symbol.slice(0, 3);
  if (base === accountCurrency && exitPrice > 0) {
    // Account currency is the base currency: divide by the pair price.
    return amount / exitPrice;
  }
  const usd = amount * (USD_INDICATIVE[quote] ?? 1);
  if (accountCurrency === 'USD') return usd;
  const perAccount = USD_INDICATIVE[accountCurrency];
  return perAccount ? usd / perAccount : usd;
}

export function estimateRiskAmount(
  symbol: string,
  lots: number,
  entryPrice: number,
  initialSl: number | null,
  exitPrice: number,
  accountCurrency: string,
): number | null {
  if (initialSl === null || initialSl === undefined || !Number.isFinite(initialSl)) return null;
  const distance = Math.abs(entryPrice - initialSl);
  if (distance <= 0 || lots <= 0) return null;
  const raw = distance * lots * contractSizeFor(symbol);
  return round(quoteToAccount(raw, symbol, exitPrice, accountCurrency), 2);
}

/** Estimate gross P&L from prices and lots. Used by the manual entry helper. */
export function estimateGrossPnl(
  symbol: string,
  side: Side,
  lots: number,
  entryPrice: number,
  exitPrice: number,
  accountCurrency = 'USD',
): number {
  const dir = side === 'BUY' ? 1 : -1;
  const move = (exitPrice - entryPrice) * dir;
  const raw = move * lots * contractSizeFor(symbol);
  const quote = quoteCurrencyOf(symbol);
  let converted: number;
  if (quote === accountCurrency) converted = raw;
  else if (isForexPair(symbol) && symbol.slice(0, 3) === accountCurrency) converted = raw / (exitPrice || 1);
  else converted = quoteToAccount(raw, symbol, exitPrice, accountCurrency);
  return round(converted, 2);
}

export function deriveTrade(t: Trade, accountMap: Map<string, Account>, timezone: string): DerivedTrade {
  const account = accountMap.get(t.accountId);
  const accountName = account?.name ?? 'Unknown account';
  const accountCurrency = account?.currency ?? 'USD';
  const open = new Date(t.openTime);
  const close = new Date(t.closeTime);
  const openMs = open.getTime();
  const closeMs = close.getTime();
  const durationMin = Number.isFinite(openMs) && Number.isFinite(closeMs) ? Math.max(0, (closeMs - openMs) / 60000) : 0;

  const dir = t.side === 'BUY' ? 1 : -1;
  const riskDistance = t.initialSl !== null && t.initialSl !== undefined ? Math.abs(t.entryPrice - t.initialSl) : 0;
  const realizedR = riskDistance > 0 ? round(((t.exitPrice - t.entryPrice) * dir) / riskDistance, 3) : null;
  const tpValid =
    t.takeProfit !== null &&
    t.takeProfit !== undefined &&
    riskDistance > 0 &&
    (t.side === 'BUY' ? t.takeProfit > t.entryPrice : t.takeProfit < t.entryPrice);
  const plannedR = tpValid && t.takeProfit !== null ? round(Math.abs(t.takeProfit - t.entryPrice) / riskDistance, 2) : null;

  const openParts = getZonedParts(open, timezone);
  const session: Session = sessionForHour(openParts.hour);
  const dayKey = dayKeyOf(close, timezone);
  const openDayKey = dayKeyOf(open, timezone);

  return {
    ...t,
    grossPnl: round(t.pnlNet - t.commission - t.swap, 2),
    riskAmount: estimateRiskAmount(t.symbol, t.lots, t.entryPrice, t.initialSl, t.exitPrice, accountCurrency),
    plannedR,
    realizedR,
    durationMin,
    session,
    dayKey,
    openDayKey,
    hour: openParts.hour,
    weekday: weekdayOfDayKey(dayKey),
    accountName,
    accountCurrency,
  };
}

export function deriveTrades(trades: Trade[], accounts: Account[], timezone: string): DerivedTrade[] {
  const map = new Map(accounts.map((a) => [a.id, a]));
  return trades.map((t) => deriveTrade(t, map, timezone));
}

export function deriveTradesByAccount(trades: Trade[], accounts: Account[], timezone: string): Map<string, DerivedTrade[]> {
  const result = new Map<string, DerivedTrade[]>();
  for (const a of accounts) result.set(a.id, []);
  for (const t of deriveTrades(trades, accounts, timezone)) {
    const list = result.get(t.accountId);
    if (list) list.push(t);
    else result.set(t.accountId, [t]);
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Dates & filters                                                     */
/* ------------------------------------------------------------------ */

export function getDateBounds(filters: Pick<Filters, 'dateRange' | 'from' | 'to'>, tz: string): { from: string | null; to: string | null } {
  const today = todayKey(tz);
  const preset = filters.dateRange as DateRangePreset;
  switch (preset) {
    case '7d':
      return { from: addDaysKey(today, -6), to: today };
    case '30d':
      return { from: addDaysKey(today, -29), to: today };
    case '90d':
      return { from: addDaysKey(today, -89), to: today };
    case 'mtd':
      return { from: `${today.slice(0, 7)}-01`, to: today };
    case 'ytd':
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case 'custom':
      return { from: filters.from || null, to: filters.to || null };
    default:
      return { from: null, to: null };
  }
}

export function dateBoundsFromPreset(preset: DateRangePreset, tz: string, from = '', to = ''): { from: string | null; to: string | null } {
  return getDateBounds({ dateRange: preset, from, to }, tz);
}

export function applyFilters(trades: DerivedTrade[], filters: Filters, tz: string): DerivedTrade[] {
  const { from, to } = getDateBounds(filters, tz);
  return trades.filter((t) => {
    if (from && t.dayKey < from) return false;
    if (to && t.dayKey > to) return false;
    if (filters.accountId !== 'all' && t.accountId !== filters.accountId) return false;
    if (filters.symbol !== 'all' && t.symbol !== filters.symbol) return false;
    if (filters.side !== 'all' && t.side !== filters.side) return false;
    if (filters.session !== 'all' && t.session !== filters.session) return false;
    if (filters.setupTag !== 'all') {
      if (filters.setupTag === FILTER_UNTAGGED) {
        if (t.setupTag) return false;
      } else if (t.setupTag !== filters.setupTag) return false;
    }
    if (filters.mistakeTag !== 'all') {
      if (filters.mistakeTag === FILTER_NONE) {
        if (hasMistakeTag(t.mistakeTag)) return false;
      } else if (t.mistakeTag !== filters.mistakeTag) return false;
    }
    if (filters.weekday !== 'all' && String(t.weekday) !== filters.weekday) return false;
    if (filters.hour !== 'all' && String(t.hour) !== filters.hour) return false;
    return true;
  });
}

export function countActiveFilters(filters: Filters): number {
  let n = 0;
  if (filters.dateRange !== 'all') n++;
  if (filters.accountId !== 'all') n++;
  if (filters.symbol !== 'all') n++;
  if (filters.side !== 'all') n++;
  if (filters.session !== 'all') n++;
  if (filters.setupTag !== 'all') n++;
  if (filters.mistakeTag !== 'all') n++;
  if (filters.weekday !== 'all') n++;
  if (filters.hour !== 'all') n++;
  return n;
}

export function baseCapitalFor(accounts: Account[], filters: Pick<Filters, 'accountId'>): number {
  const list = filters.accountId === 'all' ? accounts : accounts.filter((a) => a.id === filters.accountId);
  return list.reduce((sum, a) => sum + a.startingBalance, 0);
}

export function baseCapitalForAccounts(accounts: Account[], accountId: string): number {
  return baseCapitalFor(accounts, { accountId });
}

/* ------------------------------------------------------------------ */
/* Core performance metrics                                            */
/* ------------------------------------------------------------------ */

export interface PerformanceMetrics {
  tradeCount: number;
  wins: number;
  losses: number;
  breakevens: number;
  winRate: number; // 0..1
  grossWins: number;
  grossLosses: number; // positive number
  netPnl: number;
  profitFactor: number | null;
  avgWin: number;
  avgLoss: number; // positive number
  winRatePct: number;
  lossRatePct: number;
  expectancy: number;
  totalR: number;
  avgR: number | null;
  rCount: number;
  avgWinR: number | null;
  avgLossR: number | null;
  bestTrade: number;
  worstTrade: number;
}

export function computeMetrics(trades: DerivedTrade[]): PerformanceMetrics {
  const wins = trades.filter((t) => t.pnlNet > 0);
  const losses = trades.filter((t) => t.pnlNet < 0);
  const breakevens = trades.length - wins.length - losses.length;
  const grossWins = wins.reduce((s, t) => s + t.pnlNet, 0);
  const grossLosses = Math.abs(losses.reduce((s, t) => s + t.pnlNet, 0));
  const netPnl = grossWins - grossLosses;
  const tradeCount = trades.length;
  const winRate = tradeCount ? wins.length / tradeCount : 0;
  const lossRate = tradeCount ? losses.length / tradeCount : 0;
  const avgWin = wins.length ? grossWins / wins.length : 0;
  const avgLoss = losses.length ? grossLosses / losses.length : 0;
  const profitFactor = grossLosses > 0 ? grossWins / grossLosses : null;
  const expectancy = winRate * avgWin - lossRate * avgLoss;
  const withR = trades.filter((t) => t.realizedR !== null);
  const totalR = withR.reduce((s, t) => s + (t.realizedR ?? 0), 0);
  const winR = withR.filter((t) => (t.realizedR ?? 0) > 0).map((t) => t.realizedR as number);
  const lossR = withR.filter((t) => (t.realizedR ?? 0) < 0).map((t) => t.realizedR as number);
  const avgWinR = winR.length ? winR.reduce((s, v) => s + v, 0) / winR.length : null;
  const avgLossR = lossR.length ? lossR.reduce((s, v) => s + v, 0) / lossR.length : null;

  return {
    tradeCount,
    wins: wins.length,
    losses: losses.length,
    breakevens,
    winRate,
    winRatePct: winRate * 100,
    lossRatePct: lossRate * 100,
    grossWins,
    grossLosses,
    netPnl,
    profitFactor,
    avgWin,
    avgLoss,
    expectancy,
    totalR,
    avgR: withR.length ? totalR / withR.length : null,
    rCount: withR.length,
    avgWinR,
    avgLossR,
    bestTrade: trades.length ? Math.max(...trades.map((t) => t.pnlNet)) : 0,
    worstTrade: trades.length ? Math.min(...trades.map((t) => t.pnlNet)) : 0,
  };
}

export function formatPF(pf: number | null, tradeCount = 2): string {
  if (tradeCount === 0) return '—';
  if (pf === null) return '∞';
  return pf.toFixed(2);
}

/* ------------------------------------------------------------------ */
/* Equity & drawdown                                                   */
/* ------------------------------------------------------------------ */

interface Episode {
  peakTime: number;
  troughTime: number;
  recoveryTime: number | null;
  totalMs: number;
  maxDd: number;
  maxDdPct: number;
  troughDay: string;
}

export interface EquityResult {
  points: EquityPoint[];
  summary: DrawdownSummary;
  netPnl: number;
  finalBalance: number;
  startingBalance: number;
}

export function buildEquityCurve(trades: DerivedTrade[], startingBalance: number, timezone = 'UTC'): EquityResult {
  const sorted = [...trades].sort(
    (a, b) => new Date(a.closeTime).getTime() - new Date(b.closeTime).getTime() || a.id.localeCompare(b.id),
  );
  const emptySummary: DrawdownSummary = {
    points: [],
    maxDrawdown: 0,
    maxDrawdownPct: 0,
    peakToTroughMs: 0,
    longestRecoveryMs: 0,
    currentDrawdown: 0,
    currentDrawdownPct: 0,
    recoveryFactor: null,
    maxDdTroughDay: null,
  };
  if (!sorted.length) {
    return { points: [], summary: emptySummary, netPnl: 0, finalBalance: startingBalance, startingBalance };
  }

  const firstClose = new Date(sorted[0].closeTime).getTime();
  const startTime = Number.isFinite(firstClose) ? firstClose - 1000 : Date.now();
  const points: EquityPoint[] = [
    {
      index: 0,
      time: new Date(startTime).toISOString(),
      label: 'Start',
      fullLabel: 'Starting balance',
      balance: startingBalance,
      cumPnl: 0,
      cumR: 0,
      dd: 0,
      ddPct: 0,
      pnl: 0,
    },
  ];

  let balance = startingBalance;
  let cumPnl = 0;
  let cumR = 0;
  let peak = startingBalance;
  let peakTime = startTime;
  const episodes: Episode[] = [];
  let active: Episode | null = null;

  sorted.forEach((trade, i) => {
    const time = new Date(trade.closeTime).getTime();
    balance += trade.pnlNet;
    cumPnl += trade.pnlNet;
    cumR += trade.realizedR ?? 0;

    // Recovery to a new peak closes any open underwater episode.
    if (balance >= peak - 1e-9) {
      if (active) {
        active.recoveryTime = time;
        active.totalMs = Math.max(0, time - active.peakTime);
        episodes.push(active);
        active = null;
      }
      if (balance > peak) {
        peak = balance;
        peakTime = time;
      }
    }

    const dd = balance - peak;
    const ddPct = peak > 0 ? (dd / peak) * 100 : 0;

    if (dd < -1e-9) {
      if (!active) {
        active = {
          peakTime,
          troughTime: time,
          recoveryTime: null,
          totalMs: 0,
          maxDd: dd,
          maxDdPct: ddPct,
          troughDay: trade.dayKey,
        };
      } else if (dd < active.maxDd) {
        active.maxDd = dd;
        active.maxDdPct = ddPct;
        active.troughTime = time;
        active.troughDay = trade.dayKey;
      }
    }

    points.push({
      index: i + 1,
      time: trade.closeTime,
      label: formatDayKey(trade.dayKey, 'short'),
      fullLabel: formatDateTime(trade.closeTime, timezone, { year: false }),
      balance: round(balance, 2),
      cumPnl: round(cumPnl, 2),
      cumR: round(cumR, 3),
      dd: round(dd, 2),
      ddPct: round(ddPct, 3),
      pnl: round(trade.pnlNet, 2),
      tradeKey: `${trade.accountId}::${trade.id}`,
      symbol: trade.symbol,
    });
  });

  const lastTime = new Date(sorted[sorted.length - 1].closeTime).getTime();
  // The open episode is assigned inside the forEach callback, so widen it back explicitly.
  const stillOpen = active as Episode | null;
  if (stillOpen) {
    stillOpen.recoveryTime = null;
    stillOpen.totalMs = Math.max(0, lastTime - stillOpen.peakTime);
    episodes.push(stillOpen);
  }

  const maxEpisode = episodes.reduce<Episode | null>((best, ep) => (!best || ep.maxDd < best.maxDd ? ep : best), null);
  const maxDrawdown = maxEpisode ? Math.abs(maxEpisode.maxDd) : 0;
  const maxDrawdownPct = maxEpisode ? Math.abs(maxEpisode.maxDdPct) : 0;
  const longestRecoveryMs = episodes.reduce((max, ep) => Math.max(max, ep.totalMs), 0);
  const lastPoint = points[points.length - 1];

  const summary: DrawdownSummary = {
    points,
    maxDrawdown: round(maxDrawdown, 2),
    maxDrawdownPct: round(maxDrawdownPct, 3),
    peakToTroughMs: maxEpisode ? Math.max(0, maxEpisode.troughTime - maxEpisode.peakTime) : 0,
    longestRecoveryMs,
    currentDrawdown: Math.abs(lastPoint.dd),
    currentDrawdownPct: Math.abs(lastPoint.ddPct),
    recoveryFactor: maxDrawdown > 0.005 ? round(cumPnl / maxDrawdown, 2) : null,
    maxDdTroughDay: maxEpisode?.troughDay ?? null,
  };

  return {
    points,
    summary,
    netPnl: round(cumPnl, 2),
    finalBalance: round(balance, 2),
    startingBalance,
  };
}

/* ------------------------------------------------------------------ */
/* Group statistics                                                    */
/* ------------------------------------------------------------------ */

function summarizeGroup(key: string, label: string, list: DerivedTrade[]): GroupStat {
  const m = computeMetrics(list);
  return {
    key,
    label,
    count: list.length,
    wins: m.wins,
    losses: m.losses,
    winRate: m.winRate,
    netPnl: round(m.netPnl, 2),
    grossWins: round(m.grossWins, 2),
    grossLosses: round(m.grossLosses, 2),
    profitFactor: m.profitFactor,
    totalR: round(m.totalR, 2),
    avgR: m.avgR,
    avgPnl: list.length ? round(m.netPnl / list.length, 2) : 0,
  };
}

function groupTrades(trades: DerivedTrade[], keyFn: (t: DerivedTrade) => string, labelFn: (key: string) => string): GroupStat[] {
  const groups = new Map<string, DerivedTrade[]>();
  for (const t of trades) {
    const k = keyFn(t);
    const list = groups.get(k);
    if (list) list.push(t);
    else groups.set(k, [t]);
  }
  return Array.from(groups.entries())
    .map(([key, list]) => summarizeGroup(key, labelFn(key), list))
    .sort((a, b) => b.netPnl - a.netPnl || b.count - a.count);
}

export function buildPairStats(trades: DerivedTrade[]): GroupStat[] {
  return groupTrades(trades, (t) => t.symbol, (key) => displaySymbol(key));
}

export function buildSessionStats(trades: DerivedTrade[]): GroupStat[] {
  const stats = groupTrades(trades, (t) => t.session, (key) => key);
  const order = new Map(SESSION_NAMES.map((s, i) => [s, i]));
  return stats.sort((a, b) => (order.get(a.key as Session) ?? 99) - (order.get(b.key as Session) ?? 99));
}

export function buildSetupStats(trades: DerivedTrade[]): GroupStat[] {
  return groupTrades(
    trades,
    (t) => t.setupTag || FILTER_UNTAGGED,
    (key) => (key === FILTER_UNTAGGED ? 'Untagged' : setupLabel(key)),
  );
}

export function buildAccountStats(trades: DerivedTrade[]): GroupStat[] {
  return groupTrades(trades, (t) => t.accountId, (key) => trades.find((t) => t.accountId === key)?.accountName ?? key);
}

export function buildDayStats(trades: DerivedTrade[]): Map<string, GroupStat & { trades: DerivedTrade[] }> {
  const groups = new Map<string, DerivedTrade[]>();
  for (const t of trades) {
    const list = groups.get(t.dayKey);
    if (list) list.push(t);
    else groups.set(t.dayKey, [t]);
  }
  const result = new Map<string, GroupStat & { trades: DerivedTrade[] }>();
  for (const [dayKey, list] of groups) {
    const stat = summarizeGroup(dayKey, formatDayKey(dayKey, 'medium'), list);
    result.set(dayKey, { ...stat, trades: list.sort((a, b) => new Date(a.closeTime).getTime() - new Date(b.closeTime).getTime()) });
  }
  return result;
}

export interface TimeBucket {
  key: string;
  label: string;
  weekday: number | null;
  hour: number | null;
  count: number;
  wins: number;
  winRate: number;
  netPnl: number;
  totalR: number;
  rCount: number;
  value: number;
  profitFactor: number | null;
}

function metricValueFor(netPnl: number, totalR: number, baseCapital: number, mode: MetricMode): number {
  if (mode === 'percent') return baseCapital > 0 ? (netPnl / baseCapital) * 100 : 0;
  if (mode === 'r') return totalR;
  return netPnl;
}

/** Monday-first weekday buckets. */
export function buildWeekdayBuckets(trades: DerivedTrade[], mode: MetricMode, baseCapital: number): TimeBucket[] {
  const order = [1, 2, 3, 4, 5, 6, 0];
  return order.map((dow) => {
    const list = trades.filter((t) => t.weekday === dow);
    const m = computeMetrics(list);
    const totalR = round(m.totalR, 2);
    return {
      key: String(dow),
      label: weekdayName(dow, true),
      weekday: dow,
      hour: null,
      count: list.length,
      wins: m.wins,
      winRate: m.winRatePct,
      netPnl: round(m.netPnl, 2),
      totalR,
      rCount: m.rCount,
      value: round(metricValueFor(m.netPnl, totalR, baseCapital, mode), 2),
      profitFactor: m.profitFactor,
    };
  });
}

export function buildHourBuckets(trades: DerivedTrade[], mode: MetricMode, baseCapital: number): TimeBucket[] {
  return Array.from({ length: 24 }, (_, hour) => {
    const list = trades.filter((t) => t.hour === hour);
    const m = computeMetrics(list);
    const totalR = round(m.totalR, 2);
    return {
      key: String(hour),
      label: `${String(hour).padStart(2, '0')}:00`,
      weekday: null,
      hour,
      count: list.length,
      wins: m.wins,
      winRate: m.winRatePct,
      netPnl: round(m.netPnl, 2),
      totalR,
      rCount: m.rCount,
      value: round(metricValueFor(m.netPnl, totalR, baseCapital, mode), 2),
      profitFactor: m.profitFactor,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Mistakes & behaviour                                                */
/* ------------------------------------------------------------------ */

export function buildMistakeCosts(trades: DerivedTrade[]): MistakeCost[] {
  const withMistakes = trades.filter((t) => hasMistakeTag(t.mistakeTag));
  const grossLossAbs = Math.abs(withMistakes.filter((t) => t.pnlNet < 0).reduce((s, t) => s + t.pnlNet, 0));
  const groups = new Map<string, DerivedTrade[]>();
  for (const t of withMistakes) {
    const k = normalizeTag(t.mistakeTag);
    if (!k) continue;
    const list = groups.get(k);
    if (list) list.push(t);
    else groups.set(k, [t]);
  }
  return Array.from(groups.entries())
    .map(([tag, list]) => {
      const net = round(list.reduce((s, t) => s + t.pnlNet, 0), 2);
      const negativeAbs = Math.abs(list.filter((t) => t.pnlNet < 0).reduce((s, t) => s + t.pnlNet, 0));
      const worst = list.reduce((w, t) => (t.pnlNet < w.pnlNet ? t : w), list[0]);
      return {
        tag,
        label: tagLabel(tag),
        count: list.length,
        netPnl: net,
        avgPnl: list.length ? round(net / list.length, 2) : 0,
        cost: net < 0 ? Math.abs(net) : 0,
        lossSharePct: grossLossAbs > 0 ? round((negativeAbs / grossLossAbs) * 100, 1) : 0,
        worstPnl: round(worst.pnlNet, 2),
        worstTradeKey: `${worst.accountId}::${worst.id}`,
      };
    })
    .sort((a, b) => b.cost - a.cost || a.netPnl - b.netPnl || b.count - a.count);
}

export function computeRuleAdherence(trades: DerivedTrade[], rules: RuleDef[]): RuleAdherence {
  let checked = 0;
  let total = 0;
  let tradesWithChecklist = 0;
  for (const t of trades) {
    let hasAny = false;
    for (const rule of rules) {
      const value = t.rules?.[rule.id];
      if (typeof value !== 'boolean') continue;
      hasAny = true;
      total++;
      if (value) checked++;
    }
    if (hasAny) tradesWithChecklist++;
  }
  return { checked, total, pct: total > 0 ? (checked / total) * 100 : null, tradesWithChecklist };
}

export function computeMoodStats(trades: DerivedTrade[]): { mood: string; count: number; netPnl: number; winRate: number }[] {
  const moods = ['Calm', 'Rushed', 'Hesitant', 'Tilted'];
  return moods
    .map((mood) => {
      const list = trades.filter((t) => t.mood === mood);
      const m = computeMetrics(list);
      return { mood, count: list.length, netPnl: round(m.netPnl, 2), winRate: round(m.winRatePct, 1) };
    })
    .filter((m) => m.count > 0);
}

/* ------------------------------------------------------------------ */
/* Guardrails                                                          */
/* ------------------------------------------------------------------ */

/**
 * Evaluate prop-firm / personal risk guardrails on each account's FULL trade history.
 * Reports apply the date and account filters afterwards, so cumulative equity is not reset by a slice.
 */
export function buildGuardrailAlerts(accounts: Account[], trades: Trade[], timezone: string, rules: RuleDef[] = []): GuardrailAlert[] {
  void rules;
  const derived = deriveTrades(trades, accounts, timezone);
  const alerts: GuardrailAlert[] = [];
  const fmt = (n: number, cur: string) => money(n, cur);

  for (const account of accounts) {
    const g = account.guardrails;
    if (!g.enabled) continue;
    const list = derived
      .filter((t) => t.accountId === account.id)
      .sort((a, b) => new Date(a.closeTime).getTime() - new Date(b.closeTime).getTime() || a.id.localeCompare(b.id));
    if (!list.length) continue;

    // Group by close day while keeping chronological order.
    const dayMap = new Map<string, DerivedTrade[]>();
    for (const t of list) {
      const arr = dayMap.get(t.dayKey);
      if (arr) arr.push(t);
      else dayMap.set(t.dayKey, [t]);
    }
    const days = Array.from(dayMap.entries()).sort(([a], [b]) => a.localeCompare(b));

    let equity = account.startingBalance;
    let peak = account.startingBalance;
    let totalDdEpisodeFlagged = false;

    for (const [dayKey, dayTrades] of days) {
      const priorEquity = equity;
      const dayPnl = dayTrades.reduce((s, t) => s + t.pnlNet, 0);
      const dayEnd = priorEquity + dayPnl;

      // Daily drawdown (measured against equity at the start of the day).
      const dailyDdPct = priorEquity > 0 ? (Math.max(0, -dayPnl) / priorEquity) * 100 : 0;
      if (dailyDdPct > g.maxDailyDrawdownPct + 1e-9) {
        alerts.push({
          id: `${account.id}:daily-dd:${dayKey}`,
          type: 'daily-dd',
          accountId: account.id,
          accountName: account.name,
          dayKey,
          title: 'Daily drawdown limit breached',
          detail: `Closed ${fmt(Math.abs(dayPnl), account.currency)} lower (${dailyDdPct.toFixed(2)}% of ${fmt(priorEquity, account.currency)}) against a ${g.maxDailyDrawdownPct}% daily limit.`,
          valuePct: round(dailyDdPct, 2),
          limitPct: g.maxDailyDrawdownPct,
        });
      }

      // Trade count per day.
      if (dayTrades.length > g.maxTradesPerDay) {
        alerts.push({
          id: `${account.id}:max-trades:${dayKey}`,
          type: 'max-trades',
          accountId: account.id,
          accountName: account.name,
          dayKey,
          title: 'Max trades per day exceeded',
          detail: `${dayTrades.length} trades closed against a limit of ${g.maxTradesPerDay} per day.`,
        });
      }

      // Risk per trade, using running equity before each close.
      let runningEquity = priorEquity;
      for (const t of dayTrades) {
        if (t.riskAmount !== null && runningEquity > 0) {
          const riskPct = (t.riskAmount / runningEquity) * 100;
          if (riskPct > g.maxRiskPerTradePct + 1e-9) {
            alerts.push({
              id: `${account.id}:risk:${t.id}`,
              type: 'risk-per-trade',
              accountId: account.id,
              accountName: account.name,
              dayKey,
              title: 'Trade risk above limit',
              detail: `${displaySymbol(t.symbol)} risked ${riskPct.toFixed(2)}% of equity (${fmt(t.riskAmount, account.currency)}) against a ${g.maxRiskPerTradePct}% cap per trade.`,
              valuePct: round(riskPct, 2),
              limitPct: g.maxRiskPerTradePct,
              tradeId: t.id,
              tradeKey: `${t.accountId}::${t.id}`,
              symbol: t.symbol,
            });
          }
        }
        runningEquity += t.pnlNet;
      }

      // Total drawdown from the high-water mark, one alert per underwater episode.
      if (dayEnd > peak) peak = dayEnd;
      const ddPct = peak > 0 ? ((peak - dayEnd) / peak) * 100 : 0;
      if (ddPct > g.maxTotalDrawdownPct + 1e-9 && !totalDdEpisodeFlagged) {
        alerts.push({
          id: `${account.id}:total-dd:${dayKey}`,
          type: 'total-dd',
          accountId: account.id,
          accountName: account.name,
          dayKey,
          title: 'Total drawdown limit breached',
          detail: `Drawdown reached ${ddPct.toFixed(2)}% (${fmt(peak - dayEnd, account.currency)} below the high-water mark) against a ${g.maxTotalDrawdownPct}% total limit.`,
          valuePct: round(ddPct, 2),
          limitPct: g.maxTotalDrawdownPct,
        });
        totalDdEpisodeFlagged = true;
      }
      if (dayEnd >= peak - 1e-9) totalDdEpisodeFlagged = false;

      equity = dayEnd;
      if (equity > peak) peak = equity;
    }
  }

  return alerts.sort((a, b) => b.dayKey.localeCompare(a.dayKey) || a.accountName.localeCompare(b.accountName));
}

export function filterGuardrailAlerts(alerts: GuardrailAlert[], filters: Filters, tz: string): GuardrailAlert[] {
  const { from, to } = getDateBounds(filters, tz);
  return alerts.filter((a) => {
    if (filters.accountId !== 'all' && a.accountId !== filters.accountId) return false;
    if (from && a.dayKey < from) return false;
    if (to && a.dayKey > to) return false;
    return true;
  });
}

/* ------------------------------------------------------------------ */
/* Insights                                                            */
/* ------------------------------------------------------------------ */

export function buildInsights(trades: DerivedTrade[], currency: string): Insight[] {
  if (!trades.length) return [];
  const insights: Insight[] = [];

  // 1. Best pair + session combination (prefer at least 2 trades).
  const combo = new Map<string, DerivedTrade[]>();
  for (const t of trades) {
    const k = `${t.symbol}||${t.session}`;
    const arr = combo.get(k);
    if (arr) arr.push(t);
    else combo.set(k, [t]);
  }
  const combos = Array.from(combo.entries())
    .map(([key, list]) => {
      const [symbol, session] = key.split('||');
      const m = computeMetrics(list);
      return { symbol, session, count: list.length, net: m.netPnl, pf: m.profitFactor };
    })
    .sort((a, b) => b.net - a.net);
  const strongCombo = combos.find((c) => c.count >= 2 && c.net > 0) ?? combos.find((c) => c.net > 0);
  if (strongCombo) {
    insights.push({
      tone: 'edge',
      title: 'Your sharpest edge',
      text: `${displaySymbol(strongCombo.symbol)} during ${strongCombo.session} is your strongest pocket: ${money(strongCombo.net, currency, { signed: true })} across ${strongCombo.count} ${strongCombo.count === 1 ? 'trade' : 'trades'}.`,
    });
  } else {
    insights.push({
      tone: 'neutral',
      title: 'Edge still forming',
      text: 'No pair and session combination is net positive in this slice yet. Tighten your entry rules before you add size.',
    });
  }

  // 2. Most expensive mistake.
  const mistakes = buildMistakeCosts(trades).filter((m) => m.cost > 0);
  if (mistakes.length) {
    const top = mistakes[0];
    insights.push({
      tone: 'leak',
      title: 'Most expensive habit',
      text: `${mistakeLabel(top.tag)} trades cost you ${money(top.cost, currency)} across ${top.count} ${top.count === 1 ? 'trade' : 'trades'} in this slice.`,
    });
  } else if (trades.some((t) => hasMistakeTag(t.mistakeTag))) {
    insights.push({
      tone: 'edge',
      title: 'Mistake tags are clean',
      text: 'Tagged mistakes are not net negative in this slice. Keep tagging so the pattern stays visible.',
    });
  }

  // 3. Best / weakest weekday.
  const weekdayBuckets = [1, 2, 3, 4, 5, 6, 0].map((dow) => {
    const list = trades.filter((t) => t.weekday === dow);
    return { dow, count: list.length, net: computeMetrics(list).netPnl };
  });
  const traded = weekdayBuckets.filter((d) => d.count > 0).sort((a, b) => b.net - a.net);
  if (traded.length) {
    const best = traded[0];
    const worst = traded[traded.length - 1];
    let text = `${weekdayName(best.dow, false)} is your strongest day: ${money(best.net, currency, { signed: true })} across ${best.count} ${best.count === 1 ? 'trade' : 'trades'}.`;
    if (worst.dow !== best.dow && worst.net < 0) {
      text += ` ${weekdayName(worst.dow, false)} is the weakest: ${money(worst.net, currency, { signed: true })}.`;
    }
    insights.push({ tone: 'timing', title: 'Timing pattern', text });
  }

  return insights;
}

/* ------------------------------------------------------------------ */
/* Journal helpers                                                     */
/* ------------------------------------------------------------------ */

export function emptyDailyJournal(dateKey: string): DailyJournal {
  return {
    dateKey,
    preMarketPlan: '',
    newsEvents: '',
    postMarketReflection: '',
    disciplineRating: 0,
    moodRating: 0,
    updatedAt: '',
  };
}

export function emptyWeeklyJournal(weekStart: string): WeeklyJournal {
  return {
    weekStartKey: weekStart,
    focus: '',
    review: '',
    lessons: '',
    disciplineRating: 0,
    updatedAt: '',
  };
}

/* ------------------------------------------------------------------ */
/* Small presentation helpers                                          */
/* ------------------------------------------------------------------ */

export function qualityWord(winRatePct: number, count: number): string {
  if (count === 0) return 'No trades';
  if (winRatePct >= 60) return 'Strong';
  if (winRatePct >= 45) return 'Balanced';
  return 'Selective';
}

export function RText(value: number | null): string {
  return value === null ? '—' : formatR(value, { digits: 2 });
}

export function durationText(minutes: number): string {
  return formatDuration(minutes);
}

export function setupSlugToName(tag: string): string {
  return tag ? setupLabel(tag) : 'Untagged setup';
}

export function symbolFromRaw(raw: string): string {
  return cleanSymbol(raw);
}
