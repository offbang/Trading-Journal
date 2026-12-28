import React from 'react';
import { Check, FileSpreadsheet, History, Undo2 } from 'lucide-react';
import type { Account, ImportRecord } from '../types';
import { formatDateTime } from '../lib/format';
import { EmptyState, cx } from './ui';

export function ImportHistory({
  imports,
  accounts,
  timezone,
  onUndo,
}: {
  imports: ImportRecord[];
  accounts: Account[];
  timezone: string;
  onUndo: (id: string) => void;
}) {
  if (!imports.length) {
    return (
      <EmptyState
        icon={<History size={18} />}
        title="No imports yet"
        text="Every CSV or pasted import appears here. If something looks wrong, undo it in one click — new trades are removed and merged fills are restored."
      />
    );
  }
  const sorted = [...imports].sort((a, b) => new Date(b.importedAt).getTime() - new Date(a.importedAt).getTime());

  return (
    <div className="space-y-2.5">
      {sorted.map((rec) => {
        const account = accounts.find((a) => a.id === rec.accountId);
        return (
          <div
            key={rec.id}
            className={cx('rounded-[10px] border border-line bg-panel2/60 p-3.5 transition-colors sm:p-4', rec.undone ? 'opacity-60' : 'hover:border-lineStrong')}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span className="icon-tile !h-9 !w-9 !rounded-lg">
                  <FileSpreadsheet size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-[13px] font-semibold text-ink">{rec.fileName || 'Untitled import'}</span>
                    {rec.undone ? (
                      <span className="pill pill-neutral !text-[10px]">
                        <Check size={10} /> Undone
                      </span>
                    ) : (
                      <span className="pill pill-teal !text-[10px]">Active</span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
                    <span>{account?.name ?? 'Deleted account'}</span>
                    <span className="text-faint">·</span>
                    <span className="num">{formatDateTime(rec.importedAt, timezone)}</span>
                    <span className="text-faint">·</span>
                    <span>{rec.rowCount} rows in file</span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="pill pill-win">{rec.importedCount} new {rec.importedCount === 1 ? 'trade' : 'trades'}</span>
                    {rec.mergedCount > 0 && <span className="pill pill-copper">{rec.mergedCount} {rec.mergedCount === 1 ? 'fill' : 'fills'} merged</span>}
                    {rec.duplicateCount > 0 && <span className="pill pill-neutral">{rec.duplicateCount} duplicate{rec.duplicateCount === 1 ? '' : 's'} skipped</span>}
                    {rec.skippedCount > 0 && <span className="pill pill-mistake">{rec.skippedCount} row{rec.skippedCount === 1 ? '' : 's'} skipped</span>}
                    {rec.undone && rec.undoneAt && <span className="text-[10.5px] text-faint">Undone {formatDateTime(rec.undoneAt, timezone)}</span>}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className={cx('btn btn-sm shrink-0', rec.undone ? 'btn-secondary' : 'btn-secondary hover:!border-lossBorder hover:!text-lossInk')}
                disabled={rec.undone}
                onClick={() => onUndo(rec.id)}
                title={rec.undone ? 'This import was already undone' : 'Remove new trades and restore merged fills from this import'}
              >
                {rec.undone ? <Check size={13} /> : <Undo2 size={13} />}
                {rec.undone ? 'Undone' : 'Undo import'}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
