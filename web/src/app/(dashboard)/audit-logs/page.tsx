import type { Metadata } from 'next';
import AuditLogsClient from './_components/AuditLogsClient';

export const metadata: Metadata = {
  title: 'سجل التدقيق',
};

export default function Page() {
  return <AuditLogsClient />;
}