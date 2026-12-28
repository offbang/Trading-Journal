import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  RotateCcw,
  Search,
  Sparkles,
  Table2,
  Upload,
  X,
} from 'lucide-react';
import type { DerivedTrade, Filters, Profile } from '../types';
import { countActiveFilters } from '../lib/analytics';
import {
  displaySymbol,
  formatDayKey,
  formatDuration,
  formatPrice,
  formatR,
  formatTime,
  hasMistakeTag,
  mistakeLabel,
  money,
  setupLabel,
  sideLabel,
  tagLabel,
} from '../lib/format';
import { InlineTagEditor, type TagEditorAnchor } from '../components/InlineTagEditor';
import { EmptyState, InfoTip, PageHeader, TagPill, cx } from '../components/ui';

const COMMON_MISTAKES = ['fomo', 'revenge_trade', 'chased_entry', 'moved_stop', 'early_exit', 'overleveraged', 'overtrading', 'no_stop', 'hesitating'];

type SortKey =
  | 'openTime'
  | 'symbol'
  | 'side'
  | 'lots'
  | 'entryPrice'
  | 'exitPrice'
  | 'initialSl'
  | 'costs'
  | 'pnlNet'
  | 'realizedR'
  | 'durationMin'
  | 'setupTag';

const PAGE_SIZES = [10, 25, 50];

interface TradeLogPageProps {
  filtered: DerivedTrade[];
  totalTradeCount: number;
  profile: Profile;
  timezone: string;
  filters: Filters;
  setupOptions: string[];
  onFilterChange?: (patch: Partial<Filters>) => void;
  onResetFilters: () => void;
  onOpenTrade: (key: string) => void;
  onApplyTags: (key: string, patch: { setupTag?: string; mistakeTag?: string }) => void;
  onOpenImport: () => void;
  onLoadSample: () => void;
}

