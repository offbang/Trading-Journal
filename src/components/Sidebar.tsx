import React from 'react';
import { createPortal } from 'react-dom';
import { Compass, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import type { Account, PageId } from '../types';
import { AccountSwitcher } from './AccountSwitcher';
import { NAV_GROUPS } from './nav';
import { cx, useOverlayBehavior } from './ui';

export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-[10px] shadow-[0_6px_18px_rgba(217,130,43,0.25)]"
      style={{ width: size, height: size, background: 'linear-gradient(145deg, #EA9A45 0%, #D9822B 48%, #B4641A 100%)' }}
      aria-hidden
    >
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24" fill="none">
        <path d="M3.5 17.5C6.7 17.5 7.4 11.2 10.2 11.2C13 11.2 13.5 14.6 16 14.6C18.2 14.6 19.2 8.2 21 6.5" stroke="#1B1208" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="6.4" y="9.4" width="2.4" height="8" rx="0.8" fill="#1B1208" />
        <rect x="12.9" y="5.4" width="2.4" height="8.4" rx="0.8" fill="#1B1208" />
        <circle cx="21" cy="6.4" r="1.6" fill="#F8E3C8" />
      </svg>
    </span>
  );
}

interface SidebarProps {
  page: PageId;
  onNavigate: (page: PageId) => void;
  accounts: Account[];
  activeAccountId: string;
  accountNet: Record<string, number>;
  onSwitchAccount: (id: string) => void;
  onManageAccounts: () => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onReplayTour: () => void;
}

