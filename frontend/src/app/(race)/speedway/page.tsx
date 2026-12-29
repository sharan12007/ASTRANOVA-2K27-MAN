import type { Metadata } from 'next';
import { RaceApp } from '@/components/speedway/RaceApp';

export const metadata: Metadata = { title: 'Syntax Speedway · Astranova 2K27', robots: { index: false } };

export default function Page() {
  return <RaceApp />;
}
