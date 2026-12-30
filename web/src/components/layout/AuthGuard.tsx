'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuthStore, useReferenceStore, waseelApi } from '@/lib/platform';

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const accessToken = useAuthStore((s) => s.accessToken);
  const refreshToken = useAuthStore((s) => s.refreshToken);
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const clearSession = useAuthStore((s) => s.clearSession);

  const [verified, setVerified] = useState(false);

  useEffect(() => {
    const unsub = useAuthStore.persist.onFinishHydration(() => {
      useAuthStore.getState().setHydrated(true);
    });
    if (useAuthStore.persist.hasHydrated()) {
      queueMicrotask(() => useAuthStore.getState().setHydrated(true));
    }
    return unsub;
  }, []);

  useEffect(() => {
    if (!hasHydrated) return;

    if (!accessToken && !refreshToken) {
      router.replace('/login');
      return;
    }

    let cancelled = false;

    async function verifySession() {
      try {
        const me = await waseelApi.auth.me();
        if (cancelled) return;
        setUser(me);
        setVerified(true);
        void useReferenceStore.getState().refreshAll();
      } catch {
        if (cancelled) return;
        clearSession();
        useReferenceStore.getState().reset();
        router.replace('/login');
      }
    }

    void verifySession();

    return () => {
      cancelled = true;
    };
  }, [hasHydrated, accessToken, refreshToken, setUser, clearSession, router]);

  if (!hasHydrated || (!verified && !user)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg">
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-5 py-4 text-[14px] text-text-secondary">
          <Loader2 className="h-4 w-4 animate-spin text-primary" strokeWidth={1.75} />
          <span>جارٍ التحقق من الجلسة...</span>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}