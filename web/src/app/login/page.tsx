import type { Metadata } from 'next';
import LoginFormClient from './_components/LoginFormClient';

export const metadata: Metadata = {
  title: 'تسجيل الدخول',
};

export default function Page() {
  return <LoginFormClient />;
}