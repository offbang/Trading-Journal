import React, { useMemo } from 'react';
import { CalendarDays, ChevronRight, NotebookPen, TrendingDown, TrendingUp, X } from 'lucide-react';
import type { DailyJournal, DerivedTrade, GroupStat, Theme } from '../types';
import {
  displaySymbol,
  formatDateTime,
  formatDayKey,
  formatDuration,
  formatPercent,
  formatR,
  formatTime,
  money,
  round,
  sideLabel,
} from '../lib/format';
import { MiniEquityChart } from './Charts';
import { Drawer, EmptyState, InfoTip, TagPill, cx } from './ui';

export function CalendarDrawer({
  dayKey,
  dayStat,
  journal,
  timezone,
  theme,
  currency,
  onClose,
  onOpenTrade,
  onUpdateJournal,
  onOpenJournal,
}: {
  dayKey: string | null;
  dayStat: (GroupStat & { trades: DerivedTrade[] }) | null;
  journal: DailyJournal | null;
  timezone: string;
  theme: Theme;
  currency: string;
  onClose: () => void;
  onOpenTrade: (trade: DerivedTrade) => void;
  onUpdateJournal: (patch: Partial<DailyJournal>) => void;
  onOpenJournal: (dayKey: string) => void;
}) {
  const trades = useMemo(() => {
    if (!dayStat) return [];
    return [...dayStat.trades].sort((a, b) => new Date(a.closeTime).getTime() - new Date(b.closeTime).getTime());
  }, [dayStat]);

  const sparkPoints = useMemo(() => {
    let cum = 0;
    const pts = [{ label: 'Start', value: 0, fullLabel: 'Before the first trade' }];
    for (const t of trades) {
      cum += t.pnlNet;
      pts.push({
        label: formatTime(t.closeTime, timezone),
        value: round(cum, 2),
        fullLabel: `${displaySymbol(t.symbol)} closed at ${formatTime(t.closeTime, timezone)} · ${money(t.pnlNet, currency, { signed: true })}`,
      });
    }
    return pts;
  }, [trades, timezone, currency]);

  if (!dayKey) return null;

  const net = dayStat?.netPnl ?? 0;
  const totalR = dayStat?.totalR ?? 0;
  const count = dayStat?.count ?? 0;
  const winRate = dayStat ? dayStat.winRate * 100 : 0;
  const positive = net > 0;
  const negative = net < 0;
  const note = journal?.postMarketReflection ?? '';

  return (
    <Drawer open={Boolean(dayKey)} onClose={onClose} widthClass="w-full sm:max-w-[540px]" zIndex={58} ariaLabel={`Daily breakdown for ${formatDayKey(dayKey, 'long')}`}>
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <div className="eyebrow !text-[9.5px]">Daily breakdown</div>
          <h2 className="mt-1 font-display text-[21px] font-semibold leading-tight tracking-[-0.025em] text-ink">{formatDayKey(dayKey, 'long')}</h2>
          <div className="num mt-1.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
            <span>{count} closed {count === 1 ? 'trade' : 'trades'}</span>
            <span className="text-faint">·</span>
            <span>times in {timezone}</span>
          </div>
        </div>
        <button type="button" className="icon-btn -mr-1.5 -mt-1" onClick={onClose} aria-label="Close daily breakdown">
          <X size={18} />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
        {/* Summary */}
        <div className={cx('rounded-xl border p-4', positive ? 'border-win-border bg-winSoft' : negative ? 'border-loss-border bg-lossSoft' : 'border-line bg-panel2')}>
          <div className="flex flex-wrap items-end justify-between gap-x-5 gap-y-3">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="eyebrow !text-[9px]">Net P&amp;L</span>
                <InfoTip help="netPnl" />
              </div>
              <div className={cx('num mt-1.5 text-[29px] font-semibold leading-none tracking-[-0.04em]', positive ? 'text-winInk' : negative ? 'text-lossInk' : 'text-muted')}>
                {money(net, currency, { signed: true })}
              </div>
            </div>
            <div className="flex gap-5">
              <div>
                <div className="eyebrow !text-[9px]">Total R</div>
                <div className="num mt-1 text-[15px] font-semibold text-ink">{formatR(totalR, { signed: true })}</div>
              </div>
              <div>
                <div className="eyebrow !text-[9px]">Win rate</div>
                <div className="num mt-1 text-[15px] font-semibold text-ink">{count ? formatPercent(winRate, 0) : '—'}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Intraday equity */}
        {trades.length > 0 && (
          <div className="card p-4">
            <div className="mb-1 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-copper-soft text-copperInk">
                  {positive ? <TrendingUp size={13} /> : negative ? <TrendingDown size={13} /> : <CalendarDays size={13} />}
                </span>
                <h3 className="font-display text-[13px] font-semibold text-ink">Intraday equity</h3>
              </div>
              <span className="text-[10.5px] text-faint">Cumulative net P&amp;L by close time</span>
            </div>
            <MiniEquityChart points={sparkPoints} currency={currency} theme={theme} height={132} />
          </div>
        )}

        {/* Trades */}
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="font-display text-[13px] font-semibold text-ink">Trades closed this day</h3>
            <span className="text-[10.5px] text-faint">Click a trade for details, notes and screenshots</span>
          </div>
          {trades.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line bg-panel2/30">
              <EmptyState compact icon={<CalendarDays size={18} />} title="No trades closed on this day" text="Use the note below to record why you stood aside, or plan tomorrow." />
            </div>
          ) : (
            <div className="space-y-2">
              {trades.map((t) => {
                const win = t.pnlNet > 0;
                return (
                  <button
                    key={`${t.accountId}::${t.id}`}
                    type="button"
                    onClick={() => onOpenTrade(t)}
                    className="group flex w-full items-center gap-3 rounded-[10px] border border-line bg-panel2/50 px-3 py-2.5 text-left transition-all duration-150 hover:border-copperBorder hover:bg-panel2"
                  >
                    <span className="num w-[42px] shrink-0 text-[11px] text-muted">{formatTime(t.closeTime, timezone)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="num text-[12.5px] font-semibold text-ink">{displaySymbol(t.symbol)}</span>
                        <span className={cx('pill !px-1.5 !py-0 !text-[9.5px]', t.side === 'BUY' ? 'pill-win' : 'pill-loss')}>
                          {t.side === 'BUY' ? 'Long' : 'Short'}
                        </span>
                        <span className="num text-[10.5px] text-faint">{t.lots.toFixed(2)} lots · {formatDuration(t.durationMin)}</span>
                      </span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <TagPill tag={t.setupTag} kind="setup" />
                        {t.mistakeTag && <TagPill tag={t.mistakeTag} kind="mistake" />}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className={cx('num block text-[13px] font-semibold', win ? 'text-winInk' : t.pnlNet < 0 ? 'text-lossInk' : 'text-muted')}>
                        {money(t.pnlNet, t.accountCurrency, { signed: true })}
                      </span>
                      <span className="num mt-0.5 block text-[10.5px] text-muted">{t.realizedR === null ? '—' : formatR(t.realizedR, { signed: true })}</span>
                    </span>
                    <ChevronRight size={14} className="shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-copperInk" />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Daily note */}
        <div className="card p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <NotebookPen size={14} className="text-copperInk" />
              <h3 className="font-display text-[13px] font-semibold text-ink">Daily journal note</h3>
            </div>
            <span className="text-[10.5px] text-tealInk">Auto-saved</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">What did the market do? What did you do well, and what is the one change for tomorrow?</p>
          <textarea
            className="field mt-3 min-h-[128px] w-full text-[12.5px]"
            rows={5}
            placeholder="Write your post-market reflection for this day…"
            value={note}
            onChange={(e) => onUpdateJournal({ postMarketReflection: e.target.value })}
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="num text-[10.5px] text-faint">
              {journal?.updatedAt ? `Last saved ${formatDateTime(journal.updatedAt, timezone)}` : 'Not saved yet'}
            </span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpenJournal(dayKey)}>
              <NotebookPen size={13} />
              Open full journal
            </button>
          </div>
        </div>
      </div>
    </Drawer>
  );
}
