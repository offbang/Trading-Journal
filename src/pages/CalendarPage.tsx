import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Info, Sparkles, Upload } from 'lucide-react';
import type { DerivedTrade, MetricMode, Profile, Theme } from '../types';
import { buildDayStats, computeMetrics } from '../lib/analytics';
import {
  addDaysKey,
  formatDayKey,
  formatMetric,
  formatMonthKey,
  formatR,
  isoWeekNumber,
  money,
  monthShort,
  todayKey,
  weekStartKey,
  weekdayName,
} from '../lib/format';
import { InfoTip, PageHeader, Segmented, cx } from '../components/ui';

interface CalendarPageProps {
  filtered: DerivedTrade[];
  profile: Profile;
  baseCapital: number;
  timezone: string;
  theme: Theme;
  totalTradeCount: number;
  onOpenDay: (dayKey: string) => void;
  onOpenImport: () => void;
  onLoadSample: () => void;
}

function monthBounds(monthKey: string): { first: string; last: string; year: number; month: number; days: number } {
  const [y, m] = monthKey.split('-').map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { first: `${monthKey}-01`, last: `${monthKey}-${String(days).padStart(2, '0')}`, year: y, month: m, days };
}

function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatCellValue(net: number, r: number, mode: MetricMode, baseCapital: number, currency: string): string {
  if (mode === 'currency') return formatMetric(net, r, baseCapital, 'currency', currency, { signed: true, decimals: 0 });
  if (mode === 'percent') return formatMetric(net, r, baseCapital, 'percent', currency, { signed: true, decimals: 2 });
  return formatR(r, { signed: true, digits: 2 });
}

const WEEKDAY_HEADERS = [
  { dow: 1, label: 'Mon' },
  { dow: 2, label: 'Tue' },
  { dow: 3, label: 'Wed' },
  { dow: 4, label: 'Thu' },
  { dow: 5, label: 'Fri' },
  { dow: 6, label: 'Sat' },
  { dow: 0, label: 'Sun' },
];

