import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Crosshair, LineChart as LineChartIcon, Sparkles, Upload, X } from 'lucide-react';
import type { DerivedTrade, Filters, MetricMode, Profile, Theme } from '../types';
import {
  buildEquityCurve,
  buildHourBuckets,
  buildPairStats,
  buildWeekdayBuckets,
  computeMetrics,
} from '../lib/analytics';
import {
  displaySymbol,
  formatMetric,
  formatPercent,
  formatR,
  formatSpan,
  money,
  pad2,
  weekdayName,
} from '../lib/format';
import {
  DrawdownChart,
  EquityChart,
  HoldingScatterChart,
  HourBarChart,
  MaeMfeScatterChart,
  PairBarChart,
  WeekdayBarChart,
} from '../components/Charts';
import { EmptyState, InfoTip, PageHeader, Segmented, cx } from '../components/ui';

interface AnalyticsPageProps {
  filtered: DerivedTrade[];
  totalTradeCount: number;
  profile: Profile;
  baseCapital: number;
  timezone: string;
  theme: Theme;
  filters: Filters;
  onFilterChange: (patch: Partial<Filters>) => void;
  onResetFilters: () => void;
  onOpenImport: () => void;
  onLoadSample: () => void;
  onOpenTrade: (key: string) => void;
}

function medianOf(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function ChartCard({
  title,
  help,
  subtitle,
  actions,
  children,
  footer,
  className,
}: {
  title: string;
  help: React.ComponentProps<typeof InfoTip>['help'];
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cx('card flex min-w-0 flex-col overflow-hidden', className)}>
      <div className="flex flex-col gap-2.5 border-b border-line px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="font-display text-[15px] font-semibold text-ink">{title}</h2>
            <InfoTip help={help} />
          </div>
          {subtitle && <div className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{subtitle}</div>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-1.5">{actions}</div>}
      </div>
      <div className="min-w-0 flex-1">{children}</div>
      {footer && <div className="border-t border-line px-4 py-3 text-[10.5px] leading-relaxed text-faint sm:px-5">{footer}</div>}
    </section>
  );
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <button
      type="button"
      onClick={onClear}
      className="inline-flex h-7 items-center gap-1 rounded-full border border-copperBorder bg-copperSoft px-2.5 text-[10.5px] font-semibold text-copperInk transition-colors hover:border-copper"
      title="Clear this chart filter"
    >
      {label}
      <X size={11} />
    </button>
  );
}

function DdStat({ label, value, sub, help }: { label: string; value: string; sub?: string; help?: React.ComponentProps<typeof InfoTip>['help'] }) {
  return (
    <div className="rounded-[10px] border border-line bg-panel2/50 px-3 py-2.5">
      <div className="flex items-center gap-1 text-[9.5px] font-semibold uppercase tracking-[0.09em] text-faint">
        {label}
        {help && <InfoTip help={help} />}
      </div>
      <div className="num mt-1.5 text-[15px] font-semibold leading-none text-ink">{value}</div>
      {sub && <div className="mt-1 text-[10px] leading-tight text-muted">{sub}</div>}
    </div>
  );
}

