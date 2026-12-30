'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { hasAnyPermission } from '@shared';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuthStore, useReferenceStore, waseelApi } from '@/lib/platform';
import { Badge } from '@/components/ui/Badge';
import { NAV_SECTIONS } from './nav';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const refreshToken = useAuthStore((s) => s.refreshToken);
  const clearSession = useAuthStore((s) => s.clearSession);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      if (refreshToken) {
        await waseelApi.auth.logout(refreshToken);
      }
    } catch {
      // Clear local session even if server token was already revoked
    } finally {
      clearSession();
      useReferenceStore.getState().reset();
      setLoggingOut(false);
      router.replace('/login');
    }
  }

  const visibleSections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter(
      (item) => !item.permissions || hasAnyPermission(user, item.permissions),
    ),
  })).filter((section) => section.items.length > 0);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-surface">
      <div className="flex h-14 items-center justify-between border-b border-divider px-4">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-primary/40 bg-primary-tint text-[15px] font-semibold text-primary">
            و
          </span>
          <div className="leading-tight">
            <div className="text-[15px] font-semibold text-text">وصيل</div>
            <div className="text-[11px] text-text-secondary">النظام المالي</div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="إغلاق القائمة"
          className="rounded-xl p-1.5 text-text-secondary hover:bg-card hover:text-text lg:hidden"
        >
          <X className="h-5 w-5" strokeWidth={1.75} />
        </button>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {visibleSections.map((section) => (
          <div key={section.title} className="space-y-1">
            <div className="px-2.5 pb-1 text-[11px] font-medium text-text-muted">
              {section.title}
            </div>
            {section.items.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === '/'
                  ? pathname === '/'
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setDrawerOpen(false)}
                  className={`relative flex items-center gap-2.5 rounded-xl border px-3 py-2 text-[14px] transition-colors ${
                    isActive
                      ? 'border-primary/35 bg-primary-tint font-medium text-primary'
                      : 'border-transparent text-text-secondary hover:bg-card hover:text-text'
                  }`}
                >
                  {isActive && (
                    <span className="absolute inset-y-2 start-0 w-[3px] rounded-full bg-primary" />
                  )}
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="border-t border-divider p-3">
        <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2">
          <div className="min-w-0">
            <div className="truncate text-[13px] font-medium text-text">
              {user?.fullName || user?.email}
            </div>
            <div className="truncate text-[11px] text-text-secondary">{user?.email}</div>
          </div>
          {user?.roleName && <Badge tone="info">{user.roleName}</Badge>}
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-secondary px-3 py-2 text-[13px] font-medium text-text transition-colors hover:bg-secondary-hover cursor-pointer disabled:opacity-50"
        >
          <LogOut className="h-4 w-4" strokeWidth={1.75} />
          <span>{loggingOut ? 'جارٍ تسجيل الخروج...' : 'تسجيل الخروج'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-bg text-text">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-e border-border lg:block print:hidden">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 border-e border-border">{sidebarContent}</div>
          <button
            type="button"
            aria-label="إغلاق"
            onClick={() => setDrawerOpen(false)}
            className="flex-1 bg-black/60"
          />
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-divider bg-surface px-4 lg:hidden print:hidden">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="فتح القائمة"
            className="rounded-xl border border-border bg-card p-2 text-text"
          >
            <Menu className="h-5 w-5" strokeWidth={1.75} />
          </button>
          <span className="text-[15px] font-semibold text-text">وصيل</span>
          <div className="w-9" />
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6 print:max-w-none print:p-0">{children}</main>
      </div>
    </div>
  );
}