export function TradeLogPage({
  filtered,
  totalTradeCount,
  profile,
  timezone,
  filters,
  setupOptions,
  onResetFilters,
  onOpenTrade,
  onApplyTags,
  onOpenImport,
  onLoadSample,
}: TradeLogPageProps) {
  void profile;
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('openTime');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [tagEditor, setTagEditor] = useState<{ trade: DerivedTrade; anchor: TagEditorAnchor } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const activeFilters = countActiveFilters(filters);
  const showAccount = filters.accountId === 'all';

  const mistakeOptions = useMemo(() => {
    const used = filtered.map((t) => t.mistakeTag).filter((t) => hasMistakeTag(t));
    const extra = tagEditor?.trade.mistakeTag ? [tagEditor.trade.mistakeTag] : [];
    return Array.from(new Set([...COMMON_MISTAKES, ...used.map((t) => t.toLowerCase()), ...extra.filter((t) => hasMistakeTag(t))])).filter((t) => t && t !== 'none');
  }, [filtered, tagEditor]);

  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return filtered;
    return filtered.filter((t) => {
      const haystack = [
        t.id,
        t.symbol,
        t.rawSymbol,
        t.accountName,
        t.side,
        sideLabel(t.side),
        t.setupTag,
        setupLabel(t.setupTag),
        t.mistakeTag,
        mistakeLabel(t.mistakeTag),
        t.session,
        t.mood ?? '',
        t.notes.why,
        t.notes.felt,
        t.notes.differently,
        String(t.lots),
        String(t.pnlNet),
        t.rawSymbol,
      ]
        .join(' ')
        .toLowerCase();
      return q.split(/\s+/).every((part) => haystack.includes(part));
    });
  }, [filtered, query]);

  const sortValue = (t: DerivedTrade, key: SortKey): string | number | null => {
    switch (key) {
      case 'openTime':
        return new Date(t.openTime).getTime();
      case 'symbol':
        return t.symbol;
      case 'side':
        return t.side;
      case 'lots':
        return t.lots;
      case 'entryPrice':
        return t.entryPrice;
      case 'exitPrice':
        return t.exitPrice;
      case 'initialSl':
        return t.initialSl;
      case 'costs':
        return t.commission + t.swap;
      case 'pnlNet':
        return t.pnlNet;
      case 'realizedR':
        return t.realizedR;
      case 'durationMin':
        return t.durationMin;
      case 'setupTag':
        return t.setupTag || 'zzzz';
      default:
        return 0;
    }
  };

  const sorted = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...searched].sort((a, b) => {
      const av = sortValue(a, sortKey);
      const bv = sortValue(b, sortKey);
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      if (typeof av === 'string' && typeof bv === 'string') return dir * av.localeCompare(bv) || new Date(b.closeTime).getTime() - new Date(a.closeTime).getTime();
      return dir * ((av as number) - (bv as number)) || new Date(b.closeTime).getTime() - new Date(a.closeTime).getTime();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searched, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = sorted.slice(safePage * pageSize, safePage * pageSize + pageSize);

  useEffect(() => {
    setPage(0);
  }, [query, pageSize, sortKey, sortDir, filtered.length, activeFilters]);

  useEffect(() => {
    if (page > totalPages - 1) setPage(totalPages - 1);
  }, [page, totalPages]);

  const handleSort = (key: SortKey) => {
    if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'symbol' || key === 'side' || key === 'setupTag' ? 'asc' : 'desc');
    }
  };

  const SortHeader = ({
    label,
    k,
    align = 'left',
    help,
    className,
  }: {
    label: string;
    k: SortKey;
    align?: 'left' | 'right';
    help?: React.ComponentProps<typeof InfoTip>['help'];
    className?: string;
  }) => {
    const active = sortKey === k;
    return (
      <th
        className={cx('sortable', align === 'right' && '!text-right', className)}
        onClick={() => handleSort(k)}
        aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
        title={`Sort by ${label}`}
      >
        <span className={cx('inline-flex items-center gap-1', align === 'right' && 'flex-row-reverse')}>
          {label}
          {help && <InfoTip help={help} />}
          {active ? (
            sortDir === 'asc' ? (
              <ArrowUp size={12} className="text-copperInk" />
            ) : (
              <ArrowDown size={12} className="text-copperInk" />
            )
          ) : (
            <ArrowUpDown size={11} className="opacity-35" />
          )}
        </span>
      </th>
    );
  };

  const openTagEditor = (e: React.MouseEvent<HTMLButtonElement>, trade: DerivedTrade) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    setTagEditor({ trade, anchor: { top: r.top, bottom: r.bottom, left: r.left } });
  };

  const clearEverything = () => {
    setQuery('');
    onResetFilters();
  };

  const pageNumbers = useMemo(() => {
    const count = Math.min(5, totalPages);
    let start = Math.max(0, safePage - Math.floor(count / 2));
    if (start + count > totalPages) start = Math.max(0, totalPages - count);
    return Array.from({ length: count }, (_, i) => start + i);
  }, [safePage, totalPages]);

  const resetSort = () => {
    setSortKey('openTime');
    setSortDir('desc');
  };

  const firstShown = sorted.length === 0 ? 0 : safePage * pageSize + 1;
  const lastShown = Math.min(sorted.length, safePage * pageSize + pageSize);

  return (
    <div className="page-wrap">
      <PageHeader
        eyebrow="Master trade log"
        title="Every trade, one table"
        subtitle="Sort and search without losing the detail. Click a tag pill to retag the setup or mistake in place. Click a row for the full trade workspace: risk, R-multiples, rules, notes, mood and chart screenshots."
        actions={
          <span className="pill pill-neutral">
            <Table2 size={12} /> {sorted.length} {sorted.length === 1 ? 'trade' : 'trades'} shown
          </span>
        }
      />

      {tagEditor && (
        <InlineTagEditor
          trade={tagEditor.trade}
          anchor={tagEditor.anchor}
          setupOptions={setupOptions}
          mistakeOptions={mistakeOptions}
          onApply={(patch) => onApplyTags(`${tagEditor.trade.accountId}::${tagEditor.trade.id}`, patch)}
          onClose={() => setTagEditor(null)}
        />
      )}

      {filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Table2 size={20} />}
            title={totalTradeCount === 0 ? 'No trades in the log yet' : 'No trades match the current filters'}
            text={
              totalTradeCount === 0
                ? 'Import a broker CSV, paste raw rows, or add a trade by hand. Every row keeps its original CSV values next to the calculated fields.'
                : `Your ${totalTradeCount} trades are still here. Clear the filters or widen the date range to bring them back.`
            }
            action={
              totalTradeCount === 0 ? (
                <>
                  <button type="button" className="btn btn-primary" onClick={onOpenImport}>
                    <Upload size={15} /> Import CSV
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={onLoadSample}>
                    <Sparkles size={15} className="text-tealInk" /> Load demo data
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-primary" onClick={clearEverything}>
                  <RotateCcw size={14} /> Reset filters
                </button>
              )
            }
          />
        </div>
      ) : (
        <section className="card overflow-hidden">
          {/* Toolbar */}
          <div className="flex flex-col gap-3 border-b border-line px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="relative w-full sm:max-w-[340px]">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
              <input
                ref={searchRef}
                type="search"
                className="field !h-9 w-full !pl-9 !pr-9 text-[12.5px]"
                placeholder="Search pair, tag, note, account or trade ID…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setQuery('');
                }}
                aria-label="Search trades"
              />
              {query && (
                <button
                  type="button"
                  className="absolute right-2.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-faint hover:bg-panel3 hover:text-ink"
                  onClick={() => {
                    setQuery('');
                    searchRef.current?.focus();
                  }}
                  aria-label="Clear search"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {query && (
                <span className="pill pill-copper !text-[10.5px]">
                  {sorted.length} match{sorted.length === 1 ? '' : 'es'} for “{query.length > 18 ? `${query.slice(0, 18)}…` : query}”
                </span>
              )}
              {(query || activeFilters > 0) && (
                <button type="button" className="btn btn-ghost btn-sm px-2 text-muted" onClick={clearEverything} title="Clear search and all global filters">
                  <RotateCcw size={13} />
                  Clear {activeFilters > 0 ? 'filters' : 'search'}
                </button>
              )}
              <label className="flex items-center gap-1.5 text-[11px] text-muted">
                <span className="hidden sm:inline">Rows</span>
                <select
                  className="field field-sm !h-8 !w-[68px] !pl-2 text-[11.5px]"
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  aria-label="Rows per page"
                >
                  {PAGE_SIZES.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="data-table min-w-[1290px]">
              <thead>
                <tr>
                  <SortHeader label="Date / time" k="openTime" className="!pl-5" />
                  <SortHeader label="Pair" k="symbol" />
                  <SortHeader label="Side" k="side" />
                  <SortHeader label="Lots" k="lots" align="right" />
                  <SortHeader label="Entry" k="entryPrice" align="right" />
                  <SortHeader label="Exit" k="exitPrice" align="right" />
                  <SortHeader label="SL / TP" k="initialSl" align="right" />
                  <SortHeader label="Comm / Swap" k="costs" align="right" />
                  <SortHeader label="Net P&L" k="pnlNet" align="right" help="netPnl" />
                  <SortHeader label="R-multiple" k="realizedR" align="right" help="rMultiple" />
                  <SortHeader label="Duration" k="durationMin" align="right" />
                  <SortHeader label="Tag pills" k="setupTag" className="!pr-5" />
                </tr>
              </thead>
              <tbody>
                {pageItems.map((t) => {
                  const key = `${t.accountId}::${t.id}`;
                  const win = t.pnlNet > 0;
                  const loss = t.pnlNet < 0;
                  return (
                    <tr
                      key={key}
                      className="cursor-pointer"
                      tabIndex={0}
                      onClick={() => onOpenTrade(key)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && e.target === e.currentTarget) onOpenTrade(key);
                      }}
                      aria-label={`Open trade ${t.id} ${t.symbol}`}
                    >
                      <td className="!py-3 !pl-5">
                        <div className="num text-[12px] font-medium text-ink">{formatDayKey(t.openDayKey, 'medium')}</div>
                        <div className="num mt-0.5 text-[10.5px] text-muted">
                          {formatTime(t.openTime, timezone)} <span className="text-faint">→</span> {formatTime(t.closeTime, timezone)}
                        </div>
                      </td>
                      <td>
                        <div className="num text-[12.5px] font-semibold text-ink">{displaySymbol(t.symbol)}</div>
                        <div className="mt-0.5 max-w-[150px] truncate text-[10px] text-faint">
                          {showAccount ? t.accountName : t.rawSymbol !== t.symbol ? t.rawSymbol : t.id}
                        </div>
                      </td>
                      <td>
                        <span className={cx('pill !px-2 !py-0.5 !text-[10px]', t.side === 'BUY' ? 'pill-win' : 'pill-loss')}>
                          {t.side === 'BUY' ? 'Long' : 'Short'}
                        </span>
                      </td>
                      <td className="num !text-right">{t.lots.toFixed(2)}</td>
                      <td className="num !text-right">{formatPrice(t.entryPrice, t.symbol)}</td>
                      <td className="num !text-right">{formatPrice(t.exitPrice, t.symbol)}</td>
                      <td className="!text-right">
                        <div className="num text-[11px] leading-tight text-lossInk">{t.initialSl === null ? 'SL —' : `SL ${formatPrice(t.initialSl, t.symbol)}`}</div>
                        <div className="num mt-0.5 text-[11px] leading-tight text-tealInk">{t.takeProfit === null ? 'TP —' : `TP ${formatPrice(t.takeProfit, t.symbol)}`}</div>
                      </td>
                      <td className="!text-right">
                        <div className="num text-[11px] leading-tight text-muted">{money(t.commission, t.accountCurrency)}</div>
                        <div className="num mt-0.5 text-[11px] leading-tight text-faint">{money(t.swap, t.accountCurrency)}</div>
                      </td>
                      <td className={cx('num !text-right !text-[12.5px] font-semibold', win ? '!text-winInk' : loss ? '!text-lossInk' : '!text-muted')}>
                        {money(t.pnlNet, t.accountCurrency, { signed: true })}
                      </td>
                      <td className={cx('num !text-right font-semibold', (t.realizedR ?? 0) > 0 ? '!text-winInk' : (t.realizedR ?? 0) < 0 ? '!text-lossInk' : '!text-muted')}>
                        {t.realizedR === null ? '—' : formatR(t.realizedR, { signed: true })}
                      </td>
                      <td className="!text-right">
                        <div className="num text-[11.5px] text-ink2">{formatDuration(t.durationMin)}</div>
                        <div className="mt-0.5 text-[10px] text-faint">{t.session}</div>
                      </td>
                      <td className="!py-2 !pr-5">
                        <button
                          type="button"
                          onClick={(e) => openTagEditor(e, t)}
                          className="group/tags -mx-1.5 inline-flex max-w-[220px] flex-wrap items-center gap-1 rounded-lg border border-transparent px-1.5 py-1 text-left transition-colors hover:border-copperBorder hover:bg-copperSoft"
                          title="Quick edit setup and mistake tags"
                          aria-label={`Edit tags for ${t.symbol} ${t.id}`}
                        >
                          <TagPill tag={t.setupTag} kind="setup" />
                          {t.mistakeTag && <TagPill tag={t.mistakeTag} kind="mistake" />}
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-faint transition-colors group-hover/tags:text-copperInk">
                            <Pencil size={10.5} />
                            {!t.setupTag && !t.mistakeTag && 'Add tags'}
                          </span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Footer / pagination */}
          <div className="flex flex-col gap-3 border-t border-line px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted">
              <span>
                Showing <span className="num font-semibold text-ink">{firstShown}–{lastShown}</span> of <span className="num font-semibold text-ink">{sorted.length}</span>
                {query ? ` matching trades` : ' trades'}
              </span>
              {(sortKey !== 'openTime' || sortDir !== 'desc') && (
                <button type="button" className="inline-flex items-center gap-1 text-[11px] font-medium text-copperInk hover:text-copperStrong" onClick={resetSort}>
                  <RotateCcw size={11} /> Reset sort
                </button>
              )}
              <span className="hidden text-faint lg:inline">·</span>
              <span className="hidden text-[10.5px] text-faint lg:inline">Times in {timezone}</span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                aria-label="Previous page"
                title="Previous page"
              >
                <ChevronLeft size={16} />
              </button>
              {pageNumbers.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPage(n)}
                  aria-current={n === safePage ? 'page' : undefined}
                  aria-label={`Page ${n + 1}`}
                  className={cx(
                    'num flex h-7 min-w-7 items-center justify-center rounded-md px-1.5 text-[11.5px] font-medium transition-colors',
                    n === safePage ? 'bg-copper text-[#1b1208]' : 'text-muted hover:bg-panel2 hover:text-ink',
                  )}
                >
                  {n + 1}
                </button>
              ))}
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                aria-label="Next page"
                title="Next page"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </section>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10.5px] text-faint">
        <span>
          <InfoTip help="rMultiple" /> R-multiple uses the initial stop from the CSV.
        </span>
        <span>·</span>
        <span>
          <InfoTip help="maeMfe" /> MAE / MFE and screenshots live inside each trade.
        </span>
        <span>·</span>
        <span>Swipe the table sideways on a small screen.</span>
      </div>
    </div>
  );
}
