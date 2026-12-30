import type { Metadata } from 'next';
import PaymentsClient from './_components/PaymentsClient';

export const metadata: Metadata = {
  title: 'سندات القبض والدفع',
};

export default function Page() {
  return <PaymentsClient />;
}