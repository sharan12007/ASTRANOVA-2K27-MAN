import type { Metadata } from 'next';
import { ControlApp } from '@/components/speedway/ControlApp';
import '@/styles/speedway-control.css';

export const metadata: Metadata = { title: 'Race control · Astranova 2K27', robots: { index: false } };

export default function Page() {
  return <ControlApp />;
}
