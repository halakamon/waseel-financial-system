import type { Metadata } from 'next';
import { ModulePlaceholder } from '@/components/layout/ModulePlaceholder';

export const metadata: Metadata = {
  title: 'سجل التدقيق',
};

export default function Page() {
  return (
    <ModulePlaceholder
      title="سجل التدقيق"
      subtitle="تتبع جميع التعديلات والعمليات الحساسة"
      phase="Phase W4"
    />
  );
}