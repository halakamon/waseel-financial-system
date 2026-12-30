import { Suspense } from 'react';
import type { Metadata } from 'next';
import LedgerClient from './_components/LedgerClient';

export const metadata: Metadata = {
  title: 'الأرصدة وكشف الحساب',
};

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-center text-[14px] text-text-secondary">
          جارٍ تحميل دفتر الأستاذ...
        </div>
      }
    >
      <LedgerClient />
    </Suspense>
  );
}