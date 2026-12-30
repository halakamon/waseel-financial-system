import type { Metadata } from 'next';
import TransfersClient from './_components/TransfersClient';

export const metadata: Metadata = {
  title: 'الحوالات',
};

export default function Page() {
  return <TransfersClient />;
}