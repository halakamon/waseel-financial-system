import { PHRASES, type PermissionCode } from '@shared';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeftRight,
  Banknote,
  BookOpenText,
  ClipboardCheck,
  ClipboardList,
  Coins,
  FileCheck2,
  History,
  LayoutDashboard,
  RefreshCw,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  permissions?: PermissionCode[];
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    title: PHRASES.nav.sections.operations,
    items: [
      { href: '/', label: PHRASES.nav.items.dashboard, icon: LayoutDashboard },
      {
        href: '/transfers',
        label: PHRASES.nav.items.transfers,
        icon: ArrowLeftRight,
        permissions: ['transfers:read'],
      },
      {
        href: '/payments',
        label: PHRASES.nav.items.payments,
        icon: Banknote,
        permissions: ['payments:read'],
      },
      {
        href: '/vouchers',
        label: PHRASES.nav.items.vouchers,
        icon: ArrowLeftRight,
        permissions: ['ledger:read'],
      },
      {
        href: '/cash-counts',
        label: PHRASES.nav.items.cashCounts,
        icon: ClipboardCheck,
        permissions: ['ledger:read'],
      },
      {
        href: '/daily-report',
        label: PHRASES.nav.items.dailyReport,
        icon: ClipboardList,
        permissions: ['ledger:read'],
      },
      {
        href: '/settlements',
        label: PHRASES.nav.items.settlements,
        icon: FileCheck2,
        permissions: ['settlements:read'],
      },
    ],
  },
  {
    title: PHRASES.nav.sections.accounts,
    items: [
      {
        href: '/parties',
        label: PHRASES.nav.items.parties,
        icon: Users,
        permissions: ['parties:read'],
      },
      {
        href: '/dhimam',
        label: PHRASES.nav.items.dhimam,
        icon: Wallet,
        permissions: ['ledger:read'],
      },
      {
        href: '/ledger',
        label: PHRASES.nav.items.ledger,
        icon: BookOpenText,
        permissions: ['ledger:read'],
      },
      {
        href: '/currencies',
        label: PHRASES.nav.items.currencies,
        icon: Coins,
        permissions: ['currencies:read'],
      },
    ],
  },
  {
    title: PHRASES.nav.sections.admin,
    items: [
      {
        href: '/users',
        label: PHRASES.nav.items.users,
        icon: ShieldCheck,
        permissions: ['users:read'],
      },
      {
        href: '/audit-logs',
        label: PHRASES.nav.items.auditLogs,
        icon: History,
        permissions: ['audit:read'],
      },
      {
        href: '/sync',
        label: PHRASES.nav.items.sync,
        icon: RefreshCw,
        permissions: ['sync:execute', 'audit:read'],
      },
    ],
  },
];