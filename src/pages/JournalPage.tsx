import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  NotebookPen,
  Sparkles,
} from 'lucide-react';
import type { DailyJournal, DerivedTrade, WeeklyJournal } from '../types';
import {
  emptyDailyJournal,
  emptyWeeklyJournal,
  computeMetrics,
} from '../lib/analytics';
import {
  addDaysKey,
  displaySymbol,
  formatDateTime,
  formatDayKey,
  formatDuration,
  formatPercent,
  formatR,
  formatTime,
  money,
  round,
  todayKey,
  weekEndKey,
  weekStartKey,
  weekdayName,
} from '../lib/format';
import { PageHeader, Segmented, TagPill, cx } from '../components/ui';

interface JournalPageProps {
  timezone: string;
  currency: string;
  date: string;
  onDateChange: (dayKey: string) => void;
  filtered: DerivedTrade[];
  dailyJournals: Record<string, DailyJournal>;
  weeklyJournals: Record<string, WeeklyJournal>;
  onUpdateDaily: (dateKey: string, patch: Partial<DailyJournal>) => void;
  onUpdateWeekly: (weekStartKey: string, patch: Partial<WeeklyJournal>) => void;
  onOpenTrade: (key: string) => void;
}

interface DailyTemplate {
  id: string;
  label: string;
  description: string;
  pre: string;
  news: string;
  post: string;
}

const DAILY_TEMPLATES: DailyTemplate[] = [
  {
    id: 'pre',
    label: 'Pre-market plan',
    description: 'Bias, levels, news and risk',
    pre: 'Bias & narrative:\n\n\nKey levels:\n- \n- \n\nSetups I am waiting for:\n- \n\nRisk plan:\n- Max trades today: \n- Risk per trade: \n- I stop trading after: \n',
    news: 'High-impact events today (time / currency / event):\n- \n\nEvents I will avoid trading through:\n- \n\n',
    post: '',
  },
  {
    id: 'post',
    label: 'Post-market review',
    description: 'What worked, what leaked, one change',
    pre: '',
    news: '',
    post: 'What the market did:\n\n\nWhat I did well:\n- \n\nWhere I leaked:\n- \n\nBest trade & why:\n\n\nWorst trade & why:\n\n\nOne change for tomorrow:\n',
  },
  {
    id: 'full',
    label: 'Full-day review',
    description: 'Plan, news, reflection and rating',
    pre: 'Bias & narrative:\n\n\nKey levels:\n- \n\nSetups I am waiting for:\n- \n\nRisk plan:\n- Max trades today: \n- Risk per trade: \n',
    news: 'High-impact events today:\n- \n\nEvents I will avoid:\n- \n\n',
    post: 'What worked:\n- \n\nWhere I leaked:\n- \n\nBest trade & why:\n\n\nOne change for tomorrow:\n',
  },
];

const WEEKLY_TEMPLATE: Omit<WeeklyJournal, 'weekStartKey' | 'updatedAt' | 'disciplineRating'> = {
  focus: "This week's focus:\n- Setups I will trade: \n- Setups I will skip: \n- Max trades per day: \n- Risk per trade: \n- One behaviour I will practise: \n",
  review: 'What worked:\n- \n\nWhat leaked:\n- \n\nBest trade & why:\n\n\nWorst trade & why:\n\n\nHow was my discipline? Give one example.\n',
  lessons: 'Lesson 1:\n\n\nLesson 2:\n\n\nI will change:\n\n\nI will keep doing:\n',
};

function mergeTemplate(existing: string, template: string): { value: string; changed: boolean } {
  if (!template) return { value: existing, changed: false };
  if (existing.trim() === '') return { value: template, changed: true };
  return { value: existing, changed: false };
}

