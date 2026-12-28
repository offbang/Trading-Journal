import React, { useMemo } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import type { Account, DerivedTrade, Filters, GuardrailAlert, Profile } from '../types';
import {
  buildEquityCurve,
  buildInsights,
  buildMistakeCosts,
  buildPairStats,
  buildSetupStats,
  computeMetrics,
  computeRuleAdherence,
  filterGuardrailAlerts,
  formatPF,
  getDateBounds,
} from '../lib/analytics';
import {
  currencySymbol,
  displaySymbol,
  formatCompact,
  formatDateTime,
  formatDayKey,
  formatDuration,
  formatPercent,
  formatR,
  formatSpan,
  money,
  pad2,
  setupLabel,
  sideLabel,
  tagLabel,
  weekdayName,
} from '../lib/format';
import { BrandMark } from './Sidebar';
import { cx } from './ui';

const INK = '#1F1D1A';
const MUTED = '#6B655D';
const FAINT = '#958C7F';
const LINE = '#E8E2D8';
const COPPER = '#B86518';
const WIN = '#047857';
const LOSS = '#B91C1C';
const TEAL = '#0F766E';

function SectionTitle({ num, title, note }: { num: string; title: string; note?: string }) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-[#E8E2D8] pb-2">
      <div className="flex items-baseline gap-2.5">
        <span className="num text-[10px] font-semibold" style={{ color: COPPER }}>
          {num}
        </span>
        <h2 className="font-display text-[16px] font-bold tracking-[-0.02em]" style={{ color: INK }}>
          {title}
        </h2>
      </div>
      {note && (
        <span className="text-[10px] leading-snug" style={{ color: MUTED }}>
          {note}
        </span>
      )}
    </div>
  );
}

function PaperStat({ label, value, tone, sub, wrap }: { label: string; value: string; tone?: 'win' | 'loss' | 'copper'; sub?: string; wrap?: boolean }) {
  return (
    <div className="rounded-lg border border-[#E8E2D8] bg-white px-3 py-2.5">
      <div className="text-[9px] font-semibold uppercase tracking-[0.09em]" style={{ color: MUTED }}>
        {label}
      </div>
      <div
        className={cx(
          'num mt-1.5 font-semibold',
          wrap ? 'whitespace-normal break-words text-[13px] leading-[1.2]' : cx('whitespace-nowrap leading-none', value.length > 15 ? 'text-[12.5px]' : value.length > 12 ? 'text-[14px]' : 'text-[16px]'),
        )}
        style={{ color: tone === 'win' ? WIN : tone === 'loss' ? LOSS : tone === 'copper' ? COPPER : INK }}
      >
        {value}
      </div>
      {sub && (
        <div className="mt-1 text-[9.5px] leading-tight" style={{ color: FAINT }}>
          {sub}
        </div>
      )}
    </div>
  );
}

