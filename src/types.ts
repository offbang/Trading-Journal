export type PageId =
  | 'overview'
  | 'calendar'
  | 'analytics'
  | 'trades'
  | 'journal'
  | 'playbook'
  | 'reports'
  | 'settings';

export type MetricMode = 'currency' | 'percent' | 'r';
export type Side = 'BUY' | 'SELL';
export type Theme = 'dark' | 'light';
export type Session = 'Asian' | 'London' | 'Overlap' | 'New York';
export type Mood = 'Calm' | 'Rushed' | 'Hesitant' | 'Tilted';
export type AccountType = 'Live' | 'Demo' | 'Prop Firm';
export type ScreenshotKind = 'before' | 'after';
export type DateRangePreset = 'all' | '7d' | '30d' | '90d' | 'mtd' | 'ytd' | 'custom';

export interface Screenshot {
  id: string;
  kind: ScreenshotKind;
  url: string;
  caption?: string;
}

export interface TradeNotes {
  why: string;
  felt: string;
  differently: string;
}

export interface Guardrails {
  enabled: boolean;
  maxDailyDrawdownPct: number;
  maxTotalDrawdownPct: number;
  maxTradesPerDay: number;
  maxRiskPerTradePct: number;
}

export interface Account {
  id: string;
  name: string;
  broker: string;
  type: AccountType;
  currency: string;
  startingBalance: number;
  leverage: string;
  createdAt: string;
  guardrails: Guardrails;
}

export interface Trade {
  /** Broker / CSV trade id. Unique inside one account. */
  id: string;
  accountId: string;
  symbol: string;
  rawSymbol: string;
  side: Side;
  lots: number;
  openTime: string;
  closeTime: string;
  entryPrice: number;
  exitPrice: number;
  initialSl: number | null;
  takeProfit: number | null;
  commission: number;
  swap: number;
  pnlNet: number;
  setupTag: string;
  mistakeTag: string;
  mae: number | null;
  mfe: number | null;
  positionId?: string;
  /** First raw CSV row, kept immutable for audit. */
  raw: Record<string, string>;
  /** All raw rows merged into this position. */
  rawRows: Record<string, string>[];
  source: 'csv' | 'manual' | 'sample';
  importId?: string;
  notes: TradeNotes;
  mood: Mood | null;
  rules: Record<string, boolean>;
  screenshots: Screenshot[];
  createdAt: string;
  updatedAt: string;
}

export interface DerivedTrade extends Trade {
  grossPnl: number;
  riskAmount: number | null;
  plannedR: number | null;
  realizedR: number | null;
  durationMin: number;
  session: Session;
  /** Local date (profile timezone) of close time. P&L is booked on this day. */
  dayKey: string;
  openDayKey: string;
  /** Local hour of open time. */
  hour: number;
  /** 0 = Sunday … 6 = Saturday, from dayKey. */
  weekday: number;
  accountName: string;
  accountCurrency: string;
}

export interface Playbook {
  id: string;
  name: string;
  description: string;
  entryRules: string[];
  invalidation: string;
  marketConditions: string;
  timeframes: string[];
  examples: string[];
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface DailyJournal {
  dateKey: string;
  preMarketPlan: string;
  newsEvents: string;
  postMarketReflection: string;
  disciplineRating: number;
  moodRating: number;
  updatedAt: string;
}

export interface WeeklyJournal {
  weekStartKey: string;
  focus: string;
  review: string;
  lessons: string;
  disciplineRating: number;
  updatedAt: string;
}

export interface ImportRecord {
  id: string;
  accountId: string;
  fileName: string;
  source: 'csv' | 'paste';
  importedAt: string;
  rowCount: number;
  importedCount: number;
  mergedCount: number;
  duplicateCount: number;
  skippedCount: number;
  addedTrades: { accountId: string; id: string }[];
  /** Snapshots of existing trades as they were before merged fills were applied. */
  updatedTradesBefore: Trade[];
  undone: boolean;
  undoneAt?: string;
}

export interface RuleDef {
  id: string;
  label: string;
  builtIn?: boolean;
}

export interface Profile {
  name: string;
  baseCurrency: string;
  timezone: string;
  metricMode: MetricMode;
  theme: Theme;
  hasOnboarded: boolean;
  tourCompleted: boolean;
  rules: RuleDef[];
}

export interface WorkspaceState {
  version: number;
  profile: Profile;
  accounts: Account[];
  trades: Trade[];
  playbooks: Playbook[];
  dailyJournals: Record<string, DailyJournal>;
  weeklyJournals: Record<string, WeeklyJournal>;
  imports: ImportRecord[];
  sampleLoaded: boolean;
}

export interface Filters {
  dateRange: DateRangePreset;
  from: string;
  to: string;
  accountId: string;
  symbol: string;
  side: 'all' | Side;
  session: 'all' | Session;
  setupTag: string;
  mistakeTag: string;
  /** Optional drill-down filters set by clicking charts. */
  weekday: string;
  hour: string;
}

export type InsightTone = 'edge' | 'leak' | 'timing' | 'neutral';

export interface Insight {
  tone: InsightTone;
  title: string;
  text: string;
}

export interface GroupStat {
  key: string;
  label: string;
  count: number;
  wins: number;
  losses: number;
  winRate: number;
  netPnl: number;
  grossWins: number;
  grossLosses: number;
  profitFactor: number | null;
  totalR: number;
  avgR: number | null;
  avgPnl: number;
}

export type GuardrailAlertType = 'daily-dd' | 'total-dd' | 'max-trades' | 'risk-per-trade';

export interface GuardrailAlert {
  id: string;
  type: GuardrailAlertType;
  accountId: string;
  accountName: string;
  dayKey: string;
  title: string;
  detail: string;
  valuePct?: number;
  limitPct?: number;
  tradeId?: string;
  tradeKey?: string;
  symbol?: string;
}

export interface MistakeCost {
  tag: string;
  label: string;
  count: number;
  netPnl: number;
  avgPnl: number;
  cost: number;
  lossSharePct: number;
  worstPnl: number;
  worstTradeKey: string;
}

export interface RuleAdherence {
  checked: number;
  total: number;
  pct: number | null;
  tradesWithChecklist: number;
}

export interface EquityPoint {
  index: number;
  time: string;
  label: string;
  fullLabel: string;
  balance: number;
  cumPnl: number;
  cumR: number;
  dd: number;
  ddPct: number;
  pnl: number;
  tradeKey?: string;
  symbol?: string;
}

export interface DrawdownSummary {
  points: EquityPoint[];
  maxDrawdown: number;
  maxDrawdownPct: number;
  peakToTroughMs: number;
  longestRecoveryMs: number;
  currentDrawdown: number;
  currentDrawdownPct: number;
  recoveryFactor: number | null;
  maxDdTroughDay: string | null;
}
