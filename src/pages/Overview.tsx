import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Clock3,
  NotebookPen,
  Sparkles,
  TrendingUp,
  Upload,
} from 'lucide-react';
import type { DerivedTrade, Filters, MetricMode, PageId, Profile, Theme } from '../types';
import {
  buildEquityCurve,
  buildInsights,
  buildMistakeCosts,
  buildSessionStats,
  buildSetupStats,
  computeMetrics,
  formatPF,
} from '../lib/analytics';
import { SESSION_NAMES } from '../lib/constants';
import {
  displaySymbol,
  formatCompact,
  formatDayKey,
  formatMetric,
  formatPercent,
  formatR,
  formatSpan,
  formatTime,
  getZonedParts,
  money,
  round,
  tagLabel,
  todayKey,
  weekdayName,
  weekdayOfDayKey,
} from '../lib/format';
import { EquityChart, Sparkline, chartPalette } from '../components/Charts';
import { EmptyState, InfoTip, PageHeader, Segmented, TagPill, cx } from '../components/ui';

interface OverviewProps {
  profile: Profile;
  filtered: DerivedTrade[];
  totalTradeCount: number;
  baseCapital: number;
  timezone: string;
  theme: Theme;
  filters: Filters;
  sampleLoaded: boolean;
  onOpenImport: () => void;
  onOpenJournal: () => void;
  onNavigate: (page: PageId) => void;
  onOpenTrade: (key: string) => void;
  onFilterChange: (patch: Partial<Filters>) => void;
  onResetFilters: () => void;
  onLoadSample: () => void;
}

