import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Compass,
  History,
  Info,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  User,
  Wallet,
  X,
} from 'lucide-react';
import type { Account, AccountType, Guardrails, ImportRecord, MetricMode, Profile, RuleDef, Theme, Trade } from '../types';
import { ACCOUNT_TYPE_COLORS, ACCOUNT_TYPES, CURRENCIES, DEFAULT_GUARDRAILS, LEVERAGES, TIMEZONES } from '../lib/constants';
import { currencySymbol, money, normalizeTag } from '../lib/format';
import { ImportHistory } from '../components/ImportHistory';
import { ConfirmDialog, Modal, PageHeader, Segmented, Switch, ThemeSwatch, cx } from '../components/ui';

interface SettingsPageProps {
  profile: Profile;
  accounts: Account[];
  allTrades: Trade[];
  activeAccountId: string;
  imports: ImportRecord[];
  timezone: string;
  sampleLoaded: boolean;
  onUpdateProfile: (patch: Partial<Profile>) => void;
  onSaveAccount: (account: Account, isNew: boolean) => void;
  onDeleteAccount: (id: string) => void;
  onSwitchAccount: (id: string) => void;
  onResetToSample: () => void;
  onClearAllData: () => void;
  onUndoImport: (importId: string) => void;
  onReplayTour: () => void;
}

interface AccountForm {
  name: string;
  broker: string;
  type: AccountType;
  startingBalance: string;
  leverage: string;
  guardrailsEnabled: boolean;
  maxDaily: string;
  maxTotal: string;
  maxTrades: string;
  maxRisk: string;
}

const SECTION_DEFS = [
  { id: 'profile', label: 'Profile & preferences', icon: User },
  { id: 'accounts', label: 'Accounts & guardrails', icon: Wallet },
  { id: 'rules', label: 'Trading rules', icon: Target },
  { id: 'imports', label: 'Import history', icon: History },
  { id: 'data', label: 'Data & workspace', icon: Layers },
];

