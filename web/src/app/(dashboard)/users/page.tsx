import type { Metadata } from 'next';
import UsersClient from './_components/UsersClient';

export const metadata: Metadata = {
  title: 'المستخدمون والصلاحيات',
};

export default function Page() {
  return <UsersClient />;
}