import type { MetricMode, Session, Side, Theme } from '../types';

/* ------------------------------------------------------------------ */
/* Tags                                                                */
/* ------------------------------------------------------------------ */

export const NO_TAG_VALUES = new Set(['', 'none', 'no', 'na', 'n/a', 'null', '-', '—', 'untagged']);

export function normalizeTag(raw: string | null | undefined): string {
  if (!raw) return '';
  const first = String(raw).split(/[;,|]/)[0] ?? '';
  const tag = first
    .trim()
    .toLowerCase()
    .replace(/^#/, '')
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  if (NO_TAG_VALUES.has(tag)) return '';
  return tag;
}

export function hasMistakeTag(tag: string | null | undefined): boolean {
  return !NO_TAG_VALUES.has((tag ?? '').trim().toLowerCase());
}

const TAG_LABELS: Record<string, string> = {
  london_sweep: 'London Sweep',
  ny_reversal: 'NY Reversal',
  asian_breakout: 'Asian Breakout',
  trend_pullback: 'Trend Pullback',
  range_fade: 'Range Fade',
  news_momentum: 'News Momentum',
  fomo: 'FOMO',
  moved_stop: 'Moved Stop',
  early_exit: 'Early Exit',
  revenge_trade: 'Revenge Trade',
  overleveraged: 'Overleveraged',
  chased_entry: 'Chased Entry',
  overtrading: 'Overtrading',
  no_stop: 'No Stop',
  hesitating: 'Hesitating',
  none: 'No mistake',
};

export function tagLabel(tag: string | null | undefined): string {
  if (!tag) return 'Untagged';
  const key = tag.trim().toLowerCase();
  if (TAG_LABELS[key]) return TAG_LABELS[key];
  return key
    .split('_')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function setupLabel(tag: string | null | undefined): string {
  if (!tag) return 'Untagged setup';
  return tagLabel(tag);
}

export function mistakeLabel(tag: string | null | undefined): string {
  if (!hasMistakeTag(tag)) return 'No mistake';
  return tagLabel(tag);
}

/* ------------------------------------------------------------------ */
/* Symbols                                                             */
/* ------------------------------------------------------------------ */

const BROKER_SUFFIXES = [
  'pro', 'raw', 'ecn', 'std', 'standard', 'micro', 'mini', 'prime', 'zero', 'cent', 'cash', 'spot', 'm', 'i', 'r', 'c', 'z', '5',
];

/**
 * Turn broker-specific symbols into a clean instrument name.
 * EURUSD.pro -> EURUSD, XAUUSDm -> XAUUSD, GBPJPY-5 -> GBPJPY.
 * The untouched value is always kept in Trade.rawSymbol.
 */
export function cleanSymbol(raw: string | null | undefined): string {
  let s = String(raw ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if (!s) return '';
  // Remove common prefixes / suffixes in a loop, e.g. EURUSD.pro.m
  for (let pass = 0; pass < 3; pass++) {
    const before = s;
    const match = s.match(/^(.+?)[._\-#]([A-Z0-9]+)$/);
    if (match) {
      const suffix = match[2].toLowerCase();
      if (BROKER_SUFFIXES.includes(suffix) || /^\d+$/.test(suffix)) {
        s = match[1];
      }
    }
    // MT4/MT5 style trailing letter suffixes: EURUSDm, GBPUSDi, XAUUSDc
    if (/^[A-Z]{6}[MICRZ]$/.test(s)) s = s.slice(0, 6);
    if (/^(XAU|XAG)USD[MICRZ]$/.test(s)) s = s.slice(0, 6);
    if (s === before) break;
  }
  return s;
}

export function isMetal(symbol: string): boolean {
  return /^(XAU|XAG|XPT|XPD)/.test(symbol);
}

export function isForexPair(symbol: string): boolean {
  return /^[A-Z]{6}$/.test(symbol) && !isMetal(symbol);
}

export function displaySymbol(symbol: string): string {
  if (/^[A-Z]{6}$/.test(symbol) && !isMetal(symbol)) return `${symbol.slice(0, 3)}/${symbol.slice(3)}`;
  return symbol;
}

/* ------------------------------------------------------------------ */
/* Numbers                                                             */
/* ------------------------------------------------------------------ */

export function parseNumber(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (raw === null || raw === undefined) return null;
  let s = String(raw).trim();
  if (!s || s === '-' || s === '—') return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s
    .replace(/\u00a0/g, '')
    .replace(/\s/g, '')
    .replace(/[A-Za-z$€£¥₹₽]/g, '')
    .replace(/'/g, '');
  if (s.endsWith('-')) {
    negative = true;
    s = s.slice(0, -1);
  }
  const hasDot = s.includes('.');
  const hasComma = s.includes(',');
  if (hasDot && hasComma) {
    // Assume the last separator is the decimal one.
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = s.split(',');
    if (parts.length > 2) {
      s = parts.join('');
    } else {
      const decimals = parts[1].length;
      const intPart = parts[0].replace(/^[-+]/, '');
      // "1,08420" or "0,50" are decimal commas; "1,234" is a thousands separator.
      if (decimals === 3 && intPart !== '0' && intPart !== '') s = parts.join('');
      else s = parts.join('.');
    }
  }
  if (s === '' || s === '.' || s === '-') return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return negative ? -Math.abs(n) : n;
}

export function round(n: number, digits = 2): number {
  const p = 10 ** digits;
  return Math.round((n + Number.EPSILON) * p) / p;
}

export function formatNumber(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function currencySymbol(currency: string): string {
  try {
    const parts = new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value ?? currency;
  } catch {
    return currency;
  }
}

export function money(
  value: number | null | undefined,
  currency = 'USD',
  opts: { signed?: boolean; decimals?: number; compact?: boolean } = {},
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const digits = opts.decimals ?? (currency === 'JPY' ? 0 : 2);
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : opts.signed && value > 0 ? '+' : '';
  if (opts.compact && abs >= 10000) {
    return `${sign}${currencySymbol(currency)}${(abs / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}k`;
  }
  try {
    const formatted = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(abs);
    return `${sign}${formatted}`;
  } catch {
    return `${sign}${currencySymbol(currency)}${formatNumber(abs, digits)}`;
  }
}

export function formatPrice(value: number | null | undefined, symbol = ''): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  let digits = 2;
  if (abs < 10) digits = 5;
  else if (abs < 1000) digits = 3;
  else digits = 2;
  if (isMetal(symbol) && abs >= 500) digits = 2;
  if (/^[A-Z]{6}$/.test(symbol) && symbol.endsWith('JPY')) digits = 3;
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatPercent(value: number | null | undefined, digits = 1, signed = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = value < 0 ? '−' : signed && value > 0 ? '+' : '';
  return `${sign}${Math.abs(value).toFixed(digits)}%`;
}

export function formatR(value: number | null | undefined, opts: { signed?: boolean; digits?: number } = {}): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const digits = opts.digits ?? 2;
  const sign = value < 0 ? '−' : opts.signed && value > 0 ? '+' : '';
  return `${sign}${Math.abs(value).toFixed(digits)}R`;
}

export function formatCompact(value: number, currency = 'USD', mode: MetricMode = 'currency'): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (mode === 'currency') {
    const sym = currencySymbol(currency);
    if (abs >= 1_000_000) return `${sign}${sym}${(abs / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${sign}${sym}${(abs / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
    return `${sign}${sym}${abs.toFixed(abs < 10 ? 2 : 0)}`;
  }
  if (mode === 'percent') {
    if (abs >= 100) return `${sign}${abs.toFixed(0)}%`;
    return `${sign}${abs.toFixed(1)}%`;
  }
  if (abs >= 100) return `${sign}${abs.toFixed(0)}R`;
  return `${sign}${abs.toFixed(1)}R`;
}

/**
 * Format a money value in the preferred metric mode.
 * baseCapital converts $ to % of starting capital.
 */
export function formatMetric(
  currencyValue: number,
  rValue: number | null,
  baseCapital: number,
  mode: MetricMode,
  currency = 'USD',
  opts: { signed?: boolean; decimals?: number; compact?: boolean } = {},
): string {
  if (mode === 'currency') return money(currencyValue, currency, opts);
  if (mode === 'percent') {
    const pct = baseCapital > 0 ? (currencyValue / baseCapital) * 100 : 0;
    const sign = pct < 0 ? '−' : opts.signed && pct > 0 ? '+' : '';
    return `${sign}${Math.abs(pct).toFixed(opts.decimals ?? 2)}%`;
  }
  if (rValue === null || rValue === undefined || !Number.isFinite(rValue)) return '—';
  return formatR(rValue, { signed: opts.signed, digits: opts.decimals ?? 2 });
}

export const METRIC_LABELS: Record<MetricMode, string> = {
  currency: 'Net P&L',
  percent: 'Return on starting capital',
  r: 'R-multiple',
};

/* ------------------------------------------------------------------ */
/* Duration                                                            */
/* ------------------------------------------------------------------ */

export function formatDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return '—';
  if (minutes < 1) return '<1m';
  const total = Math.round(minutes);
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const mins = total % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, '0')}m`;
  return `${mins}m`;
}

export function formatDurationTick(minutes: number): string {
  if (minutes <= 0) return '0';
  if (minutes < 60) return `${Math.round(minutes)}m`;
  if (minutes < 1440) return `${(minutes / 60).toFixed(minutes % 60 === 0 ? 0 : 1)}h`;
  return `${(minutes / 1440).toFixed(1)}d`;
}

export function formatSpan(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms <= 0) return '—';
  const hours = ms / 3_600_000;
  if (hours < 1) return `${Math.max(1, Math.round(ms / 60_000))}m`;
  if (hours < 24) {
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  const days = Math.floor(hours / 24);
  const rem = Math.round(hours - days * 24);
  return rem > 0 ? `${days}d ${rem}h` : `${days}d`;
}

/* ------------------------------------------------------------------ */
/* Timezone helpers                                                    */
/* ------------------------------------------------------------------ */

const partsFormatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(tz: string): Intl.DateTimeFormat {
  let f = partsFormatterCache.get(tz);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      });
    } catch {
      f = partsFormatter('UTC');
    }
    partsFormatterCache.set(tz, f);
  }
  return f;
}

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function getZonedParts(input: string | number | Date, tz: string): ZonedParts {
  const date = input instanceof Date ? input : new Date(input);
  const parts = partsFormatter(tz).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour') % 24,
    minute: get('minute'),
    second: get('second'),
  };
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** YYYY-MM-DD in the given timezone. */
export function dayKeyOf(input: string | number | Date, tz: string): string {
  const p = getZonedParts(input, tz);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

export function todayKey(tz: string): string {
  return dayKeyOf(new Date(), tz);
}

export function monthKeyOfDayKey(dayKey: string): string {
  return dayKey.slice(0, 7);
}

export function weekdayOfDayKey(dayKey: string): number {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay();
}

export function addDaysKey(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

/** Monday-based week start (YYYY-MM-DD) for a day key. */
export function weekStartKey(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const dow = dt.getUTCDay(); // 0 Sun
  const diff = dow === 0 ? -6 : 1 - dow;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function weekEndKey(startKey: string): string {
  return addDaysKey(startKey, 6);
}

export function isoWeekNumber(dayKey: string): number {
  const [y, m, d] = dayKey.split('-').map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Format a day key without timezone drift (it is already a local calendar date). */
export function formatDayKey(dayKey: string, style: 'long' | 'medium' | 'short' | 'weekday' = 'medium'): string {
  if (!dayKey) return '—';
  const [y, m, d] = dayKey.split('-').map(Number);
  if (!y || !m || !d) return dayKey;
  const dow = weekdayOfDayKey(dayKey);
  if (style === 'long') return `${WEEKDAYS[dow]}, ${d} ${MONTHS[m - 1]} ${y}`;
  if (style === 'medium') return `${d} ${MONTHS_SHORT[m - 1]} ${y}`;
  if (style === 'short') return `${d} ${MONTHS_SHORT[m - 1]}`;
  return WEEKDAYS[dow];
}

export function formatMonthKey(monthKey: string, style: 'long' | 'short' = 'long'): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return style === 'long' ? `${MONTHS[m - 1]} ${y}` : `${MONTHS_SHORT[m - 1]} ${String(y).slice(2)}`;
}

export function weekdayName(dow: number, short = true): string {
  return (short ? WEEKDAYS_SHORT : WEEKDAYS)[((dow % 7) + 7) % 7];
}

export function monthShort(month: number): string {
  return MONTHS_SHORT[Math.max(0, Math.min(11, month - 1))];
}

export function formatDateTime(iso: string | null | undefined, tz: string, opts: { seconds?: boolean; year?: boolean } = {}): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      day: '2-digit',
      month: 'short',
      ...(opts.year === false ? {} : { year: 'numeric' }),
      hour: '2-digit',
      minute: '2-digit',
      ...(opts.seconds ? { second: '2-digit' } : {}),
      hourCycle: 'h23',
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function formatTime(iso: string | null | undefined, tz: string, opts: { seconds?: boolean } = {}): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      ...(opts.seconds ? { second: '2-digit' } : {}),
      hourCycle: 'h23',
    }).format(d);
  } catch {
    return d.toISOString().slice(11, opts.seconds ? 19 : 16);
  }
}

export function formatDateTimeParts(iso: string, tz: string): { date: string; time: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: '—', time: '—' };
  return { date: formatDateTime(iso, tz, { year: false }), time: formatTime(iso, tz) };
}

