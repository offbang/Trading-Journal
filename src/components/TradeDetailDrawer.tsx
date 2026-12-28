import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Flame,
  ImagePlus,
  Leaf,
  Link2,
  PauseCircle,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import type { Account, DerivedTrade, Mood, RuleDef, Screenshot, ScreenshotKind, Theme, Trade } from '../types';
import { MOODS } from '../lib/constants';
import {
  displaySymbol,
  formatDateTime,
  formatDuration,
  formatPrice,
  formatR,
  hasMistakeTag,
  money,
  round,
  sideLabel,
} from '../lib/format';
import { ConfirmDialog, Drawer, InfoTip, TagPill, cx } from './ui';

const MOOD_ICONS: Record<Mood, React.ElementType> = {
  Calm: Leaf,
  Rushed: Zap,
  Hesitant: PauseCircle,
  Tilted: Flame,
};

async function compressImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('That file is not an image.');
  if (file.size > 10 * 1024 * 1024) throw new Error('That image is larger than 10 MB. Use a smaller screenshot.');
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('The image could not be read.'));
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The image file is not valid.'));
    image.src = dataUrl;
  });
  const maxDim = 1280;
  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const w = Math.max(1, Math.round((img.width || 1) * scale));
  const h = Math.max(1, Math.round((img.height || 1) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image optimisation is not available in this browser.');
  ctx.drawImage(img, 0, 0, w, h);
  let out = canvas.toDataURL('image/webp', 0.76);
  if (!out.startsWith('data:image/webp')) out = canvas.toDataURL('image/jpeg', 0.8);
  return out;
}

function Fact({ label, value, tone }: { label: string; value: React.ReactNode; tone?: 'win' | 'loss' }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">{label}</div>
      <div className={cx('num mt-1 truncate text-[12.5px] font-medium', tone === 'win' ? 'text-winInk' : tone === 'loss' ? 'text-lossInk' : 'text-ink')}>{value}</div>
    </div>
  );
}