function RatingPicker({
  label,
  hint,
  lowLabel,
  highLabel,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  lowLabel: string;
  highLabel: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[12px] font-semibold text-ink">{label}</div>
          <div className="text-[10.5px] text-faint">{hint}</div>
        </div>
        <span className="num text-[11px] font-semibold text-muted">{value > 0 ? `${value} / 5` : 'Not rated'}</span>
      </div>
      <div className="mt-2.5 grid grid-cols-5 gap-1.5" role="group" aria-label={`${label} rating from 1 to 5`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            aria-label={`${label} ${n} of 5`}
            title={n === 5 ? highLabel : n === 1 ? lowLabel : `${n} of 5`}
            onClick={() => onChange(value === n ? 0 : n)}
            className={cx(
              'num flex h-9 items-center justify-center rounded-lg border text-[12.5px] font-semibold transition-all duration-150',
              value === n
                ? 'border-copper bg-copper text-[#1b1208] shadow-[0_4px_12px_rgba(217,130,43,0.25)]'
                : value > n
                  ? 'border-copperBorder bg-copperSoft text-copperInk hover:border-copper'
                  : 'border-line bg-panel2/50 text-muted hover:border-lineStrong hover:text-ink',
            )}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[10px] text-faint">
        <span>{lowLabel}</span>
        <span>{highLabel}</span>
      </div>
    </div>
  );
}

export function JournalPage({
  timezone,
  currency,
  date,
  onDateChange,
  filtered,
  dailyJournals,
  weeklyJournals,
  onUpdateDaily,
  onUpdateWeekly,
  onOpenTrade,
}: JournalPageProps) {
  const currencyLabel = currency;
  const [tab, setTab] = useState<'daily' | 'weekly'>('daily');
  const [weekStart, setWeekStart] = useState(() => weekStartKey(date));
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(''), 4500);
    return () => window.clearTimeout(t);
  }, [notice]);

  const today = todayKey(timezone);
  const daily = dailyJournals[date] ?? emptyDailyJournal(date);
  const weekly = weeklyJournals[weekStart] ?? emptyWeeklyJournal(weekStart);

  const dayTrades = useMemo(
    () => filtered.filter((t) => t.dayKey === date).sort((a, b) => new Date(a.closeTime).getTime() - new Date(b.closeTime).getTime()),
    [filtered, date],
  );
  const dayMetrics = useMemo(() => computeMetrics(dayTrades), [dayTrades]);

  const weekEnd = weekEndKey(weekStart);
  const weekTrades = useMemo(() => filtered.filter((t) => t.dayKey >= weekStart && t.dayKey <= weekEnd), [filtered, weekStart, weekEnd]);
  const weekMetrics = useMemo(() => computeMetrics(weekTrades), [weekTrades]);
  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const key = addDaysKey(weekStart, i);
        const list = weekTrades.filter((t) => t.dayKey === key);
        return { key, net: round(list.reduce((s, t) => s + t.pnlNet, 0), 2), count: list.length };
      }),
    [weekStart, weekTrades],
  );
  const maxAbsDay = Math.max(...weekDays.map((d) => Math.abs(d.net)), 1);

  const recentNotes = useMemo(
    () =>
      Object.values(dailyJournals)
        .filter((j) => (j.preMarketPlan || j.newsEvents || j.postMarketReflection) && j.dateKey !== date)
        .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
        .slice(0, 4),
    [dailyJournals, date],
  );

  const switchTab = (next: 'daily' | 'weekly') => {
    if (next === tab) return;
    setNotice('');
    if (next === 'weekly') {
      setWeekStart(weekStartKey(date));
      setTab('weekly');
    } else {
      if (date < weekStart || date > weekEndKey(weekStart)) onDateChange(weekStart);
      setTab('daily');
    }
  };

  const applyDailyTemplate = (tpl: DailyTemplate) => {
    const pre = mergeTemplate(daily.preMarketPlan, tpl.pre);
    const news = mergeTemplate(daily.newsEvents, tpl.news);
    const post = mergeTemplate(daily.postMarketReflection, tpl.post);
    const patch: Partial<DailyJournal> = {};
    if (pre.changed) patch.preMarketPlan = pre.value;
    if (news.changed) patch.newsEvents = news.value;
    if (post.changed) patch.postMarketReflection = post.value;
    if (Object.keys(patch).length === 0) {
      setNotice('Those fields already have text. Clear one first, then apply the template again.');
      return;
    }
    onUpdateDaily(date, patch);
    setNotice(`${tpl.label} added to empty fields. Existing text was kept.`);
  };

  const applyWeeklyTemplate = () => {
    const focus = mergeTemplate(weekly.focus, WEEKLY_TEMPLATE.focus);
    const review = mergeTemplate(weekly.review, WEEKLY_TEMPLATE.review);
    const lessons = mergeTemplate(weekly.lessons, WEEKLY_TEMPLATE.lessons);
    const patch: Partial<WeeklyJournal> = {};
    if (focus.changed) patch.focus = focus.value;
    if (review.changed) patch.review = review.value;
    if (lessons.changed) patch.lessons = lessons.value;
    if (Object.keys(patch).length === 0) {
      setNotice('Those fields already have text. Clear one first, then apply the template again.');
      return;
    }
    onUpdateWeekly(weekStart, patch);
    setNotice('Weekly review template added to empty fields. Existing text was kept.');
  };

  const weekNetPositive = weekMetrics.netPnl > 0;
  const weekNetNegative = weekMetrics.netPnl < 0;

  return (
    <div className="page-wrap">
      <PageHeader
        eyebrow="Journal & notebook"
        title={tab === 'daily' ? formatDayKey(date, 'long') : `Week of ${formatDayKey(weekStart, 'medium')}`}
        subtitle={
          tab === 'daily'
            ? 'Plan before the session, capture news, and reflect after the close. Your notes sit next to the trades they belong to.'
            : 'Zoom out. Review the week’s behaviour, separate luck from process, and choose one focus for the next five days.'
        }
        actions={
          <Segmented
            options={[
              { value: 'daily', label: 'Daily journal' },
              { value: 'weekly', label: 'Weekly review' },
            ]}
            value={tab}
            onChange={(v) => switchTab(v as 'daily' | 'weekly')}
            ariaLabel="Journal view"
          />
        }
      />

      <div className="grid gap-4 xl:grid-cols-12">
        {/* MAIN EDITOR */}
        <div className="min-w-0 xl:col-span-8">
          <section className="card overflow-hidden">
            {/* Date toolbar */}
            <div className="flex flex-col gap-3 border-b border-line px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => (tab === 'daily' ? onDateChange(addDaysKey(date, -1)) : setWeekStart(addDaysKey(weekStart, -7)))}
                    aria-label={tab === 'daily' ? 'Previous day' : 'Previous week'}
                    title={tab === 'daily' ? 'Previous day' : 'Previous week'}
                  >
                    <ChevronLeft size={18} />
                  </button>
                  {tab === 'daily' ? (
                    <input
                      type="date"
                      className="field field-sm !h-8 !w-[142px] num text-[11.5px]"
                      value={date}
                      onChange={(e) => e.target.value && onDateChange(e.target.value)}
                      aria-label="Journal date"
                    />
                  ) : (
                    <input
                      type="date"
                      className="field field-sm !h-8 !w-[142px] num text-[11.5px]"
                      value={weekStart}
                      onChange={(e) => e.target.value && setWeekStart(weekStartKey(e.target.value))}
                      aria-label="Week start date"
                    />
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => (tab === 'daily' ? onDateChange(addDaysKey(date, 1)) : setWeekStart(addDaysKey(weekStart, 7)))}
                    aria-label={tab === 'daily' ? 'Next day' : 'Next week'}
                    title={tab === 'daily' ? 'Next day' : 'Next week'}
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    if (tab === 'daily') onDateChange(today);
                    else setWeekStart(weekStartKey(today));
                  }}
                >
                  <CalendarDays size={13} />
                  {tab === 'daily' ? 'Today' : 'This week'}
                </button>
                {tab === 'weekly' && (
                  <span className="num text-[11px] text-muted">
                    {formatDayKey(weekStart, 'short')} – {formatDayKey(weekEnd, 'medium')}
                  </span>
                )}
              </div>
              <span className="flex shrink-0 items-center gap-1.5 text-[10.5px] text-tealInk">
                <Check size={12} />
                {tab === 'daily'
                  ? daily.updatedAt
                    ? `Saved ${formatDateTime(daily.updatedAt, timezone)}`
                    : 'Saved automatically'
                  : weekly.updatedAt
                    ? `Saved ${formatDateTime(weekly.updatedAt, timezone)}`
                    : 'Saved automatically'}
              </span>
            </div>

            {/* Templates */}
            <div className="border-b border-line bg-panel2/40 px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
                  <FileText size={13} className="text-copperInk" />
                  Review templates
                </span>
                {tab === 'daily' ? (
                  DAILY_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      className="group rounded-lg border border-line bg-panel px-2.5 py-1.5 text-left transition-colors hover:border-copperBorder hover:bg-panel2"
                      onClick={() => applyDailyTemplate(tpl)}
                      title={tpl.description}
                    >
                      <span className="block text-[11.5px] font-semibold text-ink2 group-hover:text-ink">{tpl.label}</span>
                      <span className="block text-[10px] text-faint">{tpl.description}</span>
                    </button>
                  ))
                ) : (
                  <button
                    type="button"
                    className="group rounded-lg border border-line bg-panel px-2.5 py-1.5 text-left transition-colors hover:border-copperBorder hover:bg-panel2"
                    onClick={applyWeeklyTemplate}
                  >
                    <span className="block text-[11.5px] font-semibold text-ink2 group-hover:text-ink">Weekly review</span>
                    <span className="block text-[10px] text-faint">Focus, what worked, lessons</span>
                  </button>
                )}
              </div>
              <p className="mt-2 text-[10.5px] leading-relaxed text-faint">Templates only fill empty fields, so they never overwrite what you have already written.</p>
              {notice && (
                <div className="animate-fade-in mt-2 flex items-start gap-2 rounded-lg border border-tealBorder bg-teal-soft px-2.5 py-2 text-[11px] leading-relaxed text-tealInk">
                  <Sparkles size={13} className="mt-0.5 shrink-0" />
                  {notice}
                </div>
              )}
            </div>

            {/* Daily fields */}
            {tab === 'daily' ? (
              <div className="space-y-5 px-4 py-5 sm:px-5">
                <label className="block">
                  <span className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-ink">Pre-market plan</span>
                    <span className="text-[10.5px] text-faint">Bias · levels · setups · risk</span>
                  </span>
                  <textarea
                    className="field min-h-[148px] w-full text-[12.5px] leading-relaxed"
                    rows={6}
                    placeholder="What is your bias? Which levels matter? Which setups are you waiting for, and how much will you risk?"
                    value={daily.preMarketPlan}
                    onChange={(e) => onUpdateDaily(date, { preMarketPlan: e.target.value })}
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-ink">News &amp; events</span>
                    <span className="text-[10.5px] text-faint">Times in {timezone}</span>
                  </span>
                  <textarea
                    className="field min-h-[86px] w-full text-[12.5px] leading-relaxed"
                    rows={3}
                    placeholder="Central-bank speeches, CPI, NFP, earnings, session opens — anything that can break your setup."
                    value={daily.newsEvents}
                    onChange={(e) => onUpdateDaily(date, { newsEvents: e.target.value })}
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-ink">Post-market reflection</span>
                    <span className="text-[10.5px] text-faint">Honest, specific, short</span>
                  </span>
                  <textarea
                    className="field min-h-[176px] w-full text-[12.5px] leading-relaxed"
                    rows={7}
                    placeholder="What did the market do? What did you do well? Where did you leak? What is the one change for tomorrow?"
                    value={daily.postMarketReflection}
                    onChange={(e) => onUpdateDaily(date, { postMarketReflection: e.target.value })}
                  />
                </label>
                <div className="flex items-start gap-2 rounded-lg border border-line bg-panel2/40 px-3 py-2.5 text-[11px] leading-relaxed text-muted">
                  <NotebookPen size={13} className="mt-0.5 shrink-0 text-copperInk" />
                  This note also appears in the calendar day drawer, right next to the day’s trades and intraday equity.
                </div>
              </div>
            ) : (
              <div className="space-y-5 px-4 py-5 sm:px-5">
                <label className="block">
                  <span className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-ink">Focus &amp; intent</span>
                    <span className="text-[10.5px] text-faint">What will you do on purpose this week?</span>
                  </span>
                  <textarea
                    className="field min-h-[128px] w-full text-[12.5px] leading-relaxed"
                    rows={5}
                    placeholder="Which setups will you trade? Which will you skip? What risk limits and behaviour will you practise?"
                    value={weekly.focus}
                    onChange={(e) => onUpdateWeekly(weekStart, { focus: e.target.value })}
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-ink">Review: what worked and what leaked</span>
                    <span className="text-[10.5px] text-faint">Separate process from outcome</span>
                  </span>
                  <textarea
                    className="field min-h-[176px] w-full text-[12.5px] leading-relaxed"
                    rows={7}
                    placeholder="Which behaviours made money? Which ones cost money, even if the trade happened to win?"
                    value={weekly.review}
                    onChange={(e) => onUpdateWeekly(weekStart, { review: e.target.value })}
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-ink">Lessons &amp; rules for next week</span>
                    <span className="text-[10.5px] text-faint">One or two concrete changes</span>
                  </span>
                  <textarea
                    className="field min-h-[128px] w-full text-[12.5px] leading-relaxed"
                    rows={5}
                    placeholder="Write the lesson as a rule you can follow at the chart: “If …, then I will …”"
                    value={weekly.lessons}
                    onChange={(e) => onUpdateWeekly(weekStart, { lessons: e.target.value })}
                  />
                </label>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT RAIL */}
        <aside className="flex min-w-0 flex-col gap-4 xl:col-span-4">
          {tab === 'daily' ? (
            <>
              {/* Day snapshot */}
              <section className="card overflow-hidden">
                <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5">
                  <div className="flex items-center gap-1.5">
                    <span className="eyebrow !text-[9.5px]">Day snapshot</span>
                  </div>
                  <span className="num text-[10.5px] text-faint">{dayTrades.length} {dayTrades.length === 1 ? 'trade' : 'trades'}</span>
                </div>
                <div className="p-4">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <div className="eyebrow !text-[9px]">Net P&amp;L</div>
                      <div className={cx('num mt-1.5 text-[26px] font-semibold leading-none tracking-[-0.04em]', dayMetrics.netPnl > 0 ? 'text-winInk' : dayMetrics.netPnl < 0 ? 'text-lossInk' : 'text-muted')}>
                        {money(dayMetrics.netPnl, currencyLabel, { signed: true })}
                      </div>
                    </div>
                    <div className="flex gap-4">
                      <div>
                        <div className="eyebrow !text-[9px]">Total R</div>
                        <div className="num mt-1 text-[13px] font-semibold text-ink">{formatR(dayMetrics.totalR, { signed: true })}</div>
                      </div>
                      <div>
                        <div className="eyebrow !text-[9px]">Win rate</div>
                        <div className="num mt-1 text-[13px] font-semibold text-ink">{dayTrades.length ? formatPercent(dayMetrics.winRatePct, 0) : '—'}</div>
                      </div>
                    </div>
                  </div>

                  {dayTrades.length === 0 ? (
                    <div className="mt-4 rounded-lg border border-dashed border-line bg-panel2/30 px-3 py-4 text-center text-[11.5px] leading-relaxed text-muted">
                      {filtered.length === 0
                        ? 'No trades in the current global filter slice. Widen the filters to see trades alongside this note.'
                        : 'No trades closed on this date in the current filters. You can still plan and reflect.'}
                    </div>
                  ) : (
                    <div className="mt-4 max-h-[260px] space-y-1.5 overflow-y-auto pr-0.5">
                      {dayTrades.map((t) => (
                        <button
                          key={`${t.accountId}::${t.id}`}
                          type="button"
                          onClick={() => onOpenTrade(`${t.accountId}::${t.id}`)}
                          className="group flex w-full items-center gap-2.5 rounded-lg border border-line bg-panel2/40 px-2.5 py-2 text-left transition-colors hover:border-copperBorder hover:bg-panel2"
                        >
                          <span className="num w-[36px] shrink-0 text-[10.5px] text-muted">{formatTime(t.closeTime, timezone)}</span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span className="num text-[12px] font-semibold text-ink">{displaySymbol(t.symbol)}</span>
                              <span className={cx('pill !px-1.5 !py-0 !text-[9px]', t.side === 'BUY' ? 'pill-win' : 'pill-loss')}>{t.side === 'BUY' ? 'Long' : 'Short'}</span>
                            </span>
                            <span className="mt-0.5 block truncate text-[10px] text-faint">
                              {t.setupTag ? <TagPill tag={t.setupTag} kind="setup" /> : 'Untagged'} {t.mistakeTag && <TagPill tag={t.mistakeTag} kind="mistake" />}
                            </span>
                          </span>
                          <span className={cx('num shrink-0 text-[12px] font-semibold', t.pnlNet > 0 ? 'text-winInk' : t.pnlNet < 0 ? 'text-lossInk' : 'text-muted')}>
                            {money(t.pnlNet, t.accountCurrency, { signed: true })}
                          </span>
                          <ArrowRight size={12} className="shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-copperInk" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* Ratings */}
              <section className="card space-y-4 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-[14px] font-semibold text-ink">Discipline &amp; mood</h3>
                  <span className="text-[10px] text-faint">Tap again to clear</span>
                </div>
                <RatingPicker
                  label="Discipline"
                  hint="Did you follow your rules today?"
                  lowLabel="Off plan"
                  highLabel="Textbook"
                  value={daily.disciplineRating}
                  onChange={(v) => onUpdateDaily(date, { disciplineRating: v })}
                />
                <div className="h-px bg-line" />
                <RatingPicker
                  label="Mood & focus"
                  hint="How clear was your head at the chart?"
                  lowLabel="Drained"
                  highLabel="Sharp"
                  value={daily.moodRating}
                  onChange={(v) => onUpdateDaily(date, { moodRating: v })}
                />
              </section>

              {/* Recent notes */}
              {recentNotes.length > 0 && (
                <section className="card overflow-hidden">
                  <div className="border-b border-line px-4 py-3.5">
                    <h3 className="font-display text-[13px] font-semibold text-ink">Recent notes</h3>
                    <p className="mt-0.5 text-[10.5px] text-muted">Jump back to another journal day</p>
                  </div>
                  <div className="p-2">
                    {recentNotes.map((j) => (
                      <button
                        key={j.dateKey}
                        type="button"
                        onClick={() => {
                          onDateChange(j.dateKey);
                          setTab('daily');
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-panel2"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-panel2 text-[10px] font-semibold text-copperInk">
                          {Number(j.dateKey.slice(8, 10))}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[11.5px] font-medium text-ink">{formatDayKey(j.dateKey, 'medium')}</span>
                          <span className="block truncate text-[10.5px] text-faint">{j.postMarketReflection || j.preMarketPlan || j.newsEvents}</span>
                        </span>
                        {j.disciplineRating > 0 && <span className="num shrink-0 text-[10px] text-muted">{j.disciplineRating}/5</span>}
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          ) : (
            <>
              {/* Week at a glance */}
              <section className="card overflow-hidden">
                <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5">
                  <div className="eyebrow !text-[9.5px]">Week at a glance</div>
                  <span className="num text-[10.5px] text-faint">
                    {formatDayKey(weekStart, 'short')} – {formatDayKey(weekEnd, 'short')}
                  </span>
                </div>
                <div className="p-4">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <div className="eyebrow !text-[9px]">Net P&amp;L</div>
                      <div className={cx('num mt-1.5 text-[26px] font-semibold leading-none tracking-[-0.04em]', weekNetPositive ? 'text-winInk' : weekNetNegative ? 'text-lossInk' : 'text-muted')}>
                        {money(weekMetrics.netPnl, currencyLabel, { signed: true })}
                      </div>
                    </div>
                    <div className="flex gap-4">
                      <div>
                        <div className="eyebrow !text-[9px]">Total R</div>
                        <div className="num mt-1 text-[13px] font-semibold text-ink">{formatR(weekMetrics.totalR, { signed: true })}</div>
                      </div>
                      <div>
                        <div className="eyebrow !text-[9px]">Trades</div>
                        <div className="num mt-1 text-[13px] font-semibold text-ink">{weekMetrics.tradeCount}</div>
                      </div>
                      <div>
                        <div className="eyebrow !text-[9px]">Win rate</div>
                        <div className="num mt-1 text-[13px] font-semibold text-ink">{weekMetrics.tradeCount ? formatPercent(weekMetrics.winRatePct, 0) : '—'}</div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 space-y-1.5">
                    {weekDays.map((d, i) => {
                      const isToday = d.key === today;
                      const positive = d.net > 0;
                      const negative = d.net < 0;
                      return (
                        <div key={d.key} className="flex items-center gap-2">
                          <span className={cx('w-[34px] shrink-0 text-[10.5px] font-medium', isToday ? 'text-copperInk' : d.count ? 'text-muted' : 'text-faint')}>
                            {weekdayName(i === 6 ? 0 : i + 1, true)}
                          </span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-panel3">
                            {d.count > 0 && (
                              <div
                                className={cx('h-full rounded-full', positive ? 'bg-win' : negative ? 'bg-loss' : 'bg-faint')}
                                style={{ width: `${Math.max(5, (Math.abs(d.net) / maxAbsDay) * 100)}%` }}
                              />
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={d.count === 0}
                            onClick={() => {
                              onDateChange(d.key);
                              setTab('daily');
                            }}
                            className={cx(
                              'num w-[82px] shrink-0 text-right text-[10.5px]',
                              d.count === 0 ? 'cursor-default text-faint' : positive ? 'text-winInk hover:underline' : negative ? 'text-lossInk hover:underline' : 'text-muted hover:underline',
                            )}
                            title={d.count > 0 ? `Open journal for ${formatDayKey(d.key, 'medium')}` : 'No trades closed this day'}
                          >
                            {d.count > 0 ? `${money(d.net, currencyLabel, { signed: true, compact: true, decimals: 0 })} · ${d.count}` : '—'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-3 text-[10px] text-faint">The small number after each bar is that day’s trade count.</div>
                </div>
              </section>

              {/* Weekly discipline */}
              <section className="card p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="font-display text-[14px] font-semibold text-ink">Weekly discipline</h3>
                  <span className="text-[10px] text-faint">Tap again to clear</span>
                </div>
                <RatingPicker
                  label="Rule adherence"
                  hint="How consistently did you follow your process this week?"
                  lowLabel="Loose"
                  highLabel="Disciplined"
                  value={weekly.disciplineRating}
                  onChange={(v) => onUpdateWeekly(weekStart, { disciplineRating: v })}
                />
              </section>

              {/* Week highlights */}
              <section className="card p-4">
                <h3 className="font-display text-[13.5px] font-semibold text-ink">Week highlights</h3>
                {weekTrades.length === 0 ? (
                  <p className="mt-2 text-[11.5px] leading-relaxed text-muted">No trades closed this week in the current filters. Use the focus field to plan the next five days anyway.</p>
                ) : (
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    <div className="rounded-lg border border-line bg-panel2/50 p-3">
                      <div className="eyebrow !text-[9px]">Best trade</div>
                      <div className="num mt-1.5 text-[15px] font-semibold text-winInk">{money(weekMetrics.bestTrade, currencyLabel, { signed: true })}</div>
                    </div>
                    <div className="rounded-lg border border-line bg-panel2/50 p-3">
                      <div className="eyebrow !text-[9px]">Worst trade</div>
                      <div className="num mt-1.5 text-[15px] font-semibold text-lossInk">{money(weekMetrics.worstTrade, currencyLabel, { signed: true })}</div>
                    </div>
                    <div className="rounded-lg border border-line bg-panel2/50 p-3">
                      <div className="eyebrow !text-[9px]">Average win</div>
                      <div className="num mt-1.5 text-[15px] font-semibold text-winInk">{money(weekMetrics.avgWin, currencyLabel)}</div>
                    </div>
                    <div className="rounded-lg border border-line bg-panel2/50 p-3">
                      <div className="eyebrow !text-[9px]">Average loss</div>
                      <div className="num mt-1.5 text-[15px] font-semibold text-lossInk">−{money(weekMetrics.avgLoss, currencyLabel)}</div>
                    </div>
                  </div>
                )}
                <div className="mt-3 text-[10.5px] leading-relaxed text-faint">
                  Numbers follow the global filters, so you can review one account, one setup or one pair at a time.
                </div>
              </section>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