function SidebarInner({
  page,
  onNavigate,
  accounts,
  activeAccountId,
  accountNet,
  onSwitchAccount,
  onManageAccounts,
  collapsed,
  mobile,
  onCloseMobile,
  onReplayTour,
}: Omit<SidebarProps, 'onToggleCollapsed' | 'mobileOpen'> & { mobile: boolean; collapsed: boolean }) {
  const isCollapsed = mobile ? false : collapsed;
  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Brand */}
      <div className={cx('flex h-16 shrink-0 items-center border-b border-line', isCollapsed ? 'justify-center px-2' : 'justify-between px-4')}>
        <button
          type="button"
          className="flex min-w-0 items-center gap-2.5 rounded-lg text-left"
          onClick={() => {
            onNavigate('overview');
            if (mobile) onCloseMobile();
          }}
          title="Copperline — Overview"
        >
          <BrandMark size={34} />
          {!isCollapsed && (
            <span className="min-w-0">
              <span className="block font-display text-[16.5px] font-bold leading-none tracking-[-0.03em] text-ink">Copperline</span>
              <span className="mt-1 block text-[8.5px] font-semibold uppercase leading-none tracking-[0.22em] text-copperInk">FX telemetry</span>
            </span>
          )}
        </button>
        {mobile && (
          <button type="button" className="icon-btn" onClick={onCloseMobile} aria-label="Close navigation">
            <X size={18} />
          </button>
        )}
      </div>

      {/* Account */}
      <div className={cx('shrink-0', isCollapsed ? 'px-3 pb-2 pt-4' : 'px-3 pb-2 pt-4')}>
        {!isCollapsed && <div className="eyebrow mb-2 px-1 !text-[9.5px]">Account</div>}
        <AccountSwitcher
          accounts={accounts}
          activeAccountId={activeAccountId}
          accountNet={accountNet}
          onSwitchAccount={(id) => {
            onSwitchAccount(id);
            if (mobile) onCloseMobile();
          }}
          onManageAccounts={() => {
            onManageAccounts();
            if (mobile) onCloseMobile();
          }}
          variant="sidebar"
          collapsed={isCollapsed}
        />
      </div>

      {/* Navigation */}
      <nav className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-4 pt-1" aria-label="Main navigation">
        {NAV_GROUPS.map((group, gi) => (
          <div key={group.label} className={cx(gi > 0 && 'mt-4')}>
            {isCollapsed ? (
              gi > 0 && <div className="mx-auto mb-3 h-px w-8 bg-line" />
            ) : (
              <div className="eyebrow mb-1.5 px-2 !text-[9.5px]">{group.label}</div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = page === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={cx('nav-item', isCollapsed && 'justify-center px-0')}
                    data-active={active}
                    aria-current={active ? 'page' : undefined}
                    title={isCollapsed ? `${item.label} — ${item.hint}` : item.hint}
                    onClick={() => {
                      onNavigate(item.id);
                      if (mobile) onCloseMobile();
                    }}
                  >
                    <Icon size={17} strokeWidth={active ? 2.2 : 1.8} className="nav-icon shrink-0" />
                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                    {!isCollapsed && item.id === 'reports' && (
                      <span className="ml-auto rounded-full border border-line bg-panel2 px-1.5 py-px text-[9px] font-semibold uppercase tracking-wide text-faint">PDF</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className={cx('shrink-0 border-t border-line', isCollapsed ? 'px-3 py-3' : 'px-3 py-3')}>
        {!isCollapsed && (
          <div className="mb-2.5 flex items-center gap-2 rounded-lg border border-line bg-panel2 px-2.5 py-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-win opacity-40" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-win" />
            </span>
            <span className="text-[11px] leading-tight text-muted">
              Local workspace
              <span className="block text-[10px] text-faint">Saved in this browser</span>
            </span>
          </div>
        )}
        <button
          type="button"
          className={cx(
            'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12px] font-medium text-muted transition-colors hover:bg-panel2 hover:text-ink',
            isCollapsed && 'justify-center px-0',
          )}
          onClick={() => {
            if (mobile) onCloseMobile();
            onReplayTour();
          }}
          title="Replay the guided tour"
        >
          <Compass size={16} className="shrink-0" />
          {!isCollapsed && <span>Replay guided tour</span>}
        </button>
      </div>
    </div>
  );
}

export function Sidebar({
  page,
  onNavigate,
  accounts,
  activeAccountId,
  accountNet,
  onSwitchAccount,
  onManageAccounts,
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onCloseMobile,
  onReplayTour,
}: SidebarProps) {
  useOverlayBehavior(mobileOpen, onCloseMobile);

  return (
    <>
      <aside
        className={cx(
          'app-sidebar no-print fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-line bg-panel transition-[width] duration-200 lg:flex',
          collapsed ? 'w-[78px]' : 'w-[252px]',
        )}
      >
        <SidebarInner
          page={page}
          onNavigate={onNavigate}
          accounts={accounts}
          activeAccountId={activeAccountId}
          accountNet={accountNet}
          onSwitchAccount={onSwitchAccount}
          onManageAccounts={onManageAccounts}
          collapsed={collapsed}
          mobile={false}
          onCloseMobile={onCloseMobile}
          onReplayTour={onReplayTour}
        />
        <button
          type="button"
          onClick={onToggleCollapsed}
          className="absolute -right-3 top-[76px] z-10 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-panel text-muted shadow-soft transition-colors hover:border-copperBorder hover:text-copperInk"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen size={13} /> : <PanelLeftClose size={13} />}
        </button>
      </aside>

      {mobileOpen &&
        createPortal(
          <div className="fixed inset-0 z-[65] lg:hidden" role="presentation">
            <div className="overlay-backdrop animate-fade-in" onClick={onCloseMobile} />
            <aside className="animate-drawer-in-left absolute inset-y-0 left-0 flex w-[288px] max-w-[86vw] flex-col border-r border-line bg-panel shadow-soft">
              <SidebarInner
                page={page}
                onNavigate={onNavigate}
                accounts={accounts}
                activeAccountId={activeAccountId}
                accountNet={accountNet}
                onSwitchAccount={onSwitchAccount}
                onManageAccounts={onManageAccounts}
                collapsed={false}
                mobile
                onCloseMobile={onCloseMobile}
                onReplayTour={onReplayTour}
              />
            </aside>
          </div>,
          document.body,
        )}
    </>
  );
}
