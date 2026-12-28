import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Compass, Sparkles } from 'lucide-react';
import { BrandMark } from './Sidebar';
import { useOverlayBehavior } from './ui';
import { DEMO_TRADE_COUNT } from '../lib/sample';

export function WelcomeModal({
  open,
  onStartTour,
  onLoadSample,
  onSkip,
}: {
  open: boolean;
  onStartTour: () => void;
  onLoadSample: () => void;
  onSkip: () => void;
}) {
  useOverlayBehavior(open, onSkip);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSkip();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onSkip]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto p-3 sm:p-5" role="presentation">
      <div className="overlay-backdrop animate-fade-in" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-title"
        className="modal-panel animate-modal-in relative my-auto w-full max-w-[880px] overflow-hidden rounded-2xl"
      >
        {/* Decorative header */}
        <div className="relative overflow-hidden px-6 pb-2 pt-7 sm:px-10 sm:pt-9">
          <div
            className="pointer-events-none absolute -right-24 -top-32 h-[340px] w-[340px] rounded-full opacity-70 blur-2xl"
            style={{ background: 'radial-gradient(circle, rgba(217,130,43,0.34), transparent 68%)' }}
          />
          <div
            className="pointer-events-none absolute -left-24 top-10 h-[240px] w-[240px] rounded-full opacity-60 blur-2xl"
            style={{ background: 'radial-gradient(circle, rgba(45,212,191,0.18), transparent 68%)' }}
          />
          <div className="relative">
            <div className="flex items-center gap-2.5">
              <BrandMark size={34} />
              <div>
                <div className="font-display text-[16px] font-bold leading-none tracking-[-0.03em] text-ink">Copperline</div>
                <div className="mt-1 text-[8.5px] font-semibold uppercase leading-none tracking-[0.22em] text-copperInk">FX telemetry</div>
              </div>
            </div>

            <h1 id="welcome-title" className="mt-7 max-w-[620px] font-display text-[28px] font-semibold leading-[1.08] tracking-[-0.035em] text-ink sm:text-[38px]">
              Your edge, <span className="text-copperInk">in plain sight.</span>
            </h1>
            <p className="mt-3 max-w-[560px] text-[13px] leading-relaxed text-muted sm:text-[14px]">
              Welcome. Copperline turns a broker CSV into a live trading workspace: one import rebuilds your metrics, P&amp;L calendar,
              charts, playbook stats and risk reports from the same source of truth.
            </p>
          </div>
        </div>

        {/* Two paths */}
        <div className="relative grid gap-3 px-6 py-6 sm:grid-cols-2 sm:px-10 sm:py-7">
          <button
            type="button"
            onClick={onStartTour}
            className="group flex flex-col rounded-xl border border-line bg-panel2 p-5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-copperBorder hover:bg-panel3 hover:shadow-soft"
          >
            <div className="flex items-start justify-between">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-copperBorder bg-copper-soft text-copperInk">
                <Compass size={21} />
              </span>
              <span className="eyebrow !text-[9.5px]">Option 01</span>
            </div>
            <div className="mt-4 font-display text-[17px] font-semibold tracking-[-0.02em] text-ink">Start guided tour</div>
            <p className="mt-1.5 flex-1 text-[12.5px] leading-relaxed text-muted">
              A one-minute walk through the filter bar, CSV import, KPI cards, P&amp;L calendar and playbook. You can replay it any time
              from the Help menu.
            </p>
            <div className="mt-5 flex items-center justify-between border-t border-line pt-3.5">
              <span className="text-[11px] font-medium text-muted">5 quick steps · about a minute</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-copper text-[#1b1208] transition-transform duration-150 group-hover:translate-x-0.5">
                <ArrowRight size={14} strokeWidth={2.4} />
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={onLoadSample}
            className="group flex flex-col rounded-xl border border-line bg-panel2 p-5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-tealBorder hover:bg-panel3 hover:shadow-soft"
          >
            <div className="flex items-start justify-between">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-tealBorder bg-teal-soft text-tealInk">
                <Sparkles size={21} />
              </span>
              <span className="eyebrow !text-[9.5px]">Option 02</span>
            </div>
            <div className="mt-4 font-display text-[17px] font-semibold tracking-[-0.02em] text-ink">Load sample demo data</div>
            <p className="mt-1.5 flex-1 text-[12.5px] leading-relaxed text-muted">
              Explore a complete workspace built from {DEMO_TRADE_COUNT} realistic trades across two accounts. Charts, calendar, journal
              and guardrail alerts are alive from the first second.
            </p>
            <div className="mt-5 flex items-center justify-between border-t border-line pt-3.5">
              <span className="text-[11px] font-medium text-muted">{DEMO_TRADE_COUNT} trades · 2 accounts · 5 setups</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full border border-tealBorder bg-teal-soft text-tealInk transition-transform duration-150 group-hover:translate-x-0.5">
                <ArrowRight size={14} strokeWidth={2.4} />
              </span>
            </div>
          </button>
        </div>

        <div className="flex flex-col items-center gap-2 border-t border-line bg-panel2/50 px-6 py-4 text-center sm:flex-row sm:justify-between sm:px-10">
          <span className="text-[11px] text-faint">Your workspace lives in this browser. No sign-in needed.</span>
          <button type="button" className="text-[12px] font-medium text-muted underline-offset-4 transition-colors hover:text-ink hover:underline" onClick={onSkip}>
            Skip for now — start with an empty workspace
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