export function formatShortStamp(iso: string, tz: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(d);
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

/** Convert a wall-clock date/time in a timezone to a UTC ISO string. */
export function zonedDateTimeToIso(dateStr: string, timeStr: string, tz: string): string | null {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const tm = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(timeStr);
  if (!dm || !tm) return null;
  const target = Date.UTC(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), Number(tm[1]), Number(tm[2]), Number(tm[3] ?? 0));
  let guess = target;
  for (let i = 0; i < 3; i++) {
    const p = getZonedParts(new Date(guess), tz);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const diff = target - asUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess).toISOString();
}

/** datetime-local input value (YYYY-MM-DDTHH:mm) for "now" in the given timezone. */
export function nowLocalInput(tz: string, offsetMinutes = 0): string {
  const p = getZonedParts(new Date(Date.now() + offsetMinutes * 60_000), tz);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}`;
}

export function toLocalInput(iso: string, tz: string): string {
  const p = getZonedParts(iso, tz);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}`;
}

/** Parse broker timestamps. Timestamps without an offset are treated as UTC server time. */
export function parseBrokerTime(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  let s = String(raw).trim();
  if (!s) return null;
  // Numeric unix timestamps
  if (/^\d{10}(\.\d+)?$/.test(s)) return new Date(Number(s) * 1000);
  if (/^\d{13}$/.test(s)) return new Date(Number(s));
  // ISO or already zoned
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
    const d = new Date(s.replace(' ', 'T'));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  // YYYY-MM-DD / YYYY.MM.DD / YYYY/MM/DD with optional time
  let m = /^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?$/.exec(s);
  if (m) {
    const ms = m[7] ? Number(m[7].padEnd(3, '0')) : 0;
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0), ms));
  }
  // DD/MM/YYYY or MM/DD/YYYY (prefer MM/DD unless the first number cannot be a month)
  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    let day = b;
    let month = a;
    if (a > 12) {
      day = a;
      month = b;
    }
    return new Date(Date.UTC(Number(m[3]), month - 1, day, Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0)));
  }
  // Month name formats, e.g. "12 Nov 2026 08:15" or "Nov 12, 2026 08:15"
  if (/[a-zA-Z]{3}/.test(s) && !/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
    const parsed = Date.parse(`${s} UTC`);
    if (!Number.isNaN(parsed)) return new Date(parsed);
  }
  const fallback = Date.parse(s);
  return Number.isNaN(fallback) ? null : new Date(fallback);
}

export function sessionForHour(hour: number): Session {
  if (hour >= 0 && hour < 7) return 'Asian';
  if (hour >= 7 && hour < 12) return 'London';
  if (hour >= 12 && hour < 16) return 'Overlap';
  if (hour >= 16 && hour < 21) return 'New York';
  return 'Asian';
}

export function sessionWindowFor(session: Session): string {
  return { Asian: '00:00–07:00', London: '07:00–12:00', Overlap: '12:00–16:00', 'New York': '16:00–21:00' }[session];
}

/* ------------------------------------------------------------------ */
/* Misc                                                                */
/* ------------------------------------------------------------------ */

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function tradeKey(t: { accountId: string; id: string }): string {
  return `${t.accountId}::${t.id}`;
}

export function hashString(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36).toUpperCase();
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'CL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function pluralize(n: number, singular: string, plural = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c));
}

export function sideLabel(side: Side): string {
  return side === 'BUY' ? 'Long' : 'Short';
}

export function themeLabel(theme: Theme): string {
  return theme === 'dark' ? 'Obsidian' : 'Alabaster';
}
