import type { Metadata } from 'next';
import PartiesClient from './_components/PartiesClient';

export const metadata: Metadata = {
  title: 'الأطراف والعملاء',
};

export default function Page() {
  return <PartiesClient />;
}