function ReportEquitySvg({ points, currency }: { points: { label: string; balance: number; dd: number }[]; currency: string }) {
  if (points.length < 2) {
    return (
      <div className="flex h-[190px] items-center justify-center text-[12px]" style={{ color: MUTED }}>
        No closed trades in this slice, so there is no equity curve to draw.
      </div>
    );
  }
  const W = 760;
  const H = 196;
  const padL = 56;
  const padR = 14;
  const padT = 14;
  const padB = 26;
  const vals = points.map((p) => p.balance);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const pad = (max - min || Math.max(1, max * 0.01)) * 0.1;
  const lo = min - pad;
  const hi = max + pad;
  const x = (i: number) => padL + (i / (points.length - 1)) * (W - padL - padR);
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.balance).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points.length - 1).toFixed(1)},${H - padB} L${x(0).toFixed(1)},${H - padB} Z`;
  const gridVals = [0, 0.25, 0.5, 0.75, 1].map((t) => lo + (hi - lo) * t);
  const span = hi - lo;
  // A 1-decimal "k" label repeats when the whole curve spans about $1k, so use finer steps for narrow ranges.
  const axisLabel = (v: number) =>
    span < 900 ? money(v, currency, { decimals: 0 }) : span < 12000 ? `${currencySymbol(currency)}${(v / 1000).toFixed(2)}k` : formatCompact(v, currency, 'currency');
  const idxs = Array.from(new Set([0, Math.floor((points.length - 1) / 2), points.length - 1]));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Equity curve from starting balance to ending balance">
      <defs>
        <linearGradient id="reportEquityFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#D9822B" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#D9822B" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {gridVals.map((v) => (
        <g key={v}>
          <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} stroke={LINE} strokeDasharray="3 3" />
          <text x={padL - 8} y={y(v) + 3.5} textAnchor="end" fontSize="9.5" fontFamily="'JetBrains Mono Variable', monospace" fill={MUTED}>
            {axisLabel(v)}
          </text>
        </g>
      ))}
      <path d={area} fill="url(#reportEquityFill)" />
      <path d={line} fill="none" stroke={COPPER} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) =>
        i === 0 || i === points.length - 1 ? (
          <circle key={i} cx={x(i)} cy={y(p.balance)} r="3.4" fill={i === 0 ? '#FFFFFF' : COPPER} stroke={COPPER} strokeWidth="1.8" />
        ) : null,
      )}
      {idxs.map((i) => (
        <text key={i} x={x(i)} y={H - 7} textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'} fontSize="9.5" fontFamily="'JetBrains Mono Variable', monospace" fill={MUTED}>
          {points[i].label}
        </text>
      ))}
    </svg>
  );
}

export interface ReportSheetProps {
  filtered: DerivedTrade[];
  accounts: Account[];
  allGuardrailAlerts: GuardrailAlert[];
  profile: Profile;
  filters: Filters;
  timezone: string;
  baseCapital: number;
  generatedAt: string;
}

export function ReportSheet({ filtered, accounts, allGuardrailAlerts, profile, filters, timezone, baseCapital, generatedAt }: ReportSheetProps) {
  const currency = profile.baseCurrency;
  const metrics = useMemo(() => computeMetrics(filtered), [filtered]);
  const equity = useMemo(() => buildEquityCurve(filtered, baseCapital, timezone), [filtered, baseCapital, timezone]);
  const insights = useMemo(() => buildInsights(filtered, currency), [filtered, currency]);
  const mistakes = useMemo(() => buildMistakeCosts(filtered), [filtered]);
  const setups = useMemo(() => buildSetupStats(filtered), [filtered]);
  const pairs = useMemo(() => buildPairStats(filtered), [filtered]);
  const alerts = useMemo(() => filterGuardrailAlerts(allGuardrailAlerts, filters, timezone), [allGuardrailAlerts, filters, timezone]);
  const adherence = useMemo(() => computeRuleAdherence(filtered, profile.rules), [filtered, profile.rules]);
  const bounds = getDateBounds(filters, timezone);
  const selectedAccounts = filters.accountId === 'all' ? accounts : accounts.filter((a) => a.id === filters.accountId);
  const enabledGuardrails = selectedAccounts.filter((a) => a.guardrails.enabled);

  const periodLabel =
    bounds.from && bounds.to
      ? `${formatDayKey(bounds.from, 'medium')} – ${formatDayKey(bounds.to, 'medium')}`
      : bounds.from
        ? `From ${formatDayKey(bounds.from, 'medium')}`
        : bounds.to
          ? `Up to ${formatDayKey(bounds.to, 'medium')}`
          : 'All time';
  const accountLabel = filters.accountId === 'all' ? 'All accounts' : selectedAccounts[0]?.name ?? 'Selected account';

  const filterBits: string[] = [];
  if (filters.symbol !== 'all') filterBits.push(`Pair ${displaySymbol(filters.symbol)}`);
  if (filters.side !== 'all') filterBits.push(`${sideLabel(filters.side)} only`);
  if (filters.session !== 'all') filterBits.push(`${filters.session} session`);
  if (filters.setupTag === '__untagged__') filterBits.push('Untagged setup');
  else if (filters.setupTag !== 'all') filterBits.push(`Setup ${setupLabel(filters.setupTag)}`);
  if (filters.mistakeTag === '__none__') filterBits.push('No mistake');
  else if (filters.mistakeTag !== 'all') filterBits.push(`Mistake ${tagLabel(filters.mistakeTag)}`);
  if (filters.weekday !== 'all') filterBits.push(`${weekdayName(Number(filters.weekday), false)} closes`);
  if (filters.hour !== 'all') filterBits.push(`${pad2(Number(filters.hour))}:00 opens`);

  const appendix = useMemo(() => [...filtered].sort((a, b) => new Date(a.closeTime).getTime() - new Date(b.closeTime).getTime()), [filtered]);
  const narrative =
    filtered.length === 0
      ? 'No closed trades match this slice. Widen the date range or clear a filter, then generate the report again.'
      : [
          `Across ${metrics.tradeCount} closed ${metrics.tradeCount === 1 ? 'trade' : 'trades'}, net P&L was ${money(metrics.netPnl, currency, { signed: true })} with a ${formatPercent(metrics.winRatePct, 1)} win rate and a ${formatPF(metrics.profitFactor, metrics.tradeCount)} profit factor.`,
          ...insights.map((i) => i.text),
        ].join(' ');

  return (
    <article className="report-sheet overflow-hidden rounded-[14px] border border-[#E8E2D8] bg-[#FCFBF8] px-6 py-7 shadow-soft sm:px-9 sm:py-9 lg:px-11 lg:py-10" style={{ color: INK }}>
      {/* Paper header */}
      <header className="flex flex-col gap-5 border-b-2 pb-5 sm:flex-row sm:items-start sm:justify-between" style={{ borderColor: INK }}>
        <div className="flex items-start gap-3">
          <BrandMark size={38} />
          <div>
            <div className="font-display text-[19px] font-bold leading-none tracking-[-0.03em]" style={{ color: INK }}>
              Copperline
            </div>
            <div className="mt-1 text-[8.5px] font-semibold uppercase tracking-[0.22em]" style={{ color: COPPER }}>
              FX telemetry · performance review
            </div>
          </div>
        </div>
        <div className="text-[10.5px] leading-relaxed sm:text-right" style={{ color: MUTED }}>
          <div>
            Prepared for <span className="font-semibold" style={{ color: INK }}>{profile.name || 'Trader'}</span>
          </div>
          <div className="num mt-0.5">Generated {formatDateTime(generatedAt, timezone)} ({timezone})</div>
          <div className="mt-0.5">Source: imported broker CSV data + derived calculations</div>
        </div>
      </header>

      {/* Title */}
      <div className="pt-5">
        <h1 className="font-display text-[27px] font-bold leading-[1.08] tracking-[-0.035em] sm:text-[33px]" style={{ color: INK }}>
          Trading performance review
        </h1>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]" style={{ color: MUTED }}>
          <span className="font-semibold" style={{ color: INK }}>{accountLabel}</span>
          <span style={{ color: FAINT }}>·</span>
          <span className="num">{periodLabel}</span>
          <span style={{ color: FAINT }}>·</span>
          <span>{metrics.tradeCount} closed {metrics.tradeCount === 1 ? 'trade' : 'trades'}</span>
          {filterBits.length > 0 && (
            <>
              <span style={{ color: FAINT }}>·</span>
              <span>Slice: {filterBits.join(', ')}</span>
            </>
          )}
        </div>
      </div>

      {/* Executive summary */}
      <section className="report-section mt-6">
        <SectionTitle num="01" title="Executive summary" note="All figures from the filtered slice. Starting capital = selected accounts’ starting balances." />
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 2xl:grid-cols-6">
          <PaperStat
            label="Net P&L"
            value={filtered.length ? money(metrics.netPnl, currency, { signed: true }) : money(0, currency)}
            tone={metrics.netPnl > 0 ? 'win' : metrics.netPnl < 0 ? 'loss' : undefined}
            sub={`Ending balance ${money(baseCapital + metrics.netPnl, currency)}`}
          />
          <PaperStat label="Win rate" value={filtered.length ? formatPercent(metrics.winRatePct, 1) : '—'} sub={`${metrics.wins} wins · ${metrics.losses} losses`} />
          <PaperStat label="Profit factor" value={formatPF(metrics.profitFactor, metrics.tradeCount)} sub={`Wins ${money(metrics.grossWins, currency, { compact: true })} / losses ${money(metrics.grossLosses, currency, { compact: true })}`} />
          <PaperStat label="Expectancy / trade" value={filtered.length ? money(metrics.expectancy, currency, { signed: true }) : '—'} tone={metrics.expectancy > 0 ? 'win' : metrics.expectancy < 0 ? 'loss' : undefined} sub={metrics.avgR === null ? 'R unavailable' : `${formatR(metrics.avgR, { signed: true })} average`} />
          <PaperStat label="Avg win / avg loss" value={filtered.length ? `${money(metrics.avgWin, currency, { compact: true })} / ${metrics.avgLoss > 0 ? `−${money(metrics.avgLoss, currency, { compact: true })}` : '—'}` : '—'} sub={metrics.avgLoss > 0 ? `Ratio ${(metrics.avgWin / metrics.avgLoss).toFixed(2)}×` : 'No losing trades'} wrap />
          <PaperStat label="Max drawdown" value={filtered.length ? formatPercent(equity.summary.maxDrawdownPct, 2) : '—'} tone={equity.summary.maxDrawdown > 0 ? 'loss' : undefined} sub={`−${money(equity.summary.maxDrawdown, currency)} · recovery ${equity.summary.recoveryFactor === null ? '—' : `${equity.summary.recoveryFactor.toFixed(2)}×`}`} />
        </div>
        <p className="mt-4 max-w-[860px] text-[12px] leading-[1.7]" style={{ color: '#3C3832' }}>
          {narrative}
        </p>
      </section>

      {/* Equity & drawdown */}
      <section className="report-section mt-7">
        <SectionTitle num="02" title="Equity & drawdown" note="Balance after each closed trade, in close-time order. Max drawdown is the deepest peak-to-trough fall." />
        <div className="rounded-xl border bg-white p-3 sm:p-4" style={{ borderColor: LINE }}>
          <ReportEquitySvg points={equity.points} currency={currency} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3 2xl:grid-cols-6">
          {[
            { label: 'Starting capital', value: money(baseCapital, currency) },
            { label: 'Ending balance', value: money(baseCapital + metrics.netPnl, currency) },
            { label: 'Total realized R', value: formatR(metrics.totalR, { signed: true }) },
            { label: 'Max drawdown', value: `${formatPercent(equity.summary.maxDrawdownPct, 2)} · −${money(equity.summary.maxDrawdown, currency)}` },
            { label: 'Peak → trough', value: formatSpan(equity.summary.peakToTroughMs) },
            { label: 'Longest recovery', value: formatSpan(equity.summary.longestRecoveryMs) },
          ].map((s) => (
            <div key={s.label}>
              <div className="text-[9px] font-semibold uppercase tracking-[0.09em]" style={{ color: MUTED }}>
                {s.label}
              </div>
              <div className="num mt-1 text-[11.5px] font-semibold" style={{ color: INK }}>
                {s.value}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Mistake cost report */}
      <section className="report-section mt-7">
        <SectionTitle num="03" title="Mistake cost report" note="Mistake tags ranked by net dollar impact. Share of gross losses = losing dollars from that habit." />
        {mistakes.length === 0 ? (
          <p className="rounded-lg border border-dashed px-4 py-4 text-[11.5px]" style={{ borderColor: LINE, color: MUTED }}>
            No tagged mistakes in this slice. Keep tagging execution errors in the Trade Log so expensive habits become visible before they repeat.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[11px]">
              <thead>
                <tr className="border-b text-[9px] uppercase tracking-[0.08em]" style={{ borderColor: '#D9D1C4', color: MUTED }}>
                  <th className="py-2 pr-2 font-semibold">#</th>
                  <th className="py-2 pr-3 font-semibold">Mistake tag</th>
                  <th className="py-2 pr-3 text-right font-semibold">Trades</th>
                  <th className="py-2 pr-3 text-right font-semibold">Net impact</th>
                  <th className="py-2 pr-3 text-right font-semibold">Avg / trade</th>
                  <th className="py-2 pr-3 text-right font-semibold">Worst trade</th>
                  <th className="w-[150px] py-2 font-semibold">Share of gross losses</th>
                </tr>
              </thead>
              <tbody>
                {mistakes.map((m, i) => (
                  <tr key={m.tag} className="border-b" style={{ borderColor: '#EEE9E0' }}>
                    <td className="num py-2.5 pr-2 text-[10px]" style={{ color: FAINT }}>{i + 1}</td>
                    <td className="py-2.5 pr-3 font-semibold" style={{ color: INK }}>{m.label}</td>
                    <td className="num py-2.5 pr-3 text-right" style={{ color: MUTED }}>{m.count}</td>
                    <td className="num py-2.5 pr-3 text-right font-semibold" style={{ color: m.netPnl < 0 ? LOSS : m.netPnl > 0 ? WIN : MUTED }}>
                      {money(m.netPnl, currency, { signed: true })}
                    </td>
                    <td className="num py-2.5 pr-3 text-right" style={{ color: MUTED }}>{money(m.avgPnl, currency, { signed: true })}</td>
                    <td className="num py-2.5 pr-3 text-right" style={{ color: m.worstPnl < 0 ? LOSS : MUTED }}>{money(m.worstPnl, currency, { signed: true })}</td>
                    <td className="py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: '#EFE8DD' }}>
                          <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(m.lossSharePct > 0 ? 4 : 0, m.lossSharePct))}%`, background: '#DC2626' }} />
                        </div>
                        <span className="num w-[36px] text-right text-[10px]" style={{ color: MUTED }}>{formatPercent(m.lossSharePct, 0)}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Guardrails */}
      <section className="report-section mt-7">
        <SectionTitle num="04" title="Risk guardrails & rule alerts" note="Evaluated on each account’s full trade history. Account and date filters select which alerts appear." />
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10.5px]" style={{ color: MUTED }}>
          <span>
            Accounts evaluated: <span className="font-semibold" style={{ color: INK }}>{selectedAccounts.map((a) => a.name).join(', ') || 'None'}</span>
          </span>
          <span>
            Guardrails enabled on <span className="num font-semibold" style={{ color: INK }}>{enabledGuardrails.length}</span> of {selectedAccounts.length}
          </span>
          {adherence.pct !== null && (
            <span>
              Checklist adherence: <span className="num font-semibold" style={{ color: INK }}>{formatPercent(adherence.pct, 0)}</span> ({adherence.checked}/{adherence.total} ticks across {adherence.tradesWithChecklist} reviewed {adherence.tradesWithChecklist === 1 ? 'trade' : 'trades'})
            </span>
          )}
        </div>

        {enabledGuardrails.length === 0 ? (
          <p className="rounded-lg border px-4 py-3 text-[11.5px]" style={{ borderColor: LINE, background: '#F7F3EC', color: MUTED }}>
            Guardrails are switched off for the selected accounts. Turn them on in Settings → Accounts to track daily drawdown, total drawdown, trade count and per-trade risk limits.
          </p>
        ) : alerts.length === 0 ? (
          <div className="flex items-start gap-2.5 rounded-lg border px-4 py-3 text-[11.5px]" style={{ borderColor: '#CFE7DB', background: '#F1FAF5', color: '#065F46' }}>
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
            <div>
              <div className="font-semibold">No guardrail breaches in this period.</div>
              <div className="mt-0.5 opacity-90">Every selected account with guardrails stayed inside its daily loss, total drawdown, trade-count and per-trade risk limits for the alerts shown here.</div>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {alerts.map((a) => (
              <div key={a.id} className="flex flex-col gap-1.5 rounded-lg border px-3 py-2.5 sm:flex-row sm:items-start sm:gap-3" style={{ borderColor: '#F0D4D4', background: '#FDF4F3' }}>
                <div className="flex shrink-0 items-center gap-2 sm:w-[132px]">
                  <ShieldAlert size={14} style={{ color: LOSS }} />
                  <span className="num text-[10.5px] font-semibold" style={{ color: LOSS }}>{formatDayKey(a.dayKey, 'medium')}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px]">
                    <span className="font-semibold" style={{ color: INK }}>{a.title}</span>
                    <span className="text-[10px]" style={{ color: MUTED }}>· {a.accountName}</span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] leading-relaxed" style={{ color: '#6B3A38' }}>{a.detail}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="mt-2.5 text-[9.5px] leading-relaxed" style={{ color: FAINT }}>
          Daily loss is measured against the day’s starting equity; total drawdown against the equity high-water mark. Risk per trade is estimated from the initial stop, lot size and contract size, converted to account currency where needed. Symbol, session, setup and mistake filters do not remove risk alerts that occurred on the same account and date.
        </p>
      </section>

      {/* Setup performance */}
      <section className="report-section mt-7">
        <SectionTitle num="05" title="Setup performance" note="Every setup tagged in this slice, ranked by net P&L. Compare against the written rules in your playbook." />
        {setups.length === 0 ? (
          <p className="rounded-lg border border-dashed px-4 py-4 text-[11.5px]" style={{ borderColor: LINE, color: MUTED }}>
            No setup tags in this slice. Tag setups in the Trade Log to see which playbook cards are earning their place.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[11px]">
              <thead>
                <tr className="border-b text-[9px] uppercase tracking-[0.08em]" style={{ borderColor: '#D9D1C4', color: MUTED }}>
                  <th className="py-2 pr-3 font-semibold">Setup</th>
                  <th className="py-2 pr-3 text-right font-semibold">Trades</th>
                  <th className="py-2 pr-3 text-right font-semibold">Win rate</th>
                  <th className="py-2 pr-3 text-right font-semibold">Profit factor</th>
                  <th className="py-2 pr-3 text-right font-semibold">Total R</th>
                  <th className="py-2 text-right font-semibold">Net P&L</th>
                </tr>
              </thead>
              <tbody>
                {setups.map((s) => (
                  <tr key={s.key} className="border-b" style={{ borderColor: '#EEE9E0' }}>
                    <td className="py-2.5 pr-3 font-semibold" style={{ color: INK }}>{s.label}</td>
                    <td className="num py-2.5 pr-3 text-right" style={{ color: MUTED }}>{s.count}</td>
                    <td className="num py-2.5 pr-3 text-right" style={{ color: MUTED }}>{formatPercent(s.winRate * 100, 0)}</td>
                    <td className="num py-2.5 pr-3 text-right" style={{ color: MUTED }}>{formatPF(s.profitFactor, s.count)}</td>
                    <td className="num py-2.5 pr-3 text-right font-medium" style={{ color: s.totalR > 0 ? WIN : s.totalR < 0 ? LOSS : MUTED }}>{formatR(s.totalR, { signed: true })}</td>
                    <td className="num py-2.5 text-right font-semibold" style={{ color: s.netPnl > 0 ? WIN : s.netPnl < 0 ? LOSS : MUTED }}>{money(s.netPnl, currency, { signed: true })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Pair snapshot */}
      {pairs.length > 0 && (
        <section className="report-section mt-7">
          <SectionTitle num="06" title="Instrument snapshot" note="Net P&L, win rate and profit factor by cleaned symbol." />
          <div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
            {pairs.map((p) => (
              <div key={p.key} className="flex items-center justify-between gap-3 border-b py-2 text-[11px]" style={{ borderColor: '#EEE9E0' }}>
                <span className="num w-[74px] shrink-0 font-semibold" style={{ color: INK }}>{p.label}</span>
                <span className="num flex-1 text-[10px]" style={{ color: MUTED }}>{p.count} trades · {formatPercent(p.winRate * 100, 0)} win · PF {formatPF(p.profitFactor, p.count)}</span>
                <span className="num shrink-0 font-semibold" style={{ color: p.netPnl > 0 ? WIN : p.netPnl < 0 ? LOSS : MUTED }}>{money(p.netPnl, currency, { signed: true })}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Trade appendix */}
      <section className="report-section report-page-break mt-7">
        <SectionTitle num="07" title="Trade appendix" note={`${appendix.length} closed ${appendix.length === 1 ? 'trade' : 'trades'} in close-time order · times shown as local dates in ${timezone}`} />
        {appendix.length === 0 ? (
          <p className="rounded-lg border border-dashed px-4 py-4 text-[11.5px]" style={{ borderColor: LINE, color: MUTED }}>
            No trades to list for this slice.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[10px]">
              <thead>
                <tr className="border-b text-[8.5px] uppercase tracking-[0.07em]" style={{ borderColor: '#D9D1C4', color: MUTED }}>
                  <th className="py-2 pr-2 font-semibold">Close date</th>
                  <th className="py-2 pr-2 font-semibold">Pair</th>
                  <th className="py-2 pr-2 font-semibold">Side</th>
                  <th className="py-2 pr-2 text-right font-semibold">Lots</th>
                  <th className="py-2 pr-2 text-right font-semibold">Net P&amp;L</th>
                  <th className="py-2 pr-2 text-right font-semibold">R</th>
                  <th className="py-2 pr-2 text-right font-semibold">Held</th>
                  <th className="py-2 pr-2 font-semibold">Setup</th>
                  <th className="py-2 font-semibold">Mistake</th>
                </tr>
              </thead>
              <tbody>
                {appendix.map((t) => (
                  <tr key={`${t.accountId}::${t.id}`} className="border-b" style={{ borderColor: '#F0ECE4' }}>
                    <td className="num whitespace-nowrap py-1.5 pr-2" style={{ color: MUTED }}>{formatDayKey(t.dayKey, 'short')}</td>
                    <td className="num whitespace-nowrap py-1.5 pr-2 font-semibold" style={{ color: INK }}>{displaySymbol(t.symbol)}</td>
                    <td className="py-1.5 pr-2" style={{ color: MUTED }}>{t.side === 'BUY' ? 'Long' : 'Short'}</td>
                    <td className="num py-1.5 pr-2 text-right" style={{ color: MUTED }}>{t.lots.toFixed(2)}</td>
                    <td className="num whitespace-nowrap py-1.5 pr-2 text-right font-semibold" style={{ color: t.pnlNet > 0 ? WIN : t.pnlNet < 0 ? LOSS : MUTED }}>{money(t.pnlNet, t.accountCurrency, { signed: true })}</td>
                    <td className="num py-1.5 pr-2 text-right" style={{ color: (t.realizedR ?? 0) > 0 ? WIN : (t.realizedR ?? 0) < 0 ? LOSS : MUTED }}>{t.realizedR === null ? '—' : formatR(t.realizedR, { signed: true, digits: 2 })}</td>
                    <td className="num whitespace-nowrap py-1.5 pr-2 text-right" style={{ color: MUTED }}>{formatDuration(t.durationMin)}</td>
                    <td className="py-1.5 pr-2" style={{ color: MUTED }}>{t.setupTag ? setupLabel(t.setupTag) : '—'}</td>
                    <td className="py-1.5" style={{ color: t.mistakeTag ? LOSS : FAINT }}>{t.mistakeTag ? tagLabel(t.mistakeTag) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <footer className="mt-8 flex flex-col gap-2 border-t pt-4 text-[9.5px] leading-relaxed sm:flex-row sm:items-start sm:justify-between" style={{ borderColor: '#D9D1C4', color: FAINT }}>
        <span>
          Generated by Copperline · local-first forex trading journal. P&amp;L comes from your imported CSV; R-multiples, sessions, drawdown and risk estimates are derived from it.
        </span>
        <span className="shrink-0 font-medium" style={{ color: MUTED }}>
          Review, not a prediction. Past performance does not guarantee future results.
        </span>
      </footer>
    </article>
  );
}
