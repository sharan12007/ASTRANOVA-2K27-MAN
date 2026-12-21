import type { Metadata } from 'next';
import { RegisterApp } from '@/components/register/RegisterApp';
import '@/styles/team.css';
import '@/styles/register.css';

export const metadata: Metadata = { title: 'Register · Astranova 2K27', robots: { index: false } };

export default function RegisterPage() {
  return <RegisterApp />;
}