export function AnalyticsPage({
  filtered,
  totalTradeCount,
  profile,
  baseCapital,
  timezone,
  theme,
  filters,
  onFilterChange,
  onResetFilters,
  onOpenImport,
  onLoadSample,
  onOpenTrade,
}: AnalyticsPageProps) {
  const currency = profile.baseCurrency;
  const [viewMode, setViewMode] = useState<MetricMode>(profile.metricMode);
  useEffect(() => setViewMode(profile.metricMode), [profile.metricMode]);

  const metrics = useMemo(() => computeMetrics(filtered), [filtered]);
  const equity = useMemo(() => buildEquityCurve(filtered, baseCapital, timezone), [filtered, baseCapital, timezone]);
  const weekdayBuckets = useMemo(() => buildWeekdayBuckets(filtered, viewMode, baseCapital), [filtered, viewMode, baseCapital]);
  const hourBuckets = useMemo(() => buildHourBuckets(filtered, viewMode, baseCapital), [filtered, viewMode, baseCapital]);
  const pairStats = useMemo(() => buildPairStats(filtered), [filtered]);

  const maeTrades = useMemo(() => filtered.filter((t) => t.mae !== null && t.mfe !== null), [filtered]);
  const maeInsights = useMemo(() => {
    if (!maeTrades.length) return null;
    const winners = maeTrades.filter((t) => t.pnlNet > 0);
    const losers = maeTrades.filter((t) => t.pnlNet < 0);
    const medianMaeW = medianOf(winners.map((t) => t.mae as number));
    const medianMaeL = medianOf(losers.map((t) => t.mae as number));
    const medianMfeW = medianOf(winners.map((t) => t.mfe as number));
    const medianMfeL = medianOf(losers.map((t) => t.mfe as number));
    const peakSum = maeTrades.reduce((s, t) => s + (t.mfe as number), 0);
    const keptSum = maeTrades.reduce((s, t) => s + Math.max(0, t.pnlNet), 0);
    const givenBack = maeTrades.reduce((s, t) => s + Math.max(0, (t.mfe as number) - Math.max(0, t.pnlNet)), 0);
    const keptPct = peakSum > 0 ? (keptSum / peakSum) * 100 : null;
    const winnersWithHeat = winners.filter((t) => (t.mae as number) > 0.005).length;
    return { medianMaeW, medianMaeL, medianMfeW, medianMfeL, peakSum, keptSum, givenBack, keptPct, winnersWithHeat, winnersCount: winners.length, losersCount: losers.length, total: maeTrades.length };
  }, [maeTrades]);

  const unitLabel = viewMode === 'currency' ? currency : viewMode === 'percent' ? '% of capital' : 'R-multiples';
  const activePairLabel = filters.symbol !== 'all' ? displaySymbol(filters.symbol) : null;

  const header = (
    <PageHeader
      eyebrow="Analytics studio"
      title="Find the pattern behind the P&L"
      subtitle="Every chart rebuilds from the same filtered trades. Hover for exact values, then click a bar or dot to slice the whole workspace by weekday, hour or pair."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10.5px] font-medium uppercase tracking-[0.09em] text-faint">Chart unit</span>
          <Segmented
            options={[
              { value: 'currency', label: currency === 'USD' ? '$' : currency, title: 'Show charts in account currency' },
              { value: 'percent', label: '%', title: 'Show charts as % of starting capital' },
              { value: 'r', label: 'R', title: 'Show charts in realized R-multiples' },
            ]}
            value={viewMode}
            onChange={setViewMode}
            ariaLabel="Chart unit"
          />
        </div>
      }
    />
  );

  if (filtered.length === 0) {
    return (
      <div className="page-wrap">
        {header}
        <div className="card">
          <EmptyState
            icon={<LineChartIcon size={20} />}
            title={totalTradeCount === 0 ? 'No trades to analyse yet' : 'No trades match the current filters'}
            text={
              totalTradeCount === 0
                ? 'Import a broker CSV or load the demo workspace. The equity curve, drawdown, weekday and hour patterns, pair breakdown, holding-time scatter and MAE/MFE map all fill themselves.'
                : `Your ${totalTradeCount} trades are still here. Reset the filters or widen the date range to bring the charts back.`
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
                <button type="button" className="btn btn-primary" onClick={onResetFilters}>
                  Reset filters
                </button>
              )
            }
          />
        </div>
      </div>
    );
  }

  const dd = equity.summary;

  return (
    <div className="page-wrap">
      {header}

      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
        <span>
          <span className="font-semibold text-ink">{metrics.tradeCount}</span> closed trades in this slice
        </span>
        <span className="text-faint">·</span>
        <span>
          Charts show <span className="font-medium text-ink2">{unitLabel}</span>
        </span>
        <span className="text-faint">·</span>
        <span>Hover any mark for exact values</span>
      </div>

      {/* Row 1: equity + drawdown */}
      <div className="mb-4 grid gap-4 xl:grid-cols-12">
        <ChartCard
          className="xl:col-span-8"
          title="Cumulative equity curve"
          help="equityCurve"
          subtitle={
            viewMode === 'currency'
              ? `Closed-trade balance from ${money(equity.startingBalance, currency)} to ${money(equity.finalBalance, currency)}.`
              : viewMode === 'percent'
                ? `Cumulative return on ${money(baseCapital, currency)} starting capital.`
                : `Cumulative realized R-multiples. Trades without an initial stop do not add R.`
          }
          actions={
            <span className="pill pill-neutral !text-[10px]">
              {metrics.tradeCount} points
            </span>
          }
          footer={`Net ${money(metrics.netPnl, currency, { signed: true })} · Total R ${formatR(metrics.totalR, { signed: true })} · Ending balance ${money(baseCapital + metrics.netPnl, currency)}. With active filters, the curve starts from the selected accounts’ starting balance.`}
        >
          <div className="px-2 pb-2 pt-4 sm:px-4">
            <EquityChart points={equity.points} mode={viewMode} baseCapital={baseCapital} currency={currency} theme={theme} height={318} />
          </div>
        </ChartCard>

        <ChartCard
          className="xl:col-span-4"
          title="Underwater curve"
          help="drawdown"
          subtitle="How far equity sits below its high-water mark after each close."
          actions={dd.maxDrawdown > 0 ? <span className="pill pill-loss !text-[10px]">Max {formatPercent(dd.maxDrawdownPct, 1)}</span> : undefined}
        >
          <div className="grid grid-cols-2 gap-2 px-4 pt-4 sm:px-5">
            <DdStat label="Max drawdown" value={formatPercent(dd.maxDrawdownPct, 2)} sub={`−${money(dd.maxDrawdown, currency)} from peak`} />
            <DdStat label="Peak → trough" value={formatSpan(dd.peakToTroughMs)} sub={dd.maxDdTroughDay ? `trough on ${dd.maxDdTroughDay}` : 'no underwater period'} help="peakToTrough" />
            <DdStat label="Longest recovery" value={formatSpan(dd.longestRecoveryMs)} sub="peak back to peak, or open" />
            <DdStat label="Recovery factor" value={dd.recoveryFactor === null ? '—' : `${dd.recoveryFactor.toFixed(2)}×`} sub="net P&L ÷ max drawdown" help="recoveryFactor" />
          </div>
          <div className="px-2 pb-2 pt-2 sm:px-4">
            <DrawdownChart summary={dd} currency={currency} theme={theme} height={184} />
          </div>
        </ChartCard>
      </div>

      {/* Row 2: weekday + hour */}
      <div className="mb-4 grid gap-4 xl:grid-cols-12">
        <ChartCard
          className="xl:col-span-5"
          title="Day-of-week performance"
          help="dayOfWeek"
          subtitle="Net result by local weekday of close. Click a bar to filter the workspace."
          actions={filters.weekday !== 'all' ? <FilterChip label={weekdayName(Number(filters.weekday), false)} onClear={() => onFilterChange({ weekday: 'all' })} /> : undefined}
          footer="A negative bar is a day that leaks money. Click it again to clear the filter."
        >
          <div className="px-2 pb-2 pt-4 sm:px-4">
            <WeekdayBarChart
              buckets={weekdayBuckets}
              mode={viewMode}
              currency={currency}
              theme={theme}
              activeWeekday={filters.weekday}
              onSelectWeekday={(dow) => onFilterChange({ weekday: filters.weekday === String(dow) ? 'all' : String(dow) })}
              height={252}
            />
          </div>
        </ChartCard>

        <ChartCard
          className="xl:col-span-7"
          title="Hour-of-day performance"
          help="hourOfDay"
          subtitle="Net result by local hour of open. Click a bar to filter to trades opened in that hour."
          actions={filters.hour !== 'all' ? <FilterChip label={`${pad2(Number(filters.hour))}:00 open`} onClear={() => onFilterChange({ hour: 'all' })} /> : undefined}
          footer="Hours use your profile timezone. Tall bars are where your edge shows up — or where it disappears."
        >
          <div className="px-2 pb-2 pt-4 sm:px-4">
            <HourBarChart
              buckets={hourBuckets}
              mode={viewMode}
              currency={currency}
              theme={theme}
              activeHour={filters.hour}
              onSelectHour={(hour) => onFilterChange({ hour: filters.hour === String(hour) ? 'all' : String(hour) })}
              height={252}
            />
          </div>
        </ChartCard>
      </div>

      {/* Row 3: pairs + holding time */}
      <div className="mb-4 grid gap-4 xl:grid-cols-12">
        <ChartCard
          className="xl:col-span-5"
          title="Pair breakdown"
          help="pairBreakdown"
          subtitle="Net P&L per instrument. Click a bar to filter by that pair."
          actions={activePairLabel ? <FilterChip label={activePairLabel} onClear={() => onFilterChange({ symbol: 'all' })} /> : undefined}
          footer={`${pairStats.length} ${pairStats.length === 1 ? 'instrument' : 'instruments'} in this slice. Broker suffixes like .pro are cleaned for grouping.`}
        >
          <div className="px-2 pb-2 pt-3 sm:px-3">
            <PairBarChart
              stats={pairStats}
              currency={currency}
              theme={theme}
              activeSymbol={filters.symbol}
              onSelectSymbol={(sym) => onFilterChange({ symbol: filters.symbol === sym ? 'all' : sym })}
            />
          </div>
        </ChartCard>

        <ChartCard
          className="xl:col-span-7"
          title="Holding time vs. outcome"
          help="holdingTime"
          subtitle="Each dot is a closed trade. Click a dot to filter by its pair."
          actions={<span className="pill pill-neutral !text-[10px]">X: minutes held · Y: {unitLabel}</span>}
          footer={`Entry opens at ${formatR(0)} on the vertical axis. Dots far from zero on the right are trades you held for hours for little extra reward.`}
        >
          <div className="px-2 pb-2 pt-4 sm:px-4">
            <HoldingScatterChart
              trades={filtered}
              mode={viewMode}
              baseCapital={baseCapital}
              currency={currency}
              theme={theme}
              onSelectSymbol={(sym) => onFilterChange({ symbol: filters.symbol === sym ? 'all' : sym })}
              height={302}
            />
          </div>
        </ChartCard>
      </div>

      {/* Row 4: MAE/MFE + takeaway panel */}
      <div className="grid gap-4 xl:grid-cols-12">
        <ChartCard
          className="xl:col-span-7"
          title="MAE / MFE scatter"
          help="maeMfe"
          subtitle="Heat taken (worst open loss) against peak open profit. Dashed lines mark the medians. Click a dot to filter by pair."
          actions={activePairLabel ? <FilterChip label={activePairLabel} onClear={() => onFilterChange({ symbol: 'all' })} /> : undefined}
          footer={
            maeTrades.length > 0
              ? `${maeTrades.length} trades include MAE and MFE values. Top-left dots made open profit; right-side dots took heat before the result was known.`
              : 'The chart unlocks when your CSV includes mae and mfe columns, in account currency.'
          }
        >
          <div className="px-2 pb-2 pt-4 sm:px-4">
            <MaeMfeScatterChart
              trades={filtered}
              currency={currency}
              theme={theme}
              onSelectSymbol={(sym) => onFilterChange({ symbol: filters.symbol === sym ? 'all' : sym })}
              height={318}
            />
          </div>
        </ChartCard>

        <section className="card flex min-w-0 flex-col overflow-hidden xl:col-span-5">
          <div className="flex items-center gap-1.5 border-b border-line px-4 py-4 sm:px-5">
            <Crosshair size={15} className="text-copperInk" />
            <h2 className="font-display text-[15px] font-semibold text-ink">What the heat map says</h2>
            <InfoTip help="maeMfe" />
          </div>
          {!maeInsights ? (
            <div className="flex flex-1 flex-col justify-center px-5 py-8">
              <div className="mx-auto max-w-sm">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-panel2 text-copperInk">
                  <Crosshair size={18} />
                </div>
                <h3 className="font-display text-[15px] font-semibold text-ink">Add MAE and MFE to unlock this view</h3>
                <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                  Include <span className="num text-ink2">mae</span> and <span className="num text-ink2">mfe</span> columns in your CSV, both in account currency. MAE is the worst open loss a trade showed; MFE is the best open profit.
                </p>
                <div className="mt-4 rounded-lg border border-line bg-panel2/60 p-3 text-[11px] leading-relaxed text-muted">
                  <span className="font-semibold text-ink2">Example row</span>
                  <div className="num mt-1.5 overflow-x-auto whitespace-nowrap text-[10.5px] text-ink2">…,pnl_net,mae,mfe</div>
                  <div className="num mt-0.5 overflow-x-auto whitespace-nowrap text-[10.5px] text-ink2">…,296.50,48.20,341.60</div>
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-faint">If your export does not include these fields, you can leave them out. Every other chart still works.</p>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
              <p className="text-[12px] leading-relaxed text-ink2">
                Winners took a median heat of{' '}
                <span className="num font-semibold text-ink">{maeInsights.medianMaeW === null ? '—' : money(maeInsights.medianMaeW, currency)}</span>, compared with{' '}
                <span className="num font-semibold text-ink">{maeInsights.medianMaeL === null ? '—' : money(maeInsights.medianMaeL, currency)}</span> for losers. Across the slice,{' '}
                <span className="num font-semibold text-ink">{maeInsights.keptPct === null ? '—' : formatPercent(maeInsights.keptPct, 0)}</span> of peak open profit ended as net P&amp;L.
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-[10px] border border-line bg-panel2/50 p-3">
                  <div className="eyebrow !text-[9px]">Median heat · winners</div>
                  <div className="num mt-1.5 text-[19px] font-semibold leading-none text-winInk">
                    {maeInsights.medianMaeW === null ? '—' : money(maeInsights.medianMaeW, currency)}
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-panel3">
                    <div
                      className="h-full rounded-full bg-win"
                      style={{ width: `${maeInsights.medianMaeW !== null ? Math.min(100, Math.max(4, (maeInsights.medianMaeW / Math.max(maeInsights.medianMaeW, maeInsights.medianMaeL ?? 0, 1)) * 100)) : 0}%` }}
                    />
                  </div>
                </div>
                <div className="rounded-[10px] border border-line bg-panel2/50 p-3">
                  <div className="eyebrow !text-[9px]">Median heat · losers</div>
                  <div className="num mt-1.5 text-[19px] font-semibold leading-none text-lossInk">
                    {maeInsights.medianMaeL === null ? '—' : money(maeInsights.medianMaeL, currency)}
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-panel3">
                    <div
                      className="h-full rounded-full bg-loss"
                      style={{ width: `${maeInsights.medianMaeL !== null ? Math.min(100, Math.max(4, (maeInsights.medianMaeL / Math.max(maeInsights.medianMaeW ?? 0, maeInsights.medianMaeL, 1)) * 100)) : 0}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-[10px] border border-line bg-panel2/40 p-3.5">
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="font-medium text-ink2">Peak open profit kept as net P&amp;L</span>
                    <span className="num font-semibold text-ink">{maeInsights.keptPct === null ? '—' : formatPercent(maeInsights.keptPct, 0)}</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-panel3">
                    <div className="h-full rounded-full bg-teal" style={{ width: `${maeInsights.keptPct === null ? 0 : Math.min(100, Math.max(0, maeInsights.keptPct))}%` }} />
                  </div>
                  <div className="num mt-1.5 text-[10.5px] text-muted">
                    {money(maeInsights.givenBack, currency)} of open profit was given back from {money(maeInsights.peakSum, currency)} peak MFE.
                  </div>
                </div>
                <div className="h-px bg-line" />
                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="font-medium text-ink2">Winners that took heat first</span>
                  <span className="num font-semibold text-ink">
                    {maeInsights.winnersWithHeat} / {maeInsights.winnersCount}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="font-medium text-ink2">Median peak profit · winners vs losers</span>
                  <span className="num font-semibold text-ink">
                    {maeInsights.medianMfeW === null ? '—' : money(maeInsights.medianMfeW, currency, { compact: true })} / {maeInsights.medianMfeL === null ? '—' : money(maeInsights.medianMfeL, currency, { compact: true })}
                  </span>
                </div>
              </div>

              <div className="mt-auto flex items-start gap-2 rounded-lg border border-line bg-panel2/40 px-3 py-2.5 text-[11px] leading-relaxed text-muted">
                <ArrowUpRight size={13} className="mt-0.5 shrink-0 text-copperInk" />
                If winners rarely need much heat, a tighter stop may cut losses without hurting good trades. If MFE is far above your final profit, plan a partial exit or trail behind structure.
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
