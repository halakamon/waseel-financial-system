import type { PermissionCode } from '@shared';
import type { LucideIcon } from 'lucide-react';
import {
  Banknote,
  BookOpenText,
  ClipboardCheck,
  ClipboardList,
  ArrowLeftRight,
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
    title: 'العمليات المالية',
    items: [
      { href: '/', label: 'لوحة التحكم', icon: LayoutDashboard },
      {
        href: '/transfers',
        label: 'الحوالات',
        icon: ArrowLeftRight,
        permissions: ['transfers:read'],
      },
      {
        href: '/payments',
        label: 'القبض والدفع',
        icon: Banknote,
        permissions: ['payments:read'],
      },
      {
        href: '/vouchers',
        label: 'سندات الصرف',
        icon: ArrowLeftRight,
        permissions: ['ledger:read'],
      },
      {
        href: '/cash-counts',
        label: 'جرد الصندوق',
        icon: ClipboardCheck,
        permissions: ['ledger:read'],
      },
      {
        href: '/daily-report',
        label: 'الإقفال اليومي',
        icon: ClipboardList,
        permissions: ['ledger:read'],
      },
      {
        href: '/settlements',
        label: 'التسويات',
        icon: FileCheck2,
        permissions: ['settlements:read'],
      },
    ],
  },
  {
    title: 'الحسابات والبيانات',
    items: [
      {
        href: '/parties',
        label: 'الأطراف والعملاء',
        icon: Users,
        permissions: ['parties:read'],
      },
      {
        href: '/dhimam',
        label: 'الذمم والأمانات',
        icon: Wallet,
        permissions: ['ledger:read'],
      },
      {
        href: '/ledger',
        label: 'الأرصدة وكشف الحساب',
        icon: BookOpenText,
        permissions: ['ledger:read'],
      },
      {
        href: '/currencies',
        label: 'العملات وأسعار الصرف',
        icon: Coins,
        permissions: ['currencies:read'],
      },
    ],
  },
  {
    title: 'الإدارة والنظام',
    items: [
      {
        href: '/users',
        label: 'المستخدمون والصلاحيات',
        icon: ShieldCheck,
        permissions: ['users:read'],
      },
      {
        href: '/audit-logs',
        label: 'سجل التدقيق',
        icon: History,
        permissions: ['audit:read'],
      },
      {
        href: '/sync',
        label: 'أجهزة المزامنة',
        icon: RefreshCw,
        permissions: ['sync:execute', 'audit:read'],
      },
    ],
  },
];