export function TradeDetailDrawer({
  trade,
  accounts,
  rules,
  timezone,
  theme,
  onClose,
  onUpdate,
  onDelete,
}: {
  trade: DerivedTrade | null;
  accounts: Account[];
  rules: RuleDef[];
  timezone: string;
  theme: Theme;
  onClose: () => void;
  onUpdate: (patch: Partial<Trade>) => void;
  onDelete: (trade: DerivedTrade) => void;
}) {
  const [urlInputs, setUrlInputs] = useState<Record<ScreenshotKind, string>>({ before: '', after: '' });
  const [shotError, setShotError] = useState('');
  const [dragKind, setDragKind] = useState<ScreenshotKind | null>(null);
  const [busyKind, setBusyKind] = useState<ScreenshotKind | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const beforeInputRef = useRef<HTMLInputElement>(null);
  const afterInputRef = useRef<HTMLInputElement>(null);
  const tradeKeyId = trade ? `${trade.accountId}::${trade.id}` : '';

  useEffect(() => {
    setUrlInputs({ before: '', after: '' });
    setShotError('');
    setBusyKind(null);
    setConfirmDelete(false);
  }, [tradeKeyId]);

  if (!trade) return null;

  const account = accounts.find((a) => a.id === trade.accountId);
  const cur = trade.accountCurrency;
  const positive = trade.pnlNet > 0;
  const negative = trade.pnlNet < 0;
  const tone = positive ? 'win' : negative ? 'loss' : 'flat';
  const pnlColor = positive ? 'text-winInk' : negative ? 'text-lossInk' : 'text-muted';
  const riskPct = trade.riskAmount !== null && account && account.startingBalance > 0 ? (trade.riskAmount / account.startingBalance) * 100 : null;
  const checklist = rules.map((r) => ({ ...r, checked: trade.rules?.[r.id] === true }));
  const checkedCount = checklist.filter((r) => r.checked).length;
  const shotLimit = 6;
  const shotFull = trade.screenshots.length >= shotLimit;

  const updateNotes = (field: 'why' | 'felt' | 'differently', value: string) => {
    onUpdate({ notes: { ...trade.notes, [field]: value } });
  };

  const toggleMood = (mood: Mood) => {
    onUpdate({ mood: trade.mood === mood ? null : mood });
  };

  const toggleRule = (id: string) => {
    onUpdate({ rules: { ...(trade.rules ?? {}), [id]: !(trade.rules?.[id] === true) } });
  };

  const addScreenshot = (kind: ScreenshotKind, url: string, caption?: string) => {
    if (shotFull) {
      setShotError(`You can keep up to ${shotLimit} screenshots per trade. Remove one to add another.`);
      return;
    }
    const shot: Screenshot = {
      id: `shot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      url,
      caption,
    };
    onUpdate({ screenshots: [...trade.screenshots, shot] });
    setShotError('');
  };

  const handleFiles = async (kind: ScreenshotKind, files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setShotError('');
    setBusyKind(kind);
    try {
      const dataUrl = await compressImageFile(file);
      addScreenshot(kind, dataUrl, file.name.replace(/\.[^.]+$/, ''));
    } catch (err) {
      setShotError(err instanceof Error ? err.message : 'The image could not be added.');
    } finally {
      setBusyKind(null);
    }
  };

  const addFromUrl = (kind: ScreenshotKind) => {
    const raw = urlInputs[kind].trim();
    if (!raw) return;
    if (!/^https?:\/\//i.test(raw) && !raw.startsWith('data:image/')) {
      setShotError('Paste a link that starts with http:// or https://, or upload an image file.');
      return;
    }
    addScreenshot(kind, raw, 'Linked chart');
    setUrlInputs((prev) => ({ ...prev, [kind]: '' }));
  };

  const removeScreenshot = (id: string) => {
    onUpdate({ screenshots: trade.screenshots.filter((s) => s.id !== id) });
  };

  const renderShotSection = (kind: ScreenshotKind) => {
    const shots = trade.screenshots.filter((s) => s.kind === kind);
    const isBusy = busyKind === kind;
    const isOver = dragKind === kind;
    const inputRef = kind === 'before' ? beforeInputRef : afterInputRef;
    return (
      <div className="flex min-w-0 flex-col rounded-[10px] border border-line bg-panel2/50 p-3">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className={cx('pill !text-[10px]', kind === 'before' ? 'pill-teal' : 'pill-copper')}>{kind === 'before' ? 'Before entry' : 'After exit'}</span>
            <span className="num text-[10.5px] text-faint">{shots.length} saved</span>
          </div>
        </div>

        {shots.length > 0 && (
          <div className="mb-2.5 space-y-2">
            {shots.map((s) => (
              <div key={s.id} className="group relative overflow-hidden rounded-lg border border-line bg-panel">
                <img src={s.url} alt={s.caption ?? `${kind} chart screenshot`} className="h-36 w-full object-cover" loading="lazy" />
                <div className="flex items-center justify-between gap-2 border-t border-line bg-panel px-2 py-1.5">
                  <span className="truncate text-[10.5px] text-muted">{s.caption || 'Chart screenshot'}</span>
                  <button
                    type="button"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-faint transition-colors hover:bg-lossSoft hover:text-lossInk"
                    onClick={() => removeScreenshot(s.id)}
                    aria-label="Remove screenshot"
                    title="Remove screenshot"
                  >
                    <Trash2 size={12.5} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            if (!isBusy) inputRef.current?.click();
          }}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !isBusy) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragKind(kind);
          }}
          onDragLeave={() => setDragKind((k) => (k === kind ? null : k))}
          onDrop={(e) => {
            e.preventDefault();
            setDragKind(null);
            void handleFiles(kind, e.dataTransfer.files);
          }}
          className={cx(
            'flex min-h-[92px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-3 py-3 text-center transition-colors',
            isOver ? 'border-copper bg-copperSoft' : 'border-lineStrong bg-panel/40 hover:border-copperBorder hover:bg-panel2',
          )}
        >
          {isBusy ? (
            <>
              <span className="h-5 w-5 animate-soft-spin rounded-full border-2 border-copper border-t-transparent" />
              <span className="mt-2 text-[11px] text-muted">Optimising image…</span>
            </>
          ) : (
            <>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-panel text-muted">
                <ImagePlus size={15} />
              </span>
              <span className="mt-2 text-[11.5px] font-medium text-ink2">Drop a chart or click to upload</span>
              <span className="mt-0.5 text-[10.5px] text-faint">PNG, JPG or WebP · resized to save space</span>
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void handleFiles(kind, e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        <div className="mt-2 flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Link2 size={12.5} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
            <input
              className="field field-sm !h-8 w-full !pl-7 text-[11px]"
              placeholder="…or paste an image URL"
              value={urlInputs[kind]}
              onChange={(e) => setUrlInputs((prev) => ({ ...prev, [kind]: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addFromUrl(kind);
              }}
            />
          </div>
          <button type="button" className="btn btn-secondary btn-sm !h-8 !px-2.5" disabled={!urlInputs[kind].trim()} onClick={() => addFromUrl(kind)}>
            Add
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      <Drawer open={Boolean(trade)} onClose={onClose} widthClass="w-full sm:max-w-[760px]" zIndex={62} ariaLabel={`Trade detail ${trade.symbol} ${trade.id}`}>
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="eyebrow !text-[9.5px]">Trade detail</div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <h2 className="font-display text-[22px] font-semibold leading-none tracking-[-0.03em] text-ink">{displaySymbol(trade.symbol)}</h2>
              <span className={cx('pill !text-[10.5px]', trade.side === 'BUY' ? 'pill-win' : 'pill-loss')}>
                {sideLabel(trade.side)} · {trade.lots.toFixed(2)} lots
              </span>
              <span className={cx('pill !text-[10.5px]', positive ? 'pill-win' : negative ? 'pill-loss' : 'pill-neutral')}>
                {positive ? 'Winner' : negative ? 'Loser' : 'Breakeven'}
              </span>
            </div>
            <div className="num mt-2 text-[11px] leading-relaxed text-muted">
              {trade.id} · {trade.accountName} · closed {formatDateTime(trade.closeTime, timezone)}
            </div>
          </div>
          <button type="button" className="icon-btn -mr-1.5 -mt-1" onClick={onClose} aria-label="Close trade detail">
            <X size={18} />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
          {/* Result hero */}
          <div
            className={cx(
              'rounded-xl border p-4 sm:p-5',
              positive ? 'border-win-border bg-winSoft' : negative ? 'border-loss-border bg-lossSoft' : 'border-line bg-panel2',
            )}
          >
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="eyebrow !text-[9.5px]">Net P&amp;L</span>
                  <InfoTip help="netPnl" />
                </div>
                <div className={cx('num mt-1.5 text-[32px] font-semibold leading-none tracking-[-0.04em] sm:text-[36px]', pnlColor)}>
                  {money(trade.pnlNet, cur, { signed: true })}
                </div>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="eyebrow !text-[9.5px]">Realized R</span>
                    <InfoTip help="rMultiple" />
                  </div>
                  <div className="num mt-1 text-[16px] font-semibold text-ink">
                    {trade.realizedR === null ? '—' : formatR(trade.realizedR, { signed: true })}
                  </div>
                </div>
                <div>
                  <div className="eyebrow !text-[9.5px]">Planned R</div>
                  <div className="num mt-1 text-[16px] font-semibold text-ink">{trade.plannedR === null ? '—' : formatR(trade.plannedR)}</div>
                </div>
                <div>
                  <div className="eyebrow !text-[9.5px]">Duration</div>
                  <div className="num mt-1 text-[16px] font-semibold text-ink">{formatDuration(trade.durationMin)}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Tags */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="flex items-center gap-1.5">
              <span className="eyebrow !text-[9px]">Setup</span>
              <TagPill tag={trade.setupTag} kind="setup" />
            </span>
            <span className="flex items-center gap-1.5">
              <span className="eyebrow !text-[9px]">Mistake</span>
              <TagPill tag={trade.mistakeTag} kind="mistake" />
            </span>
            <span className="text-[10.5px] text-faint">Change tags from the Trade Log row menu.</span>
          </div>

          {/* Facts */}
          <div className="card p-4 sm:p-5">
            <div className="grid grid-cols-2 gap-x-5 gap-y-3.5 sm:grid-cols-3">
              <Fact label="Entry price" value={formatPrice(trade.entryPrice, trade.symbol)} />
              <Fact label="Exit price" value={formatPrice(trade.exitPrice, trade.symbol)} />
              <Fact label="Initial stop" value={formatPrice(trade.initialSl, trade.symbol)} />
              <Fact label="Take profit" value={trade.takeProfit === null ? 'Not set' : formatPrice(trade.takeProfit, trade.symbol)} />
              <Fact label="Lots" value={trade.lots.toFixed(2)} />
              <Fact label="Session (open)" value={trade.session} />
              <Fact
                label="Gross P&L"
                value={money(trade.grossPnl, cur, { signed: true })}
                tone={trade.grossPnl > 0 ? 'win' : trade.grossPnl < 0 ? 'loss' : undefined}
              />
              <Fact label="Commission" value={money(trade.commission, cur)} />
              <Fact label="Swap" value={money(trade.swap, cur)} />
              <Fact label="Risk at entry (est.)" value={trade.riskAmount === null ? '—' : `${money(trade.riskAmount, cur)}${riskPct !== null ? ` · ${riskPct.toFixed(2)}%` : ''}`} />
              <Fact label="MAE · heat" value={trade.mae === null ? '—' : money(trade.mae, cur)} />
              <Fact label="MFE · peak" value={trade.mfe === null ? '—' : money(trade.mfe, cur)} />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3 text-[10.5px] leading-relaxed text-faint">
              <span>
                <span className="text-muted">Opened</span> {formatDateTime(trade.openTime, timezone, { seconds: true })}
              </span>
              <span>→</span>
              <span>
                <span className="text-muted">Closed</span> {formatDateTime(trade.closeTime, timezone, { seconds: true })}
              </span>
              {trade.rawSymbol && trade.rawSymbol.toUpperCase() !== trade.symbol && (
                <span>
                  · <span className="text-muted">Broker symbol</span> {trade.rawSymbol}
                </span>
              )}
              {trade.rawRows.length > 1 && (
                <span>
                  · <span className="text-muted">{trade.rawRows.length} partial fills merged</span>
                </span>
              )}
              <span>· times in {timezone}</span>
            </div>
          </div>

          {/* Behavioral state */}
          <div className="card p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-[14px] font-semibold text-ink">How did you feel?</h3>
                <p className="mt-0.5 text-[11.5px] text-muted">One tap. Patterns show up faster than you think.</p>
              </div>
              {trade.mood && (
                <button type="button" className="text-[11px] font-medium text-muted hover:text-ink" onClick={() => onUpdate({ mood: null })}>
                  Clear
                </button>
              )}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {MOODS.map((m) => {
                const Icon = MOOD_ICONS[m.value];
                const active = trade.mood === m.value;
                return (
                  <button
                    key={m.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleMood(m.value)}
                    className={cx(
                      'flex flex-col items-start gap-1.5 rounded-[10px] border px-3 py-2.5 text-left transition-all duration-150',
                      active ? 'border-copperBorder bg-copperSoft shadow-[0_0_0_1px_var(--copper-border)]' : 'border-line bg-panel2/50 hover:border-lineStrong hover:bg-panel2',
                    )}
                  >
                    <span className="flex w-full items-center justify-between">
                      <Icon size={16} className={active ? 'text-copperInk' : 'text-muted'} />
                      {active && <Check size={13} className="text-copperInk" />}
                    </span>
                    <span className={cx('text-[12.5px] font-semibold', active ? 'text-ink' : 'text-ink2')}>{m.label}</span>
                    <span className="text-[10.5px] leading-snug text-faint">{m.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rule adherence */}
          <div className="card p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="font-display text-[14px] font-semibold text-ink">Rule adherence</h3>
                  <InfoTip help="ruleAdherence" />
                </div>
                <p className="mt-0.5 text-[11.5px] text-muted">Tick the process rules you actually followed on this trade.</p>
              </div>
              <span className="pill pill-neutral shrink-0">
                {checkedCount} / {checklist.length} ticked
              </span>
            </div>
            {checklist.length === 0 ? (
              <p className="mt-3 text-[12px] text-muted">No checklist rules yet. Add your own in Settings → Trading rules.</p>
            ) : (
              <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
                {checklist.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    role="checkbox"
                    aria-checked={r.checked}
                    onClick={() => toggleRule(r.id)}
                    className={cx(
                      'flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-[12px] transition-colors',
                      r.checked ? 'border-copperBorder bg-copperSoft text-ink' : 'border-line bg-panel2/40 text-muted hover:border-lineStrong hover:text-ink',
                    )}
                  >
                    <span
                      className={cx(
                        'flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors',
                        r.checked ? 'border-copper bg-copper text-[#1b1208]' : 'border-lineStrong bg-inputBg',
                      )}
                    >
                      {r.checked && <Check size={12} strokeWidth={3} />}
                    </span>
                    <span className="leading-snug">{r.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Notes */}
          <div className="card p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-[14px] font-semibold text-ink">Trade notes</h3>
                <p className="mt-0.5 text-[11.5px] text-muted">Write it while the trade is still fresh. Future you will read this.</p>
              </div>
              <span className="flex shrink-0 items-center gap-1 text-[10.5px] text-tealInk">
                <Check size={12} /> Auto-saved
              </span>
            </div>
            <div className="mt-3.5 space-y-3.5">
              <label className="block">
                <span className="field-label !text-[11.5px] !text-ink2">Why I entered</span>
                <textarea
                  className="field min-h-[84px] w-full text-[12.5px]"
                  rows={3}
                  placeholder="What did you see? Which level or rule triggered the entry?"
                  value={trade.notes.why}
                  onChange={(e) => updateNotes('why', e.target.value)}
                />
              </label>
              <label className="block">
                <span className="field-label !text-[11.5px] !text-ink2">What I felt</span>
                <textarea
                  className="field min-h-[72px] w-full text-[12.5px]"
                  rows={2}
                  placeholder="Calm, rushed, hesitant, tilted? What was going through your head?"
                  value={trade.notes.felt}
                  onChange={(e) => updateNotes('felt', e.target.value)}
                />
              </label>
              <label className="block">
                <span className="field-label !text-[11.5px] !text-ink2">What I would do differently</span>
                <textarea
                  className="field min-h-[72px] w-full text-[12.5px]"
                  rows={2}
                  placeholder="One concrete change for the next similar setup."
                  value={trade.notes.differently}
                  onChange={(e) => updateNotes('differently', e.target.value)}
                />
              </label>
            </div>
          </div>

          {/* Screenshots */}
          <div className="card p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="font-display text-[14px] font-semibold text-ink">Chart screenshots</h3>
                  <InfoTip
                    help={{
                      title: 'Before / after screenshots',
                      what: 'Pictures of the chart at entry and after the trade closed.',
                      how: 'Drop image files or paste image links. Uploaded files are resized in your browser, then stored locally with the trade.',
                      why: 'A screenshot catches context that numbers miss: structure, news spikes and where you hesitated.',
                    }}
                  />
                </div>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  Capture the setup before entry and the result after exit. <span className="num">{trade.screenshots.length}/{shotLimit}</span> saved.
                </p>
              </div>
              <Camera size={17} className="mt-0.5 shrink-0 text-faint" />
            </div>
            {shotError && (
              <div className="mt-3 rounded-lg border border-lossBorder bg-lossSoft px-3 py-2 text-[11.5px] leading-relaxed text-lossInk">{shotError}</div>
            )}
            <div className="mt-3.5 grid gap-3 md:grid-cols-2">
              {renderShotSection('before')}
              {renderShotSection('after')}
            </div>
            {shotFull && <div className="mt-2 text-[10.5px] text-faint">Screenshot limit reached. Remove one to add another.</div>}
          </div>

          <div className="flex items-center gap-2 px-1 pb-1 text-[10.5px] leading-relaxed text-faint">
            <Upload size={12} className="shrink-0" />
            Raw broker values stay untouched. R-multiples use the initial stop; risk in account currency is estimated from price risk × lots × contract size.
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-line bg-panel px-5 py-3 sm:px-6">
          <button type="button" className="btn btn-ghost btn-sm px-2 text-lossInk hover:!bg-lossSoft hover:!text-lossInk" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={13} />
            Delete trade
          </button>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1 text-[10.5px] text-faint sm:flex">
              <Check size={12} className="text-tealInk" /> Changes save automatically
            </span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </Drawer>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this trade?"
        message={
          <>
            Trade <span className="num text-ink">{trade.id}</span> ({displaySymbol(trade.symbol)}) will be removed from{' '}
            <span className="font-medium text-ink">{trade.accountName}</span>, along with its notes, checklist and screenshots. This cannot be undone.
          </>
        }
        confirmLabel="Delete trade"
        onConfirm={() => onDelete(trade)}
        onClose={() => setConfirmDelete(false)}
      />
      <span className="hidden">{theme}</span>
    </>
  );
}
