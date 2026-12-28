import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, CircleHelp, Info, X } from 'lucide-react';
import type { Theme } from '../types';
import { clamp, hasMistakeTag, mistakeLabel, setupLabel } from '../lib/format';

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

/* ------------------------------------------------------------------ */
/* Overlay stack (Escape closes only the topmost overlay)              */
/* ------------------------------------------------------------------ */

const overlayStack: symbol[] = [];

export function useOverlayBehavior(open: boolean, onClose: () => void, opts: { closeOnEscape?: boolean } = {}): void {
  const closeOnEscape = opts.closeOnEscape !== false;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const token = Symbol('overlay');
    overlayStack.push(token);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closeOnEscape && overlayStack[overlayStack.length - 1] === token) {
        e.preventDefault();
        closeRef.current();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      const idx = overlayStack.indexOf(token);
      if (idx >= 0) overlayStack.splice(idx, 1);
      if (overlayStack.length === 0) document.body.style.overflow = previousOverflow;
    };
  }, [open, closeOnEscape]);
}

/* ------------------------------------------------------------------ */
/* Modal                                                               */
/* ------------------------------------------------------------------ */

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  zIndex?: number;
  hideClose?: boolean;
  bodyClassName?: string;
  closeOnBackdrop?: boolean;
  labelledBy?: string;
}

