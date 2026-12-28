import type { WorkspaceState } from '../types';
import { DEFAULT_RULES, STORAGE_KEY } from './constants';
import { createInitialWorkspace, defaultPlaybooks } from './sample';

export function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function normalizeWorkspace(raw: unknown): WorkspaceState | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as Partial<WorkspaceState>;
  if (!Array.isArray(parsed.accounts) || !Array.isArray(parsed.trades)) return null;
  const tz = typeof parsed.profile?.timezone === 'string' && parsed.profile.timezone ? parsed.profile.timezone : browserTimezone();
  const base = createInitialWorkspace(tz);
  const rawProfile = (parsed.profile ?? {}) as Partial<WorkspaceState['profile']>;

  const trades = parsed.trades.map((t) => {
    const trade = t as WorkspaceState['trades'][number];
    const rawRow = trade.raw && typeof trade.raw === 'object' ? trade.raw : {};
    return {
      ...trade,
      raw: rawRow,
      rawRows: Array.isArray(trade.rawRows) && trade.rawRows.length ? trade.rawRows : [rawRow],
      notes: {
        why: typeof trade.notes?.why === 'string' ? trade.notes.why : '',
        felt: typeof trade.notes?.felt === 'string' ? trade.notes.felt : '',
        differently: typeof trade.notes?.differently === 'string' ? trade.notes.differently : '',
      },
      mood: trade.mood ?? null,
      rules: trade.rules && typeof trade.rules === 'object' ? trade.rules : {},
      screenshots: Array.isArray(trade.screenshots) ? trade.screenshots : [],
      setupTag: trade.setupTag ?? '',
      mistakeTag: trade.mistakeTag ?? '',
      source: trade.source ?? 'csv',
      initialSl: trade.initialSl ?? null,
      takeProfit: trade.takeProfit ?? null,
      mae: trade.mae ?? null,
      mfe: trade.mfe ?? null,
    };
  });

  const accounts = parsed.accounts.map((a) => ({
    ...a,
    currency: a.currency || rawProfile.baseCurrency || 'USD',
    guardrails: { ...base.accounts[0].guardrails, ...(a.guardrails ?? {}) },
  }));

  // Always keep the built-in setup cards available, while preserving user edits.
  const storedPlaybooks = Array.isArray(parsed.playbooks) ? parsed.playbooks : [];
  const storedIds = new Set(storedPlaybooks.map((p) => p.id));
  const missingDefaults = defaultPlaybooks().filter((p) => !storedIds.has(p.id));
  const playbooks = [...storedPlaybooks, ...missingDefaults];

  return {
    version: 1,
    profile: {
      name: rawProfile.name || 'Trader',
      baseCurrency: rawProfile.baseCurrency || 'USD',
      timezone: tz,
      metricMode: rawProfile.metricMode === 'percent' || rawProfile.metricMode === 'r' ? rawProfile.metricMode : 'currency',
      theme: rawProfile.theme === 'light' ? 'light' : 'dark',
      hasOnboarded: Boolean(rawProfile.hasOnboarded),
      tourCompleted: Boolean(rawProfile.tourCompleted),
      rules: Array.isArray(rawProfile.rules) && rawProfile.rules.length ? rawProfile.rules : DEFAULT_RULES.map((r) => ({ ...r })),
    },
    accounts: accounts.length ? accounts : base.accounts,
    trades,
    playbooks: playbooks.length ? playbooks : defaultPlaybooks(),
    dailyJournals: parsed.dailyJournals && typeof parsed.dailyJournals === 'object' ? parsed.dailyJournals : {},
    weeklyJournals: parsed.weeklyJournals && typeof parsed.weeklyJournals === 'object' ? parsed.weeklyJournals : {},
    imports: Array.isArray(parsed.imports) ? parsed.imports : [],
    sampleLoaded: Boolean(parsed.sampleLoaded),
  };
}

export function loadWorkspace(): WorkspaceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const normalized = normalizeWorkspace(parsed);
      if (normalized) return normalized;
    }
  } catch {
    // Corrupt or unavailable storage: start clean.
  }
  return createInitialWorkspace(browserTimezone());
}

export function saveWorkspace(state: WorkspaceState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearStoredWorkspace(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
