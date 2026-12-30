import type { Metadata } from 'next';
import { ModulePlaceholder } from '@/components/layout/ModulePlaceholder';

export const metadata: Metadata = {
  title: 'المستخدمون والصلاحيات',
};

export default function Page() {
  return (
    <ModulePlaceholder
      title="المستخدمون والصلاحيات"
      subtitle="إدارة حسابات الموظفين والأدوار (DFD 1.0)"
      phase="Phase W4"
    />
  );
}