const MODAL_SIZES: Record<NonNullable<ModalProps['size']>, string> = {
  sm: 'sm:max-w-[440px]',
  md: 'sm:max-w-[580px]',
  lg: 'sm:max-w-[760px]',
  xl: 'sm:max-w-[940px]',
  '2xl': 'sm:max-w-[1120px]',
};

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  icon,
  children,
  footer,
  size = 'md',
  zIndex = 70,
  hideClose = false,
  bodyClassName,
  closeOnBackdrop = true,
}: ModalProps) {
  useOverlayBehavior(open, onClose);
  const titleId = useId();
  if (!open) return null;
  const onBackdrop = () => {
    if (closeOnBackdrop) onClose();
  };
  return createPortal(
    <div className="fixed inset-0 flex items-end justify-center sm:items-center sm:p-5" style={{ zIndex }} role="presentation">
      <div className="overlay-backdrop animate-fade-in" onClick={onBackdrop} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        className={cx(
          'modal-panel animate-modal-in relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl',
          MODAL_SIZES[size],
        )}
      >
        {(title || !hideClose) && (
          <div className="flex items-start gap-3 border-b border-line px-5 py-4 sm:px-6 sm:py-5">
            {icon && <div className="icon-tile mt-0.5">{icon}</div>}
            <div className="min-w-0 flex-1">
              {title && (
                <h2 id={titleId} className="font-display text-[17px] font-semibold leading-tight text-ink sm:text-lg">
                  {title}
                </h2>
              )}
              {subtitle && <div className="mt-1 text-[12.5px] leading-relaxed text-muted">{subtitle}</div>}
            </div>
            {!hideClose && (
              <button type="button" className="icon-btn -mr-1.5 -mt-1" onClick={onClose} aria-label="Close dialog">
                <X size={18} />
              </button>
            )}
          </div>
        )}
        <div className={cx('min-h-0 flex-1 overflow-y-auto overscroll-contain', bodyClassName ?? 'px-5 py-5 sm:px-6')}>{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-panel2/60 px-5 py-3.5 sm:px-6">{footer}</div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* Drawer                                                              */
/* ------------------------------------------------------------------ */

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  widthClass?: string;
  zIndex?: number;
  ariaLabel: string;
}

export function Drawer({ open, onClose, children, widthClass = 'w-full sm:max-w-[540px]', zIndex = 60, ariaLabel }: DrawerProps) {
  useOverlayBehavior(open, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0" style={{ zIndex }} role="presentation">
      <div className="overlay-backdrop animate-fade-in" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        className={cx('drawer-panel animate-drawer-in absolute right-0 top-0 flex h-full flex-col', widthClass)}
      >
        {children}
      </aside>
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* Confirm dialog                                                      */
/* ------------------------------------------------------------------ */

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      zIndex={100}
      icon={<AlertTriangle size={18} className={tone === 'danger' ? 'text-lossInk' : 'text-copperInk'} />}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={cx('btn', tone === 'danger' ? 'btn-danger-solid' : 'btn-primary')}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="text-[13px] leading-relaxed text-ink2">{message}</div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

export function ToastRegion({ toasts, onDismiss }: { toasts: ToastItem[]; onDismiss: (id: string) => void }) {
  if (!toasts.length) return null;
  return createPortal(
    <div className="toast-region pointer-events-none fixed inset-x-0 bottom-[5.25rem] z-[150] flex flex-col items-center gap-2 px-4 lg:bottom-6" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="glass animate-toast-in pointer-events-auto flex max-w-[92vw] items-start gap-2.5 rounded-xl border border-lineStrong px-3.5 py-2.5 text-[12.5px] font-medium text-ink shadow-soft sm:max-w-md"
        >
          {t.tone === 'success' && <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-winInk" />}
          {t.tone === 'error' && <AlertTriangle size={16} className="mt-0.5 shrink-0 text-lossInk" />}
          {t.tone === 'info' && <Info size={16} className="mt-0.5 shrink-0 text-tealInk" />}
          <span className="leading-snug">{t.message}</span>
          <button type="button" className="-mr-1 mt-0.5 shrink-0 rounded p-0.5 text-muted hover:text-ink" onClick={() => onDismiss(t.id)} aria-label="Dismiss message">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* Segmented control                                                   */
/* ------------------------------------------------------------------ */

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  title?: string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  soft = false,
  className,
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  soft?: boolean;
  className?: string;
}) {
  return (
    <div className={cx('segmented', className)} role="group" aria-label={ariaLabel}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={cx('seg-btn', soft && 'seg-btn-soft')}
          data-active={value === o.value}
          aria-pressed={value === o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Switch                                                              */
/* ------------------------------------------------------------------ */

export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full border transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'border-copper bg-copper' : 'border-lineStrong bg-panel3',
      )}
      style={{ height: 22, width: 40 }}
    >
      <span
        className={cx('block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-150', checked ? 'translate-x-[19px]' : 'translate-x-[3px]')}
        style={{ transform: checked ? 'translateX(19px)' : 'translateX(3px)', background: checked ? '#1b1208' : 'var(--muted)' }}
      />
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Metric glossary                                                     */
/* ------------------------------------------------------------------ */

export interface HelpEntry {
  title: string;
  what: string;
  how: string;
  why: string;
}

export const METRIC_HELP: Record<string, HelpEntry> = {
  netPnl: {
    title: 'Net P&L',
    what: 'The money you actually made or lost after trading costs.',
    how: 'Gross P&L + commission + swap. Net P&L from the CSV is the source of truth; gross is back-calculated as net − commission − swap.',
    why: 'It is the scoreboard. Every other metric explains how this number was produced.',
  },
  winRate: {
    title: 'Win rate',
    what: 'The share of closed trades that finished above zero.',
    how: '(Winning trades ÷ all closed trades) × 100. Breakeven trades count in the denominator.',
    why: 'Useful context, but a high win rate with tiny wins and huge losses still loses money.',
  },
  profitFactor: {
    title: 'Profit factor',
    what: 'How many dollars you win for every dollar you lose.',
    how: 'Gross wins ÷ |gross losses|. Above 1.0 is profitable. “∞” means there were no losing trades in the slice.',
    why: 'It shows whether the system pays for its losses. Above 1.5 is solid for many intraday styles.',
  },
  avgWinLoss: {
    title: 'Average win vs. average loss',
    what: 'The typical size of a winner compared with a loser.',
    how: 'Average win = gross wins ÷ winning trades. Average loss = |gross losses| ÷ losing trades. The R version uses realized R-multiples.',
    why: 'Your edge depends on the ratio. If average win is smaller than average loss, you need a high win rate to survive.',
  },
  expectancy: {
    title: 'Expectancy',
    what: 'The average amount you expect to make per trade.',
    how: '($) = (win rate × average win) − (loss rate × average loss). In R: total realized R ÷ trades with a stop loss.',
    why: 'Positive expectancy means the process makes money over many trades, even if the next trade loses.',
  },
  drawdown: {
    title: 'Max drawdown',
    what: 'The deepest fall from an equity peak to the next trough.',
    how: 'Track running equity from your starting balance. Max drawdown = largest peak-to-trough drop, in $ and % of the peak.',
    why: 'It tells you how much pain the strategy can cause. Prop firms and position sizing depend on this number.',
  },
  rMultiple: {
    title: 'R-multiple',
    what: 'Your result measured in units of initial risk. +2R means you made twice what you risked.',
    how: 'Long: (exit − entry) ÷ (entry − initial SL). Short: (entry − exit) ÷ (initial SL − entry). Using absolute stop distance gives the same result.',
    why: 'It compares trades of different sizes and pairs on one scale. Planned R uses the take-profit; realized R uses the actual exit.',
  },
  expectancyR: {
    title: 'Expectancy in R',
    what: 'The average R-multiple per trade with a stop loss.',
    how: 'Sum of realized R across trades that have an initial stop, divided by the number of those trades.',
    why: 'A positive R expectancy means your winners are larger than your losers in risk units.',
  },
  maeMfe: {
    title: 'MAE / MFE',
    what: 'Maximum Adverse Excursion (MAE) is the worst open loss a trade showed. Maximum Favorable Excursion (MFE) is the best open profit it showed.',
    how: 'Both are read from your CSV in account currency. MAE is plotted as heat taken; MFE as peak unrealized profit.',
    why: 'If winners often show little MAE, stops can be tighter. If MFE is much bigger than the final profit, you are giving money back.',
  },
  recoveryFactor: {
    title: 'Recovery factor',
    what: 'How much profit you made for each dollar of max drawdown.',
    how: 'Net P&L ÷ |max drawdown|. Empty when there was no drawdown.',
    why: 'A high recovery factor means the strategy earns back its worst losses quickly.',
  },
  peakToTrough: {
    title: 'Peak-to-trough duration',
    what: 'How long the worst drawdown took from its equity peak to its lowest point.',
    how: 'Time from the high-water mark that started the deepest drawdown to the trade that made it bottom.',
    why: 'A deep but short drawdown is easier to hold through than a slow bleed.',
  },
  equityCurve: {
    title: 'Cumulative equity curve',
    what: 'Your account balance after each closed trade, in order of close time.',
    how: 'Starts at the selected accounts’ starting balance, then adds each trade’s net P&L. In % the start is 0%; in R it is cumulative realized R.',
    why: 'It shows consistency, the size of swings and whether growth is steady or spiky.',
  },
  holdingTime: {
    title: 'Holding time vs. outcome',
    what: 'Each dot is a trade: how long you held it against the money it made or lost.',
    how: 'X = close time − open time. Y = net P&L, % of starting capital, or realized R. Click a dot to filter by its pair.',
    why: 'It reveals whether you cut winners early, hold losers too long, or have a sweet-spot duration.',
  },
  dayOfWeek: {
    title: 'Day-of-week performance',
    what: 'Net result grouped by the local weekday a trade closed.',
    how: 'Trades are grouped by the close date in your profile timezone. Click a bar to filter the whole app to that weekday.',
    why: 'Some days match your strategy and some do not. Trading fewer low-edge days can lift results.',
  },
  hourOfDay: {
    title: 'Hour-of-day performance',
    what: 'Net result grouped by the local hour a trade opened.',
    how: 'Open time is converted to your profile timezone. Click a bar to filter to trades opened in that hour.',
    why: 'It shows which session hours pay you and which ones donate your profits.',
  },
  pairBreakdown: {
    title: 'Pair breakdown',
    what: 'Net P&L, win rate and profit factor for each instrument.',
    how: 'Symbols are cleaned of broker suffixes (EURUSD.pro → EURUSD). Click a bar to filter by that symbol.',
    why: 'Concentration in one or two pairs is fine if it is your edge. It is a warning if those pairs stop working.',
  },
  sessionEdge: {
    title: 'Session edge',
    what: 'Performance split by the session in which trades opened.',
    how: 'Asian 00:00–07:00, London 07:00–12:00, Overlap 12:00–16:00, New York 16:00–21:00, using your profile timezone.',
    why: 'The same setup can make money in London and lose it in the Asian session.',
  },
  mistakeCost: {
    title: 'Mistake cost',
    what: 'How much money each tagged mistake has cost you.',
    how: 'Group trades by mistake tag. Net P&L is summed; a negative total becomes the cost. Share of gross losses shows how much of all losing money came from that habit.',
    why: 'Removing the most expensive habit is often easier than finding a new setup.',
  },
  guardrails: {
    title: 'Risk guardrails',
    what: 'Account rules for daily loss, total drawdown, trades per day and risk per trade.',
    how: 'Evaluated on each account’s full history. Daily loss is measured against the day’s starting equity; total drawdown against the equity high-water mark. Risk per trade uses estimated initial stop risk.',
    why: 'A breach can end a prop challenge or a live account. Seeing the pattern early keeps you funded.',
  },
  ruleAdherence: {
    title: 'Rule adherence',
    what: 'How often you ticked your own process rules on the trades you reviewed.',
    how: 'Checked boxes ÷ all checked and unchecked boxes in the trade detail checklist.',
    why: 'Process quality comes before outcome. High adherence with poor results points to the strategy; low adherence points to execution.',
  },
  setupEdge: {
    title: 'Setup edge',
    what: 'Live results for the trades tagged with this playbook setup.',
    how: 'Trades are grouped by setup tag inside the current filter slice. Win rate, profit factor, total R and net P&L recalculate after every import, edit or tag change.',
    why: 'It grades your written playbook with real trades, so you can keep, change or drop each setup.',
  },
  metricMode: {
    title: 'Metric mode',
    what: 'How the app displays results by default: currency, percent of starting capital, or R-multiples.',
    how: 'Percent = value ÷ starting capital of the selected accounts × 100. R = sum of realized R-multiples.',
    why: 'Currency shows the real money. Percent compares accounts of different sizes. R compares trades with different risk.',
  },
};

export type HelpKey = keyof typeof METRIC_HELP;

/* ------------------------------------------------------------------ */
/* InfoTip                                                             */
/* ------------------------------------------------------------------ */

function InfoPopover({
  help,
  anchor,
  onEnter,
  onLeave,
  onClose,
}: {
  help: HelpEntry;
  anchor: DOMRect;
  onEnter: () => void;
  onLeave: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<{ top: number; left: number; width: number }>({ top: 0, left: 0, width: 320 });

  useLayoutEffect(() => {
    const width = Math.min(324, window.innerWidth - 24);
    let left = clamp(anchor.left + anchor.width / 2 - width / 2, 12, Math.max(12, window.innerWidth - width - 12));
    let top = anchor.bottom + 10;
    const rect = ref.current?.getBoundingClientRect();
    const height = rect?.height ?? 230;
    if (top + height > window.innerHeight - 12) {
      top = Math.max(12, anchor.top - height - 10);
    }
    if (left + width > window.innerWidth - 12) left = window.innerWidth - width - 12;
    setStyle({ top, left, width });
  }, [anchor]);

  return createPortal(
    <div
      ref={ref}
      role="tooltip"
      className="popover-panel animate-pop-in fixed z-[125] overflow-y-auto p-4"
      style={{ top: style.top, left: style.left, width: style.width, maxHeight: 'calc(100dvh - 24px)' }}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 font-display text-[13px] font-semibold text-ink">
          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-copper-soft text-copperInk">
            <CircleHelp size={12} />
          </span>
          {help.title}
        </div>
        <button type="button" className="-mr-1 -mt-1 rounded p-1 text-faint hover:text-ink" onClick={onClose} aria-label="Close explanation">
          <X size={13} />
        </button>
      </div>
      <div className="mt-3 space-y-3">
        <div>
          <div className="eyebrow mb-1 !text-[9.5px]">What it means</div>
          <p className="text-[12px] leading-relaxed text-ink2">{help.what}</p>
        </div>
        <div>
          <div className="eyebrow mb-1 !text-[9.5px]">How it is calculated</div>
          <p className="rounded-lg border border-line bg-panel2 px-2.5 py-2 text-[11.5px] leading-relaxed text-ink2">{help.how}</p>
        </div>
        <div>
          <div className="eyebrow mb-1 !text-[9.5px]">Why it matters</div>
          <p className="text-[12px] leading-relaxed text-muted">{help.why}</p>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function InfoTip({ help, label, className }: { help: HelpKey | HelpEntry; label?: string; className?: string }) {
  const entry: HelpEntry =
    (typeof help === 'string' ? METRIC_HELP[help] : help) ?? {
      title: typeof help === 'string' ? help : 'Metric help',
      what: 'No explanation is available for this metric yet.',
      how: '',
      why: '',
    };
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number | null>(null);

  const cancelClose = useCallback(() => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);

  const show = useCallback(() => {
    cancelClose();
    if (btnRef.current) {
      setAnchor(btnRef.current.getBoundingClientRect());
      setOpen(true);
    }
  }, [cancelClose]);

  const scheduleClose = useCallback(() => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => setOpen(false), 140);
  }, [cancelClose]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target)) return;
      if ((target as HTMLElement).closest?.('.popover-panel')) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScroll = () => setOpen(false);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScroll);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  useEffect(() => () => cancelClose(), [cancelClose]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={cx(
          'inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-faint transition-colors duration-150 hover:bg-copper-soft hover:text-copperInk focus-visible:text-copperInk',
          open && 'bg-copper-soft text-copperInk',
          className,
        )}
        aria-label={label ?? `About ${entry.title}`}
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : show())}
        onMouseEnter={show}
        onMouseLeave={scheduleClose}
        onFocus={show}
        onBlur={scheduleClose}
      >
        <CircleHelp size={13} strokeWidth={2.2} />
      </button>
      {open && anchor && (
        <InfoPopover help={entry} anchor={anchor} onEnter={cancelClose} onLeave={scheduleClose} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Small presentational helpers                                        */
/* ------------------------------------------------------------------ */

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-col gap-4 sm:mb-6 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {eyebrow && (
          <div className="mb-2 flex items-center gap-2">
            <span className="h-px w-5 bg-copper" />
            <span className="eyebrow">{eyebrow}</span>
          </div>
        )}
        <h1 className="font-display text-[24px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
  compact = false,
}: {
  icon?: React.ReactNode;
  title: string;
  text?: string;
  action?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={cx('flex flex-col items-center justify-center text-center', compact ? 'px-4 py-7' : 'px-6 py-12')}>
      {icon && (
        <div className="mb-3.5 flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-panel2 text-copperInk">{icon}</div>
      )}
      <div className="font-display text-[15px] font-semibold text-ink">{title}</div>
      {text && <p className="mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-muted">{text}</p>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function TagPill({
  tag,
  kind = 'setup',
  onClick,
  active = false,
  title,
}: {
  tag: string;
  kind?: 'setup' | 'mistake';
  onClick?: (e: React.MouseEvent) => void;
  active?: boolean;
  title?: string;
}) {
  const isMistake = kind === 'mistake';
  const label = isMistake ? mistakeLabel(tag) : setupLabel(tag);
  const interactive = Boolean(onClick);
  const Comp = interactive ? 'button' : 'span';
  return (
    <Comp
      {...(interactive ? { type: 'button' as const, onClick } : {})}
      title={title ?? label}
      className={cx(
        'pill max-w-full',
        isMistake && hasMistakeTag(tag) ? 'pill-mistake' : isMistake ? 'pill-neutral' : tag ? 'pill-teal' : 'pill-neutral',
        interactive && 'cursor-pointer transition-colors hover:border-copper hover:text-copperInk',
        active && '!border-copper !bg-copper-soft !text-copperInk',
      )}
    >
      {isMistake && hasMistakeTag(tag) && <span className="h-1.5 w-1.5 rounded-full bg-loss" aria-hidden />}
      {!isMistake && tag && <span className="h-1.5 w-1.5 rounded-full bg-teal" aria-hidden />}
      <span className="truncate">{label}</span>
    </Comp>
  );
}

export function ThemeSwatch({ theme }: { theme: Theme }) {
  return theme === 'dark' ? (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: '#0F1115', boxShadow: '0 0 0 1px #363c4a' }} />
      Obsidian
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: '#F6F4EF', boxShadow: '0 0 0 1px #d5cdbf' }} />
      Alabaster
    </span>
  );
}
