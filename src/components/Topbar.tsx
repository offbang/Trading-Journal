import React, { useEffect, useRef, useState } from 'react';
import {
  BookMarked,
  ChevronDown,
  CircleHelp,
  Compass,
  Menu,
  Moon,
  Sun,
  Upload,
} from 'lucide-react';
import type { Account, PageId, Theme } from '../types';
import { AccountSwitcher } from './AccountSwitcher';
import { PAGE_META } from './nav';
import { InfoTip, METRIC_HELP, Modal, cx } from './ui';

export function Topbar({
  page,
  accounts,
  activeAccountId,
  accountNet,
  onSwitchAccount,
  onManageAccounts,
  onOpenImport,
  theme,
  onToggleTheme,
  onReplayTour,
  onOpenMobileNav,
}: {
  page: PageId;
  accounts: Account[];
  activeAccountId: string;
  accountNet: Record<string, number>;
  onSwitchAccount: (id: string) => void;
  onManageAccounts: () => void;
  onOpenImport: () => void;
  theme: Theme;
  onToggleTheme: () => void;
  onReplayTour: () => void;
  onOpenMobileNav: () => void;
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const helpRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!helpOpen) return;
    const onDown = (e: PointerEvent) => {
      if (helpRef.current && !helpRef.current.contains(e.target as Node)) setHelpOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHelpOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [helpOpen]);

  // "?" toggles the Help menu unless the user is typing in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      e.preventDefault();
      setHelpOpen((v) => !v);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const meta = PAGE_META[page];

  return (
    <header className="app-topbar no-print glass sticky top-0 z-40 flex h-16 items-center gap-2 border-b border-line px-3 sm:gap-3 sm:px-5 lg:px-8">
      <button type="button" className="icon-btn lg:hidden" onClick={onOpenMobileNav} aria-label="Open navigation">
        <Menu size={19} />
      </button>

      <div className="min-w-0 flex-1">
        <div className="hidden text-[9.5px] font-semibold uppercase tracking-[0.18em] text-copperInk sm:block">{meta.eyebrow}</div>
        <div className="truncate font-display text-[15px] font-semibold leading-tight text-ink sm:text-[16px]">{meta.title}</div>
      </div>

      <div className="flex items-center gap-1 sm:gap-1.5">
        <div className="hidden sm:block">
          <AccountSwitcher
            accounts={accounts}
            activeAccountId={activeAccountId}
            accountNet={accountNet}
            onSwitchAccount={onSwitchAccount}
            onManageAccounts={onManageAccounts}
            variant="topbar"
          />
        </div>

        <button
          type="button"
          className="btn btn-primary px-3 md:px-4"
          data-tour="import-button"
          onClick={onOpenImport}
          aria-label="Import CSV or add a trade"
          title="Import CSV or add a trade"
        >
          <Upload size={15} strokeWidth={2.3} />
          <span className="hidden md:inline">Import / Add</span>
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Switch to Alabaster light mode' : 'Switch to Obsidian dark mode'}
        >
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </button>

        <div ref={helpRef} className="relative">
          <button
            type="button"
            className={cx('icon-btn', helpOpen && 'bg-panel2 text-ink')}
            onClick={() => setHelpOpen((v) => !v)}
            aria-label="Help menu"
            aria-haspopup="menu"
            aria-expanded={helpOpen}
            title="Help & guides"
          >
            <CircleHelp size={18} />
          </button>
          {helpOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setHelpOpen(false)} aria-hidden />
              <div role="menu" className="popover-panel animate-pop-in absolute right-0 top-full z-50 mt-2 w-[272px] overflow-hidden p-1.5">
                <div className="px-2.5 pb-1.5 pt-1.5">
                  <div className="eyebrow !text-[9.5px]">Help & guides</div>
                  <p className="mt-0.5 text-[11px] text-muted">Learn the workspace at your own pace.</p>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-panel2"
                  onClick={() => {
                    setHelpOpen(false);
                    onReplayTour();
                  }}
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-copper-soft text-copperInk">
                    <Compass size={15} />
                  </span>
                  <span>
                    <span className="block text-[12.5px] font-semibold text-ink">Replay guided tour</span>
                    <span className="block text-[11px] text-muted">Walk through filters, KPIs, calendar and playbook.</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-panel2"
                  onClick={() => {
                    setHelpOpen(false);
                    setGlossaryOpen(true);
                  }}
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-soft text-tealInk">
                    <BookMarked size={15} />
                  </span>
                  <span>
                    <span className="block text-[12.5px] font-semibold text-ink">Metric glossary</span>
                    <span className="block text-[11px] text-muted">What each number means and how it is calculated.</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-panel2"
                  onClick={() => {
                    setHelpOpen(false);
                    onOpenImport();
                  }}
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-panel3 text-muted">
                    <Upload size={15} />
                  </span>
                  <span>
                    <span className="block text-[12.5px] font-semibold text-ink">Import & CSV mapping</span>
                    <span className="block text-[11px] text-muted">Upload or paste broker data, or enter a trade by hand.</span>
                  </span>
                </button>
                <div className="mt-1 flex items-center justify-between border-t border-line px-2.5 pb-1 pt-2 text-[10.5px] text-faint">
                  <span>Shortcut: press ? to open this menu</span>
                  <ChevronDown size={11} />
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <Modal
        open={glossaryOpen}
        onClose={() => setGlossaryOpen(false)}
        title="Metric glossary"
        subtitle="Plain-English definitions for every number in Copperline. Open any item for the calculation and why it matters."
        icon={<BookMarked size={18} />}
        size="lg"
      >
        <div className="space-y-2">
          {Object.entries(METRIC_HELP).map(([key, entry]) => (
            <details key={key} className="group rounded-[10px] border border-line bg-panel2/60 px-4 py-3 open:border-copperBorder open:bg-panel2">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[13px] font-semibold text-ink [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-2">
                  <InfoTip help={entry} />
                  {entry.title}
                </span>
                <ChevronDown size={15} className="shrink-0 text-faint transition-transform group-open:rotate-180" />
              </summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div>
                  <div className="eyebrow mb-1 !text-[9.5px]">What it means</div>
                  <p className="text-[12px] leading-relaxed text-ink2">{entry.what}</p>
                </div>
                <div>
                  <div className="eyebrow mb-1 !text-[9.5px]">How it is calculated</div>
                  <p className="rounded-lg border border-line bg-panel px-2.5 py-2 text-[11.5px] leading-relaxed text-ink2">{entry.how}</p>
                </div>
                <div>
                  <div className="eyebrow mb-1 !text-[9.5px]">Why it matters</div>
                  <p className="text-[12px] leading-relaxed text-muted">{entry.why}</p>
                </div>
              </div>
            </details>
          ))}
        </div>
      </Modal>
    </header>
  );
}
