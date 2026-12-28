import type { AccountType, Guardrails, MetricMode, Mood, RuleDef, Side, Session, Theme } from '../types';

export const APP_NAME = 'Copperline';
export const STORAGE_KEY = 'copperline.workspace.v1';

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'NZD', 'CAD', 'CHF', 'SGD', 'HKD', 'AED', 'ZAR'];

export const TIMEZONES: { value: string; label: string }[] = [
  { value: 'UTC', label: 'UTC — London server time' },
  { value: 'Europe/London', label: 'London (GMT / BST)' },
  { value: 'Europe/Dublin', label: 'Dublin (GMT / IST)' },
  { value: 'Europe/Paris', label: 'Paris · Berlin · Frankfurt (CET)' },
  { value: 'Europe/Zurich', label: 'Zurich (CET)' },
  { value: 'Europe/Athens', label: 'Athens · Bucharest (EET)' },
  { value: 'Europe/Moscow', label: 'Moscow (MSK)' },
  { value: 'Africa/Johannesburg', label: 'Johannesburg (SAST)' },
  { value: 'Africa/Lagos', label: 'Lagos (WAT)' },
  { value: 'Asia/Dubai', label: 'Dubai (GST)' },
  { value: 'Asia/Karachi', label: 'Karachi (PKT)' },
  { value: 'Asia/Kolkata', label: 'Mumbai · Delhi (IST)' },
  { value: 'Asia/Dhaka', label: 'Dhaka (BST)' },
  { value: 'Asia/Bangkok', label: 'Bangkok · Jakarta (ICT)' },
  { value: 'Asia/Singapore', label: 'Singapore · Kuala Lumpur (SGT)' },
  { value: 'Asia/Hong_Kong', label: 'Hong Kong (HKT)' },
  { value: 'Asia/Shanghai', label: 'Shanghai (CST)' },
  { value: 'Asia/Tokyo', label: 'Tokyo (JST)' },
  { value: 'Asia/Seoul', label: 'Seoul (KST)' },
  { value: 'Australia/Perth', label: 'Perth (AWST)' },
  { value: 'Australia/Brisbane', label: 'Brisbane (AEST)' },
  { value: 'Australia/Sydney', label: 'Sydney · Melbourne (AET)' },
  { value: 'Pacific/Auckland', label: 'Auckland (NZT)' },
  { value: 'America/Sao_Paulo', label: 'São Paulo (BRT)' },
  { value: 'America/New_York', label: 'New York (ET)' },
  { value: 'America/Toronto', label: 'Toronto (ET)' },
  { value: 'America/Chicago', label: 'Chicago (CT)' },
  { value: 'America/Denver', label: 'Denver (MT)' },
  { value: 'America/Los_Angeles', label: 'Los Angeles (PT)' },
];

export const SESSION_NAMES: Session[] = ['Asian', 'London', 'Overlap', 'New York'];

export const SESSION_COLORS: Record<Session, string> = {
  Asian: '#2DD4BF',
  London: '#D9822B',
  Overlap: '#34D399',
  'New York': '#F87171',
};

export const SESSION_WINDOWS: Record<Session, string> = {
  Asian: '00:00–07:00',
  London: '07:00–12:00',
  Overlap: '12:00–16:00',
  'New York': '16:00–21:00',
};

export const MOODS: { value: Mood; label: string; hint: string }[] = [
  { value: 'Calm', label: 'Calm', hint: 'Patient, followed the plan' },
  { value: 'Rushed', label: 'Rushed', hint: 'Forced an entry or exit' },
  { value: 'Hesitant', label: 'Hesitant', hint: 'Doubted the setup' },
  { value: 'Tilted', label: 'Tilted', hint: 'Emotion drove the decision' },
];

export const DEFAULT_RULES: RuleDef[] = [
  { id: 'followed_bias', label: 'Followed HTF bias', builtIn: true },
  { id: 'risk_within_limit', label: 'Risk stayed within my limit', builtIn: true },
  { id: 'waited_confirmation', label: 'Waited for confirmation', builtIn: true },
  { id: 'no_revenge', label: 'No revenge trading', builtIn: true },
  { id: 'journaled_before', label: 'Checked news and session plan', builtIn: true },
];

export const DEFAULT_GUARDRAILS: Guardrails = {
  enabled: true,
  maxDailyDrawdownPct: 5,
  maxTotalDrawdownPct: 10,
  maxTradesPerDay: 3,
  maxRiskPerTradePct: 1.5,
};

export const ACCOUNT_TYPES: AccountType[] = ['Live', 'Demo', 'Prop Firm'];

export const LEVERAGES = ['1:1', '1:10', '1:20', '1:30', '1:50', '1:100', '1:200', '1:500'];

export const METRIC_OPTIONS: { value: MetricMode; label: string; hint: string }[] = [
  { value: 'currency', label: 'Currency', hint: '$ P&L' },
  { value: 'percent', label: 'Percent', hint: '% of starting capital' },
  { value: 'r', label: 'R-multiple', hint: 'Risk units' },
];

export const THEME_OPTIONS: { value: Theme; label: string }[] = [
  { value: 'dark', label: 'Obsidian' },
  { value: 'light', label: 'Alabaster' },
];

export const SIDE_OPTIONS: Side[] = ['BUY', 'SELL'];

export const PLAYBOOK_COLORS = ['#D9822B', '#2DD4BF', '#34D399', '#F87171', '#EAB308', '#A78BFA'];

export const ACCOUNT_TYPE_COLORS: Record<AccountType, string> = {
  Live: '#34D399',
  Demo: '#2DD4BF',
  'Prop Firm': '#D9822B',
};
