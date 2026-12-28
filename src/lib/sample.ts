import type {
  Account,
  DailyJournal,
  DerivedTrade,
  Mood,
  Playbook,
  Profile,
  Side,
  Trade,
  WeeklyJournal,
  WorkspaceState,
} from '../types';
import { DEFAULT_GUARDRAILS, DEFAULT_RULES, PLAYBOOK_COLORS } from './constants';
import {
  addDaysKey,
  dayKeyOf,
  formatDayKey,
  normalizeTag,
  pad2,
  round,
  tagLabel,
  todayKey,
  weekStartKey,
  weekdayOfDayKey,
  zonedDateTimeToIso,
} from './format';
import { contractSizeFor, estimateGrossPnl, quoteToAccount } from './analytics';

/* ------------------------------------------------------------------ */
/* Playbooks                                                           */
/* ------------------------------------------------------------------ */

export const DEFAULT_PLAYBOOK_TAGS = ['london_sweep', 'ny_reversal', 'asian_breakout', 'trend_pullback', 'range_fade'];

export function defaultPlaybooks(now = new Date().toISOString()): Playbook[] {
  return [
    {
      id: 'london_sweep',
      name: 'London Sweep',
      description: 'Liquidity sweep of the Asian range into the London open, followed by a sharp reclaim and continuation.',
      entryRules: [
        'Asian range is clearly defined (at least 15 pips).',
        'Price wicks beyond the range high or low, then closes back inside within 15 minutes.',
        'M5 structure shifts in the reversal direction.',
        'Enter on the first pullback; stop goes beyond the sweep wick.',
      ],
      invalidation: 'Price closes and holds outside the swept level, or the reclaim fails to break the range midpoint within 30 minutes.',
      marketConditions: 'London open (07:00–10:00 local), expanding volatility, no tier-1 news on the pair in the next 30 minutes.',
      timeframes: ['M5', 'M15', 'H1'],
      examples: ['/playbooks/london-sweep.svg'],
      color: '#D9822B',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ny_reversal',
      name: 'NY Reversal',
      description: 'A failed continuation at a New York session extreme that snaps back into the prior range.',
      entryRules: [
        'New York open establishes the session high or low.',
        'A second push fails to make a new extreme (lower high or higher low).',
        'M5 engulfing candle closes back through the session VWAP.',
        'Risk no more than the distance to the failed extreme.',
      ],
      invalidation: 'A clean M15 close beyond the session extreme, or price holds above VWAP for two consecutive M15 candles.',
      marketConditions: 'US session overlap (12:00–16:00 local), range-bound morning, no surprise central-bank headline.',
      timeframes: ['M1', 'M5', 'M15'],
      examples: ['/playbooks/ny-reversal.svg'],
      color: '#2DD4BF',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'asian_breakout',
      name: 'Asian Breakout',
      description: 'Compression through the Asian session, then a decisive break of the opening range with follow-through.',
      entryRules: [
        'Asian session range is tight relative to the 20-day average range.',
        'Break and M15 close above the range high (or below the range low).',
        'Enter on the retest of the broken level; stop below the range midpoint.',
        'Skip if the first candle is already larger than 1.5× the range.',
      ],
      invalidation: 'Price closes back inside the range before reaching 1R, or momentum stalls at the daily open.',
      marketConditions: 'Early Asian or Tokyo open, low-impact calendar, clean range into the break.',
      timeframes: ['M15', 'H1', 'H4'],
      examples: ['/playbooks/asian-breakout.svg'],
      color: '#34D399',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'trend_pullback',
      name: 'Trend Pullback',
      description: 'Join an established H1 trend on the first pullback into a value area, with a tight invalidation.',
      entryRules: [
        'H1 makes higher highs and higher lows (or lower highs and lower lows).',
        'Pullback reaches the 20 EMA or the prior breakout level.',
        'Wait for a rejection candle with a close back in the trend direction.',
        'Stop sits beyond the pullback swing, target at the prior extreme.',
      ],
      invalidation: 'A full-bodied H1 close through the 20 EMA and the last swing point.',
      marketConditions: 'Clear directional bias, London or New York session, no major reversal news.',
      timeframes: ['M15', 'H1', 'H4'],
      examples: ['/playbooks/trend-pullback.svg'],
      color: '#F87171',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'range_fade',
      name: 'Range Fade',
      description: 'Fade the edges of a well-tested range in quiet conditions. Small size, tight stop, quick target.',
      entryRules: [
        'Range has held for at least three touches on each side.',
        'Price rejects the edge with a long wick and closes back inside.',
        'Enter after the rejection close; stop beyond the wick.',
        'Target the opposite edge or the range midpoint for a partial.',
      ],
      invalidation: 'A clean close outside the range, or a full-bodied candle through the edge.',
      marketConditions: 'Low-volatility session, no tier-1 data, range width at least 1.5× ATR.',
      timeframes: ['M5', 'M15'],
      examples: ['/playbooks/range-fade.svg'],
      color: '#EAB308',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function ensurePlaybookForTag(playbooks: Playbook[], tag: string, now = new Date().toISOString()): Playbook[] {
  const id = normalizeTag(tag);
  if (!id) return playbooks;
  if (playbooks.some((p) => p.id === id)) return playbooks;
  const colorIndex = Math.abs(Array.from(id).reduce((s, c) => s + c.charCodeAt(0), 0)) % PLAYBOOK_COLORS.length;
  const playbook: Playbook = {
    id,
    name: tagLabel(id),
    description: '',
    entryRules: [],
    invalidation: '',
    marketConditions: '',
    timeframes: [],
    examples: [],
    color: PLAYBOOK_COLORS[colorIndex],
    createdAt: now,
    updatedAt: now,
  };
  return [...playbooks, playbook];
}

export function slugifyPlaybook(name: string): string {
  return normalizeTag(name);
}

/* ------------------------------------------------------------------ */
/* Fresh workspace                                                     */
/* ------------------------------------------------------------------ */

export function freshAccount(startingBalance = 10000, now = new Date().toISOString()): Account {
  return {
    id: `acc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: 'Main Account',
    broker: '',
    type: 'Live',
    currency: 'USD',
    startingBalance,
    leverage: '1:100',
    createdAt: now,
    guardrails: { ...DEFAULT_GUARDRAILS },
  };
}

export function createInitialWorkspace(timezone: string): WorkspaceState {
  const now = new Date().toISOString();
  const profile: Profile = {
    name: 'Trader',
    baseCurrency: 'USD',
    timezone,
    metricMode: 'currency',
    theme: 'dark',
    hasOnboarded: false,
    tourCompleted: false,
    rules: DEFAULT_RULES.map((r) => ({ ...r })),
  };
  return {
    version: 1,
    profile,
    accounts: [freshAccount(10000, now)],
    trades: [],
    playbooks: defaultPlaybooks(now),
    dailyJournals: {},
    weeklyJournals: {},
    imports: [],
    sampleLoaded: false,
  };
}

/* ------------------------------------------------------------------ */
/* Demo data                                                           */
/* ------------------------------------------------------------------ */

export const DEMO_LIVE_ID = 'demo-live';
export const DEMO_PROP_ID = 'demo-prop';
export const DEMO_TRADE_COUNT = 30;

export function sampleAccounts(now = new Date().toISOString()): Account[] {
  return [
    {
      id: DEMO_LIVE_ID,
      name: 'Live · IC Markets',
      broker: 'IC Markets',
      type: 'Live',
      currency: 'USD',
      startingBalance: 25000,
      leverage: '1:500',
      createdAt: now,
      guardrails: { enabled: true, maxDailyDrawdownPct: 4, maxTotalDrawdownPct: 8, maxTradesPerDay: 4, maxRiskPerTradePct: 1.5 },
    },
    {
      id: DEMO_PROP_ID,
      name: 'Prop Firm Challenge',
      broker: 'Evaluation Firm',
      type: 'Prop Firm',
      currency: 'USD',
      startingBalance: 10000,
      leverage: '1:100',
      createdAt: now,
      guardrails: { enabled: true, maxDailyDrawdownPct: 3, maxTotalDrawdownPct: 6, maxTradesPerDay: 3, maxRiskPerTradePct: 1 },
    },
  ];
}

interface MarketSpec {
  base: number;
  sl: number;
  digits: number;
  targetR: number;
}

const MARKETS: Record<string, MarketSpec> = {
  EURUSD: { base: 1.0865, sl: 0.0028, digits: 5, targetR: 2.0 },
  GBPUSD: { base: 1.272, sl: 0.0032, digits: 5, targetR: 2.0 },
  USDJPY: { base: 155.4, sl: 0.28, digits: 3, targetR: 2.0 },
  XAUUSD: { base: 2652, sl: 4.8, digits: 2, targetR: 2.2 },
  AUDUSD: { base: 0.659, sl: 0.0022, digits: 5, targetR: 1.8 },
  USDCAD: { base: 1.398, sl: 0.0026, digits: 5, targetR: 2.0 },
  NZDUSD: { base: 0.588, sl: 0.002, digits: 5, targetR: 1.8 },
  GBPJPY: { base: 197.6, sl: 0.36, digits: 3, targetR: 2.2 },
};

interface DemoTradeSpec {
  accountId: string;
  /** 0 = most recent completed weekday */
  slot: number;
  hour: number;
  minute: number;
  symbol: string;
  side: Side;
  setup: string;
  mistake: string;
  r: number;
  riskPct: number;
  holdMin: number;
  mood: Mood;
  swap?: number;
}

const LIVE_SPECS: Omit<DemoTradeSpec, 'accountId'>[] = [
  { slot: 0, hour: 9, minute: 15, symbol: 'EURUSD', side: 'BUY', setup: 'london_sweep', mistake: '', r: 2.1, riskPct: 0.9, holdMin: 165, mood: 'Calm' },
  { slot: 1, hour: 15, minute: 40, symbol: 'GBPUSD', side: 'SELL', setup: 'ny_reversal', mistake: '', r: -1.0, riskPct: 0.8, holdMin: 75, mood: 'Calm' },
  { slot: 2, hour: 8, minute: 5, symbol: 'XAUUSD', side: 'BUY', setup: 'london_sweep', mistake: '', r: 1.8, riskPct: 0.8, holdMin: 130, mood: 'Calm' },
  { slot: 3, hour: 19, minute: 10, symbol: 'EURUSD', side: 'SELL', setup: 'ny_reversal', mistake: 'early_exit', r: 0.6, riskPct: 0.7, holdMin: 35, mood: 'Rushed' },
  { slot: 4, hour: 6, minute: 45, symbol: 'AUDUSD', side: 'BUY', setup: 'asian_breakout', mistake: '', r: -0.9, riskPct: 0.8, holdMin: 160, mood: 'Calm' },
  { slot: 5, hour: 10, minute: 20, symbol: 'GBPJPY', side: 'BUY', setup: 'london_sweep', mistake: '', r: 2.4, riskPct: 0.7, holdMin: 220, mood: 'Calm' },
  { slot: 6, hour: 14, minute: 30, symbol: 'USDJPY', side: 'SELL', setup: 'ny_reversal', mistake: '', r: 1.3, riskPct: 0.9, holdMin: 95, mood: 'Calm' },
  { slot: 7, hour: 17, minute: 25, symbol: 'EURUSD', side: 'BUY', setup: 'ny_reversal', mistake: 'fomo', r: -1.1, riskPct: 1.2, holdMin: 22, mood: 'Rushed' },
  { slot: 8, hour: 8, minute: 50, symbol: 'GBPUSD', side: 'BUY', setup: 'trend_pullback', mistake: '', r: 1.6, riskPct: 0.9, holdMin: 190, mood: 'Calm' },
  { slot: 9, hour: 12, minute: 15, symbol: 'XAUUSD', side: 'SELL', setup: 'range_fade', mistake: '', r: 0.9, riskPct: 0.6, holdMin: 50, mood: 'Calm' },
  { slot: 10, hour: 16, minute: 40, symbol: 'EURUSD', side: 'SELL', setup: 'ny_reversal', mistake: '', r: -1.0, riskPct: 0.9, holdMin: 65, mood: 'Calm' },
  { slot: 11, hour: 9, minute: 35, symbol: 'AUDUSD', side: 'SELL', setup: 'london_sweep', mistake: '', r: 1.9, riskPct: 0.8, holdMin: 140, mood: 'Calm' },
  { slot: 12, hour: 6, minute: 20, symbol: 'NZDUSD', side: 'BUY', setup: 'asian_breakout', mistake: '', r: -0.8, riskPct: 0.7, holdMin: 170, mood: 'Hesitant' },
  { slot: 13, hour: 15, minute: 5, symbol: 'GBPUSD', side: 'SELL', setup: 'trend_pullback', mistake: 'chased_entry', r: -1.3, riskPct: 1.1, holdMin: 30, mood: 'Rushed' },
  { slot: 13, hour: 18, minute: 20, symbol: 'GBPUSD', side: 'SELL', setup: 'ny_reversal', mistake: 'revenge_trade', r: -1.0, riskPct: 1.3, holdMin: 45, mood: 'Tilted' },
  { slot: 15, hour: 10, minute: 10, symbol: 'XAUUSD', side: 'BUY', setup: 'london_sweep', mistake: '', r: 2.2, riskPct: 0.9, holdMin: 155, mood: 'Calm' },
  { slot: 16, hour: 17, minute: 5, symbol: 'USDCAD', side: 'SELL', setup: 'ny_reversal', mistake: 'moved_stop', r: -1.4, riskPct: 1.0, holdMin: 80, mood: 'Hesitant' },
  { slot: 18, hour: 8, minute: 30, symbol: 'EURUSD', side: 'BUY', setup: 'trend_pullback', mistake: '', r: 1.4, riskPct: 0.9, holdMin: 185, mood: 'Calm' },
  { slot: 19, hour: 13, minute: 45, symbol: 'GBPJPY', side: 'SELL', setup: 'range_fade', mistake: '', r: -1.0, riskPct: 0.8, holdMin: 70, mood: 'Calm' },
  { slot: 20, hour: 9, minute: 5, symbol: 'GBPUSD', side: 'BUY', setup: 'london_sweep', mistake: '', r: 2.0, riskPct: 0.9, holdMin: 160, mood: 'Calm' },
];

const PROP_SPECS: Omit<DemoTradeSpec, 'accountId'>[] = [
  { slot: 0, hour: 9, minute: 20, symbol: 'EURUSD', side: 'BUY', setup: 'london_sweep', mistake: '', r: 1.7, riskPct: 0.9, holdMin: 140, mood: 'Calm' },
  { slot: 1, hour: 16, minute: 10, symbol: 'GBPUSD', side: 'SELL', setup: 'ny_reversal', mistake: '', r: -1.0, riskPct: 0.9, holdMin: 60, mood: 'Calm' },
  { slot: 2, hour: 8, minute: 40, symbol: 'XAUUSD', side: 'BUY', setup: 'london_sweep', mistake: '', r: 1.5, riskPct: 0.9, holdMin: 110, mood: 'Calm' },
  { slot: 3, hour: 14, minute: 5, symbol: 'EURUSD', side: 'SELL', setup: 'ny_reversal', mistake: 'fomo', r: -1.0, riskPct: 1.8, holdMin: 25, mood: 'Rushed' },
  { slot: 3, hour: 15, minute: 20, symbol: 'GBPUSD', side: 'SELL', setup: 'trend_pullback', mistake: 'chased_entry', r: -1.0, riskPct: 1.5, holdMin: 35, mood: 'Rushed' },
  { slot: 3, hour: 16, minute: 35, symbol: 'EURUSD', side: 'SELL', setup: 'ny_reversal', mistake: 'revenge_trade', r: -1.0, riskPct: 1.6, holdMin: 40, mood: 'Tilted' },
  { slot: 3, hour: 17, minute: 50, symbol: 'XAUUSD', side: 'BUY', setup: 'ny_reversal', mistake: '', r: 0.5, riskPct: 0.8, holdMin: 45, mood: 'Hesitant' },
  { slot: 4, hour: 10, minute: 15, symbol: 'USDJPY', side: 'BUY', setup: 'trend_pullback', mistake: '', r: -1.0, riskPct: 0.8, holdMin: 85, mood: 'Calm' },
  { slot: 5, hour: 18, minute: 0, symbol: 'GBPJPY', side: 'SELL', setup: 'ny_reversal', mistake: '', r: -1.0, riskPct: 0.9, holdMin: 55, mood: 'Calm' },
  { slot: 6, hour: 9, minute: 40, symbol: 'AUDUSD', side: 'BUY', setup: 'london_sweep', mistake: '', r: 1.4, riskPct: 0.8, holdMin: 120, mood: 'Calm' },
];

function frac(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function completedWeekdays(tz: string, count: number): string[] {
  const today = todayKey(tz);
  const days: string[] = [];
  let offset = 1;
  while (days.length < count && offset < 160) {
    const key = addDaysKey(today, -offset);
    const dow = weekdayOfDayKey(key);
    if (dow !== 0 && dow !== 6) days.push(key);
    offset++;
  }
  return days;
}

function buildSampleTrade(spec: DemoTradeSpec, account: Account, dayKey: string, index: number, tz: string): Trade {
  const market = MARKETS[spec.symbol] ?? { base: 1.1, sl: 0.003, digits: 5, targetR: 2 };
  const dir = spec.side === 'BUY' ? 1 : -1;
  const drift = (frac(index + 3) - 0.5) * market.sl * 0.6;
  const entry = round(market.base + drift, market.digits);
  const initialSl = round(entry - dir * market.sl, market.digits);
  const takeProfit = round(entry + dir * market.targetR * market.sl, market.digits);
  const exit = round(entry + dir * spec.r * market.sl, market.digits);

  const riskBudget = (account.startingBalance * spec.riskPct) / 100;
  const perLotRaw = market.sl * contractSizeFor(spec.symbol);
  const perLot = quoteToAccount(perLotRaw, spec.symbol, entry, account.currency);
  const lots = round(Math.max(0.01, riskBudget / Math.max(perLot, 0.0001)), 2);

  const gross = estimateGrossPnl(spec.symbol, spec.side, lots, entry, exit, account.currency);
  const commission = -round(lots * 7 * (spec.symbol.startsWith('XAU') ? 1 : 1), 2);
  const swap = spec.swap ?? 0;
  const pnlNet = round(gross + commission + swap, 2);

  const openTime = zonedDateTimeToIso(dayKey, `${pad2(spec.hour)}:${pad2(spec.minute)}`, tz) ?? new Date().toISOString();
  const closeTime = new Date(new Date(openTime).getTime() + spec.holdMin * 60000).toISOString();

  const riskAbs = Math.abs(riskBudget);
  let mae: number;
  let mfe: number;
  if (pnlNet >= 0) {
    mae = round(riskAbs * (0.15 + frac(index + 11) * 0.55), 2);
    mfe = round(Math.max(gross, riskAbs * 0.6) + riskAbs * (0.05 + frac(index + 17) * 0.35), 2);
  } else {
    mae = round(Math.max(Math.abs(gross), riskAbs * (0.85 + frac(index + 11) * 0.5)), 2);
    mfe = round(riskAbs * (0.08 + frac(index + 17) * 0.55), 2);
  }

  const idPrefix = spec.accountId === DEMO_PROP_ID ? 'DEMO-PROP' : 'DEMO-LIVE';
  const id = `${idPrefix}-${String(index + 1).padStart(3, '0')}`;

  const notes = buildSampleNotes(spec);
  const rules: Record<string, boolean> = {
    followed_bias: true,
    risk_within_limit: spec.riskPct <= account.guardrails.maxRiskPerTradePct,
    waited_confirmation: !['fomo', 'chased_entry'].includes(spec.mistake),
    no_revenge: spec.mistake !== 'revenge_trade',
    journaled_before: spec.mistake !== 'fomo',
  };

  const raw: Record<string, string> = {
    trade_id: id,
    symbol: spec.symbol,
    side: spec.side,
    lots: String(lots),
    open_time: openTime,
    close_time: closeTime,
    entry_price: String(entry),
    initial_sl: String(initialSl),
    take_profit: String(takeProfit),
    exit_price: String(exit),
    commission: String(commission),
    swap: String(swap),
    pnl_net: String(pnlNet),
    setup_tag: spec.setup,
    mistake_tag: spec.mistake || 'none',
    mae: String(mae),
    mfe: String(mfe),
  };

  return {
    id,
    accountId: spec.accountId,
    symbol: spec.symbol,
    rawSymbol: spec.symbol,
    side: spec.side,
    lots,
    openTime,
    closeTime,
    entryPrice: entry,
    exitPrice: exit,
    initialSl,
    takeProfit,
    commission,
    swap,
    pnlNet,
    setupTag: spec.setup,
    mistakeTag: spec.mistake,
    mae,
    mfe,
    raw,
    rawRows: [raw],
    source: 'sample',
    notes,
    mood: spec.mood,
    rules,
    screenshots: [],
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
}

let sampleStamp = '';
function nowIso(): string {
  if (!sampleStamp) sampleStamp = new Date().toISOString();
  return sampleStamp;
}

function buildSampleNotes(spec: Omit<DemoTradeSpec, 'accountId'>): Trade['notes'] {
  const whyBySetup: Record<string, string> = {
    london_sweep: 'Price swept the Asian range high, then reclaimed it on the M5 close. I entered on the first pullback with the stop beyond the wick.',
    ny_reversal: 'New York made a second push that failed to take out the session extreme. I waited for the M5 close back through VWAP before entering.',
    asian_breakout: 'The Asian range was compressed. Price broke and closed above the range, then retested it. I entered on the retest.',
    trend_pullback: 'H1 was clearly trending. Price pulled back into the 20 EMA and printed a rejection candle, so I joined in the trend direction.',
    range_fade: 'Price tested the top of a well-tested range and left a long upper wick. I faded the edge with a stop beyond the wick.',
  };
  const feltByMood: Record<Mood, string> = {
    Calm: 'Patient. I had a written plan and let the trade reach the target without touching the stop.',
    Rushed: 'I felt the move leaving without me. My breathing was short and I clicked before the candle closed.',
    Hesitant: 'I second-guessed the setup and managed the position from fear instead of the plan.',
    Tilted: 'I wanted the money back from the earlier loss and took a trade that was not in my playbook.',
  };
  const differentlyByMistake: Record<string, string> = {
    '': 'Nothing major. Keep the same process and review the screenshot at the weekend.',
    early_exit: 'Stick to the planned target or trail behind structure, not behind my feelings.',
    fomo: 'If I miss the first entry, I wait for the retest. No chasing a candle that has already moved 1R.',
    chased_entry: 'Only enter at the level in my plan. If price is more than 10 pips past it, the trade is gone.',
    revenge_trade: 'After a loss, stand up for ten minutes. No new trade on the same pair in the same session.',
    moved_stop: 'Never widen the stop. If the level fails, the idea is wrong and I take the small loss.',
  };
  return {
    why: whyBySetup[spec.setup] ?? 'Followed my written plan for this session.',
    felt: feltByMood[spec.mood] ?? '',
    differently: differentlyByMistake[spec.mistake] ?? 'Follow the plan and review the execution at the weekend.',
  };
}

export interface SampleData {
  accounts: Account[];
  trades: Trade[];
  dailyJournals: Record<string, DailyJournal>;
  weeklyJournals: Record<string, WeeklyJournal>;
}

export function buildSampleData(tz: string, now = new Date().toISOString()): SampleData {
  sampleStamp = now;
  const accounts = sampleAccounts(now);
  const live = accounts[0];
  const prop = accounts[1];
  const days = completedWeekdays(tz, 26);

  const trades: Trade[] = [];
  [...LIVE_SPECS.map((s) => ({ ...s, accountId: DEMO_LIVE_ID })), ...PROP_SPECS.map((s) => ({ ...s, accountId: DEMO_PROP_ID }))].forEach(
    (spec, i) => {
      const account = spec.accountId === DEMO_PROP_ID ? prop : live;
      const day = days[Math.min(spec.slot, days.length - 1)];
      if (!day) return;
      trades.push(buildSampleTrade(spec, account, day, i, tz));
    },
  );

  // Deterministic chronological order and sequential IDs per account.
  trades.sort((a, b) => new Date(a.openTime).getTime() - new Date(b.openTime).getTime());
  const counters: Record<string, number> = {};
  trades.forEach((t) => {
    counters[t.accountId] = (counters[t.accountId] ?? 0) + 1;
    const prefix = t.accountId === DEMO_PROP_ID ? 'DEMO-PROP' : 'DEMO-LIVE';
    const newId = `${prefix}-${String(counters[t.accountId]).padStart(3, '0')}`;
    const oldId = t.id;
    t.id = newId;
    const raw = { ...t.raw, trade_id: newId };
    t.raw = raw;
    t.rawRows = [raw];
    t.importId = undefined;
    void oldId;
  });

  const dailyJournals: Record<string, DailyJournal> = {};
  const tradeDay = (accountId: string, slot: number) =>
    dayKeyOf(trades.find((t) => t.accountId === accountId && t.id.endsWith(String(slot + 1).padStart(3, '0')))?.closeTime ?? new Date().toISOString(), tz);

  const latestLiveDay = dayKeyOf(trades.filter((t) => t.accountId === DEMO_LIVE_ID).slice(-1)[0]?.closeTime ?? new Date().toISOString(), tz);
  const latestPropDay = dayKeyOf(trades.filter((t) => t.accountId === DEMO_PROP_ID).slice(-1)[0]?.closeTime ?? new Date().toISOString(), tz);
  void tradeDay;

  dailyJournals[latestLiveDay] = {
    dateKey: latestLiveDay,
    preMarketPlan:
      'Bias: mild risk-on into London. Watch EURUSD around the Asian range high (1.0875–1.0880) for a sweep-and-reclaim. Max two setups today, 0.9% risk each. No trades in the first five minutes of the open.',
    newsEvents: 'EU final services PMI at 09:00 local. No US tier-1 data on the calendar.',
    postMarketReflection:
      'The London sweep played out exactly as planned. I waited for the reclaim close and the first pullback instead of chasing the initial spike. This is the version of my trading I want to repeat: one setup, written plan, no screen time after the trade closed.',
    disciplineRating: 5,
    moodRating: 4,
    updatedAt: now,
  };

  dailyJournals[latestPropDay] = {
    dateKey: latestPropDay,
    preMarketPlan: 'Challenge account is up slightly. Keep risk at 0.8–0.9% per trade. If a loss comes, stop for the session.',
    newsEvents: 'US jobless claims at 15:30 local.',
    postMarketReflection:
      'Good recovery after a difficult patch. The AUDUSD London sweep was clean and I did not revenge trade after the earlier losses. Still need to keep risk below 1% on every challenge trade.',
    disciplineRating: 4,
    moodRating: 3,
    updatedAt: now,
  };

  const currentWeek = weekStartKey(todayKey(tz));
  const weeklyJournals: Record<string, WeeklyJournal> = {
    [currentWeek]: {
      weekStartKey: currentWeek,
      focus: 'Trade only A+ London sweeps and NY reversals. Max three trades per day. No entries without a written invalidation level.',
      review:
        'London sweeps carried the week. The live account stayed green, but the challenge account gave back too much on one afternoon with four trades and oversized risk. FOMO and revenge entries remain the main leak.',
      lessons: 'The edge is in the first clean pullback, not in the third attempt. When a loss triggers the urge to “win it back”, the session is over.',
      disciplineRating: 4,
      updatedAt: now,
    },
  };

  return { accounts, trades, dailyJournals, weeklyJournals };
}

export function sampleEquity(trades: DerivedTrade[], startingBalance: number): number {
  return round(startingBalance + trades.reduce((s, t) => s + t.pnlNet, 0), 2);
}
