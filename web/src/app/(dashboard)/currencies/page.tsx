import type { Metadata } from 'next';
import CurrenciesClient from './_components/CurrenciesClient';

export const metadata: Metadata = {
  title: 'العملات وأسعار الصرف',
};

export default function Page() {
  return <CurrenciesClient />;
}