import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Check, SlidersHorizontal, Upload, Gauge, CalendarDays, BookOpen } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { PageId } from '../types';

export interface TourStep {
  id: string;
  title: string;
  body: string;
  hint?: string;
  target: string;
  page: PageId;
  icon: LucideIcon;
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'filters',
    title: 'Slice every number at once',
    body: 'This bar filters the whole workspace: overview, calendar, charts, trade log, playbook stats and reports. Pick a date range, account, pair, side, session, setup or mistake tag. Press Reset to see everything again.',
    hint: 'Filters stay active while you move between pages.',
    target: '[data-tour="global-filters"]',
    page: 'overview',
    icon: SlidersHorizontal,
  },
  {
    id: 'import',
    title: 'Bring your broker data in',
    body: 'Use Import / Add to drop a CSV export, paste raw rows, or type a trade by hand. Copperline auto-detects broker columns, cleans suffixes like EURUSD.pro, merges partial fills and skips duplicate trade IDs.',
    hint: 'Every import can be undone in one click from Import history.',
    target: '[data-tour="import-button"]',
    page: 'overview',
    icon: Upload,
  },
  {
    id: 'kpis',
    title: 'Read the health of your edge',
    body: 'These cards recalculate from the same filtered trades. Profit factor is gross wins divided by gross losses. Expectancy is the average result per trade. R-multiple measures each trade in units of the risk you took.',
    hint: 'Click any ? icon for the plain-English meaning and exact formula.',
    target: '[data-tour="kpi-cards"]',
    page: 'overview',
    icon: Gauge,
  },
  {
    id: 'calendar',
    title: 'See your month, day by day',
    body: 'Emerald days made money, coral days lost money and neutral days had no closed trades. Click any date to open its trades, intraday equity curve and journal note. Weekly totals sit on the right edge.',
    hint: 'The calendar follows the global filters and your preferred metric mode.',
    target: '[data-tour="calendar-card"]',
    page: 'calendar',
    icon: CalendarDays,
  },
  {
    id: 'playbook',
    title: 'Turn tagged trades into a playbook',
    body: 'Each setup card keeps your rules, invalidation and example charts, plus live win rate, profit factor and total R from every trade tagged with that setup. Tag setups and mistakes in the Trade Log to see what makes or loses money.',
    hint: 'Mistake tags feed the Mistake Cost Report under Reports.',
    target: '[data-tour="playbook-grid"]',
    page: 'playbook',
    icon: BookOpen,
  },
];

interface PositionStyle {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
}

const CARD_ESTIMATE = 252;

