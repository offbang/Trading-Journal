import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Crosshair,
  Image as ImageIcon,
  Link2,
  Pencil,
  Plus,
  Target,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { PageId, Playbook, Theme } from '../types';
import type { GroupStat } from '../types';
import { buildSetupStats, formatPF } from '../lib/analytics';
import { PLAYBOOK_COLORS } from '../lib/constants';
import { formatPercent, formatR, money, tagLabel } from '../lib/format';
import { slugifyPlaybook } from '../lib/sample';
import { ConfirmDialog, EmptyState, InfoTip, Modal, PageHeader, cx } from '../components/ui';

interface PlaybookPageProps {
  playbooks: Playbook[];
  setupStats: GroupStat[];
  currency: string;
  timezone: string;
  theme: Theme;
  onSavePlaybook: (playbook: Playbook, isNew: boolean) => void;
  onDeletePlaybook: (id: string) => void;
  onNavigate: (page: PageId) => void;
}

interface PlaybookForm {
  name: string;
  description: string;
  entryRules: string;
  invalidation: string;
  marketConditions: string;
  timeframes: string;
  examples: string[];
  color: string;
}

const EMPTY_FORM: PlaybookForm = {
  name: '',
  description: '',
  entryRules: '',
  invalidation: '',
  marketConditions: '',
  timeframes: 'M15, H1',
  examples: [],
  color: PLAYBOOK_COLORS[0],
};