function greetingFor(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function KpiCard({
  label,
  help,
  unit,
  children,
  className,
  tourId,
}: {
  label: string;
  help: React.ComponentProps<typeof InfoTip>['help'];
  unit?: string;
  children: React.ReactNode;
  className?: string;
  tourId?: string;
}) {
  return (
    <div className={cx('card card-hover relative flex min-h-[172px] flex-col overflow-hidden p-4 sm:p-5', className)} data-tour={tourId}>
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[11.5px] font-semibold uppercase tracking-[0.09em] text-muted">{label}</span>
          <InfoTip help={help} />
        </div>
        {unit && <span className="rounded-full border border-line bg-panel2 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-faint">{unit}</span>}
      </div>
      <div className="relative z-10 mt-3 flex flex-1 flex-col">{children}</div>
    </div>
  );
}

export function Overview({
  profile,
  filtered,
  totalTradeCount,
  baseCapital,
  timezone,
  theme,
  filters,
  sampleLoaded,
  onOpenImport,
  onOpenJournal,
  onNavigate,
  onOpenTrade,
  onFilterChange,
  onResetFilters,
  onLoadSample,
}: OverviewProps) {
  const currency = profile.baseCurrency;
  const [chartMode, setChartMode] = useState<MetricMode>(profile.metricMode);
  useEffect(() => setChartMode(profile.metricMode), [profile.metricMode]);

  const metrics = useMemo(() => computeMetrics(filtered), [filtered]);
  const equity = useMemo(() => buildEquityCurve(filtered, baseCapital, timezone), [filtered, baseCapital, timezone]);
  const insights = useMemo(() => buildInsights(filtered, currency), [filtered, currency]);
  const sessionStats = useMemo(() => buildSessionStats(filtered), [filtered]);
  const setupStats = useMemo(() => buildSetupStats(filtered), [filtered]);
  const mistakes = useMemo(() => buildMistakeCosts(filtered), [filtered]);
  const recent = useMemo(
    () => [...filtered].sort((a, b) => new Date(b.closeTime).getTime() - new Date(a.closeTime).getTime()).slice(0, 6),
    [filtered],
  );
  const pal = chartPalette(theme);
  const today = todayKey(timezone);
  const hourNow = getZonedParts(new Date(), timezone).hour;
  const modeUnit = profile.metricMode === 'currency' ? currency : profile.metricMode === 'percent' ? '% capital' : 'R';
  const count = metrics.tradeCount;

  const netDisplay = count ? formatMetric(metrics.netPnl, metrics.totalR, baseCapital, profile.metricMode, currency, { signed: true }) : money(0, currency);
  const avgWinDisplay = count ? formatMetric(metrics.avgWin, metrics.avgWinR, baseCapital, profile.metricMode, currency) : '—';
  const avgLossDisplay = count ? formatMetric(-metrics.avgLoss, metrics.avgLossR, baseCapital, profile.metricMode, currency) : '—';
  const expectancyDisplay = count ? formatMetric(metrics.expectancy, metrics.avgR, baseCapital, profile.metricMode, currency, { signed: true }) : '—';

  const winRatePct = metrics.winRatePct;
  const pfLabel =
    count === 0
      ? { text: 'No trades', cls: 'pill-neutral' }
      : metrics.profitFactor === null
        ? { text: 'No losing trades', cls: 'pill-win' }
        : metrics.profitFactor >= 2
          ? { text: 'Strong', cls: 'pill-win' }
          : metrics.profitFactor >= 1.5
            ? { text: 'Healthy', cls: 'pill-win' }
            : metrics.profitFactor >= 1
              ? { text: 'Marginal', cls: 'pill-copper' }
              : { text: 'Underwater', cls: 'pill-loss' };
  const totalGross = metrics.grossWins + metrics.grossLosses;
  const winBarPct = totalGross > 0 ? (metrics.grossWins / totalGross) * 100 : 0;
  const avgMax = Math.max(metrics.avgWin, metrics.avgLoss, 0.0001);
  const dd = equity.summary;

  const activeAccountLabel =
    filters.accountId === 'all'
      ? 'all accounts'
      : `account: ${filtered[0]?.accountName ?? 'selected account'}`;

  const noTradesAtAll = totalTradeCount === 0;
  const noFilteredTrades = !noTradesAtAll && count === 0;

  const heroSparkValues = equity.points.length >= 2 ? equity.points.map((p) => p.cumPnl) : [0, 0];
  const heroSparkColor = metrics.netPnl > 0 ? '#34D399' : metrics.netPnl < 0 ? '#F87171' : '#D9822B';

  return (
    <div className="page-wrap">
      <PageHeader
        eyebrow={`${weekdayName(weekdayOfDayKey(today), false)} · ${formatDayKey(today, 'medium')}`}
        title={`${greetingFor(hourNow)}, ${profile.name || 'Trader'}.`}
        subtitle={`A live read on your edge across ${activeAccountLabel}. Every card follows the filter bar above.`}
        actions={
          <>
            <button type="button" className="btn btn-secondary btn-sm sm:btn" onClick={onOpenJournal}>
              <NotebookPen size={15} />
              Open journal
            </button>
            <button type="button" className="btn btn-secondary btn-sm sm:btn" onClick={() => onNavigate('analytics')}>
              <TrendingUp size={15} />
              Full analytics
            </button>
          </>
        }
      />

      {/* Insights / empty state */}
      {noTradesAtAll ? (
        <section className="card relative mb-4 overflow-hidden p-5 sm:mb-5 sm:p-6">
          <div
            className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full blur-2xl"
            style={{ background: 'radial-gradient(circle, rgba(217,130,43,0.22), transparent 70%)' }}
          />
          <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-copperBorder bg-copper-soft text-copperInk">
                <Sparkles size={20} />
              </span>
              <div>
                <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink">Your command center is ready</h2>
                <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-muted">
                  Import a broker CSV export, paste raw rows, or load the {sampleLoaded ? 'demo' : '30-trade demo workspace'} to bring the KPI cards, equity curve, calendar and playbook to life. Every number recalculates from the same trades.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <button type="button" className="btn btn-primary" onClick={onOpenImport}>
                <Upload size={15} />
                Import CSV
              </button>
              {!sampleLoaded && (
                <button type="button" className="btn btn-secondary" onClick={onLoadSample}>
                  <Sparkles size={15} className="text-tealInk" />
                  Load demo data
                </button>
              )}
            </div>
          </div>
        </section>
      ) : noFilteredTrades ? (
        <section className="card mb-4 flex flex-col gap-3 p-4 sm:mb-5 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-panel2 text-muted">
              <AlertTriangle size={17} />
            </span>
            <div>
              <div className="font-display text-[14px] font-semibold text-ink">No trades match the current filters</div>
              <p className="mt-0.5 text-[12px] text-muted">Your {totalTradeCount} trades are still here. Reset the filters or widen the date range to see them again.</p>
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm shrink-0" onClick={onResetFilters}>
            Reset filters
          </button>
        </section>
      ) : (
        <section className="card relative mb-4 overflow-hidden p-4 sm:mb-5 sm:p-5">
          <div className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-copper via-copperStrong to-teal" />
          <div className="flex flex-wrap items-center justify-between gap-2 pl-1">
            <div className="flex items-center gap-2">
              <Sparkles size={15} className="text-copperInk" />
              <span className="font-display text-[13px] font-semibold text-ink">Quick insights</span>
              <span className="pill pill-neutral !text-[10px]">from {count} filtered {count === 1 ? 'trade' : 'trades'}</span>
            </div>
            <span className="text-[10.5px] text-faint">Auto-written from your tagged history</span>
          </div>
          <div className="mt-3 grid gap-2.5 pl-1 sm:grid-cols-2 xl:grid-cols-3">
            {insights.map((ins) => {
              const Icon = ins.tone === 'leak' ? AlertTriangle : ins.tone === 'timing' ? Clock3 : ins.tone === 'neutral' ? Sparkles : TrendingUp;
              const toneCls =
                ins.tone === 'leak'
                  ? 'border-loss-border bg-lossSoft/60 text-lossInk'
                  : ins.tone === 'timing'
                    ? 'border-copperBorder bg-copperSoft/60 text-copperInk'
                    : ins.tone === 'neutral'
                      ? 'border-line bg-panel2 text-tealInk'
                      : 'border-win-border bg-winSoft/60 text-winInk';
              return (
                <div key={ins.title} className="flex items-start gap-2.5 rounded-[10px] border border-line bg-panel2/50 px-3 py-2.5">
                  <span className={cx('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border', toneCls)}>
                    <Icon size={14} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-faint">{ins.title}</div>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-ink2">{ins.text}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* KPI cards */}
      <section data-tour="kpi-cards" className="mb-4 space-y-3 sm:mb-5" aria-label="Key performance indicators">
        <div className="grid gap-3 lg:grid-cols-12">
          <KpiCard
            label="Net P&L"
            help="netPnl"
            unit={modeUnit}
            className="min-h-[184px] lg:col-span-5"
          >
            <div
              className="pointer-events-none absolute inset-0"
              style={{ background: 'radial-gradient(420px 180px at 100% 0%, rgba(217,130,43,0.11), transparent 72%)' }}
            />
            <div className="relative z-10 flex flex-1 flex-col justify-between pb-7">
              <div>
                <div className={cx('num text-[32px] font-semibold leading-none tracking-[-0.045em] sm:text-[38px]', metrics.netPnl > 0 ? 'text-winInk' : metrics.netPnl < 0 ? 'text-lossInk' : 'text-ink')}>
                  {netDisplay}
                </div>
                <div className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
                  {count === 0 ? (
                    'No closed trades in this slice yet.'
                  ) : profile.metricMode === 'currency' ? (
                    <>
                      {count} closed {count === 1 ? 'trade' : 'trades'} · ending balance{' '}
                      <span className="num text-ink2">{money(baseCapital + metrics.netPnl, currency)}</span>
                    </>
                  ) : profile.metricMode === 'percent' ? (
                    <>
                      <span className="num text-ink2">{money(metrics.netPnl, currency, { signed: true })}</span> on{' '}
                      <span className="num text-ink2">{money(baseCapital, currency)}</span> starting capital
                    </>
                  ) : (
                    <>
                      <span className="num text-ink2">{money(metrics.netPnl, currency, { signed: true })}</span> · {formatR(metrics.totalR, { signed: true })} across {metrics.rCount} trades with a stop
                    </>
                  )}
                </div>
              </div>
            </div>
            <div className="kpi-spark">
              <Sparkline values={heroSparkValues} stroke={heroSparkColor} height={78} />
            </div>
          </KpiCard>

          <KpiCard label="Win rate" help="winRate" unit="closed trades" className="lg:col-span-3">
            <div className="flex flex-1 items-center gap-4">
              <div
                className="relative flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-full"
                style={{ background: `conic-gradient(${count ? 'var(--win)' : 'var(--panel-3)'} ${winRatePct * 3.6}deg, var(--panel-3) 0deg)` }}
              >
                <div className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-panel">
                  <span className="num text-[15px] font-semibold text-ink">{count ? formatPercent(winRatePct, 0) : '—'}</span>
                </div>
              </div>
              <div className="min-w-0">
                <div className="num text-[26px] font-semibold leading-none tracking-[-0.04em] text-ink">{count ? formatPercent(winRatePct, 1) : '—'}</div>
                <div className="mt-2 text-[11.5px] leading-relaxed text-muted">
                  <span className="num text-winInk">{metrics.wins} wins</span> · <span className="num text-lossInk">{metrics.losses} losses</span>
                  {metrics.breakevens > 0 && <span className="num"> · {metrics.breakevens} flat</span>}
                </div>
                <div className="mt-0.5 text-[10.5px] text-faint">Breakeven trades stay in the denominator.</div>
              </div>
            </div>
          </KpiCard>

          <KpiCard label="Profit factor" help="profitFactor" unit="gross win ÷ loss" className="lg:col-span-4">
            <div className="flex flex-1 flex-col justify-between">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div className="num text-[30px] font-semibold leading-none tracking-[-0.04em] text-ink">{formatPF(metrics.profitFactor, count)}</div>
                <span className={cx('pill !text-[10px]', pfLabel.cls)}>{pfLabel.text}</span>
              </div>
              <div className="mt-3">
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-panel3">
                  <div className="h-full rounded-l-full bg-win transition-all duration-500" style={{ width: `${winBarPct}%` }} />
                  <div className="h-full rounded-r-full bg-loss transition-all duration-500" style={{ width: `${100 - winBarPct}%` }} />
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px]">
                  <span className="text-muted">
                    Wins <span className="num font-medium text-winInk">{money(metrics.grossWins, currency, { compact: true })}</span>
                  </span>
                  <span className="text-muted">
                    Losses <span className="num font-medium text-lossInk">{money(metrics.grossLosses, currency, { compact: true })}</span>
                  </span>
                </div>
                <div className="mt-1 text-[10.5px] text-faint">
                  {count === 0 ? 'Import trades to calculate profit factor.' : metrics.profitFactor === null ? 'No losing trades in this slice.' : `You keep ${metrics.profitFactor.toFixed(2)} for every 1.00 lost.`}
                </div>
              </div>
            </div>
          </KpiCard>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-12">
          <KpiCard label="Avg win vs avg loss" help="avgWinLoss" unit={profile.metricMode === 'r' ? 'R' : profile.metricMode === 'percent' ? '% capital' : currency} className="xl:col-span-4 !min-h-[160px]">
            <div className="flex flex-1 flex-col justify-between">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-[10.5px] font-medium text-muted">Average win</div>
                  <div className="num mt-1 text-[20px] font-semibold leading-none text-winInk">{avgWinDisplay}</div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-panel3">
                    <div className="h-full rounded-full bg-win" style={{ width: `${count ? Math.max(4, (metrics.avgWin / avgMax) * 100) : 0}%` }} />
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] font-medium text-muted">Average loss</div>
                  <div className="num mt-1 text-[20px] font-semibold leading-none text-lossInk">{avgLossDisplay}</div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-panel3">
                    <div className="h-full rounded-full bg-loss" style={{ width: `${count ? Math.max(4, (metrics.avgLoss / avgMax) * 100) : 0}%` }} />
                  </div>
                </div>
              </div>
              <div className="mt-3 text-[10.5px] text-faint">
                {count === 0
                  ? 'No winners or losers yet.'
                  : metrics.avgLoss > 0
                    ? `Win / loss ratio ${ (metrics.avgWin / metrics.avgLoss).toFixed(2)}×. ${metrics.avgWin > metrics.avgLoss ? 'Winners are larger than losers.' : 'You need a high win rate to overcome the loss size.'}`
                    : 'No losing trades in this slice.'}
              </div>
            </div>
          </KpiCard>

          <KpiCard label="Expectancy" help="expectancy" unit="per trade" className="xl:col-span-4 !min-h-[160px]">
            <div className="flex flex-1 flex-col justify-between">
              <div>
                <div className={cx('num text-[28px] font-semibold leading-none tracking-[-0.04em]', metrics.expectancy > 0 ? 'text-winInk' : metrics.expectancy < 0 ? 'text-lossInk' : 'text-ink')}>
                  {expectancyDisplay}
                </div>
                <div className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
                  What an average trade adds. In risk units:{' '}
                  <span className="num font-medium text-ink2">{metrics.avgR === null ? '—' : formatR(metrics.avgR, { signed: true })}</span>
                  {count > 0 && profile.metricMode === 'r' && (
                    <>
                      {' '}
                      · <span className="num text-ink2">{money(metrics.expectancy, currency, { signed: true })}</span>
                    </>
                  )}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-faint">
                <span>
                  Win rate × avg win <span className="num text-muted">−</span> loss rate × avg loss
                </span>
              </div>
            </div>
          </KpiCard>

          <KpiCard label="Max drawdown" help="drawdown" unit="peak to trough" className="xl:col-span-4 !min-h-[160px]">
            <div className="flex flex-1 flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <span className={cx('num text-[28px] font-semibold leading-none tracking-[-0.04em]', count ? 'text-lossInk' : 'text-ink')}>
                    {count ? formatPercent(dd.maxDrawdownPct, 2) : '—'}
                  </span>
                  {count > 0 && <span className="num text-[12px] font-medium text-muted">−{money(dd.maxDrawdown, currency)}</span>}
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-panel3">
                  <div className="h-full rounded-full bg-loss" style={{ width: `${count ? Math.min(100, Math.max(3, dd.maxDrawdownPct * 6)) : 0}%` }} />
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                  <span>
                    Peak to trough <span className="num text-ink2">{formatSpan(dd.peakToTroughMs)}</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    Recovery <span className="num text-ink2">{dd.recoveryFactor === null ? '—' : `${dd.recoveryFactor.toFixed(2)}×`}</span>
                    <InfoTip help="recoveryFactor" />
                  </span>
                </div>
              </div>
              <div className="mt-2 text-[10.5px] text-faint">
                {count === 0 ? 'Drawdown starts with your first closed trade.' : dd.maxDrawdown <= 0.005 ? 'No drawdown in this slice. Smooth sailing.' : dd.maxDdTroughDay ? `Deepest point reached on ${formatDayKey(dd.maxDdTroughDay, 'medium')}.` : ''}
              </div>
            </div>
          </KpiCard>
        </div>
      </section>

      {/* Equity + session edge */}
      <section className="mb-4 grid gap-4 xl:grid-cols-12">
        <div className="card overflow-hidden xl:col-span-8">
          <div className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="font-display text-[15px] font-semibold text-ink">Cumulative equity curve</h2>
                <InfoTip help="equityCurve" />
              </div>
              <p className="mt-0.5 text-[11.5px] text-muted">
                {chartMode === 'currency'
                  ? `${money(equity.startingBalance, currency)} start → ${money(equity.finalBalance, currency)} after ${count} closed ${count === 1 ? 'trade' : 'trades'}`
                  : chartMode === 'percent'
                    ? `Return on ${money(baseCapital, currency)} starting capital`
                    : `Cumulative realized R across ${metrics.rCount} trades with a stop`}
              </p>
            </div>
            <Segmented
              options={[
                { value: 'currency', label: currency === 'USD' ? '$' : currency, title: 'Show in account currency' },
                { value: 'percent', label: '%', title: 'Show as % of starting capital' },
                { value: 'r', label: 'R', title: 'Show cumulative R-multiples' },
              ]}
              value={chartMode}
              onChange={setChartMode}
              ariaLabel="Equity curve unit"
            />
          </div>
          <div className="px-2 pb-2 pt-3 sm:px-4">
            <EquityChart points={equity.points} mode={chartMode} baseCapital={baseCapital} currency={currency} theme={theme} height={302} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 sm:px-5">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-muted">
              <span>
                Net <span className={cx('num font-semibold', metrics.netPnl >= 0 ? 'text-winInk' : 'text-lossInk')}>{money(metrics.netPnl, currency, { signed: true })}</span>
              </span>
              <span>
                Best trade <span className="num font-medium text-winInk">{money(metrics.bestTrade, currency, { signed: true })}</span>
              </span>
              <span>
                Worst trade <span className="num font-medium text-lossInk">{money(metrics.worstTrade, currency, { signed: true })}</span>
              </span>
            </div>
            <button type="button" className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-copperInk transition-colors hover:text-copperStrong" onClick={() => onNavigate('analytics')}>
              Open analytics <ArrowUpRight size={13} />
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-4 xl:col-span-4">
          <div className="card flex-1 overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-4 sm:px-5">
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className="font-display text-[15px] font-semibold text-ink">Session edge</h2>
                  <InfoTip help="sessionEdge" />
                </div>
                <p className="mt-0.5 text-[11.5px] text-muted">By local open time · click to filter</p>
              </div>
            </div>
            <div className="space-y-2 p-3 sm:p-4">
              {SESSION_NAMES.map((session) => {
                const stat = sessionStats.find((s) => s.key === session);
                const active = filters.session === session;
                if (!stat) {
                  return (
                    <div key={session} className="flex items-center justify-between rounded-lg border border-line/70 px-3 py-2.5 opacity-55">
                      <span className="text-[12px] font-medium text-muted">{session}</span>
                      <span className="text-[11px] text-faint">No trades</span>
                    </div>
                  );
                }
                const color = stat.netPnl > 0 ? '#34D399' : stat.netPnl < 0 ? '#F87171' : '#6B7280';
                const maxAbs = Math.max(...sessionStats.map((s) => Math.abs(s.netPnl)), 1);
                return (
                  <button
                    key={session}
                    type="button"
                    onClick={() => onFilterChange({ session: active ? 'all' : session })}
                    title={`Filter by ${session} session`}
                    className={cx(
                      'block w-full rounded-lg border px-3 py-2.5 text-left transition-colors',
                      active ? 'border-copperBorder bg-copperSoft' : 'border-line bg-panel2/40 hover:border-lineStrong hover:bg-panel2',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
                        <span className="h-2 w-2 rounded-full" style={{ background: color }} />
                        {session}
                        <span className="num text-[10.5px] font-normal text-faint">{stat.count} {stat.count === 1 ? 'trade' : 'trades'}</span>
                      </span>
                      <span className={cx('num text-[12.5px] font-semibold', stat.netPnl > 0 ? 'text-winInk' : stat.netPnl < 0 ? 'text-lossInk' : 'text-muted')}>
                        {money(stat.netPnl, currency, { signed: true })}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-2.5">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel3">
                        <div className="h-full rounded-full" style={{ width: `${Math.max(4, (Math.abs(stat.netPnl) / maxAbs) * 100)}%`, background: color }} />
                      </div>
                      <span className="num w-[54px] text-right text-[10px] text-muted">WR {formatPercent(stat.winRate * 100, 0)}</span>
                      <span className="num w-[48px] text-right text-[10px] text-muted">{formatR(stat.totalR, { signed: true })}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
              <div className="flex items-center gap-1.5">
                <h2 className="font-display text-[14px] font-semibold text-ink">Costliest habits</h2>
                <InfoTip help="mistakeCost" />
              </div>
              <button type="button" className="inline-flex items-center gap-1 text-[11px] font-semibold text-copperInk hover:text-copperStrong" onClick={() => onNavigate('reports')}>
                Report <ArrowRight size={12} />
              </button>
            </div>
            <div className="p-3 sm:p-4">
              {mistakes.filter((m) => m.cost > 0).length === 0 ? (
                <div className="flex items-start gap-2.5 px-1 py-1.5 text-[11.5px] leading-relaxed text-muted">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-winSoft text-winInk">
                    <Sparkles size={13} />
                  </span>
                  {count === 0 ? 'No trades in this slice yet.' : 'No tagged mistake is net negative. Keep tagging to keep it that way.'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {mistakes
                    .filter((m) => m.cost > 0)
                    .slice(0, 3)
                    .map((m, i) => {
                      const topCost = mistakes[0]?.cost || 1;
                      return (
                        <div key={m.tag}>
                          <div className="flex items-center justify-between gap-2 text-[12px]">
                            <span className="flex min-w-0 items-center gap-2">
                              <span className="num text-[10px] text-faint">0{i + 1}</span>
                              <span className="truncate font-medium text-ink">{tagLabel(m.tag)}</span>
                              <span className="num text-[10.5px] text-faint">×{m.count}</span>
                            </span>
                            <span className="num shrink-0 font-semibold text-lossInk">−{money(m.cost, currency)}</span>
                          </div>
                          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-panel3">
                            <div className="h-full rounded-full bg-loss" style={{ width: `${Math.max(6, (m.cost / topCost) * 100)}%` }} />
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Recent trades + top setups */}
      <section className="grid gap-4 xl:grid-cols-12">
        <div className="card overflow-hidden xl:col-span-8">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-4 sm:px-5">
            <div>
              <h2 className="font-display text-[15px] font-semibold text-ink">Recent trades</h2>
              <p className="mt-0.5 text-[11.5px] text-muted">Latest closes in the current slice</p>
            </div>
            <button type="button" className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-copperInk hover:text-copperStrong" onClick={() => onNavigate('trades')}>
              View trade log <ArrowUpRight size={13} />
            </button>
          </div>
          {recent.length === 0 ? (
            <EmptyState
              compact
              icon={<TrendingUp size={18} />}
              title="No recent trades to show"
              text="Once trades close inside your filters, the latest six appear here with a direct link to their notes."
              action={
                !noTradesAtAll ? undefined : (
                  <button type="button" className="btn btn-primary btn-sm" onClick={onOpenImport}>
                    <Upload size={13} /> Import CSV
                  </button>
                )
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table min-w-[620px]">
                <thead>
                  <tr>
                    <th>Closed</th>
                    <th>Pair</th>
                    <th>Side</th>
                    <th className="!text-right">Net P&amp;L</th>
                    <th className="!text-right">R</th>
                    <th>Setup</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((t) => (
                    <tr
                      key={`${t.accountId}::${t.id}`}
                      className="cursor-pointer"
                      tabIndex={0}
                      onClick={() => onOpenTrade(`${t.accountId}::${t.id}`)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') onOpenTrade(`${t.accountId}::${t.id}`);
                      }}
                      aria-label={`Open trade ${t.id} ${t.symbol}`}
                    >
                      <td className="num text-muted">
                        {formatDayKey(t.dayKey, 'short')} <span className="text-faint">· {formatTime(t.closeTime, timezone)}</span>
                      </td>
                      <td className="num font-semibold text-ink">{displaySymbol(t.symbol)}</td>
                      <td>
                        <span className={cx('pill !px-2 !py-0 !text-[10px]', t.side === 'BUY' ? 'pill-win' : 'pill-loss')}>{t.side === 'BUY' ? 'Long' : 'Short'}</span>
                      </td>
                      <td className={cx('num !text-right font-semibold', t.pnlNet > 0 ? 'text-winInk' : t.pnlNet < 0 ? 'text-lossInk' : 'text-muted')}>
                        {money(t.pnlNet, t.accountCurrency, { signed: true })}
                      </td>
                      <td className={cx('num !text-right', (t.realizedR ?? 0) > 0 ? 'text-winInk' : (t.realizedR ?? 0) < 0 ? 'text-lossInk' : 'text-muted')}>
                        {t.realizedR === null ? '—' : formatR(t.realizedR, { signed: true })}
                      </td>
                      <td>
                        <div className="flex max-w-[190px] flex-wrap items-center gap-1">
                          <TagPill tag={t.setupTag} kind="setup" />
                          {t.mistakeTag && <TagPill tag={t.mistakeTag} kind="mistake" />}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card overflow-hidden xl:col-span-4">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-4 sm:px-5">
            <div>
              <h2 className="font-display text-[15px] font-semibold text-ink">Playbook pulse</h2>
              <p className="mt-0.5 text-[11.5px] text-muted">Setups ranked by net P&amp;L in this slice</p>
            </div>
            <button type="button" className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-copperInk hover:text-copperStrong" onClick={() => onNavigate('playbook')}>
              Playbook <ArrowRight size={12} />
            </button>
          </div>
          {setupStats.length === 0 ? (
            <EmptyState compact icon={<TrendingUp size={18} />} title="No setup stats yet" text="Tag setups in the trade log and this card ranks them automatically." />
          ) : (
            <div className="divide-y divide-line">
              {setupStats.slice(0, 4).map((s) => (
                <div key={s.key} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-panel2 text-[10px] font-bold text-copperInk">
                    {s.count}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.5px] font-semibold text-ink">{s.label}</div>
                    <div className="num mt-0.5 text-[10.5px] text-muted">
                      {formatPercent(s.winRate * 100, 0)} win · {formatR(s.totalR, { signed: true })}
                    </div>
                  </div>
                  <div className={cx('num shrink-0 text-right text-[12.5px] font-semibold', s.netPnl > 0 ? 'text-winInk' : s.netPnl < 0 ? 'text-lossInk' : 'text-muted')}>
                    {money(s.netPnl, currency, { signed: true, compact: true })}
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="border-t border-line px-4 py-3 text-[10.5px] leading-relaxed text-faint sm:px-5">
            Tip: click a bar in Analytics, or a session row above, to slice the whole workspace.
          </div>
        </div>
      </section>
    </div>
  );
}
