import type { Metadata } from 'next';
import SyncDevicesClient from './_components/SyncDevicesClient';

export const metadata: Metadata = {
  title: 'أجهزة المزامنة',
};

export default function Page() {
  return <SyncDevicesClient />;
}