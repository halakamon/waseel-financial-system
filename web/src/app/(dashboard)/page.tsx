import type { Metadata } from 'next';
import DashboardOverviewClient from './_components/DashboardOverviewClient';

export const metadata: Metadata = {
  title: 'لوحة التحكم',
};

export default function Page() {
  return <DashboardOverviewClient />;
}