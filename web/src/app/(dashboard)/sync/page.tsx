import type { Metadata } from 'next';
import { ModulePlaceholder } from '@/components/layout/ModulePlaceholder';

export const metadata: Metadata = {
  title: 'أجهزة المزامنة',
};

export default function Page() {
  return (
    <ModulePlaceholder
      title="أجهزة المزامنة"
      subtitle="مراقبة أجهزة التطبيق وحالة آخر مزامنة (DFD 8.0)"
      phase="Phase W4"
    />
  );
}