async function optimizeExampleImage(file: File): Promise<string> {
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
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round((img.width || 1) * scale));
  canvas.height = Math.max(1, Math.round((img.height || 1) * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image optimisation is not available in this browser.');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  let out = canvas.toDataURL('image/webp', 0.78);
  if (!out.startsWith('data:image/webp')) out = canvas.toDataURL('image/jpeg', 0.82);
  return out;
}

function uniquePlaybookId(name: string, playbooks: Playbook[]): string {
  const base = slugifyPlaybook(name) || 'setup';
  if (!playbooks.some((p) => p.id === base)) return base;
  let i = 2;
  while (playbooks.some((p) => p.id === `${base}_${i}`)) i++;
  return `${base}_${i}`;
}

export function PlaybookPage({ playbooks, setupStats, currency, timezone, theme, onSavePlaybook, onDeletePlaybook, onNavigate }: PlaybookPageProps) {
  void timezone;
  void theme;
  const statsMap = useMemo(() => new Map(setupStats.map((s) => [s.key, s])), [setupStats]);
  const [editor, setEditor] = useState<{ open: boolean; playbook: Playbook | null }>({ open: false, playbook: null });
  const [form, setForm] = useState<PlaybookForm>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [exampleUrl, setExampleUrl] = useState('');
  const [exampleBusy, setExampleBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Playbook | null>(null);
  const [preview, setPreview] = useState<{ playbook: Playbook; index: number } | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  const openEditor = (playbook: Playbook | null) => {
    setFormError('');
    setExampleUrl('');
    setExampleBusy(false);
    if (playbook) {
      setForm({
        name: playbook.name,
        description: playbook.description,
        entryRules: playbook.entryRules.join('\n'),
        invalidation: playbook.invalidation,
        marketConditions: playbook.marketConditions,
        timeframes: playbook.timeframes.join(', '),
        examples: [...playbook.examples],
        color: playbook.color,
      });
    } else {
      setForm({ ...EMPTY_FORM });
    }
    setEditor({ open: true, playbook });
  };

  const setField = (key: keyof PlaybookForm, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const addExampleUrl = () => {
    const raw = exampleUrl.trim();
    if (!raw) return;
    if (!/^https?:\/\//i.test(raw) && !raw.startsWith('/') && !raw.startsWith('data:image/')) {
      setFormError('Example image links must start with http://, https:// or /.');
      return;
    }
    if (form.examples.length >= 5) {
      setFormError('Keep up to five example charts per setup.');
      return;
    }
    setForm((prev) => ({ ...prev, examples: [...prev.examples, raw] }));
    setExampleUrl('');
    setFormError('');
  };

  const addExampleFile = async (file: File | null) => {
    if (!file) return;
    setFormError('');
    if (form.examples.length >= 5) {
      setFormError('Keep up to five example charts per setup.');
      return;
    }
    setExampleBusy(true);
    try {
      const dataUrl = await optimizeExampleImage(file);
      setForm((prev) => ({ ...prev, examples: [...prev.examples, dataUrl] }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'The image could not be added.');
    } finally {
      setExampleBusy(false);
    }
  };

  const save = () => {
    const name = form.name.trim();
    if (!name) {
      setFormError('Give this setup a name first.');
      return;
    }
    const now = new Date().toISOString();
    const existing = editor.playbook;
    const playbook: Playbook = {
      id: existing ? existing.id : uniquePlaybookId(name, playbooks),
      name,
      description: form.description.trim(),
      entryRules: form.entryRules
        .split('\n')
        .map((line) => line.replace(/^\s*[-•\d.)]+\s*/, '').trim())
        .filter(Boolean),
      invalidation: form.invalidation.trim(),
      marketConditions: form.marketConditions.trim(),
      timeframes: form.timeframes
        .split(/[,/]+/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
      examples: form.examples,
      color: form.color,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    onSavePlaybook(playbook, !existing);
    setEditor({ open: false, playbook: null });
  };

  return (
    <div className="page-wrap">
      <PageHeader
        eyebrow="Strategy playbook"
        title="Your setups, with a scoreboard"
        subtitle="Write the rules once. Then let every tagged trade grade the setup: live win rate, profit factor and total R update from the same CSV. Untagged trades stay in the log until you tag them."
        actions={
          <>
            <button type="button" className="btn btn-secondary btn-sm sm:btn" onClick={() => onNavigate('trades')}>
              Tag trades
              <ArrowUpRight size={14} />
            </button>
            <button type="button" className="btn btn-primary btn-sm sm:btn" onClick={() => openEditor(null)}>
              <Plus size={15} />
              New setup
            </button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted">
        <span>
          <span className="font-semibold text-ink">{playbooks.length}</span> setups in your library
        </span>
        <span className="text-faint">·</span>
        <span>Live stats follow the global filter bar</span>
        <span className="text-faint">·</span>
        <span>Click an example chart to enlarge it</span>
      </div>

      {playbooks.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Target size={20} />}
            title="Your playbook is empty"
            text="Add a setup with its entry rules, invalidation level and example chart. Every trade tagged with that setup will feed its live stats."
            action={
              <button type="button" className="btn btn-primary" onClick={() => openEditor(null)}>
                <Plus size={15} /> New setup
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3" data-tour="playbook-grid">
          {playbooks.map((pb) => {
            const stat = statsMap.get(pb.id);
            const count = stat?.count ?? 0;
            const pf = count > 0 ? formatPF(stat?.profitFactor ?? null, count) : '—';
            const wr = stat && count > 0 ? formatPercent(stat.winRate * 100, 0) : '—';
            const totalR = stat && count > 0 ? formatR(stat.totalR, { signed: true }) : '—';
            const net = stat?.netPnl ?? 0;
            return (
              <article key={pb.id} className="card card-hover flex min-w-0 flex-col overflow-hidden">
                <div className="h-1 w-full shrink-0" style={{ background: pb.color }} />

                {/* Example chart */}
                {pb.examples.length > 0 ? (
                  <button
                    type="button"
                    className="group relative block aspect-[16/8.2] w-full overflow-hidden border-b border-line bg-[#0d1015]"
                    onClick={() => setPreview({ playbook: pb, index: 0 })}
                    aria-label={`View example chart for ${pb.name}`}
                  >
                    <img
                      src={pb.examples[0]}
                      alt={`${pb.name} example chart`}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.025]"
                      loading="lazy"
                    />
                    <span className="absolute left-3 top-3 rounded-full border border-white/15 bg-black/55 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-white/90 backdrop-blur-sm">
                      Example chart
                    </span>
                    {pb.examples.length > 1 && (
                      <span className="num absolute right-3 top-3 rounded-full border border-white/15 bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-white/90 backdrop-blur-sm">
                        1 / {pb.examples.length}
                      </span>
                    )}
                    <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-[10px] font-medium text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
                      Enlarge <ArrowUpRight size={11} />
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="flex aspect-[16/5.4] w-full flex-col items-center justify-center gap-1.5 border-b border-dashed border-line bg-panel2/40 text-muted transition-colors hover:border-copperBorder hover:bg-panel2"
                    onClick={() => openEditor(pb)}
                  >
                    <ImageIcon size={19} className="text-faint" />
                    <span className="text-[11px] font-medium">No example chart yet</span>
                    <span className="text-[10px] text-faint">Click to add one in the editor</span>
                  </button>
                )}

                <div className="flex flex-1 flex-col p-4 sm:p-5">
                  {/* Title */}
                  <div className="flex items-start gap-3">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border"
                      style={{ background: `${pb.color}1c`, borderColor: `${pb.color}45`, color: pb.color }}
                    >
                      <Crosshair size={17} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-display text-[16px] font-semibold leading-tight tracking-[-0.02em] text-ink">{pb.name}</h2>
                      <div className="num mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-faint">
                        <span>{pb.id}</span>
                        {pb.timeframes.length > 0 && (
                          <>
                            <span>·</span>
                            <span className="text-muted">{pb.timeframes.join(' · ')}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button type="button" className="icon-btn icon-btn-sm" onClick={() => openEditor(pb)} aria-label={`Edit ${pb.name}`} title="Edit setup">
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm hover:!bg-lossSoft hover:!text-lossInk"
                        onClick={() => setConfirmDelete(pb)}
                        aria-label={`Delete ${pb.name}`}
                        title="Delete setup"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {pb.description && <p className="mt-2.5 text-[12px] leading-relaxed text-muted">{pb.description}</p>}

                  {/* Live stats */}
                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-faint">
                        Live stats <InfoTip help="setupEdge" />
                      </span>
                      <span className="text-[10px] text-faint">
                        {count > 0 ? `${count} tagged ${count === 1 ? 'trade' : 'trades'}` : 'No tagged trades in slice'}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 overflow-hidden rounded-[10px] border border-line bg-panel2/50">
                      {[
                        { label: 'Trades', value: count > 0 ? String(count) : '—', cls: 'text-ink' },
                        { label: 'Win rate', value: wr, cls: count > 0 ? 'text-ink' : 'text-faint' },
                        { label: 'Profit factor', value: pf, cls: count > 0 ? 'text-ink' : 'text-faint' },
                        { label: 'Total R', value: totalR, cls: stat && count > 0 ? (stat.totalR > 0 ? 'text-winInk' : stat.totalR < 0 ? 'text-lossInk' : 'text-ink') : 'text-faint' },
                      ].map((s, i) => (
                        <div key={s.label} className={cx('px-2 py-2.5', i > 0 && 'border-l border-line')}>
                          <div className="text-[9px] font-semibold uppercase tracking-[0.06em] text-faint">{s.label}</div>
                          <div className={cx('num mt-1 truncate text-[13.5px] font-semibold leading-none', s.cls)}>{s.value}</div>
                        </div>
                      ))}
                    </div>
                    {count > 0 && (
                      <div className="mt-1.5 text-right text-[10px] text-faint">
                        Net{' '}
                        <span className={cx('num font-semibold', net > 0 ? 'text-winInk' : net < 0 ? 'text-lossInk' : 'text-muted')}>
                          {money(net, currency, { signed: true })}
                        </span>{' '}
                        in this slice
                      </div>
                    )}
                  </div>

                  {/* Rules */}
                  <div className="mt-4">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-faint">Entry rules</div>
                    {pb.entryRules.length === 0 ? (
                      <button type="button" className="mt-1.5 text-left text-[11.5px] leading-relaxed text-muted underline-offset-2 hover:text-ink hover:underline" onClick={() => openEditor(pb)}>
                        No rules written yet. Click to define your entry checklist.
                      </button>
                    ) : (
                      <ol className="mt-2 space-y-1.5">
                        {pb.entryRules.slice(0, 4).map((rule, i) => (
                          <li key={`${pb.id}-rule-${i}`} className="flex items-start gap-2 text-[11.5px] leading-relaxed text-ink2">
                            <span className="num mt-px flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-md border border-line bg-panel2 text-[9.5px] font-semibold text-copperInk">
                              {i + 1}
                            </span>
                            <span>{rule}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                    {pb.entryRules.length > 4 && <div className="mt-1.5 pl-6 text-[10.5px] text-faint">+ {pb.entryRules.length - 4} more rules in the editor</div>}
                  </div>

                  {/* Invalidation & conditions */}
                  <div className="mt-4 space-y-2.5 border-t border-line pt-3.5">
                    <div>
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-lossInk">
                        <span className="h-1.5 w-1.5 rounded-full bg-loss" />
                        Invalidation
                      </div>
                      <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{pb.invalidation || 'Not defined yet. Describe what tells you the idea is wrong.'}</p>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-tealInk">
                        <span className="h-1.5 w-1.5 rounded-full bg-teal" />
                        Ideal conditions
                      </div>
                      <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{pb.marketConditions || 'Not defined yet. Describe the session, volatility and news backdrop where this setup works best.'}</p>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="mt-4 text-center text-[10.5px] leading-relaxed text-faint">
        Click <span className="text-muted">New setup</span> to add your own. New setup tags created from the Trade Log get a card here automatically.
      </div>

      {/* ----------------------------- Editor modal ----------------------------- */}
      <Modal
        open={editor.open}
        onClose={() => setEditor({ open: false, playbook: null })}
        title={editor.playbook ? `Edit ${editor.playbook.name}` : 'New setup'}
        subtitle={editor.playbook ? 'Changes save when you press Save setup. Live stats keep following the same setup tag.' : 'Give the setup a clear name and write the rules as if someone else had to trade it for you.'}
        icon={<Target size={18} />}
        size="lg"
      >
        <div className="space-y-4">
          {formError && (
            <div className="rounded-[10px] border border-lossBorder bg-lossSoft px-3.5 py-2.5 text-[12px] leading-relaxed text-lossInk">{formError}</div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="field-label">Setup name *</span>
              <input className="field" placeholder="e.g. London Sweep" value={form.name} onChange={(e) => setField('name', e.target.value)} />
            </label>
            <label className="block">
              <span className="field-label">Timeframes <span className="text-faint">comma separated</span></span>
              <input className="field num" placeholder="M5, M15, H1" value={form.timeframes} onChange={(e) => setField('timeframes', e.target.value)} />
            </label>
          </div>

          <label className="block">
            <span className="field-label">One-line thesis</span>
            <textarea
              className="field min-h-[64px] w-full text-[12.5px]"
              rows={2}
              placeholder="What is the setup in one sentence? E.g. “Sweep of the Asian range into London open, then reclaim and continuation.”"
              value={form.description}
              onChange={(e) => setField('description', e.target.value)}
            />
          </label>

          <label className="block">
            <span className="field-label">Entry rules <span className="text-faint">one rule per line</span></span>
            <textarea
              className="field min-h-[132px] w-full text-[12.5px] leading-relaxed"
              rows={5}
              placeholder={'Asian range is clearly defined.\nPrice sweeps the range high or low and closes back inside within 15 minutes.\nM5 structure shifts in the reversal direction.\nEnter on the first pullback; stop beyond the sweep wick.'}
              value={form.entryRules}
              onChange={(e) => setField('entryRules', e.target.value)}
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="field-label">Invalidation</span>
              <textarea
                className="field min-h-[96px] w-full text-[12.5px] leading-relaxed"
                rows={4}
                placeholder="What tells you the idea is wrong? Be specific about price and time."
                value={form.invalidation}
                onChange={(e) => setField('invalidation', e.target.value)}
              />
            </label>
            <label className="block">
              <span className="field-label">Ideal market conditions</span>
              <textarea
                className="field min-h-[96px] w-full text-[12.5px] leading-relaxed"
                rows={4}
                placeholder="Session, volatility, news backdrop and which pairs suit it."
                value={form.marketConditions}
                onChange={(e) => setField('marketConditions', e.target.value)}
              />
            </label>
          </div>

          {/* Colour */}
          <div>
            <div className="field-label">Accent colour</div>
            <div className="flex flex-wrap items-center gap-2">
              {PLAYBOOK_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setField('color', c)}
                  className={cx('flex h-8 w-8 items-center justify-center rounded-full border-2 transition-transform hover:scale-105', form.color === c ? 'border-ink' : 'border-transparent')}
                  style={{ background: c }}
                  aria-label={`Use accent colour ${c}`}
                  aria-pressed={form.color === c}
                >
                  {form.color === c && <Check size={14} className="text-[#101216]" strokeWidth={3} />}
                </button>
              ))}
            </div>
          </div>

          {/* Example charts */}
          <div>
            <div className="field-label">Example chart screenshots <span className="text-faint">up to 5</span></div>
            {form.examples.length > 0 && (
              <div className="mb-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {form.examples.map((url, i) => (
                  <div key={`${url.slice(0, 40)}-${i}`} className="group relative overflow-hidden rounded-lg border border-line bg-panel2">
                    <img src={url} alt={`Example chart ${i + 1}`} className="h-24 w-full object-cover" />
                    <button
                      type="button"
                      className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-md border border-white/15 bg-black/65 text-white transition-colors hover:bg-loss hover:text-white"
                      onClick={() => setForm((prev) => ({ ...prev, examples: prev.examples.filter((_, idx) => idx !== i) }))}
                      aria-label={`Remove example chart ${i + 1}`}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <Link2 size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
                <input
                  className="field field-sm !h-9 w-full !pl-7 text-[12px]"
                  placeholder="Paste an image URL…"
                  value={exampleUrl}
                  onChange={(e) => setExampleUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addExampleUrl();
                    }
                  }}
                />
              </div>
              <div className="flex shrink-0 gap-2">
                <button type="button" className="btn btn-secondary btn-sm !h-9" disabled={!exampleUrl.trim()} onClick={addExampleUrl}>
                  Add URL
                </button>
                <button type="button" className="btn btn-secondary btn-sm !h-9" disabled={exampleBusy} onClick={() => uploadRef.current?.click()}>
                  {exampleBusy ? <span className="h-3.5 w-3.5 animate-soft-spin rounded-full border-2 border-copper border-t-transparent" /> : <Upload size={13} />}
                  {exampleBusy ? 'Optimising…' : 'Upload image'}
                </button>
                <input
                  ref={uploadRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void addExampleFile(e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-faint">Uploaded images are resized in your browser and stored with the setup. You can also link to a chart image on the web.</p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
          <button type="button" className="btn btn-secondary" onClick={() => setEditor({ open: false, playbook: null })}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={save}>
            <Check size={15} />
            {editor.playbook ? 'Save setup' : 'Create setup'}
          </button>
        </div>
      </Modal>

      {/* ----------------------------- Preview modal ----------------------------- */}
      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview ? `${preview.playbook.name} — example chart` : ''}
        subtitle={preview ? `${preview.playbook.timeframes.join(' · ') || 'Chart example'}${preview.playbook.examples.length > 1 ? ` · image ${(preview.index ?? 0) + 1} of ${preview.playbook.examples.length}` : ''}` : undefined}
        icon={<Crosshair size={18} />}
        size="xl"
        bodyClassName="px-4 py-4 sm:px-5"
      >
        {preview && (
          <div>
            <div className="overflow-hidden rounded-[10px] border border-line bg-[#0d1015]">
              <img src={preview.playbook.examples[preview.index] ?? preview.playbook.examples[0]} alt={`${preview.playbook.name} example chart`} className="max-h-[65vh] w-full object-contain" />
            </div>
            {preview.playbook.examples.length > 1 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {preview.playbook.examples.map((url, i) => (
                  <button
                    key={`${url.slice(0, 30)}-${i}`}
                    type="button"
                    onClick={() => setPreview({ playbook: preview.playbook, index: i })}
                    className={cx('overflow-hidden rounded-lg border-2 transition-colors', i === preview.index ? 'border-copper' : 'border-line hover:border-lineStrong')}
                    aria-label={`Show example image ${i + 1}`}
                  >
                    <img src={url} alt="" className="h-14 w-24 object-cover" />
                  </button>
                ))}
              </div>
            )}
            <div className="mt-3 text-[11px] leading-relaxed text-faint">This is a saved example from your playbook. It is not a live chart.</div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={confirmDelete ? `Delete ${confirmDelete.name}?` : 'Delete setup?'}
        message={
          confirmDelete ? (
            <>
              The setup card, its written rules and example charts will be removed. Trades tagged <span className="num text-ink">{confirmDelete.id}</span> stay in your trade log and keep
              their tag, but they will no longer have a playbook card until you create one with the same tag again.
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Delete setup"
        onConfirm={() => {
          if (confirmDelete) onDeletePlaybook(confirmDelete.id);
          setConfirmDelete(null);
        }}
        onClose={() => setConfirmDelete(null)}
      />
    </div>
  );
}
