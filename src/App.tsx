import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu } from 'lucide-react';
import type { Account, DailyJournal, DerivedTrade, Filters, ImportRecord, PageId, Playbook, Profile, Trade, WeeklyJournal, WorkspaceState } from './types';
import {
  applyFilters,
  baseCapitalFor,
  buildDayStats,
  buildGuardrailAlerts,
  buildSetupStats,
  deriveTrades,
  emptyDailyJournal,
  emptyWeeklyJournal,
} from './lib/analytics';
import { buildSampleData, createInitialWorkspace, defaultPlaybooks, DEMO_LIVE_ID, DEMO_PROP_ID, ensurePlaybookForTag, sampleAccounts } from './lib/sample';
import { loadWorkspace, saveWorkspace } from './lib/storage';
import { DEFAULT_RULES } from './lib/constants';
import { hasMistakeTag, setupLabel, tagLabel, todayKey, tradeKey, uid } from './lib/format';
import { ALL_NAV_ITEMS, NAV_GROUPS } from './components/nav';
import { Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import { FilterBar, type FilterFacets } from './components/FilterBar';
import { WelcomeModal } from './components/WelcomeModal';
import { TOUR_STEPS, TourOverlay } from './components/TourOverlay';
import { ImportModal, type CommitImportPayload, type ImportTab } from './components/ImportModal';
import { TradeDetailDrawer } from './components/TradeDetailDrawer';
import { CalendarDrawer } from './components/CalendarDrawer';
import { ToastRegion, cx, type ToastItem, type ToastTone } from './components/ui';
import { Overview } from './pages/Overview';
import { CalendarPage } from './pages/CalendarPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { TradeLogPage } from './pages/TradeLogPage';
import { JournalPage } from './pages/JournalPage';
import { PlaybookPage } from './pages/PlaybookPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

function makeFilters(): Filters {
  return {
    dateRange: 'all',
    from: '',
    to: '',
    accountId: 'all',
    symbol: 'all',
    side: 'all',
    session: 'all',
    setupTag: 'all',
    mistakeTag: 'all',
    weekday: 'all',
    hour: 'all',
  };
}

function splitTradeKey(key: string): { accountId: string; id: string } | null {
  const i = key.indexOf('::');
  if (i <= 0) return null;
  return { accountId: key.slice(0, i), id: key.slice(i + 2) };
}

const MOBILE_PRIMARY_IDS: PageId[] = ['overview', 'calendar', 'analytics', 'trades'];
const MOBILE_PRIMARY = ALL_NAV_ITEMS.filter((i) => MOBILE_PRIMARY_IDS.includes(i.id));
const MORE_IDS: PageId[] = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.id)).filter((id) => !MOBILE_PRIMARY_IDS.includes(id));