function accountInitials(name: string): string {
  return (
    name
      .replace(/[^A-Za-z0-9 ]/g, '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join('') || 'A'
  );
}

function AccountModal({
  open,
  account,
  currency,
  onClose,
  onSave,
}: {
  open: boolean;
  account: Account | null;
  currency: string;
  onClose: () => void;
  onSave: (account: Account, isNew: boolean) => void;
}) {
  const [form, setForm] = useState<AccountForm>({
    name: '',
    broker: '',
    type: 'Live',
    startingBalance: '10000',
    leverage: '1:100',
    guardrailsEnabled: true,
    maxDaily: '5',
    maxTotal: '10',
    maxTrades: '3',
    maxRisk: '1.5',
  });
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (account) {
      setForm({
        name: account.name,
        broker: account.broker,
        type: account.type,
        startingBalance: String(account.startingBalance),
        leverage: account.leverage,
        guardrailsEnabled: account.guardrails.enabled,
        maxDaily: String(account.guardrails.maxDailyDrawdownPct),
        maxTotal: String(account.guardrails.maxTotalDrawdownPct),
        maxTrades: String(account.guardrails.maxTradesPerDay),
        maxRisk: String(account.guardrails.maxRiskPerTradePct),
      });
    } else {
      setForm({
        name: '',
        broker: '',
        type: 'Live',
        startingBalance: '10000',
        leverage: '1:100',
        guardrailsEnabled: true,
        maxDaily: String(DEFAULT_GUARDRAILS.maxDailyDrawdownPct),
        maxTotal: String(DEFAULT_GUARDRAILS.maxTotalDrawdownPct),
        maxTrades: String(DEFAULT_GUARDRAILS.maxTradesPerDay),
        maxRisk: String(DEFAULT_GUARDRAILS.maxRiskPerTradePct),
      });
    }
  }, [open, account]);

  const setField = <K extends keyof AccountForm>(key: K, value: AccountForm[K]) => setForm((prev) => ({ ...prev, [key]: value }));

  const save = () => {
    setError('');
    const name = form.name.trim();
    if (!name) {
      setError('Give this account a name, e.g. “Live IC Markets” or “Prop Challenge”.');
      return;
    }
    const balance = Number(form.startingBalance);
    if (!Number.isFinite(balance) || balance <= 0) {
      setError('Starting balance must be a number above zero.');
      return;
    }
    const maxDaily = Number(form.maxDaily);
    const maxTotal = Number(form.maxTotal);
    const maxTrades = Number(form.maxTrades);
    const maxRisk = Number(form.maxRisk);
    if (!Number.isFinite(maxDaily) || maxDaily <= 0 || maxDaily > 100) {
      setError('Max daily drawdown must be between 0 and 100%.');
      return;
    }
    if (!Number.isFinite(maxTotal) || maxTotal <= 0 || maxTotal > 100) {
      setError('Max total drawdown must be between 0 and 100%.');
      return;
    }
    if (!Number.isFinite(maxTrades) || maxTrades < 1 || maxTrades > 100 || Math.round(maxTrades) !== maxTrades) {
      setError('Max trades per day must be a whole number between 1 and 100.');
      return;
    }
    if (!Number.isFinite(maxRisk) || maxRisk <= 0 || maxRisk > 100) {
      setError('Max risk per trade must be between 0 and 100%.');
      return;
    }
    const now = new Date().toISOString();
    const guardrails: Guardrails = {
      enabled: form.guardrailsEnabled,
      maxDailyDrawdownPct: maxDaily,
      maxTotalDrawdownPct: maxTotal,
      maxTradesPerDay: Math.round(maxTrades),
      maxRiskPerTradePct: maxRisk,
    };
    const saved: Account = account
      ? { ...account, name, broker: form.broker.trim(), type: form.type, startingBalance: balance, leverage: form.leverage, guardrails }
      : {
          id: `acc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          name,
          broker: form.broker.trim(),
          type: form.type,
          currency,
          startingBalance: balance,
          leverage: form.leverage,
          createdAt: now,
          guardrails,
        };
    onSave(saved, !account);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={account ? `Edit ${account.name}` : 'New sub-account'}
      subtitle={account ? 'Changes to starting balance or guardrails recalculate alerts and metrics immediately.' : 'Keep each strategy, broker or challenge separate. New accounts start with no trades.'}
      icon={<Wallet size={18} />}
      size="md"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={save}>
            <Check size={15} />
            {account ? 'Save account' : 'Create account'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-[10px] border border-lossBorder bg-lossSoft px-3.5 py-2.5 text-[12px] leading-relaxed text-lossInk">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            {error}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="field-label">Account name *</span>
            <input className="field" placeholder="e.g. Live · IC Markets" value={form.name} onChange={(e) => setField('name', e.target.value)} />
          </label>
          <label className="block">
            <span className="field-label">Broker or firm <span className="text-faint">optional</span></span>
            <input className="field" placeholder="e.g. IC Markets" value={form.broker} onChange={(e) => setField('broker', e.target.value)} />
          </label>
          <label className="block">
            <span className="field-label">Account type</span>
            <select className="field" value={form.type} onChange={(e) => setField('type', e.target.value as AccountType)}>
              {ACCOUNT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="field-label">Starting balance * <span className="text-faint">({currency})</span></span>
            <input className="field num" type="number" min="0" step="100" value={form.startingBalance} onChange={(e) => setField('startingBalance', e.target.value)} />
          </label>
          <label className="block">
            <span className="field-label">Leverage <span className="text-faint">reference only</span></span>
            <select className="field" value={form.leverage} onChange={(e) => setField('leverage', e.target.value)}>
              {Array.from(new Set([form.leverage, ...LEVERAGES])).map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="rounded-xl border border-line bg-panel2/50 p-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
                <ShieldCheck size={15} className="text-copperInk" />
                Risk guardrails
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted">Flag rule breaks in Reports. Useful for prop challenges and personal risk limits.</p>
            </div>
            <Switch checked={form.guardrailsEnabled} onChange={(v) => setField('guardrailsEnabled', v)} label="Enable guardrails" />
          </div>
          <div className={cx('mt-3.5 grid grid-cols-2 gap-3', !form.guardrailsEnabled && 'opacity-50')}>
            <label className="block">
              <span className="field-label">Max daily drawdown %</span>
              <input className="field field-sm num" type="number" min="0.1" step="0.1" disabled={!form.guardrailsEnabled} value={form.maxDaily} onChange={(e) => setField('maxDaily', e.target.value)} />
            </label>
            <label className="block">
              <span className="field-label">Max total drawdown %</span>
              <input className="field field-sm num" type="number" min="0.1" step="0.1" disabled={!form.guardrailsEnabled} value={form.maxTotal} onChange={(e) => setField('maxTotal', e.target.value)} />
            </label>
            <label className="block">
              <span className="field-label">Max trades per day</span>
              <input className="field field-sm num" type="number" min="1" step="1" disabled={!form.guardrailsEnabled} value={form.maxTrades} onChange={(e) => setField('maxTrades', e.target.value)} />
            </label>
            <label className="block">
              <span className="field-label">Max risk per trade %</span>
              <input className="field field-sm num" type="number" min="0.1" step="0.1" disabled={!form.guardrailsEnabled} value={form.maxRisk} onChange={(e) => setField('maxRisk', e.target.value)} />
            </label>
          </div>
          <p className="mt-2.5 text-[10.5px] leading-relaxed text-faint">Daily loss is measured against the day’s starting equity, total drawdown against the equity high-water mark. Risk per trade is estimated from the initial stop and lot size.</p>
        </div>
      </div>
    </Modal>
  );
}

export function SettingsPage({
  profile,
  accounts,
  allTrades,
  activeAccountId,
  imports,
  timezone,
  sampleLoaded,
  onUpdateProfile,
  onSaveAccount,
  onDeleteAccount,
  onSwitchAccount,
  onResetToSample,
  onClearAllData,
  onUndoImport,
  onReplayTour,
}: SettingsPageProps) {
  const [activeSection, setActiveSection] = useState('profile');
  const [accountEditor, setAccountEditor] = useState<{ open: boolean; account: Account | null }>({ open: false, account: null });
  const [deleteAccount, setDeleteAccount] = useState<Account | null>(null);
  const [sampleOpen, setSampleOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [ruleInput, setRuleInput] = useState('');
  const [ruleError, setRuleError] = useState('');

  const timezoneOptions = useMemo(() => {
    if (TIMEZONES.some((t) => t.value === profile.timezone)) return TIMEZONES;
    return [{ value: profile.timezone, label: `${profile.timezone} (detected)` }, ...TIMEZONES];
  }, [profile.timezone]);

  const accountNet = useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of allTrades) map[t.accountId] = (map[t.accountId] ?? 0) + t.pnlNet;
    return map;
  }, [allTrades]);

  const goSection = (id: string) => {
    setActiveSection(id);
    const el = document.getElementById(`settings-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const sectionTitle = (id: string, title: string, subtitle: string, icon: React.ReactNode) => (
    <div className="mb-4 flex items-start gap-3">
      <span className="icon-tile">{icon}</span>
      <div>
        <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink">{title}</h2>
        <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{subtitle}</p>
      </div>
    </div>
  );

  const addRule = () => {
    setRuleError('');
    const label = ruleInput.trim();
    if (!label) return;
    if (profile.rules.length >= 12) {
      setRuleError('Keep up to 12 checklist rules so the trade detail stays quick to complete.');
      return;
    }
    if (profile.rules.some((r) => r.label.toLowerCase() === label.toLowerCase())) {
      setRuleError('You already have a rule with that name.');
      return;
    }
    const base = normalizeTag(label) || 'rule';
    let id = `rule_${base}`;
    let i = 2;
    while (profile.rules.some((r) => r.id === id)) id = `rule_${base}_${i++}`;
    const next: RuleDef = { id, label, builtIn: false };
    onUpdateProfile({ rules: [...profile.rules, next] });
    setRuleInput('');
  };

  const removeRule = (id: string) => {
    onUpdateProfile({ rules: profile.rules.filter((r) => r.id !== id) });
  };

  const subnav = (
    <nav className="space-y-0.5" aria-label="Settings sections">
      {SECTION_DEFS.map((s) => {
        const Icon = s.icon;
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => goSection(s.id)}
            className={cx(
              'flex w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-[12.5px] font-medium transition-colors',
              activeSection === s.id ? 'border-copperBorder bg-copperSoft text-ink' : 'border-transparent text-muted hover:bg-panel2 hover:text-ink',
            )}
          >
            <Icon size={15} className={activeSection === s.id ? 'text-copperInk' : ''} />
            {s.label}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="page-wrap">
      <PageHeader
        eyebrow="Workspace settings"
        title="Make Copperline fit how you trade"
        subtitle="Set your reporting currency, timezone and metric style. Create isolated sub-accounts with their own balances and guardrails. Everything saves in this browser as you change it."
        actions={
          <span className="pill pill-teal">
            <Check size={12} /> Auto-saved locally
          </span>
        }
      />

      {/* Mobile section chips */}
      <div className="no-scrollbar -mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1 xl:hidden">
        {SECTION_DEFS.map((s) => {
          const Icon = s.icon;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => goSection(s.id)}
              className={cx(
                'flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-medium transition-colors',
                activeSection === s.id ? 'border-copperBorder bg-copperSoft text-ink' : 'border-line bg-panel2 text-muted hover:text-ink',
              )}
            >
              <Icon size={13} />
              {s.label}
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <aside className="hidden xl:col-span-3 xl:block">
          <div className="card sticky top-[7.5rem] p-2.5">
            <div className="eyebrow px-2.5 pb-2 pt-1.5 !text-[9.5px]">Settings</div>
            {subnav}
            <div className="mt-2.5 rounded-lg border border-line bg-panel2/50 px-3 py-2.5 text-[10.5px] leading-relaxed text-faint">
              <span className="font-semibold text-muted">Local-first.</span> Your accounts, trades and notes never leave this browser unless you export them.
            </div>
          </div>
        </aside>

        <div className="min-w-0 space-y-4 xl:col-span-9">
          {/* ------------------------- PROFILE ------------------------- */}
          <section id="settings-profile" className="card scroll-mt-[8.5rem] p-4 sm:p-5">
            {sectionTitle('profile', 'Profile & preferences', 'These choices change how every number, date and session is displayed across the workspace.', <User size={18} />)}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="field-label">Display name</span>
                <input className="field" value={profile.name} onChange={(e) => onUpdateProfile({ name: e.target.value })} placeholder="How should the dashboard greet you?" />
              </label>
              <label className="block">
                <span className="field-label">Base currency <span className="text-faint">display symbol only</span></span>
                <select className="field" value={profile.baseCurrency} onChange={(e) => onUpdateProfile({ baseCurrency: e.target.value })}>
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c} · {currencySymbol(c)}
                    </option>
                  ))}
                </select>
                <span className="mt-1.5 block text-[10.5px] leading-relaxed text-faint">Shows this symbol for all accounts. Existing P&amp;L values are not converted.</span>
              </label>
              <label className="block sm:col-span-2">
                <span className="field-label">Local timezone</span>
                <select className="field" value={profile.timezone} onChange={(e) => onUpdateProfile({ timezone: e.target.value })}>
                  {timezoneOptions.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <span className="mt-1.5 block text-[10.5px] leading-relaxed text-faint">
                  Broker timestamps without an offset are read as UTC server time, then converted to this timezone for sessions, calendar days, journals and day-of-week stats. Changing it recalculates immediately.
                </span>
              </label>
            </div>

            <div className="mt-5 grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
              <div>
                <div className="field-label">Preferred metric display</div>
                <Segmented
                  options={[
                    { value: 'currency', label: `${currencySymbol(profile.baseCurrency)} Currency`, title: 'Show results in account currency' },
                    { value: 'percent', label: '% Capital', title: 'Show results as % of starting capital' },
                    { value: 'r', label: 'R-multiple', title: 'Show results in risk units' },
                  ]}
                  value={profile.metricMode}
                  onChange={(v) => onUpdateProfile({ metricMode: v as MetricMode })}
                  ariaLabel="Preferred metric display"
                  className="w-full [&>button]:flex-1"
                />
                <p className="mt-2 text-[10.5px] leading-relaxed text-faint">Used by overview cards and the calendar by default. Percent is relative to selected accounts’ starting capital. R-multiples need an initial stop loss.</p>
              </div>
              <div>
                <div className="field-label">Appearance</div>
                <Segmented
                  options={[
                    { value: 'dark', label: <ThemeSwatch theme="dark" />, title: 'Obsidian dark mode' },
                    { value: 'light', label: <ThemeSwatch theme="light" />, title: 'Alabaster light mode' },
                  ]}
                  value={profile.theme}
                  onChange={(v) => onUpdateProfile({ theme: v as Theme })}
                  ariaLabel="Appearance"
                  className="w-full [&>button]:flex-1"
                />
                <p className="mt-2 text-[10.5px] leading-relaxed text-faint">Obsidian for late sessions, Alabaster for daylight reviews. Both keep the copper, teal, mint and coral accents.</p>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-3 rounded-[10px] border border-line bg-panel2/50 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <Compass size={16} className="mt-0.5 shrink-0 text-copperInk" />
                <div>
                  <div className="text-[12px] font-semibold text-ink">Need the lay of the land again?</div>
                  <div className="mt-0.5 text-[11px] leading-relaxed text-muted">Replay the five-step tour any time. It starts from the Overview and walks through filters, import, KPIs, calendar and playbook.</div>
                </div>
              </div>
              <button type="button" className="btn btn-secondary btn-sm shrink-0" onClick={onReplayTour}>
                <Compass size={13} />
                Replay guided tour
              </button>
            </div>
          </section>

          {/* ------------------------- ACCOUNTS ------------------------- */}
          <section id="settings-accounts" className="card scroll-mt-[8.5rem] p-4 sm:p-5">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="icon-tile">
                  <Wallet size={18} />
                </span>
                <div>
                  <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink">Accounts &amp; guardrails</h2>
                  <p className="mt-0.5 max-w-xl text-[12px] leading-relaxed text-muted">Each sub-account has its own starting balance, leverage and optional prop-firm limits. Trades stay isolated; switch accounts from here, the top bar or the sidebar.</p>
                </div>
              </div>
              <button type="button" className="btn btn-primary btn-sm shrink-0" onClick={() => setAccountEditor({ open: true, account: null })}>
                <Plus size={14} />
                Add account
              </button>
            </div>

            <div className="space-y-3">
              {accounts.map((acc) => {
                const isActive = acc.id === activeAccountId;
                const net = accountNet[acc.id] ?? 0;
                const equity = acc.startingBalance + net;
                const tradeCount = allTrades.filter((t) => t.accountId === acc.id).length;
                const color = ACCOUNT_TYPE_COLORS[acc.type];
                const g = acc.guardrails;
                return (
                  <div key={acc.id} className={cx('rounded-xl border p-3.5 transition-colors sm:p-4', isActive ? 'border-copperBorder bg-copperSoft/30' : 'border-line bg-panel2/40')}>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-[12px] font-bold" style={{ background: `${color}1f`, color, borderColor: `${color}45` }}>
                          {accountInitials(acc.name)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-[14.5px] font-semibold text-ink">{acc.name}</h3>
                            <span className="pill !text-[10px]" style={{ background: `${color}1a`, borderColor: `${color}44`, color }}>
                              {acc.type}
                            </span>
                            {isActive && <span className="pill pill-copper !text-[10px]">Active</span>}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted">
                            <span>{acc.broker || 'No broker set'}</span>
                            <span className="text-faint">·</span>
                            <span className="num">{acc.leverage}</span>
                            <span className="text-faint">·</span>
                            <span className="num">{tradeCount} {tradeCount === 1 ? 'trade' : 'trades'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {!isActive && (
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSwitchAccount(acc.id)}>
                            Switch
                          </button>
                        )}
                        <button type="button" className="icon-btn icon-btn-sm" onClick={() => setAccountEditor({ open: true, account: acc })} aria-label={`Edit ${acc.name}`} title="Edit account">
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm hover:!bg-lossSoft hover:!text-lossInk"
                          onClick={() => setDeleteAccount(acc)}
                          disabled={accounts.length <= 1}
                          aria-label={`Delete ${acc.name}`}
                          title={accounts.length <= 1 ? 'Keep at least one account' : 'Delete account'}
                          style={accounts.length <= 1 ? { opacity: 0.35, cursor: 'not-allowed' } : undefined}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-line pt-3.5 sm:grid-cols-4">
                      <div>
                        <div className="text-[9.5px] font-semibold uppercase tracking-[0.09em] text-faint">Starting balance</div>
                        <div className="num mt-1 text-[12.5px] font-semibold text-ink">{money(acc.startingBalance, profile.baseCurrency)}</div>
                      </div>
                      <div>
                        <div className="text-[9.5px] font-semibold uppercase tracking-[0.09em] text-faint">Current equity</div>
                        <div className={cx('num mt-1 text-[12.5px] font-semibold', net > 0 ? 'text-winInk' : net < 0 ? 'text-lossInk' : 'text-ink')}>{money(equity, profile.baseCurrency)}</div>
                      </div>
                      <div className="sm:col-span-2">
                        <div className="flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.09em] text-faint">
                          <ShieldCheck size={11} className={g.enabled ? 'text-copperInk' : 'text-faint'} />
                          Guardrails {g.enabled ? 'on' : 'off'}
                        </div>
                        <div className="num mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px]">
                          <span className={g.enabled ? 'text-ink2' : 'text-faint line-through'}>Daily {g.maxDailyDrawdownPct}%</span>
                          <span className={g.enabled ? 'text-ink2' : 'text-faint line-through'}>Total {g.maxTotalDrawdownPct}%</span>
                          <span className={g.enabled ? 'text-ink2' : 'text-faint line-through'}>{g.maxTradesPerDay}/day</span>
                          <span className={g.enabled ? 'text-ink2' : 'text-faint line-through'}>Risk {g.maxRiskPerTradePct}%</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-3.5 text-[10.5px] leading-relaxed text-faint">
              Ending a challenge? Add a new account, switch to it, and keep the old one for review. Deleting an account removes its trades and import history for that account.
            </p>
          </section>

          {/* ------------------------- RULES ------------------------- */}
          <section id="settings-rules" className="card scroll-mt-[8.5rem] p-4 sm:p-5">
            {sectionTitle('rules', 'Trading rules checklist', 'These are the checkboxes inside every trade detail. Reports show how often you actually ticked them.', <Target size={18} />)}
            <div className="space-y-2">
              {profile.rules.length === 0 && (
                <div className="rounded-[10px] border border-dashed border-line px-4 py-5 text-center text-[12px] text-muted">
                  No checklist rules yet. Add the three or four rules that matter most to your process.
                </div>
              )}
              {profile.rules.map((r, i) => (
                <div key={r.id} className="flex items-center gap-3 rounded-[10px] border border-line bg-panel2/40 px-3 py-2.5">
                  <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-line bg-panel text-[10px] font-semibold text-copperInk">{i + 1}</span>
                  <span className="min-w-0 flex-1 text-[12.5px] font-medium text-ink2">{r.label}</span>
                  {r.builtIn && <span className="pill pill-neutral !text-[9.5px]">Starter</span>}
                  <button type="button" className="icon-btn icon-btn-sm hover:!bg-lossSoft hover:!text-lossInk" onClick={() => removeRule(r.id)} aria-label={`Remove rule ${r.label}`} title="Remove rule">
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
            {ruleError && <div className="mt-2.5 rounded-lg border border-lossBorder bg-lossSoft px-3 py-2 text-[11.5px] text-lossInk">{ruleError}</div>}
            <div className="mt-3.5 flex flex-col gap-2 sm:flex-row">
              <input
                className="field min-w-0 flex-1"
                placeholder="Add a rule, e.g. “No trades in the first 5 minutes of London open”"
                value={ruleInput}
                maxLength={110}
                onChange={(e) => {
                  setRuleInput(e.target.value);
                  setRuleError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addRule();
                  }
                }}
              />
              <button type="button" className="btn btn-secondary shrink-0" onClick={addRule} disabled={!ruleInput.trim()}>
                <Plus size={15} />
                Add rule
              </button>
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-faint">Existing ticks stay saved with each trade. Removing a rule hides it from the checklist and from rule adherence stats.</p>
          </section>

          {/* ------------------------- IMPORTS ------------------------- */}
          <section id="settings-imports" className="card scroll-mt-[8.5rem] p-4 sm:p-5">
            {sectionTitle('imports', 'Import history', 'Every CSV upload and paste is logged here. Undo removes the trades that import added and restores any merged partial fills.', <History size={18} />)}
            <ImportHistory imports={imports} accounts={accounts} timezone={timezone} onUndo={onUndoImport} />
          </section>

          {/* ------------------------- DATA ------------------------- */}
          <section id="settings-data" className="card scroll-mt-[8.5rem] p-4 sm:p-5">
            {sectionTitle('data', 'Data & workspace', 'Your journal lives in this browser’s local storage and survives refreshes. Export from Reports any time; nothing is locked in.', <Layers size={18} />)}
            <div className="space-y-3">
              <div className="flex flex-col gap-3 rounded-[10px] border border-line bg-panel2/50 px-3.5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <Sparkles size={16} className="mt-0.5 shrink-0 text-tealInk" />
                  <div>
                    <div className="text-[12.5px] font-semibold text-ink">Sample data</div>
                    <div className="mt-0.5 max-w-xl text-[11.5px] leading-relaxed text-muted">
                      {sampleLoaded
                        ? 'The demo workspace is loaded: 30 sample trades across two accounts, plus sample journal entries. Reset to Sample Data replaces it with a clean copy.'
                        : 'Reset to Sample Data replaces this workspace with a fresh demo: two accounts, 30 sample trades, sample journal entries and the five starter setups.'}
                    </div>
                  </div>
                </div>
                <button type="button" className="btn btn-secondary btn-sm shrink-0" onClick={() => setSampleOpen(true)}>
                  <Sparkles size={13} />
                  Reset to Sample Data
                </button>
              </div>

              <div className="flex flex-col gap-3 rounded-[10px] border border-lossBorder bg-lossSoft/60 px-3.5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0 text-lossInk" />
                  <div>
                    <div className="text-[12.5px] font-semibold text-ink">Clear all data</div>
                    <div className="mt-0.5 max-w-xl text-[11.5px] leading-relaxed text-muted">
                      Removes every account, trade, import record, journal note and custom setup from this browser. Your name, currency, timezone, metric style and theme are kept. The welcome screen appears again.
                    </div>
                  </div>
                </div>
                <button type="button" className="btn btn-danger btn-sm shrink-0" onClick={() => setClearOpen(true)}>
                  <RotateCcw size={13} />
                  Clear All Data
                </button>
              </div>

              <div className="flex items-start gap-2.5 rounded-[10px] border border-line bg-panel2/40 px-3.5 py-3 text-[11px] leading-relaxed text-muted">
                <Info size={14} className="mt-0.5 shrink-0 text-tealInk" />
                <span>
                  <span className="font-semibold text-ink2">Exports are always available.</span> Reports → Export CSV / JSON downloads exactly the trades in your current filter slice. JSON includes the raw broker rows, notes, checklist ticks and screenshots links. Screenshots are compressed before saving, so very large image collections can fill browser storage.
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>

      <AccountModal
        open={accountEditor.open}
        account={accountEditor.account}
        currency={profile.baseCurrency}
        onClose={() => setAccountEditor({ open: false, account: null })}
        onSave={(acc, isNew) => {
          onSaveAccount(acc, isNew);
          setAccountEditor({ open: false, account: null });
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteAccount)}
        title={deleteAccount ? `Delete ${deleteAccount.name}?` : 'Delete account?'}
        message={
          deleteAccount ? (
            <>
              This removes the account, its{' '}
              <span className="num font-semibold text-ink">{allTrades.filter((t) => t.accountId === deleteAccount.id).length}</span> trades and its import history from this browser. Journal notes and playbooks are kept. This cannot be undone.
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Delete account"
        tone="danger"
        onConfirm={() => {
          if (deleteAccount) onDeleteAccount(deleteAccount.id);
          setDeleteAccount(null);
        }}
        onClose={() => setDeleteAccount(null)}
      />

      <ConfirmDialog
        open={sampleOpen}
        title="Reset to Sample Data?"
        message={
          <>
            This replaces every account, trade, import record, journal note and custom playbook with a fresh 30-trade demo workspace.{' '}
            <span className="font-semibold text-ink">This cannot be undone.</span> Export anything you want to keep from Reports first.
          </>
        }
        confirmLabel="Reset to Sample Data"
        tone="danger"
        onConfirm={() => {
          onResetToSample();
          setSampleOpen(false);
        }}
        onClose={() => setSampleOpen(false)}
      />

      <ConfirmDialog
        open={clearOpen}
        title="Clear all data?"
        message={
          <>
            Every account, trade, import record, journal note and custom playbook will be removed from this browser.{' '}
            <span className="font-semibold text-ink">This cannot be undone.</span> Export anything you want to keep from Reports first.
          </>
        }
        confirmLabel="Clear All Data"
        tone="danger"
        onConfirm={() => {
          onClearAllData();
          setClearOpen(false);
        }}
        onClose={() => setClearOpen(false)}
      />
    </div>
  );
}
