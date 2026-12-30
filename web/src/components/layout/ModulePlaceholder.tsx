import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';

export function ModulePlaceholder({
  title,
  subtitle,
  phase,
}: {
  title: string;
  subtitle: string;
  phase: string;
}) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} subtitle={subtitle} />
      <Card>
        <p className="text-[14px] text-text-secondary">
          هذه الصفحة مربوطة بصلاحيات النظام وجاهزة للتنفيذ في <span className="text-text font-medium">{phase}</span>.
        </p>
      </Card>
    </div>
  );
}