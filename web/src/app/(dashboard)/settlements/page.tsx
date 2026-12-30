import type { Metadata } from 'next';
import { ModulePlaceholder } from '@/components/layout/ModulePlaceholder';

export const metadata: Metadata = {
  title: 'التسويات والاعتماد',
};

export default function Page() {
  return (
    <ModulePlaceholder
      title="التسويات والاعتماد"
      subtitle="مسار المسودة ثم الاعتماد والرفض والإبطال (DFD 6.0)"
      phase="Phase W3"
    />
  );
}