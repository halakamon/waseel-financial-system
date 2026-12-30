import type { Metadata } from 'next';
import { ModulePlaceholder } from '@/components/layout/ModulePlaceholder';

export const metadata: Metadata = {
  title: 'سندات القبض والدفع',
};

export default function Page() {
  return (
    <ModulePlaceholder
      title="سندات القبض والدفع"
      subtitle="توزيع الدفعات على 0..N حوالة (DFD 5.0)"
      phase="Phase W3"
    />
  );
}