export default function App() {
  const [ws, setWs] = useState<WorkspaceState>(() => loadWorkspace());
  const [page, setPage] = useState<PageId>('overview');
  const [filters, setFilters] = useState<Filters>(() => makeFilters());
  const [activeAccountId, setActiveAccountId] = useState<string>(() => ws.accounts[0]?.id ?? '');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedTradeKey, setSelectedTradeKey] = useState<string | null>(null);
  const [calendarDayKey, setCalendarDayKey] = useState<string | null>(null);
  const [journalDate, setJournalDate] = useState<string>(() => todayKey(ws.profile.timezone));
  const [importState, setImportState] = useState<{ open: boolean; tab: ImportTab; defaultAccountId: string | null }>({
    open: false,
    tab: 'smart',
    defaultAccountId: null,
  });
  const [tour, setTour] = useState<{ active: boolean; step: number }>({ active: false, step: 0 });
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const saveFailedRef = useRef(false);

  const timezone = ws.profile.timezone;
  const currency = ws.profile.baseCurrency;
  const theme = ws.profile.theme;

  /* ----------------------------- Toasts ----------------------------- */

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message: string, tone: ToastTone = 'success') => {
    const id = uid('toast');
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  /* ----------------------------- Derived ---------------------------- */

  const derivedAll = useMemo(() => deriveTrades(ws.trades, ws.accounts, timezone), [ws.trades, ws.accounts, timezone]);
  const filtered = useMemo(() => applyFilters(derivedAll, filters, timezone), [derivedAll, filters, timezone]);
  const baseCapital = useMemo(() => baseCapitalFor(ws.accounts, filters), [ws.accounts, filters]);
  const totalTradeCount = ws.trades.length;

  const accountNet = useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of ws.trades) map[t.accountId] = (map[t.accountId] ?? 0) + t.pnlNet;
    return map;
  }, [ws.trades]);

  const facets = useMemo<FilterFacets>(() => {
    const symbols = Array.from(new Set(derivedAll.map((t) => t.symbol))).sort();
    const setupIds = new Set<string>();
    let hasUntaggedSetup = false;
    for (const t of derivedAll) {
      if (t.setupTag) setupIds.add(t.setupTag);
      else hasUntaggedSetup = true;
    }
    const setups = Array.from(setupIds).sort((a, b) => setupLabel(a).localeCompare(setupLabel(b)));
    const mistakes = Array.from(new Set(derivedAll.map((t) => t.mistakeTag).filter((m) => hasMistakeTag(m)))).sort((a, b) => tagLabel(a).localeCompare(tagLabel(b)));
    return { symbols, setups, mistakes, hasUntaggedSetup };
  }, [derivedAll]);

  const setupOptions = useMemo(
    () =>
      Array.from(new Set([...ws.playbooks.map((p) => p.id), ...derivedAll.map((t) => t.setupTag).filter(Boolean)])).sort((a, b) =>
        setupLabel(a).localeCompare(setupLabel(b)),
      ),
    [ws.playbooks, derivedAll],
  );

  const guardrailAlerts = useMemo(() => buildGuardrailAlerts(ws.accounts, ws.trades, timezone), [ws.accounts, ws.trades, timezone]);
  const setupStats = useMemo(() => buildSetupStats(filtered), [filtered]);

  const selectedTrade = useMemo(() => {
    if (!selectedTradeKey) return null;
    return derivedAll.find((t) => tradeKey(t) === selectedTradeKey) ?? null;
  }, [derivedAll, selectedTradeKey]);

  const calendarDayStat = useMemo(() => {
    if (!calendarDayKey) return null;
    return buildDayStats(filtered).get(calendarDayKey) ?? null;
  }, [filtered, calendarDayKey]);

  /* ------------------------------ Effects --------------------------- */

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0F1115' : '#F6F4EF');
  }, [theme]);

  useEffect(() => {
    const ok = saveWorkspace(ws);
    if (!ok && !saveFailedRef.current) {
      saveFailedRef.current = true;
      showToast('Browser storage is full. Export a backup from Reports, then remove large screenshots.', 'error');
    } else if (ok) {
      saveFailedRef.current = false;
    }
  }, [ws, showToast]);

  useEffect(() => {
    if (!ws.accounts.some((a) => a.id === activeAccountId)) {
      setActiveAccountId(ws.accounts[0]?.id ?? '');
    }
  }, [ws.accounts, activeAccountId]);

  useEffect(() => {
    if (filters.accountId !== 'all' && !ws.accounts.some((a) => a.id === filters.accountId)) {
      setFilters((prev) => ({ ...prev, accountId: 'all' }));
    }
  }, [ws.accounts, filters.accountId]);

  useEffect(() => {
    if (!selectedTradeKey) return;
    if (!derivedAll.some((t) => tradeKey(t) === selectedTradeKey)) {
      setSelectedTradeKey(null);
    }
  }, [selectedTradeKey, derivedAll]);

  useEffect(() => {
    if (!tour.active) return;
    const step = TOUR_STEPS[tour.step];
    if (step && page !== step.page) {
      setPage(step.page);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [tour.active, tour.step, page]);

  /* ---------------------------- Navigation -------------------------- */

  const navigate = (next: PageId) => {
    setPage(next);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openAccountsSettings = () => {
    navigate('settings');
    window.setTimeout(() => {
      document.getElementById('settings-accounts')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const openImport = (tab: ImportTab = 'smart', accountId?: string | null) => {
    setImportState({ open: true, tab, defaultAccountId: accountId ?? null });
    setMobileNavOpen(false);
  };

  /* ----------------------------- Filters ---------------------------- */

  const handleFilterChange = (patch: Partial<Filters>) => {
    setFilters((prev) => {
      const next = { ...prev, ...patch };
      if (patch.dateRange && patch.dateRange !== 'custom') {
        next.from = '';
        next.to = '';
      }
      return next;
    });
    if (patch.accountId && patch.accountId !== 'all') setActiveAccountId(patch.accountId);
  };

  const resetFilters = () => {
    setFilters(makeFilters());
  };

  const switchAccount = (id: string) => {
    const acc = ws.accounts.find((a) => a.id === id);
    if (!acc) return;
    setActiveAccountId(id);
    setFilters({ ...makeFilters(), accountId: id });
    showToast(`Switched to ${acc.name}. Filters reset to this account.`, 'info');
  };

  /* ----------------------------- Profile ---------------------------- */

  const updateProfile = (patch: Partial<Profile>) => {
    setWs((prev) => {
      const baseChanged = Boolean(patch.baseCurrency && patch.baseCurrency !== prev.profile.baseCurrency);
      return {
        ...prev,
        profile: { ...prev.profile, ...patch },
        accounts: baseChanged ? prev.accounts.map((a) => ({ ...a, currency: patch.baseCurrency as string })) : prev.accounts,
      };
    });
  };

  const toggleTheme = () => {
    updateProfile({ theme: theme === 'dark' ? 'light' : 'dark' });
  };

  /* ------------------------------ Trades ---------------------------- */

  const updateTrade = (key: string, patch: Partial<Trade>) => {
    const ids = splitTradeKey(key);
    if (!ids) return;
    setWs((prev) => {
      const target = prev.trades.find((t) => t.accountId === ids.accountId && t.id === ids.id);
      if (!target) return prev;
      const now = new Date().toISOString();
      const merged: Trade = { ...target, ...patch, updatedAt: now };
      return {
        ...prev,
        trades: prev.trades.map((t) => (t === target ? merged : t)),
        playbooks: patch.setupTag !== undefined ? ensurePlaybookForTag(prev.playbooks, merged.setupTag, now) : prev.playbooks,
      };
    });
  };

  const applyTags = (key: string, patch: { setupTag?: string; mistakeTag?: string }) => {
    updateTrade(key, patch);
    const bits: string[] = [];
    if (patch.setupTag !== undefined) bits.push(`setup “${patch.setupTag ? setupLabel(patch.setupTag) : 'untagged'}”`);
    if (patch.mistakeTag !== undefined) bits.push(`mistake “${patch.mistakeTag ? tagLabel(patch.mistakeTag) : 'none'}”`);
    if (bits.length) showToast(`Trade updated: ${bits.join(', ')}.`, 'success');
  };

  const deleteTrade = (trade: DerivedTrade) => {
    setWs((prev) => ({
      ...prev,
      trades: prev.trades.filter((t) => !(t.accountId === trade.accountId && t.id === trade.id)),
    }));
    setSelectedTradeKey(null);
    showToast('Trade deleted from the journal.', 'info');
  };

  const addManualTrade = (trade: Trade) => {
    setWs((prev) => ({
      ...prev,
      trades: [...prev.trades, trade],
      playbooks: ensurePlaybookForTag(prev.playbooks, trade.setupTag, trade.createdAt),
    }));
    const account = ws.accounts.find((a) => a.id === trade.accountId);
    setActiveAccountId(trade.accountId);
    setFilters({ ...makeFilters(), accountId: trade.accountId });
    setPage('trades');
    window.scrollTo({ top: 0, behavior: 'auto' });
    showToast(`Trade added to ${account?.name ?? 'account'}.`, 'success');
  };

  const commitImport = (payload: CommitImportPayload) => {
    const { result, accountId, fileName, source, importId, now } = payload;
    const record: ImportRecord = {
      id: importId,
      accountId,
      fileName,
      source,
      importedAt: now,
      rowCount: result.rowCount,
      importedCount: result.addedCount,
      mergedCount: result.mergedCount,
      duplicateCount: result.duplicateCount,
      skippedCount: result.skippedCount,
      addedTrades: result.added.map((t) => ({ accountId, id: t.id })),
      updatedTradesBefore: result.updatedBefore,
      undone: false,
    };
    setWs((prev) => {
      const updates = new Map(result.updated.map((t) => [t.id, t]));
      let trades = prev.trades.map((t) => (t.accountId === accountId && updates.has(t.id) ? (updates.get(t.id) as Trade) : t));
      const existingKeys = new Set(trades.map(tradeKey));
      const fresh = result.added.filter((t) => !existingKeys.has(tradeKey(t)));
      trades = [...trades, ...fresh];
      let playbooks = prev.playbooks;
      for (const t of [...fresh, ...result.updated]) playbooks = ensurePlaybookForTag(playbooks, t.setupTag, now);
      return { ...prev, trades, playbooks, imports: [record, ...prev.imports] };
    });
    setActiveAccountId(accountId);
    const bits: string[] = [];
    if (result.addedCount > 0) bits.push(`${result.addedCount} new trade${result.addedCount === 1 ? '' : 's'}`);
    if (result.mergedCount > 0) bits.push(`${result.mergedCount} partial fill${result.mergedCount === 1 ? '' : 's'} merged`);
    if (result.duplicateCount > 0) bits.push(`${result.duplicateCount} duplicate${result.duplicateCount === 1 ? '' : 's'} skipped`);
    if (result.skippedCount > 0) bits.push(`${result.skippedCount} row${result.skippedCount === 1 ? '' : 's'} skipped`);
    const account = ws.accounts.find((a) => a.id === accountId);
    showToast(
      `Import into ${account?.name ?? 'account'} complete: ${bits.join(', ') || 'nothing to import'}.${result.skippedCount > 0 ? ' Open Import history to check skipped rows.' : ''}`,
      result.skippedCount > 0 ? 'info' : 'success',
    );
  };

  const undoImport = (importId: string) => {
    const rec = ws.imports.find((i) => i.id === importId);
    if (!rec || rec.undone) {
      showToast('That import was already undone.', 'info');
      return;
    }
    setWs((prev) => {
      const record = prev.imports.find((i) => i.id === importId);
      if (!record || record.undone) return prev;
      const addedKeys = new Set(record.addedTrades.map((a) => `${a.accountId}::${a.id}`));
      let trades = prev.trades.filter((t) => !addedKeys.has(tradeKey(t)));
      const beforeMap = new Map(record.updatedTradesBefore.map((t) => [tradeKey(t), t]));
      trades = trades.map((t) => beforeMap.get(tradeKey(t)) ?? t);
      const present = new Set(trades.map(tradeKey));
      for (const b of record.updatedTradesBefore) {
        if (!present.has(tradeKey(b))) trades.push(b);
      }
      return {
        ...prev,
        trades,
        imports: prev.imports.map((i) => (i.id === importId ? { ...i, undone: true, undoneAt: new Date().toISOString() } : i)),
      };
    });
    showToast('Import undone. Added trades were removed and merged fills were restored.', 'info');
  };

  /* ----------------------------- Accounts --------------------------- */

  const saveAccount = (account: Account, isNew: boolean) => {
    setWs((prev) => ({
      ...prev,
      accounts: isNew ? [...prev.accounts, account] : prev.accounts.map((a) => (a.id === account.id ? account : a)),
    }));
    if (isNew) {
      setActiveAccountId(account.id);
      setFilters({ ...makeFilters(), accountId: account.id });
      showToast(`Account “${account.name}” created and selected.`, 'success');
    } else {
      showToast(`Account “${account.name}” updated.`, 'success');
    }
  };

  const deleteAccount = (id: string) => {
    const account = ws.accounts.find((a) => a.id === id);
    if (ws.accounts.length <= 1) {
      showToast('Keep at least one account in the workspace.', 'info');
      return;
    }
    setWs((prev) => {
      if (prev.accounts.length <= 1) return prev;
      return {
        ...prev,
        accounts: prev.accounts.filter((a) => a.id !== id),
        trades: prev.trades.filter((t) => t.accountId !== id),
        imports: prev.imports.filter((i) => i.accountId !== id),
      };
    });
    showToast(`Account “${account?.name ?? 'Account'}” and its trades were deleted.`, 'info');
  };

  /* ------------------------------ Journals -------------------------- */

  const updateDaily = (dateKey: string, patch: Partial<DailyJournal>) => {
    setWs((prev) => {
      const existing = prev.dailyJournals[dateKey] ?? emptyDailyJournal(dateKey);
      const next: DailyJournal = { ...existing, ...patch, dateKey, updatedAt: new Date().toISOString() };
      return { ...prev, dailyJournals: { ...prev.dailyJournals, [dateKey]: next } };
    });
  };

  const updateWeekly = (weekStart: string, patch: Partial<WeeklyJournal>) => {
    setWs((prev) => {
      const existing = prev.weeklyJournals[weekStart] ?? emptyWeeklyJournal(weekStart);
      const next: WeeklyJournal = { ...existing, ...patch, weekStartKey: weekStart, updatedAt: new Date().toISOString() };
      return { ...prev, weeklyJournals: { ...prev.weeklyJournals, [weekStart]: next } };
    });
  };

  /* ----------------------------- Playbooks -------------------------- */

  const savePlaybook = (playbook: Playbook, isNew: boolean) => {
    setWs((prev) => ({
      ...prev,
      playbooks: isNew ? [...prev.playbooks, playbook] : prev.playbooks.map((p) => (p.id === playbook.id ? playbook : p)),
    }));
    showToast(isNew ? `Playbook setup “${playbook.name}” created.` : `Playbook setup “${playbook.name}” saved.`, 'success');
  };

  const deletePlaybook = (id: string) => {
    const pb = ws.playbooks.find((p) => p.id === id);
    setWs((prev) => ({ ...prev, playbooks: prev.playbooks.filter((p) => p.id !== id) }));
    showToast(`Setup card “${pb?.name ?? 'Setup'}” deleted. Tags on existing trades were kept.`, 'info');
  };

  /* --------------------------- Demo & Reset ------------------------- */

  const loadSample = () => {
    if (ws.sampleLoaded) {
      showToast('Demo data is already loaded.', 'info');
      return;
    }
    const data = buildSampleData(timezone);
    const busy = new Set<string>([...ws.trades.map((t) => t.accountId), ...ws.imports.map((i) => i.accountId)]);
    const allExistingIds = new Set(ws.accounts.map((a) => a.id));
    const kept = ws.accounts.filter((a) => busy.has(a.id) || data.accounts.some((d) => d.id === a.id));
    const demoAdds = data.accounts.filter((a) => !allExistingIds.has(a.id)).map((a) => ({ ...a, currency }));
    const finalAccounts = [...kept, ...demoAdds];
    const existingKeys = new Set(ws.trades.map(tradeKey));
    const sampleTrades = data.trades.filter((t) => !existingKeys.has(tradeKey(t)));
    const next: WorkspaceState = {
      ...ws,
      profile: { ...ws.profile, hasOnboarded: true },
      accounts: finalAccounts,
      trades: [...ws.trades, ...sampleTrades],
      dailyJournals: { ...data.dailyJournals, ...ws.dailyJournals },
      weeklyJournals: { ...data.weeklyJournals, ...ws.weeklyJournals },
      sampleLoaded: true,
    };
    setWs(next);
    const preferredActive = [DEMO_LIVE_ID, DEMO_PROP_ID].find((id) => finalAccounts.some((a) => a.id === id)) ?? finalAccounts[0]?.id ?? '';
    setActiveAccountId(preferredActive);
    setFilters(makeFilters());
    setSelectedTradeKey(null);
    setCalendarDayKey(null);
    const latestSampleJournal = Object.keys(data.dailyJournals).sort().pop();
    if (latestSampleJournal) setJournalDate(latestSampleJournal);
    setPage('overview');
    window.scrollTo({ top: 0, behavior: 'auto' });
    showToast(`Demo workspace loaded: ${sampleTrades.length} trades across ${demoAdds.length} account${demoAdds.length === 1 ? '' : 's'}.`, 'success');
  };

  const resetToSample = () => {
    const keep = ws.profile;
    const now = new Date().toISOString();
    const data = buildSampleData(keep.timezone);
    const next: WorkspaceState = {
      version: 1,
      profile: {
        ...keep,
        hasOnboarded: true,
        rules: keep.rules.length ? keep.rules : DEFAULT_RULES.map((r) => ({ ...r })),
      },
      accounts: sampleAccounts(now).map((a) => ({ ...a, currency: keep.baseCurrency })),
      trades: data.trades,
      playbooks: defaultPlaybooks(now),
      dailyJournals: data.dailyJournals,
      weeklyJournals: data.weeklyJournals,
      imports: [],
      sampleLoaded: true,
    };
    setWs(next);
    setActiveAccountId(DEMO_LIVE_ID);
    setFilters(makeFilters());
    setSelectedTradeKey(null);
    setCalendarDayKey(null);
    setTour({ active: false, step: 0 });
    const latestSampleJournal = Object.keys(data.dailyJournals).sort().pop();
    setJournalDate(latestSampleJournal ?? todayKey(keep.timezone));
    setPage('overview');
    window.scrollTo({ top: 0, behavior: 'auto' });
    showToast(`Sample data reset: ${next.trades.length} trades across ${next.accounts.length} accounts.`, 'success');
  };

  const clearAllData = () => {
    const keep = ws.profile;
    const fresh = createInitialWorkspace(keep.timezone);
    const next: WorkspaceState = {
      ...fresh,
      profile: {
        ...fresh.profile,
        name: keep.name || 'Trader',
        baseCurrency: keep.baseCurrency,
        timezone: keep.timezone,
        metricMode: keep.metricMode,
        theme: keep.theme,
        hasOnboarded: false,
        tourCompleted: false,
        rules: DEFAULT_RULES.map((r) => ({ ...r })),
      },
      accounts: [{ ...fresh.accounts[0], currency: keep.baseCurrency }],
    };
    setWs(next);
    setFilters(makeFilters());
    setActiveAccountId(next.accounts[0].id);
    setSelectedTradeKey(null);
    setCalendarDayKey(null);
    setJournalDate(todayKey(keep.timezone));
    setTour({ active: false, step: 0 });
    setPage('overview');
    window.scrollTo({ top: 0, behavior: 'auto' });
    showToast('All data cleared. Your name, currency, timezone, metric style and theme were kept.', 'info');
  };

  /* ------------------------------- Tour ----------------------------- */

  const startTour = () => {
    setMobileNavOpen(false);
    setFilters(makeFilters());
    setPage(TOUR_STEPS[0].page);
    setTour({ active: true, step: 0 });
    setWs((prev) => (prev.profile.hasOnboarded ? prev : { ...prev, profile: { ...prev.profile, hasOnboarded: true } }));
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const closeTour = (completed: boolean) => {
    setTour({ active: false, step: 0 });
    setWs((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        hasOnboarded: true,
        tourCompleted: prev.profile.tourCompleted || completed,
      },
    }));
    if (completed) showToast('Tour complete. Replay it any time from the ? menu or Settings.', 'success');
  };

  const skipWelcome = () => {
    setWs((prev) => ({ ...prev, profile: { ...prev.profile, hasOnboarded: true } }));
    showToast('Welcome. Import a CSV or load demo data any time.', 'info');
  };

  /* ------------------------------ Render ---------------------------- */

  let pageContent: React.ReactNode;
  switch (page) {
    case 'overview':
      pageContent = (
        <Overview
          profile={ws.profile}
          filtered={filtered}
          totalTradeCount={totalTradeCount}
          baseCapital={baseCapital}
          timezone={timezone}
          theme={theme}
          filters={filters}
          sampleLoaded={ws.sampleLoaded}
          onOpenImport={() => openImport('smart')}
          onOpenJournal={() => navigate('journal')}
          onNavigate={navigate}
          onOpenTrade={(key) => setSelectedTradeKey(key)}
          onFilterChange={handleFilterChange}
          onResetFilters={resetFilters}
          onLoadSample={loadSample}
        />
      );
      break;
    case 'calendar':
      pageContent = (
        <CalendarPage
          filtered={filtered}
          profile={ws.profile}
          baseCapital={baseCapital}
          timezone={timezone}
          theme={theme}
          totalTradeCount={totalTradeCount}
          onOpenDay={(dayKey) => setCalendarDayKey(dayKey)}
          onOpenImport={() => openImport('smart')}
          onLoadSample={loadSample}
        />
      );
      break;
    case 'analytics':
      pageContent = (
        <AnalyticsPage
          filtered={filtered}
          totalTradeCount={totalTradeCount}
          profile={ws.profile}
          baseCapital={baseCapital}
          timezone={timezone}
          theme={theme}
          filters={filters}
          onFilterChange={handleFilterChange}
          onResetFilters={resetFilters}
          onOpenImport={() => openImport('smart')}
          onLoadSample={loadSample}
          onOpenTrade={(key) => setSelectedTradeKey(key)}
        />
      );
      break;
    case 'trades':
      pageContent = (
        <TradeLogPage
          filtered={filtered}
          totalTradeCount={totalTradeCount}
          profile={ws.profile}
          timezone={timezone}
          filters={filters}
          setupOptions={setupOptions}
          onFilterChange={handleFilterChange}
          onResetFilters={resetFilters}
          onOpenTrade={(key) => setSelectedTradeKey(key)}
          onApplyTags={applyTags}
          onOpenImport={() => openImport('smart')}
          onLoadSample={loadSample}
        />
      );
      break;
    case 'journal':
      pageContent = (
        <JournalPage
          timezone={timezone}
          currency={currency}
          date={journalDate}
          onDateChange={setJournalDate}
          filtered={filtered}
          dailyJournals={ws.dailyJournals}
          weeklyJournals={ws.weeklyJournals}
          onUpdateDaily={updateDaily}
          onUpdateWeekly={updateWeekly}
          onOpenTrade={(key) => setSelectedTradeKey(key)}
        />
      );
      break;
    case 'playbook':
      pageContent = (
        <PlaybookPage
          playbooks={ws.playbooks}
          setupStats={setupStats}
          currency={currency}
          timezone={timezone}
          theme={theme}
          onSavePlaybook={savePlaybook}
          onDeletePlaybook={deletePlaybook}
          onNavigate={navigate}
        />
      );
      break;
    case 'reports':
      pageContent = (
        <ReportsPage
          filtered={filtered}
          totalTradeCount={totalTradeCount}
          accounts={ws.accounts}
          allGuardrailAlerts={guardrailAlerts}
          profile={ws.profile}
          filters={filters}
          timezone={timezone}
          baseCapital={baseCapital}
          onOpenImport={() => openImport('smart')}
          onResetFilters={resetFilters}
          onLoadSample={loadSample}
        />
      );
      break;
    case 'settings':
      pageContent = (
        <SettingsPage
          profile={ws.profile}
          accounts={ws.accounts}
          allTrades={ws.trades}
          activeAccountId={activeAccountId}
          imports={ws.imports}
          timezone={timezone}
          sampleLoaded={ws.sampleLoaded}
          onUpdateProfile={updateProfile}
          onSaveAccount={saveAccount}
          onDeleteAccount={deleteAccount}
          onSwitchAccount={switchAccount}
          onResetToSample={resetToSample}
          onClearAllData={clearAllData}
          onUndoImport={undoImport}
          onReplayTour={startTour}
        />
      );
      break;
  }

  return (
    <div className="app-bg min-h-screen bg-app text-ink">
      <Sidebar
        page={page}
        onNavigate={navigate}
        accounts={ws.accounts}
        activeAccountId={activeAccountId}
        accountNet={accountNet}
        onSwitchAccount={switchAccount}
        onManageAccounts={openAccountsSettings}
        collapsed={sidebarCollapsed}
        onToggleCollapsed={() => setSidebarCollapsed((v) => !v)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onReplayTour={startTour}
      />

      <div className={cx('app-main min-h-screen transition-[margin-left] duration-200', sidebarCollapsed ? 'lg:ml-[78px]' : 'lg:ml-[252px]')}>
        <Topbar
          page={page}
          accounts={ws.accounts}
          activeAccountId={activeAccountId}
          accountNet={accountNet}
          onSwitchAccount={switchAccount}
          onManageAccounts={openAccountsSettings}
          onOpenImport={() => openImport('smart')}
          theme={theme}
          onToggleTheme={toggleTheme}
          onReplayTour={startTour}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />
        <FilterBar filters={filters} onChange={handleFilterChange} onReset={resetFilters} accounts={ws.accounts} facets={facets} />
        <main>{pageContent}</main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        className="app-mobile-nav no-print glass fixed inset-x-0 bottom-0 z-50 flex h-[60px] items-stretch border-t border-line lg:hidden"
        aria-label="Primary navigation"
      >
        {MOBILE_PRIMARY.map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'relative flex flex-1 flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors',
                active ? 'text-copperInk' : 'text-muted hover:text-ink',
              )}
            >
              {active && <span className="absolute inset-x-5 top-0 h-[2px] rounded-full bg-copper" />}
              <Icon size={19} strokeWidth={active ? 2.2 : 1.8} />
              {item.label === 'Trade Log' ? 'Trades' : item.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          aria-label="More navigation"
          className={cx(
            'relative flex flex-1 flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors',
            MORE_IDS.includes(page) ? 'text-copperInk' : 'text-muted hover:text-ink',
          )}
        >
          {MORE_IDS.includes(page) && <span className="absolute inset-x-5 top-0 h-[2px] rounded-full bg-copper" />}
          <Menu size={19} strokeWidth={MORE_IDS.includes(page) ? 2.2 : 1.8} />
          More
        </button>
      </nav>

      <WelcomeModal open={!ws.profile.hasOnboarded && !tour.active} onStartTour={startTour} onLoadSample={loadSample} onSkip={skipWelcome} />

      <TourOverlay
        active={tour.active}
        step={tour.step}
        currentPage={page}
        onNext={() => setTour((prev) => ({ ...prev, step: Math.min(TOUR_STEPS.length - 1, prev.step + 1) }))}
        onBack={() => setTour((prev) => ({ ...prev, step: Math.max(0, prev.step - 1) }))}
        onClose={closeTour}
      />

      <ImportModal
        open={importState.open}
        onClose={() => setImportState((prev) => ({ ...prev, open: false }))}
        accounts={ws.accounts}
        activeAccountId={activeAccountId}
        defaultAccountId={importState.defaultAccountId}
        initialTab={importState.tab}
        trades={ws.trades}
        timezone={timezone}
        imports={ws.imports}
        onCommitImport={commitImport}
        onAddManualTrade={addManualTrade}
        onUndoImport={undoImport}
      />

      <TradeDetailDrawer
        trade={selectedTrade}
        accounts={ws.accounts}
        rules={ws.profile.rules}
        timezone={timezone}
        theme={theme}
        onClose={() => setSelectedTradeKey(null)}
        onUpdate={(patch) => {
          if (selectedTradeKey) updateTrade(selectedTradeKey, patch);
        }}
        onDelete={deleteTrade}
      />

      <CalendarDrawer
        dayKey={calendarDayKey}
        dayStat={calendarDayStat}
        journal={calendarDayKey ? ws.dailyJournals[calendarDayKey] ?? null : null}
        timezone={timezone}
        theme={theme}
        currency={currency}
        onClose={() => setCalendarDayKey(null)}
        onOpenTrade={(trade) => {
          setCalendarDayKey(null);
          setSelectedTradeKey(tradeKey(trade));
        }}
        onUpdateJournal={(patch) => {
          if (calendarDayKey) updateDaily(calendarDayKey, patch);
        }}
        onOpenJournal={(dayKey) => {
          setCalendarDayKey(null);
          setJournalDate(dayKey);
          navigate('journal');
        }}
      />

      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