export function TourOverlay({
  active,
  step,
  currentPage,
  onNext,
  onBack,
  onClose,
}: {
  active: boolean;
  step: number;
  currentPage: PageId;
  onNext: () => void;
  onBack: () => void;
  onClose: (completed: boolean) => void;
}) {
  const stepDef = TOUR_STEPS[Math.max(0, Math.min(TOUR_STEPS.length - 1, step))];
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [vp, setVp] = useState({ w: typeof window !== 'undefined' ? window.innerWidth : 1280, h: typeof window !== 'undefined' ? window.innerHeight : 800 });
  const nextRef = useRef<HTMLButtonElement>(null);

  const ready = active && currentPage === stepDef.page;

  useEffect(() => {
    if (!ready) {
      setRect(null);
      return;
    }
    let timers: number[] = [];
    const measure = () => {
      const el = document.querySelector(stepDef.target);
      if (!el) {
        setRect(null);
        return;
      }
      setRect(el.getBoundingClientRect());
      setVp({ w: window.innerWidth, h: window.innerHeight });
    };
    const target = document.querySelector(stepDef.target) as HTMLElement | null;
    if (target) {
      const isSticky = Boolean(target.closest('.app-topbar, .app-filters'));
      if (!isSticky) {
        try {
          target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
        } catch {
          target.scrollIntoView();
        }
      }
    }
    timers.push(window.setTimeout(measure, 40));
    timers.push(window.setTimeout(measure, 260));
    timers.push(window.setTimeout(measure, 560));
    const onResize = () => measure();
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onResize, true);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onResize, true);
    };
  }, [ready, stepDef.target, stepDef.page, step]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose(false);
      if (e.key === 'ArrowRight' && step < TOUR_STEPS.length - 1) onNext();
      if (e.key === 'ArrowLeft' && step > 0) onBack();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [active, step, onNext, onBack, onClose]);

  useEffect(() => {
    if (active) {
      const t = window.setTimeout(() => nextRef.current?.focus({ preventScroll: true }), 80);
      return () => window.clearTimeout(t);
    }
  }, [active, step]);

  const pos: PositionStyle = useMemo(() => {
    const vw = vp.w;
    const vh = vp.h;
    const width = Math.min(384, vw - 24);
    if (!rect) return { top: Math.max(16, vh / 2 - CARD_ESTIMATE / 2), left: (vw - width) / 2, width };
    const pad = 8;
    const x = Math.max(6, rect.left - pad);
    const y = Math.max(6, rect.top - pad);
    const w = Math.min(vw - 12, rect.width + pad * 2);
    const h = Math.min(vh - 12, rect.height + pad * 4);
    const left = Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, vw - width - 12));
    const spaceBelow = vh - (y + h) - 14;
    const spaceAbove = y - 14;
    if (spaceBelow >= 210) return { top: y + h + 12, left, width };
    if (spaceAbove >= 250) return { top: Math.max(12, y - CARD_ESTIMATE - 12), left, width };
    // Tall target: dock the card at the bottom of the viewport.
    return { bottom: 14, left: 12, width: Math.min(420, vw - 24) };
  }, [rect, vp]);

  if (!active) return null;

  const Icon = stepDef.icon;
  const isLast = step === TOUR_STEPS.length - 1;
  const maskId = 'tour-spotlight-mask';

  return createPortal(
    <div className="fixed inset-0 z-[130]" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      {/* Dimmed backdrop with a cut-out spotlight */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full" width="100%" height="100%" aria-hidden>
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {rect && (
              <rect
                x={Math.max(4, rect.left - 7)}
                y={Math.max(4, rect.top - 7)}
                width={Math.min(vp.w - 8, rect.width + 14)}
                height={Math.min(vp.h - 8, rect.height + 14)}
                rx="14"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect x="0" y="0" width="100%" height="100%" fill="rgba(4, 6, 10, 0.78)" mask={`url(#${maskId})`} />
      </svg>

      {/* Clicks must not reach the page while the tour is open */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />

      {rect && (
        <div
          className="spotlight-ring animate-tour-pulse"
          style={{
            left: Math.max(4, rect.left - 7),
            top: Math.max(4, rect.top - 7),
            width: Math.min(vp.w - 8, rect.width + 14),
            height: Math.min(vp.h - 8, rect.height + 14),
          }}
        />
      )}

      <div
        className="popover-panel animate-pop-in absolute overflow-hidden p-0 shadow-[0_26px_70px_rgba(0,0,0,0.55)]"
        style={{ top: pos.top, bottom: pos.bottom, left: pos.left, width: pos.width }}
      >
        <div className="h-1 w-full bg-gradient-to-r from-copper via-copperStrong to-teal" />
        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-copperBorder bg-copper-soft text-copperInk">
                <Icon size={16} />
              </span>
              <span className="eyebrow !text-[9.5px]">
                Step {step + 1} of {TOUR_STEPS.length}
              </span>
            </span>
            <div className="flex items-center gap-1.5" aria-hidden>
              {TOUR_STEPS.map((s, i) => (
                <span
                  key={s.id}
                  className={
                    i === step
                      ? 'h-1.5 w-5 rounded-full bg-copper transition-all'
                      : i < step
                        ? 'h-1.5 w-1.5 rounded-full bg-copper/50'
                        : 'h-1.5 w-1.5 rounded-full bg-lineStrong'
                  }
                />
              ))}
            </div>
          </div>

          <h3 id="tour-title" className="mt-3 font-display text-[17px] font-semibold leading-snug tracking-[-0.02em] text-ink">
            {stepDef.title}
          </h3>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink2">{stepDef.body}</p>
          {stepDef.hint && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-line bg-panel2 px-3 py-2 text-[11px] leading-relaxed text-muted">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal" />
              {stepDef.hint}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5">
            <button type="button" className="btn btn-ghost btn-sm px-2 text-muted" onClick={() => onClose(false)}>
              Skip tour
            </button>
            <div className="flex items-center gap-1.5">
              {step > 0 && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
                  <ArrowLeft size={13} />
                  Back
                </button>
              )}
              <button ref={nextRef} type="button" className="btn btn-primary btn-sm" onClick={isLast ? () => onClose(true) : onNext}>
                {isLast ? 'Finish tour' : 'Next'}
                {isLast ? <Check size={14} /> : <ArrowRight size={14} />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
