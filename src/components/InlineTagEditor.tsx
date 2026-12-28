import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Plus, X } from 'lucide-react';
import type { DerivedTrade } from '../types';
import { clamp, hasMistakeTag, mistakeLabel, normalizeTag, setupLabel } from '../lib/format';
import { cx } from './ui';

export interface TagEditorAnchor {
  top: number;
  bottom: number;
  left: number;
}

export function InlineTagEditor({
  trade,
  anchor,
  setupOptions,
  mistakeOptions,
  onApply,
  onClose,
}: {
  trade: DerivedTrade;
  anchor: TagEditorAnchor;
  setupOptions: string[];
  mistakeOptions: string[];
  onApply: (patch: { setupTag?: string; mistakeTag?: string }) => void;
  onClose: () => void;
}) {
  const [newSetup, setNewSetup] = useState('');
  const [newMistake, setNewMistake] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const pos = useMemo(() => {
    const width = Math.min(288, window.innerWidth - 16);
    const left = clamp(anchor.left - width + 150, 8, Math.max(8, window.innerWidth - width - 8));
    const estHeight = 380;
    let top = anchor.bottom + 6;
    if (top + estHeight > window.innerHeight - 8) top = Math.max(8, anchor.top - estHeight - 6);
    return { left, top, width };
  }, [anchor]);

  const applySetup = (tag: string) => {
    onApply({ setupTag: tag });
    onClose();
  };
  const applyMistake = (tag: string) => {
    onApply({ mistakeTag: tag });
    onClose();
  };

  return createPortal(
    <>
      <div className="fixed inset-0 z-[108]" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        className="popover-panel animate-pop-in fixed z-[110] overflow-y-auto p-3.5"
        style={{ top: pos.top, left: pos.left, width: pos.width, maxHeight: 'min(430px, calc(100dvh - 16px))' }}
        role="dialog"
        aria-label="Quick tag editor"
      >
        <div className="mb-2.5 flex items-center justify-between">
          <div>
            <div className="font-display text-[12.5px] font-semibold text-ink">Quick tag</div>
            <div className="num mt-0.5 text-[10px] text-faint">
              {trade.symbol} · {trade.id}
            </div>
          </div>
          <button type="button" className="icon-btn icon-btn-sm" onClick={onClose} aria-label="Close tag editor">
            <X size={14} />
          </button>
        </div>

        <div>
          <div className="eyebrow mb-1.5 !text-[9px]">Setup</div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => applySetup('')}
              className={cx(
                'flex items-center justify-between gap-1 rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition-colors',
                !trade.setupTag ? 'border-copper bg-copperSoft text-ink' : 'border-line text-muted hover:border-lineStrong hover:text-ink',
              )}
            >
              Untagged {!trade.setupTag && <Check size={11} className="shrink-0 text-copperInk" />}
            </button>
            {setupOptions.map((tag) => {
              const active = trade.setupTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => applySetup(tag)}
                  className={cx(
                    'flex items-center justify-between gap-1 rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition-colors',
                    active ? 'border-copper bg-copperSoft text-ink' : 'border-line text-muted hover:border-lineStrong hover:text-ink',
                  )}
                >
                  <span className="truncate">{setupLabel(tag)}</span>
                  {active && <Check size={11} className="shrink-0 text-copperInk" />}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            <input
              className="field field-sm !h-8 min-w-0 flex-1 text-[11.5px]"
              placeholder="New setup tag, e.g. breakout"
              value={newSetup}
              onChange={(e) => setNewSetup(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const t = normalizeTag(newSetup);
                  if (t) applySetup(t);
                }
              }}
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm !h-8 !px-2"
              disabled={!normalizeTag(newSetup)}
              onClick={() => {
                const t = normalizeTag(newSetup);
                if (t) applySetup(t);
              }}
              title="Create and apply this setup tag"
            >
              <Plus size={13} />
            </button>
          </div>
        </div>

        <div className="my-3 h-px bg-line" />

        <div>
          <div className="eyebrow mb-1.5 !text-[9px]">Mistake</div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => applyMistake('')}
              className={cx(
                'flex items-center justify-between gap-1 rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition-colors',
                !hasMistakeTag(trade.mistakeTag) ? 'border-copper bg-copperSoft text-ink' : 'border-line text-muted hover:border-lineStrong hover:text-ink',
              )}
            >
              No mistake {!hasMistakeTag(trade.mistakeTag) && <Check size={11} className="shrink-0 text-copperInk" />}
            </button>
            {mistakeOptions.map((tag) => {
              const active = trade.mistakeTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => applyMistake(tag)}
                  className={cx(
                    'flex items-center justify-between gap-1 rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition-colors',
                    active ? 'border-loss bg-lossSoft text-lossInk' : 'border-line text-muted hover:border-lossBorder hover:text-ink',
                  )}
                >
                  <span className="truncate">{mistakeLabel(tag)}</span>
                  {active && <Check size={11} className="shrink-0" />}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            <input
              className="field field-sm !h-8 min-w-0 flex-1 text-[11.5px]"
              placeholder="New mistake tag, e.g. late entry"
              value={newMistake}
              onChange={(e) => setNewMistake(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const t = normalizeTag(newMistake);
                  if (t) applyMistake(t);
                }
              }}
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm !h-8 !px-2"
              disabled={!normalizeTag(newMistake)}
              onClick={() => {
                const t = normalizeTag(newMistake);
                if (t) applyMistake(t);
              }}
              title="Create and apply this mistake tag"
            >
              <Plus size={13} />
            </button>
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}
