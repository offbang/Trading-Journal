import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Settings2 } from 'lucide-react';
import type { Account } from '../types';
import { ACCOUNT_TYPE_COLORS } from '../lib/constants';
import { money } from '../lib/format';
import { cx } from './ui';

export function AccountSwitcher({
  accounts,
  activeAccountId,
  accountNet,
  onSwitchAccount,
  onManageAccounts,
  variant = 'topbar',
  collapsed = false,
}: {
  accounts: Account[];
  activeAccountId: string;
  accountNet: Record<string, number>;
  onSwitchAccount: (id: string) => void;
  onManageAccounts: () => void;
  variant?: 'topbar' | 'sidebar';
  collapsed?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const active = accounts.find((a) => a.id === activeAccountId) ?? accounts[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!active) return null;
  const equity = active.startingBalance + (accountNet[active.id] ?? 0);

  return (
    <div ref={rootRef} className={cx('relative', variant === 'sidebar' && 'w-full', variant === 'sidebar' && collapsed && 'flex justify-center')}>
      {variant === 'topbar' ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex h-9 max-w-[190px] items-center gap-2 rounded-control border border-line bg-panel2 px-2.5 text-left transition-colors hover:border-lineStrong sm:max-w-[240px]"
          aria-haspopup="menu"
          aria-expanded={open}
          title="Switch active account"
        >
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: ACCOUNT_TYPE_COLORS[active.type] }} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12px] font-semibold leading-tight text-ink">{active.name}</span>
            <span className="num hidden text-[10px] leading-tight text-muted sm:block">{money(equity, active.currency)}</span>
          </span>
          <ChevronDown size={14} className={cx('shrink-0 text-faint transition-transform', open && 'rotate-180')} />
        </button>
      ) : collapsed ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex h-10 w-10 items-center justify-center rounded-control border border-line bg-panel2 text-[12px] font-bold text-copperInk transition-colors hover:border-copperBorder hover:bg-panel3"
          aria-haspopup="menu"
          aria-expanded={open}
          title={`${active.name} · switch account`}
        >
          {active.name
            .replace(/[^A-Za-z0-9 ]/g, '')
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase())
            .join('') || 'A'}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="group flex w-full items-center gap-2.5 rounded-[10px] border border-line bg-panel2 px-2.5 py-2.5 text-left transition-colors hover:border-copperBorder hover:bg-panel3"
          aria-haspopup="menu"
          aria-expanded={open}
        >
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold"
            style={{ background: `${ACCOUNT_TYPE_COLORS[active.type]}1f`, color: ACCOUNT_TYPE_COLORS[active.type], border: `1px solid ${ACCOUNT_TYPE_COLORS[active.type]}33` }}
          >
            {active.name
              .replace(/[^A-Za-z0-9 ]/g, '')
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase())
              .join('') || 'A'}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12.5px] font-semibold leading-tight text-ink">{active.name}</span>
            <span className="num mt-0.5 block text-[10.5px] leading-tight text-muted">{money(equity, active.currency)}</span>
          </span>
          <ChevronDown size={14} className={cx('shrink-0 text-faint transition-transform group-hover:text-copperInk', open && 'rotate-180')} />
        </button>
      )}

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden />
          <div
            role="menu"
            className={cx(
              'popover-panel animate-pop-in absolute z-50 w-[286px] overflow-hidden p-1.5',
              variant === 'topbar' ? 'right-0 top-full mt-2' : collapsed ? 'left-full top-0 ml-2' : 'left-0 top-full mt-2',
            )}
          >
            <div className="px-2.5 pb-1.5 pt-1.5">
              <div className="eyebrow !text-[9.5px]">Active account</div>
              <p className="mt-0.5 text-[11px] text-muted">New imports go to the active account.</p>
            </div>
            <div className="max-h-[280px] overflow-y-auto">
              {accounts.map((acc) => {
                const eq = acc.startingBalance + (accountNet[acc.id] ?? 0);
                const isActive = acc.id === active.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isActive}
                    onClick={() => {
                      onSwitchAccount(acc.id);
                      setOpen(false);
                    }}
                    className={cx(
                      'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors',
                      isActive ? 'bg-copper-soft' : 'hover:bg-panel2',
                    )}
                  >
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: ACCOUNT_TYPE_COLORS[acc.type] }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-medium text-ink">{acc.name}</span>
                      <span className="num block text-[10.5px] text-muted">
                        {acc.type} · {money(eq, acc.currency)}
                      </span>
                    </span>
                    {isActive && <Check size={14} className="shrink-0 text-copperInk" />}
                  </button>
                );
              })}
            </div>
            <div className="my-1 h-px bg-line" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onManageAccounts();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] font-medium text-muted transition-colors hover:bg-panel2 hover:text-ink"
            >
              <Settings2 size={14} />
              Manage accounts & guardrails
            </button>
          </div>
        </>
      )}
    </div>
  );
}
