import type { Metadata } from 'next';
import { ModulePlaceholder } from '@/components/layout/ModulePlaceholder';

export const metadata: Metadata = {
  title: 'الأرصدة وكشف الحساب',
};

export default function Page() {
  return (
    <ModulePlaceholder
      title="الأرصدة وكشف الحساب"
      subtitle="الأرصدة متعددة العملات وكشف الحساب القابل للطباعة"
      phase="Phase W4"
    />
  );
}