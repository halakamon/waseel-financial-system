import type { Metadata } from 'next';
import SettlementsClient from './_components/SettlementsClient';

export const metadata: Metadata = {
  title: 'التسويات والاعتماد',
};

export default function Page() {
  return <SettlementsClient />;
}