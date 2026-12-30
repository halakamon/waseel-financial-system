import type { Metadata } from 'next';
import { ModulePlaceholder } from '@/components/layout/ModulePlaceholder';

export const metadata: Metadata = {
  title: 'الحوالات',
};

export default function Page() {
  return (
    <ModulePlaceholder
      title="الحوالات"
      subtitle="تسجيل الحوالات وحالة الدفع والتسوية (DFD 4.0)"
      phase="Phase W3"
    />
  );
}