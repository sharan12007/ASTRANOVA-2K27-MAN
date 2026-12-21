import type { Metadata } from 'next';
import { TicketRedirect } from '@/components/team/TicketRedirect';

export const metadata: Metadata = { title: 'Your Team · Astranova 2K27', robots: { index: false } };

export default function TicketPage() {
  return <TicketRedirect />;
}
