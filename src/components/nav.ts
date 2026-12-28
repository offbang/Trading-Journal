import type { LucideIcon } from 'lucide-react';
import {
  BookOpen,
  CalendarDays,
  FileBarChart,
  LayoutDashboard,
  LineChart,
  NotebookPen,
  Settings,
  Table2,
} from 'lucide-react';
import type { PageId } from '../types';

export interface NavItem {
  id: PageId;
  label: string;
  icon: LucideIcon;
  hint: string;
  tourId?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard, hint: 'Command dashboard' },
      { id: 'calendar', label: 'Calendar', icon: CalendarDays, hint: 'P&L calendar' },
      { id: 'analytics', label: 'Analytics', icon: LineChart, hint: 'Charts & edge' },
      { id: 'trades', label: 'Trade Log', icon: Table2, hint: 'Every trade' },
    ],
  },
  {
    label: 'Review',
    items: [
      { id: 'journal', label: 'Journal', icon: NotebookPen, hint: 'Daily & weekly notes' },
      { id: 'playbook', label: 'Playbook', icon: BookOpen, hint: 'Setups & live stats' },
      { id: 'reports', label: 'Reports', icon: FileBarChart, hint: 'Risk, habits, export' },
    ],
  },
  {
    label: 'System',
    items: [{ id: 'settings', label: 'Settings', icon: Settings, hint: 'Accounts & preferences' }],
  },
];

export const PAGE_META: Record<PageId, { title: string; eyebrow: string }> = {
  overview: { title: 'Command dashboard', eyebrow: 'Overview' },
  calendar: { title: 'P&L Calendar', eyebrow: 'Day by day' },
  analytics: { title: 'Analytics Studio', eyebrow: 'Edge & behaviour' },
  trades: { title: 'Master Trade Log', eyebrow: 'Every execution' },
  journal: { title: 'Journal & Notebook', eyebrow: 'Plan & reflect' },
  playbook: { title: 'Strategy Playbook', eyebrow: 'Setups that pay' },
  reports: { title: 'Reports & Export', eyebrow: 'Review & share' },
  settings: { title: 'Workspace Settings', eyebrow: 'System' },
};

export const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);