export function CalendarPage({ filtered, profile, baseCapital, timezone, theme, totalTradeCount, onOpenDay, onOpenImport, onLoadSample }: CalendarPageProps) {
  void theme;
  const currency = profile.baseCurrency;
  const dayStats = useMemo(() => buildDayStats(filtered), [filtered]);
  const today = todayKey(timezone);
  const latestDay = useMemo(() => {
    if (!filtered.length) return null;
    return filtered.reduce((latest, t) => (t.dayKey > latest ? t.dayKey : latest), filtered[0].dayKey);
  }, [filtered]);

  const [monthKey, setMonthKey] = useState(() => (latestDay ?? today).slice(0, 7));
  const [mode, setMode] = useState<MetricMode>(profile.metricMode);
  useEffect(() => setMode(profile.metricMode), [profile.metricMode]);

  const bounds = monthBounds(monthKey);
  const weeks = useMemo(() => {
    const start = weekStartKey(bounds.first);
    const list: string[] = [];
    let cursor = start;
    // A month spans at most 6 Monday-based weeks.
    for (let i = 0; i < 6; i++) {
      list.push(cursor);
      cursor = addDaysKey(cursor, 7);
      if (cursor > bounds.last) break;
    }
    return list;
  }, [bounds.first, bounds.last]);

  const monthTrades = useMemo(() => filtered.filter((t) => t.dayKey.startsWith(monthKey)), [filtered, monthKey]);
  const monthMetrics = useMemo(() => computeMetrics(monthTrades), [monthTrades]);
  const monthDays = useMemo(() => Array.from(dayStats.values()).filter((d) => d.key.startsWith(monthKey)), [dayStats, monthKey]);
  const winningDays = monthDays.filter((d) => d.netPnl > 0).length;
  const losingDays = monthDays.filter((d) => d.netPnl < 0).length;
  const tradingDays = monthDays.length;
  const bestDay = monthDays.reduce<(typeof monthDays)[number] | null>((best, d) => (!best || d.netPnl > best.netPnl ? d : best), null);
  const monthNet = monthMetrics.netPnl;
  const monthR = monthMetrics.totalR;

  const weekRows = useMemo(
    () =>
      weeks.map((weekStart) => {
        const days = Array.from({ length: 7 }, (_, i) => addDaysKey(weekStart, i));
        let net = 0;
        let r = 0;
        let count = 0;
        for (const d of days) {
          if (!d.startsWith(monthKey)) continue;
          const stat = dayStats.get(d);
          if (stat) {
            net += stat.netPnl;
            r += stat.totalR;
            count += stat.count;
          }
        }
        return { weekStart, days, net, r, count };
      }),
    [weeks, monthKey, dayStats],
  );

  const goToday = () => setMonthKey(today.slice(0, 7));
  const goLatest = () => {
    if (latestDay) setMonthKey(latestDay.slice(0, 7));
    else setMonthKey(today.slice(0, 7));
  };

  const summaryChip = (label: string, value: React.ReactNode, tone?: 'win' | 'loss') => (
    <div className="rounded-[10px] border border-line bg-panel2/50 px-3 py-2">
      <div className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-faint">{label}</div>
      <div className={cx('num mt-1 text-[14px] font-semibold leading-none', tone === 'win' ? 'text-winInk' : tone === 'loss' ? 'text-lossInk' : 'text-ink')}>{value}</div>
    </div>
  );

  return (
    <div className="page-wrap">
      <PageHeader
        eyebrow="P&L calendar"
        title="Your month, day by day"
        subtitle="Each cell shows the net result of trades closed that day in your local timezone. Click any day to open its trades, intraday equity and journal note. Weekly totals sit on the right."
        actions={
          <>
            <button type="button" className="btn btn-secondary btn-sm sm:btn" onClick={goToday}>
              <CalendarDays size={15} />
              Today
            </button>
          </>
        }
      />

      {totalTradeCount === 0 && (
        <div className="card mb-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-copperBorder bg-copper-soft text-copperInk">
              <Sparkles size={17} />
            </span>
            <div>
              <div className="font-display text-[14px] font-semibold text-ink">Your calendar is waiting for its first trade</div>
              <p className="mt-0.5 text-[12px] text-muted">Import a CSV or load the demo workspace. Colored days, weekly totals and daily notes appear as soon as trades close.</p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenImport}>
              <Upload size={14} /> Import CSV
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onLoadSample}>
              <Sparkles size={14} className="text-tealInk" /> Load demo data
            </button>
          </div>
        </div>
      )}

      <section className="card overflow-hidden" data-tour="calendar-card">
        {/* Month toolbar */}
        <div className="flex flex-col gap-4 border-b border-line px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <button type="button" className="icon-btn" onClick={() => setMonthKey((m) => shiftMonth(m, -1))} aria-label="Previous month" title="Previous month">
                <ChevronLeft size={18} />
              </button>
              <h2 className="min-w-[150px] px-1 text-center font-display text-[19px] font-semibold tracking-[-0.025em] text-ink sm:min-w-[170px] sm:text-[21px]">
                {formatMonthKey(monthKey, 'long')}
              </h2>
              <button type="button" className="icon-btn" onClick={() => setMonthKey((m) => shiftMonth(m, 1))} aria-label="Next month" title="Next month">
                <ChevronRight size={18} />
              </button>
            </div>
            {(monthKey !== today.slice(0, 7) || latestDay) && (
              <button type="button" className="btn btn-ghost btn-sm px-2 text-[11.5px]" onClick={goLatest} title="Jump to the latest month with filtered trades">
                Latest activity
              </button>
            )}
            <span className="hidden h-6 w-px bg-line lg:block" />
            <Segmented
              options={[
                { value: 'currency', label: currency === 'USD' ? '$' : currency, title: 'Show daily net P&L in currency' },
                { value: 'percent', label: '%', title: 'Show daily return on starting capital' },
                { value: 'r', label: 'R', title: 'Show daily R-multiple total' },
              ]}
              value={mode}
              onChange={setMode}
              ariaLabel="Calendar value unit"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex">
            {summaryChip('Month net', formatCellValue(monthNet, monthR, mode, baseCapital, currency), monthNet > 0 ? 'win' : monthNet < 0 ? 'loss' : undefined)}
            {summaryChip('Winning days', `${winningDays} / ${tradingDays}`)}
            {summaryChip('Best day', bestDay && bestDay.netPnl > 0 ? formatCellValue(bestDay.netPnl, bestDay.totalR, mode, baseCapital, currency) : '—', bestDay && bestDay.netPnl > 0 ? 'win' : undefined)}
            {summaryChip('Trades', String(monthMetrics.tradeCount))}
          </div>
        </div>

        {/* Calendar grid */}
        <div className="overflow-x-auto">
          <div className="min-w-[900px] px-3 pb-3 pt-4 sm:px-5">
            {/* Weekday headers */}
            <div className="mb-2 grid gap-2" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr)) 112px' }}>
              {WEEKDAY_HEADERS.map((d) => (
                <div key={d.dow} className={cx('px-2 text-[10px] font-semibold uppercase tracking-[0.12em]', d.dow === 0 || d.dow === 6 ? 'text-faint' : 'text-muted')}>
                  {d.label}
                </div>
              ))}
              <div className="px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Week</div>
            </div>

            {/* Week rows */}
            <div className="space-y-2">
              {weekRows.map((week) => (
                <div key={week.weekStart} className="grid gap-2" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr)) 112px' }}>
                  {week.days.map((dayKey) => {
                    const inMonth = dayKey.startsWith(monthKey);
                    if (!inMonth) {
                      return <div key={dayKey} className="cal-cell-empty" aria-hidden />;
                    }
                    const stat = dayStats.get(dayKey);
                    const isToday = dayKey === today;
                    const dayNum = Number(dayKey.slice(8, 10));
                    const positive = Boolean(stat && stat.netPnl > 0);
                    const negative = Boolean(stat && stat.netPnl < 0);
                    const flat = Boolean(stat && stat.netPnl === 0);
                    const fullLabel = stat
                      ? `${formatDayKey(dayKey, 'long')}: ${money(stat.netPnl, currency, { signed: true })} across ${stat.count} ${stat.count === 1 ? 'trade' : 'trades'}, ${formatR(stat.totalR, { signed: true })}`
                      : `${formatDayKey(dayKey, 'long')}: no trades. Click to add a journal note.`;
                    return (
                      <button
                        key={dayKey}
                        type="button"
                        className="cal-cell group"
                        style={
                          positive
                            ? { background: 'var(--win-soft)', borderColor: 'var(--win-border)' }
                            : negative
                              ? { background: 'var(--loss-soft)', borderColor: 'var(--loss-border)' }
                              : flat
                                ? { background: 'var(--panel-3)', borderColor: 'var(--line-strong)' }
                                : undefined
                        }
                        onClick={() => onOpenDay(dayKey)}
                        aria-label={fullLabel}
                        title={fullLabel}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span
                            className={cx(
                              'num inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1 text-[11.5px] font-semibold leading-none',
                              isToday ? 'bg-copper text-[#1b1208] shadow-[0_4px_12px_rgba(217,130,43,0.3)]' : stat ? 'text-ink2' : 'text-faint',
                            )}
                          >
                            {dayNum}
                          </span>
                          {stat && (
                            <span className={cx('mt-1 h-1.5 w-1.5 rounded-full', positive ? 'bg-win' : negative ? 'bg-loss' : 'bg-faint')} aria-hidden />
                          )}
                        </div>

                        <div className="mt-auto">
                          {stat ? (
                            <>
                              <div
                                className={cx(
                                  'num truncate text-[16px] font-semibold leading-none tracking-[-0.03em] xl:text-[17px]',
                                  positive ? 'text-winInk' : negative ? 'text-lossInk' : 'text-muted',
                                )}
                              >
                                {formatCellValue(stat.netPnl, stat.totalR, mode, baseCapital, currency)}
                              </div>
                              <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px] leading-none text-muted">
                                <span>
                                  {stat.count} {stat.count === 1 ? 'trade' : 'trades'}
                                </span>
                                <span className="num text-faint">
                                  {mode === 'r' ? money(stat.netPnl, currency, { signed: true, compact: true, decimals: 0 }) : formatR(stat.totalR, { signed: true, digits: 1 })}
                                </span>
                              </div>
                            </>
                          ) : (
                            <div className="text-[10px] leading-none text-faint opacity-0 transition-opacity duration-150 group-hover:opacity-100">Add note →</div>
                          )}
                        </div>
                      </button>
                    );
                  })}

                  {/* Weekly total */}
                  <div
                    className={cx(
                      'flex min-h-[112px] flex-col justify-center rounded-[10px] border px-2.5 py-2.5',
                      week.count > 0 ? 'border-line bg-panel2/70' : 'border-dashed border-line bg-transparent',
                    )}
                  >
                    <div className="eyebrow !text-[8.5px]">Wk {isoWeekNumber(week.weekStart)}</div>
                    {week.count > 0 ? (
                      <>
                        <div
                          className={cx(
                            'num mt-1.5 truncate text-[13px] font-semibold leading-none tracking-[-0.03em]',
                            week.net > 0 ? 'text-winInk' : week.net < 0 ? 'text-lossInk' : 'text-muted',
                          )}
                        >
                          {formatCellValue(week.net, week.r, mode, baseCapital, currency)}
                        </div>
                        <div className="mt-1.5 text-[10px] leading-none text-muted">
                          {week.count} {week.count === 1 ? 'trade' : 'trades'}
                        </div>
                        {mode !== 'r' && <div className="num mt-1 text-[10px] leading-none text-faint">{formatR(week.r, { signed: true, digits: 1 })}</div>}
                      </>
                    ) : (
                      <div className="num mt-1.5 text-[13px] leading-none text-faint">—</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-col gap-2 border-t border-line px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px] border" style={{ background: 'var(--win-soft)', borderColor: 'var(--win-border)' }} /> Profit day
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px] border" style={{ background: 'var(--loss-soft)', borderColor: 'var(--loss-border)' }} /> Loss day
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px] border border-lineStrong bg-panel3" /> Flat / no trades
            </span>
          </div>
          <div className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-faint">
            <Info size={12} className="mt-0.5 shrink-0" />
            Weekly totals include only the days shown in this month. Trades are booked on their close date in {timezone}.
            <InfoTip help="metricMode" />
          </div>
        </div>
      </section>

      {tradingDays === 0 && totalTradeCount > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line bg-panel2/40 px-4 py-3 text-[12px] text-muted">
          <span>No trades closed in {formatMonthKey(monthKey, 'long')} for the current filters. Click any day to write a note, or jump to your latest activity.</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={goLatest}>
            Go to latest activity
          </button>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2 text-[10.5px] text-faint">
        <span>Calendar starts on Monday.</span>
        <span>·</span>
        <span>Monthly summary uses {mode === 'currency' ? currency : mode === 'percent' ? `% of ${money(baseCapital, currency)} starting capital` : 'realized R'}.</span>
      </div>
    </div>
  );
}
