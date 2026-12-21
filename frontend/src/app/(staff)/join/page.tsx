import type { Metadata } from 'next';
import { RegisterApp } from '@/components/register/RegisterApp';
import '@/styles/team.css';
import '@/styles/register.css';

export const metadata: Metadata = { title: 'Join a team · Astranova 2K27', robots: { index: false } };

export default function JoinPage() {
  return <RegisterApp joinPage />;
}
