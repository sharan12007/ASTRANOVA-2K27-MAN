import type { Metadata } from 'next';
import { BoardApp } from '@/components/speedway/BoardApp';

export const metadata: Metadata = { title: 'Syntax Speedway live scores · Astranova 2K27', robots: { index: false } };

export default function Page() {
  return <BoardApp />;
}
