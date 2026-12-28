import React from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  CalendarRange,
  Clock3,
  Coins,
  RotateCcw,
  SlidersHorizontal,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import type { Account, Filters, Side } from '../types';
import { SESSION_NAMES } from '../lib/constants';
import { FILTER_NONE, FILTER_UNTAGGED, countActiveFilters } from '../lib/analytics';
import { displaySymbol, pad2, setupLabel, tagLabel, weekdayName } from '../lib/format';
import { cx } from './ui';

export interface FilterFacets {
  symbols: string[];
  setups: string[];
  mistakes: string[];
  hasUntaggedSetup: boolean;
}

function SelectFilter({
  icon: Icon,
  label,
  value,
  onChange,
  width,
  active,
  children,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  onChange: (value: string) => void;
  width: number;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="relative shrink-0" style={{ width }}>
      <Icon size={13.5} className={cx('pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2', active ? 'text-copperInk' : 'text-faint')} />
      <select
        aria-label={label}
        title={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cx(
          'field field-sm h-8 w-full !pl-7 !pr-5 text-[12px] font-medium transition-colors',
          active && '!border-copperBorder !bg-copperSoft !text-ink',
        )}
      >
        {children}
      </select>
    </div>
  );
}

export function FilterBar({
  filters,
  onChange,
  onReset,
  accounts,
  facets,
}: {
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  onReset: () => void;
  accounts: Account[];
  facets: FilterFacets;
}) {
  const activeCount = countActiveFilters(filters);
  const chip =
    'inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-copperBorder bg-copperSoft px-2.5 text-[11px] font-semibold text-copperInk';

  return (
    <div className="app-filters glass sticky top-16 z-30 border-b border-line" data-tour="global-filters">
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto px-3 py-2 sm:px-5 lg:px-8">
        <div className="mr-1 flex shrink-0 items-center gap-2 pl-0.5 pr-1">
          <SlidersHorizontal size={15} className="text-copperInk" />
          <span className="hidden text-[12px] font-semibold text-ink xl:inline">Filters</span>
          {activeCount > 0 && (
            <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-copper px-1 text-[9.5px] font-bold leading-none text-[#1b1208]">
              {activeCount}
            </span>
          )}
        </div>

        <SelectFilter
          icon={CalendarRange}
          label="Date range"
          value={filters.dateRange}
          onChange={(v) => onChange({ dateRange: v as Filters['dateRange'] })}
          width={filters.dateRange === 'custom' ? 112 : 124}
          active={filters.dateRange !== 'all'}
        >
          <option value="all">All time</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="90d">Last 90 days</option>
          <option value="mtd">This month</option>
          <option value="ytd">Year to date</option>
          <option value="custom">Custom…</option>
        </SelectFilter>

        {filters.dateRange === 'custom' && (
          <div className="flex shrink-0 items-center gap-1">
            <input
              type="date"
              aria-label="From date"
              className="field field-sm h-8 !w-[122px] text-[11.5px]"
              value={filters.from}
              max={filters.to || undefined}
              onChange={(e) => onChange({ from: e.target.value })}
            />
            <span className="text-[10px] text-faint">to</span>
            <input
              type="date"
              aria-label="To date"
              className="field field-sm h-8 !w-[122px] text-[11.5px]"
              value={filters.to}
              min={filters.from || undefined}
              onChange={(e) => onChange({ to: e.target.value })}
            />
          </div>
        )}

        <SelectFilter
          icon={Wallet}
          label="Trading account"
          value={filters.accountId}
          onChange={(v) => onChange({ accountId: v })}
          width={152}
          active={filters.accountId !== 'all'}
        >
          <option value="all">All accounts</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </SelectFilter>

        <SelectFilter
          icon={Coins}
          label="Pair or instrument"
          value={filters.symbol}
          onChange={(v) => onChange({ symbol: v })}
          width={108}
          active={filters.symbol !== 'all'}
        >
          <option value="all">All pairs</option>
          {facets.symbols.map((s) => (
            <option key={s} value={s}>
              {displaySymbol(s)}
            </option>
          ))}
        </SelectFilter>

        <SelectFilter
          icon={ArrowUpDown}
          label="Direction"
          value={filters.side}
          onChange={(v) => onChange({ side: v as 'all' | Side })}
          width={104}
          active={filters.side !== 'all'}
        >
          <option value="all">Long & short</option>
          <option value="BUY">Long only</option>
          <option value="SELL">Short only</option>
        </SelectFilter>

        <SelectFilter
          icon={Clock3}
          label="Session"
          value={filters.session}
          onChange={(v) => onChange({ session: v as Filters['session'] })}
          width={118}
          active={filters.session !== 'all'}
        >
          <option value="all">All sessions</option>
          {SESSION_NAMES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </SelectFilter>

        <SelectFilter
          icon={Target}
          label="Setup tag"
          value={filters.setupTag}
          onChange={(v) => onChange({ setupTag: v })}
          width={140}
          active={filters.setupTag !== 'all'}
        >
          <option value="all">All setups</option>
          {facets.hasUntaggedSetup && <option value={FILTER_UNTAGGED}>Untagged setup</option>}
          {facets.setups.map((s) => (
            <option key={s} value={s}>
              {setupLabel(s)}
            </option>
          ))}
        </SelectFilter>

        <SelectFilter
          icon={AlertTriangle}
          label="Mistake tag"
          value={filters.mistakeTag}
          onChange={(v) => onChange({ mistakeTag: v })}
          width={144}
          active={filters.mistakeTag !== 'all'}
        >
          <option value="all">All mistakes</option>
          <option value={FILTER_NONE}>Clean (no mistake)</option>
          {facets.mistakes.map((m) => (
            <option key={m} value={m}>
              {tagLabel(m)}
            </option>
          ))}
        </SelectFilter>

        {filters.weekday !== 'all' && (
          <button type="button" className={chip} onClick={() => onChange({ weekday: 'all' })} title="Remove weekday filter">
            {weekdayName(Number(filters.weekday), false)} closes
            <X size={12} />
          </button>
        )}
        {filters.hour !== 'all' && (
          <button type="button" className={chip} onClick={() => onChange({ hour: 'all' })} title="Remove hour filter">
            {pad2(Number(filters.hour))}:00 open
            <X size={12} />
          </button>
        )}

        <div className="ml-auto shrink-0 pl-1">
          <button
            type="button"
            className={cx('btn btn-sm', activeCount > 0 ? 'btn-secondary text-ink' : 'btn-ghost opacity-60')}
            onClick={onReset}
            disabled={activeCount === 0}
            title="Clear all filters"
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </div>
  );
}
