import React, { useId, useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { Crosshair, LineChart as LineChartIcon } from 'lucide-react';
import type { DerivedTrade, DrawdownSummary, EquityPoint, GroupStat, MetricMode, Theme } from '../types';
import type { TimeBucket } from '../lib/analytics';
import {
  displaySymbol,
  formatCompact,
  formatDuration,
  formatDurationTick,
  formatPercent,
  formatR,
  money,
  round,
  sideLabel,
} from '../lib/format';
import { EmptyState } from './ui';

const MONO = "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, monospace";

export interface ChartPalette {
  grid: string;
  axis: string;
  axisLine: string;
  copper: string;
  copperBright: string;
  teal: string;
  win: string;
  loss: string;
  neutral: string;
  cursor: string;
  tooltipBg: string;
}

export function chartPalette(theme: Theme): ChartPalette {
  if (theme === 'light') {
    return {
      grid: '#EEE9E0',
      axis: '#8A8175',
      axisLine: '#D6CEC0',
      copper: '#D9822B',
      copperBright: '#B86518',
      teal: '#0F766E',
      win: '#10B981',
      loss: '#EF4444',
      neutral: '#B8AFA2',
      cursor: 'rgba(24, 24, 27, 0.035)',
      tooltipBg: '#FFFFFF',
    };
  }
  return {
    grid: '#232732',
    axis: '#8B93A1',
    axisLine: '#343A48',
    copper: '#D9822B',
    copperBright: '#F0A557',
    teal: '#2DD4BF',
    win: '#34D399',
    loss: '#F87171',
    neutral: '#6B7280',
    cursor: 'rgba(243, 244, 246, 0.04)',
    tooltipBg: '#1B1F28',
  };
}

const tickStyle = { fill: 'var(--muted)', fontSize: 10.5, fontFamily: MONO };

/* ------------------------------------------------------------------ */
/* Tooltip shell                                                       */
/* ------------------------------------------------------------------ */

function TipShell({ title, children, footer }: { title?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="popover-panel min-w-[168px] max-w-[280px] px-3 py-2.5 text-[11.5px] shadow-soft">
      {title && <div className="mb-1.5 font-display text-[12px] font-semibold text-ink">{title}</div>}
      <div className="space-y-1">{children}</div>
      {footer && <div className="mt-2 border-t border-line pt-1.5 text-[10.5px] leading-relaxed text-muted">{footer}</div>}
    </div>
  );
}

function TipRow({ label, value, tone }: { label: string; value: React.ReactNode; tone?: 'win' | 'loss' | 'copper' | 'teal' | 'muted' }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-muted">{label}</span>
      <span
        className={
          tone === 'win'
            ? 'num font-semibold text-winInk'
            : tone === 'loss'
              ? 'num font-semibold text-lossInk'
              : tone === 'copper'
                ? 'num font-semibold text-copperInk'
                : tone === 'teal'
                  ? 'num font-semibold text-tealInk'
                  : tone === 'muted'
                    ? 'num text-muted'
                    : 'num font-medium text-ink'
        }
      >
        {value}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sparkline (decorative / KPI)                                        */
/* ------------------------------------------------------------------ */

export function Sparkline({
  values,
  stroke,
  height = 56,
  className,
  withArea = true,
}: {
  values: number[];
  stroke: string;
  height?: number;
  className?: string;
  withArea?: boolean;
}) {
  const rawId = useId();
  const gid = `spark-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
  if (values.length < 2) {
    return <svg className={className} style={{ height }} viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden />;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const w = 300;
  const h = 60;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - 6 - ((v - min) / span) * (h - 14);
    return [x, y] as const;
  });
  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  const area = `${line} L${w},${h + 2} L0,${h + 2} Z`;
  return (
    <svg className={className} style={{ height, width: '100%' }} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden>
      {withArea && (
        <>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity={0.26} />
              <stop offset="100%" stopColor={stroke} stopOpacity={0} />
            </linearGradient>
          </defs>
          <path d={area} fill={`url(#${gid})`} />
        </>
      )}
      <path d={line} fill="none" stroke={stroke} strokeWidth={1.8} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Equity curve                                                        */
/* ------------------------------------------------------------------ */

function equityValue(p: EquityPoint, mode: MetricMode, baseCapital: number): number {
  if (mode === 'currency') return p.balance;
  if (mode === 'percent') return baseCapital > 0 ? (p.cumPnl / baseCapital) * 100 : 0;
  return p.cumR;
}

function equityTicks(pointCount: number): number[] {
  const last = Math.max(0, pointCount - 1);
  if (last === 0) return [0];
  const count = Math.min(5, last + 1);
  const set = new Set<number>();
  for (let i = 0; i < count; i++) set.add(Math.round((i * last) / (count - 1)));
  return Array.from(set).sort((a, b) => a - b);
}

export function EquityChart({
  points,
  mode,
  baseCapital,
  currency,
  theme,
  height = 300,
}: {
  points: EquityPoint[];
  mode: MetricMode;
  baseCapital: number;
  currency: string;
  theme: Theme;
  height?: number;
}) {
  const pal = chartPalette(theme);
  const rawId = useId();
  const gid = `eq-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;

  const data = useMemo(
    () => points.map((p) => ({ ...p, value: round(equityValue(p, mode, baseCapital), 3) })),
    [points, mode, baseCapital],
  );

  if (!points.length) {
    return (
      <div style={{ height }} className="flex items-center justify-center">
        <EmptyState compact icon={<LineChartIcon size={18} />} title="No equity curve yet" text="Import or add trades and the curve will draw itself." />
      </div>
    );
  }

  const ticks = equityTicks(points.length);
  const startValue = round(equityValue(points[0], mode, baseCapital), 3);
  const valueLabel = mode === 'currency' ? 'Balance' : mode === 'percent' ? 'Return' : 'Cumulative R';

  const EquityTip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const p = payload[0].payload as (typeof data)[number];
    const isStart = p.index === 0;
    const metric = mode === 'currency' ? money(p.balance, currency) : mode === 'percent' ? formatPercent(p.value, 2, true) : formatR(p.cumR, { signed: true });
    return (
      <TipShell title={isStart ? 'Starting point' : p.label} footer={isStart ? undefined : `${p.fullLabel} local`}>
        <TipRow label={valueLabel} value={metric} tone={p.index > 0 ? (p.pnl >= 0 ? 'win' : 'loss') : 'muted'} />
        {!isStart && (
          <>
            <TipRow label="Trade P&L" value={money(p.pnl, currency, { signed: true })} tone={p.pnl >= 0 ? 'win' : 'loss'} />
            <TipRow label="Symbol" value={displaySymbol(p.symbol ?? '')} />
            <TipRow label="Drawdown" value={`${formatPercent(-p.ddPct, 2)} · ${money(-p.dd, currency)}`} tone="muted" />
          </>
        )}
      </TipShell>
    );
  };

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: 2, bottom: 2 }}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={pal.copper} stopOpacity={0.32} />
              <stop offset="70%" stopColor={pal.copper} stopOpacity={0.06} />
              <stop offset="100%" stopColor={pal.copper} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={pal.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="index"
            type="number"
            domain={[0, points.length - 1]}
            ticks={ticks}
            allowDecimals={false}
            tickFormatter={(idx: number) => data[idx]?.label ?? ''}
            tick={tickStyle}
            tickLine={false}
            axisLine={{ stroke: pal.axisLine }}
            tickMargin={8}
            minTickGap={16}
          />
          <YAxis
            tickFormatter={(v: number) => formatCompact(v, currency, mode)}
            tick={tickStyle}
            tickLine={false}
            axisLine={false}
            width={58}
            domain={['auto', 'auto']}
          />
          <Tooltip content={<EquityTip />} cursor={{ stroke: pal.axisLine, strokeDasharray: '3 3' }} />
          <ReferenceLine y={startValue} stroke={pal.axisLine} strokeDasharray="4 4" />
          <Area
            type="monotone"
            dataKey="value"
            stroke={pal.copper}
            strokeWidth={2.3}
            fill={`url(#${gid})`}
            baseValue="dataMin"
            activeDot={{ r: 4.5, fill: pal.copper, stroke: pal.tooltipBg, strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Drawdown curve                                                      */
/* ------------------------------------------------------------------ */

export function DrawdownChart({
  summary,
  currency,
  theme,
  height = 220,
}: {
  summary: DrawdownSummary;
  currency: string;
  theme: Theme;
  height?: number;
}) {
  const pal = chartPalette(theme);
  const rawId = useId();
  const gid = `dd-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
  const points = summary.points;
  if (!points.length) {
    return (
      <div style={{ height }} className="flex items-center justify-center">
        <EmptyState compact icon={<LineChartIcon size={18} />} title="No drawdown data yet" text="Closed trades will draw the underwater curve here." />
      </div>
    );
  }
  const ticks = equityTicks(points.length);

  const DdTip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const p = payload[0].payload as EquityPoint;
    return (
      <TipShell title={p.index === 0 ? 'Starting point' : p.label} footer={p.index === 0 ? undefined : `${p.fullLabel} local`}>
        <TipRow label="Underwater" value={`${formatPercent(p.ddPct, 2)} · ${money(p.dd, currency)}`} tone={p.ddPct < 0 ? 'loss' : 'muted'} />
        <TipRow label="Balance" value={money(p.balance, currency)} />
        <TipRow label="Peak" value={money(p.balance - p.dd, currency)} tone="muted" />
      </TipShell>
    );
  };

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 10, right: 10, left: 2, bottom: 2 }}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={pal.loss} stopOpacity={0.06} />
              <stop offset="100%" stopColor={pal.loss} stopOpacity={0.38} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={pal.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="index"
            type="number"
            domain={[0, points.length - 1]}
            ticks={ticks}
            allowDecimals={false}
            tickFormatter={(idx: number) => points[idx]?.label ?? ''}
            tick={tickStyle}
            tickLine={false}
            axisLine={{ stroke: pal.axisLine }}
            tickMargin={8}
            minTickGap={16}
          />
          <YAxis
            tickFormatter={(v: number) => `${Math.abs(v).toFixed(Math.abs(v) >= 10 ? 0 : 1)}%`}
            tick={tickStyle}
            tickLine={false}
            axisLine={false}
            width={46}
            domain={[(dataMin: number) => Math.min(-0.4, dataMin * 1.25), 0]}
          />
          <Tooltip content={<DdTip />} cursor={{ stroke: pal.axisLine, strokeDasharray: '3 3' }} />
          <ReferenceLine y={0} stroke={pal.axisLine} />
          <Area
            type="monotone"
            dataKey="ddPct"
            stroke={pal.loss}
            strokeWidth={2}
            fill={`url(#${gid})`}
            baseValue={0}
            activeDot={{ r: 4, fill: pal.loss, stroke: pal.tooltipBg, strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Day-of-week & hour bars                                             */
/* ------------------------------------------------------------------ */

function BucketTip({ active, payload, mode, currency, labelPrefix }: any) {
  if (!active || !payload?.length) return null;
  const b = payload[0].payload as TimeBucket;
  return (
    <TipShell
      title={labelPrefix ? `${labelPrefix} ${b.label}` : b.label}
      footer={b.count > 0 ? 'Click this bar to filter the workspace.' : 'No trades in this bucket.'}
    >
      <TipRow
        label="Net P&L"
        value={formatCompact(b.netPnl, currency, 'currency')}
        tone={b.netPnl > 0 ? 'win' : b.netPnl < 0 ? 'loss' : 'muted'}
      />
      {mode !== 'currency' && (
        <TipRow label={mode === 'percent' ? 'Return' : 'R sum'} value={mode === 'percent' ? formatPercent(b.value, 2, true) : formatR(b.totalR, { signed: true })} tone="muted" />
      )}
      <TipRow label="Trades" value={b.count} />
      <TipRow label="Win rate" value={b.count ? formatPercent(b.winRate, 0) : '—'} />
      <TipRow label="Profit factor" value={b.profitFactor === null ? (b.count && b.wins ? '∞' : '—') : b.profitFactor.toFixed(2)} />
    </TipShell>
  );
}

export function WeekdayBarChart({
  buckets,
  mode,
  currency,
  theme,
  activeWeekday,
  onSelectWeekday,
  height = 250,
}: {
  buckets: TimeBucket[];
  mode: MetricMode;
  currency: string;
  theme: Theme;
  activeWeekday: string;
  onSelectWeekday?: (weekday: number) => void;
  height?: number;
}) {
  const pal = chartPalette(theme);
  const handleClick = (state: any) => {
    const p = state?.activePayload?.[0]?.payload as TimeBucket | undefined;
    if (p && p.weekday !== null && p.count > 0) onSelectWeekday?.(p.weekday);
  };
  const hasAny = buckets.some((b) => b.count > 0);
  if (!hasAny) {
    return (
      <div style={{ height }} className="flex items-center justify-center">
        <EmptyState compact icon={<Crosshair size={18} />} title="No weekday pattern yet" text="Import trades to see which days pay you." />
      </div>
    );
  }
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={buckets} margin={{ top: 10, right: 6, left: 0, bottom: 2 }} onClick={handleClick} style={{ cursor: onSelectWeekday ? 'pointer' : 'default' }}>
          <CartesianGrid stroke={pal.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={tickStyle} tickLine={false} axisLine={{ stroke: pal.axisLine }} tickMargin={8} interval={0} />
          <YAxis tickFormatter={(v: number) => formatCompact(v, currency, mode)} tick={tickStyle} tickLine={false} axisLine={false} width={54} />
          <Tooltip content={<BucketTip mode={mode} currency={currency} />} cursor={{ fill: pal.cursor }} />
          <ReferenceLine y={0} stroke={pal.axisLine} />
          <Bar dataKey="value" radius={[5, 5, 2, 2]} maxBarSize={34} isAnimationActive={false}>
            {buckets.map((b) => {
              const selected = activeWeekday !== 'all' && activeWeekday === String(b.weekday);
              const dimmed = activeWeekday !== 'all' && !selected;
              return (
                <Cell
                  key={b.key}
                  fill={b.count === 0 ? pal.grid : b.value > 0 ? pal.win : b.value < 0 ? pal.loss : pal.neutral}
                  fillOpacity={b.count === 0 ? 0.4 : dimmed ? 0.32 : 1}
                  stroke={selected ? pal.copperBright : 'transparent'}
                  strokeWidth={selected ? 2 : 0}
                />
              );
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function HourBarChart({
  buckets,
  mode,
  currency,
  theme,
  activeHour,
  onSelectHour,
  height = 250,
}: {
  buckets: TimeBucket[];
  mode: MetricMode;
  currency: string;
  theme: Theme;
  activeHour: string;
  onSelectHour?: (hour: number) => void;
  height?: number;
}) {
  const pal = chartPalette(theme);
  const handleClick = (state: any) => {
    const p = state?.activePayload?.[0]?.payload as TimeBucket | undefined;
    if (p && p.hour !== null && p.count > 0) onSelectHour?.(p.hour);
  };
  if (!buckets.some((b) => b.count > 0)) {
    return (
      <div style={{ height }} className="flex items-center justify-center">
        <EmptyState compact icon={<Crosshair size={18} />} title="No hourly pattern yet" text="Open-time stats appear once trades are imported." />
      </div>
    );
  }
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={buckets} margin={{ top: 10, right: 6, left: 0, bottom: 2 }} onClick={handleClick} style={{ cursor: onSelectHour ? 'pointer' : 'default' }}>
          <CartesianGrid stroke={pal.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="hour" tickFormatter={(h: number) => `${String(h).padStart(2, '0')}`} tick={tickStyle} tickLine={false} axisLine={{ stroke: pal.axisLine }} tickMargin={8} interval={2} />
          <YAxis tickFormatter={(v: number) => formatCompact(v, currency, mode)} tick={tickStyle} tickLine={false} axisLine={false} width={54} />
          <Tooltip content={<BucketTip mode={mode} currency={currency} />} cursor={{ fill: pal.cursor }} />
          <ReferenceLine y={0} stroke={pal.axisLine} />
          <Bar dataKey="value" radius={[3, 3, 1, 1]} maxBarSize={18} isAnimationActive={false}>
            {buckets.map((b) => {
              const selected = activeHour !== 'all' && activeHour === String(b.hour);
              const dimmed = activeHour !== 'all' && !selected;
              return (
                <Cell
                  key={b.key}
                  fill={b.count === 0 ? 'transparent' : b.value > 0 ? pal.win : b.value < 0 ? pal.loss : pal.neutral}
                  fillOpacity={dimmed ? 0.32 : 1}
                  stroke={selected ? pal.copperBright : 'transparent'}
                  strokeWidth={selected ? 2 : 0}
                />
              );
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pair breakdown                                                      */
/* ------------------------------------------------------------------ */

export function PairBarChart({
  stats,
  currency,
  theme,
  activeSymbol,
  onSelectSymbol,
}: {
  stats: GroupStat[];
  currency: string;
  theme: Theme;
  activeSymbol: string;
  onSelectSymbol?: (symbol: string) => void;
}) {
  const pal = chartPalette(theme);
  if (!stats.length) {
    return (
      <div className="flex h-[260px] items-center justify-center">
        <EmptyState compact icon={<Crosshair size={18} />} title="No instruments yet" text="Import trades to compare pairs." />
      </div>
    );
  }
  const data = [...stats].sort((a, b) => b.netPnl - a.netPnl || a.label.localeCompare(b.label));
  const height = Math.max(240, Math.min(480, data.length * 38 + 64));
  const handleClick = (state: any) => {
    const p = state?.activePayload?.[0]?.payload as GroupStat | undefined;
    if (p) onSelectSymbol?.(p.key);
  };
  const PairTip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const p = payload[0].payload as GroupStat;
    return (
      <TipShell title={p.label} footer="Click to filter the workspace by this pair.">
        <TipRow label="Net P&L" value={money(p.netPnl, currency, { signed: true })} tone={p.netPnl >= 0 ? 'win' : 'loss'} />
        <TipRow label="Trades" value={p.count} />
        <TipRow label="Win rate" value={formatPercent(p.winRate * 100, 0)} />
        <TipRow label="Profit factor" value={p.profitFactor === null ? (p.wins ? '∞' : '—') : p.profitFactor.toFixed(2)} />
        <TipRow label="Total R" value={formatR(p.totalR, { signed: true })} tone="muted" />
      </TipShell>
    );
  };
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 18, left: 4, bottom: 4 }}
          onClick={handleClick}
          style={{ cursor: onSelectSymbol ? 'pointer' : 'default' }}
        >
          <CartesianGrid stroke={pal.grid} strokeDasharray="3 3" horizontal={false} />
          <XAxis type="number" tickFormatter={(v: number) => formatCompact(v, currency, 'currency')} tick={tickStyle} tickLine={false} axisLine={{ stroke: pal.axisLine }} />
          <YAxis
            type="category"
            dataKey="label"
            width={76}
            tick={{ ...tickStyle, fontSize: 11, fill: 'var(--text-2)' }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip content={<PairTip />} cursor={{ fill: pal.cursor }} />
          <ReferenceLine x={0} stroke={pal.axisLine} />
          <Bar dataKey="netPnl" radius={[2, 5, 5, 2]} maxBarSize={20} isAnimationActive={false}>
            {data.map((s) => {
              const selected = activeSymbol === s.key;
              const dimmed = activeSymbol !== 'all' && !selected;
              return (
                <Cell
                  key={s.key}
                  fill={s.netPnl >= 0 ? pal.win : pal.loss}
                  fillOpacity={dimmed ? 0.3 : 1}
                  stroke={selected ? pal.copperBright : 'transparent'}
                  strokeWidth={selected ? 2 : 0}
                />
              );
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Holding time vs outcome scatter                                     */
/* ------------------------------------------------------------------ */

interface HoldingPoint {
  x: number;
  y: number;
  z: number;
  key: string;
  symbol: string;
  side: string;
  lots: number;
  pnlNet: number;
  realizedR: number | null;
  durationMin: number;
  win: boolean;
}

export function HoldingScatterChart({
  trades,
  mode,
  baseCapital,
  currency,
  theme,
  onSelectSymbol,
  height = 290,
}: {
  trades: DerivedTrade[];
  mode: MetricMode;
  baseCapital: number;
  currency: string;
  theme: Theme;
  onSelectSymbol?: (symbol: string) => void;
  height?: number;
}) {
  const pal = chartPalette(theme);
  const data = useMemo<HoldingPoint[]>(() => {
    const out: HoldingPoint[] = [];
    for (const t of trades) {
      let y: number | null;
      if (mode === 'currency') y = t.pnlNet;
      else if (mode === 'percent') y = baseCapital > 0 ? (t.pnlNet / baseCapital) * 100 : 0;
      else y = t.realizedR;
      if (y === null || y === undefined || !Number.isFinite(y)) continue;
      out.push({
        x: round(t.durationMin, 1),
        y: round(y, 3),
        z: 1,
        key: `${t.accountId}::${t.id}`,
        symbol: t.symbol,
        side: t.side,
        lots: t.lots,
        pnlNet: t.pnlNet,
        realizedR: t.realizedR,
        durationMin: t.durationMin,
        win: t.pnlNet >= 0,
      });
    }
    return out;
  }, [trades, mode, baseCapital]);

  if (!data.length) {
    return (
      <div style={{ height }} className="flex items-center justify-center">
        <EmptyState compact icon={<Crosshair size={18} />} title="No trade dots yet" text={mode === 'r' ? 'R-multiples need an initial stop loss in the CSV.' : 'Import trades to compare holding time with outcome.'} />
      </div>
    );
  }

  const HoldingTip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const p = payload[0].payload as HoldingPoint;
    const yText =
      mode === 'currency'
        ? money(p.pnlNet, currency, { signed: true })
        : mode === 'percent'
          ? formatPercent(p.y, 2, true)
          : formatR(p.realizedR, { signed: true });
    return (
      <TipShell title={`${displaySymbol(p.symbol)} · ${sideLabel(p.side as 'BUY' | 'SELL')}`} footer="Click this dot to filter the workspace by pair.">
        <TipRow label="Held for" value={formatDuration(p.durationMin)} />
        <TipRow label="Outcome" value={yText} tone={p.pnlNet >= 0 ? 'win' : 'loss'} />
        <TipRow label="Net P&L" value={money(p.pnlNet, currency, { signed: true })} tone={p.pnlNet >= 0 ? 'win' : 'loss'} />
        <TipRow label="Realized R" value={p.realizedR === null ? '—' : formatR(p.realizedR, { signed: true, digits: 2 })} tone="muted" />
        <TipRow label="Lots" value={p.lots.toFixed(2)} tone="muted" />
      </TipShell>
    );
  };

  const handleClick = (state: any) => {
    const p = state?.activePayload?.[0]?.payload as HoldingPoint | undefined;
    if (p) onSelectSymbol?.(p.symbol);
  };

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 10, right: 16, left: 0, bottom: 8 }} onClick={handleClick} style={{ cursor: onSelectSymbol ? 'pointer' : 'default' }}>
          <CartesianGrid stroke={pal.grid} strokeDasharray="3 3" />
          <XAxis
            type="number"
            dataKey="x"
            name="Holding time"
            tickFormatter={(v: number) => formatDurationTick(v)}
            tick={tickStyle}
            tickLine={false}
            axisLine={{ stroke: pal.axisLine }}
            tickMargin={8}
            domain={[0, (dataMax: number) => Math.max(10, dataMax * 1.08)]}
            tickCount={6}
          />
          <YAxis
            type="number"
            dataKey="y"
            name="Outcome"
            tickFormatter={(v: number) => formatCompact(v, currency, mode)}
            tick={tickStyle}
            tickLine={false}
            axisLine={false}
            width={56}
          />
          <ZAxis type="number" dataKey="z" range={[64, 64]} />
          <Tooltip content={<HoldingTip />} cursor={{ strokeDasharray: '3 3', stroke: pal.axisLine }} />
          <ReferenceLine y={0} stroke={pal.axisLine} />
          <Scatter data={data} isAnimationActive={false}>
            {data.map((p) => (
              <Cell key={p.key} fill={p.win ? pal.win : pal.loss} fillOpacity={0.88} stroke={pal.tooltipBg} strokeWidth={1.5} />
            ))}
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* MAE / MFE scatter                                                   */
/* ------------------------------------------------------------------ */

interface MaeMfePoint {
  x: number;
  y: number;
  z: number;
  key: string;
  symbol: string;
  pnlNet: number;
  realizedR: number | null;
  mae: number;
  mfe: number;
  win: boolean;
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function MaeMfeScatterChart({
  trades,
  currency,
  theme,
  onSelectSymbol,
  height = 300,
}: {
  trades: DerivedTrade[];
  currency: string;
  theme: Theme;
  onSelectSymbol?: (symbol: string) => void;
  height?: number;
}) {
  const pal = chartPalette(theme);
  const data = useMemo<MaeMfePoint[]>(() => {
    const out: MaeMfePoint[] = [];
    for (const t of trades) {
      if (t.mae === null || t.mfe === null) continue;
      out.push({
        x: round(t.mae, 2),
        y: round(t.mfe, 2),
        z: 1,
        key: `${t.accountId}::${t.id}`,
        symbol: t.symbol,
        pnlNet: t.pnlNet,
        realizedR: t.realizedR,
        mae: t.mae,
        mfe: t.mfe,
        win: t.pnlNet >= 0,
      });
    }
    return out;
  }, [trades]);

  if (!data.length) {
    return (
      <div style={{ height }} className="flex items-center justify-center">
        <EmptyState
          compact
          icon={<Crosshair size={18} />}
          title="MAE / MFE data is missing"
          text="Add mae and mfe columns to your CSV, in account currency. Then this scatter shows heat taken against peak open profit."
        />
      </div>
    );
  }

  const medX = round(median(data.map((d) => d.x)), 2);
  const medY = round(median(data.map((d) => d.y)), 2);

  const MaeTip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const p = payload[0].payload as MaeMfePoint;
    return (
      <TipShell title={`${displaySymbol(p.symbol)} · ${p.win ? 'Winner' : 'Loser'}`} footer="Click this dot to filter the workspace by pair.">
        <TipRow label="MAE (heat taken)" value={money(p.mae, currency)} tone="loss" />
        <TipRow label="MFE (peak open profit)" value={money(p.mfe, currency)} tone="win" />
        <TipRow label="Final net P&L" value={money(p.pnlNet, currency, { signed: true })} tone={p.win ? 'win' : 'loss'} />
        <TipRow label="Gave back from peak" value={money(Math.max(0, p.mfe - p.pnlNet), currency)} tone="muted" />
      </TipShell>
    );
  };

  const handleClick = (state: any) => {
    const p = state?.activePayload?.[0]?.payload as MaeMfePoint | undefined;
    if (p) onSelectSymbol?.(p.symbol);
  };

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 10, right: 16, left: 0, bottom: 8 }} onClick={handleClick} style={{ cursor: onSelectSymbol ? 'pointer' : 'default' }}>
          <CartesianGrid stroke={pal.grid} strokeDasharray="3 3" />
          <XAxis
            type="number"
            dataKey="x"
            name="MAE"
            tickFormatter={(v: number) => formatCompact(v, currency, 'currency')}
            tick={tickStyle}
            tickLine={false}
            axisLine={{ stroke: pal.axisLine }}
            tickMargin={8}
            domain={[0, (dataMax: number) => Math.max(10, dataMax * 1.1)]}
            tickCount={5}
          />
          <YAxis
            type="number"
            dataKey="y"
            name="MFE"
            tickFormatter={(v: number) => formatCompact(v, currency, 'currency')}
            tick={tickStyle}
            tickLine={false}
            axisLine={false}
            width={54}
            domain={[0, (dataMax: number) => Math.max(10, dataMax * 1.1)]}
            tickCount={5}
          />
          <ZAxis type="number" dataKey="z" range={[64, 64]} />
          <Tooltip content={<MaeTip />} cursor={{ strokeDasharray: '3 3', stroke: pal.axisLine }} />
          <ReferenceLine x={medX} stroke={pal.axisLine} strokeDasharray="4 4" />
          <ReferenceLine y={medY} stroke={pal.axisLine} strokeDasharray="4 4" />
          <Scatter data={data} isAnimationActive={false}>
            {data.map((p) => (
              <Cell key={p.key} fill={p.win ? pal.win : pal.loss} fillOpacity={0.86} stroke={pal.tooltipBg} strokeWidth={1.5} />
            ))}
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Day equity chart (calendar drawer)                                  */
/* ------------------------------------------------------------------ */

export function MiniEquityChart({
  points,
  currency,
  theme,
  height = 128,
}: {
  points: { label: string; value: number; fullLabel?: string }[];
  currency: string;
  theme: Theme;
  height?: number;
}) {
  const pal = chartPalette(theme);
  const rawId = useId();
  const gid = `mini-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
  if (!points.length) return null;
  const final = points[points.length - 1]?.value ?? 0;
  const color = final >= 0 ? pal.win : pal.loss;

  const MiniTip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const p = payload[0].payload as { label: string; value: number; fullLabel?: string };
    return (
      <TipShell title={p.fullLabel ?? p.label}>
        <TipRow label="Intraday P&L" value={money(p.value, currency, { signed: true })} tone={p.value >= 0 ? 'win' : 'loss'} />
      </TipShell>
    );
  };

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.3} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={pal.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={tickStyle} tickLine={false} axisLine={{ stroke: pal.axisLine }} tickMargin={6} interval="preserveStartEnd" />
          <YAxis tickFormatter={(v: number) => formatCompact(v, currency, 'currency')} tick={tickStyle} tickLine={false} axisLine={false} width={48} domain={['auto', 'auto']} />
          <Tooltip content={<MiniTip />} cursor={{ stroke: pal.axisLine, strokeDasharray: '3 3' }} />
          <ReferenceLine y={0} stroke={pal.axisLine} />
          <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill={`url(#${gid})`} baseValue="dataMin" activeDot={{ r: 3.5, fill: color, stroke: pal.tooltipBg, strokeWidth: 2 }} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
