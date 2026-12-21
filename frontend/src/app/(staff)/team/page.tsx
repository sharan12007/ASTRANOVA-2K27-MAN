import type { Metadata } from 'next';
import { TeamApp } from '@/components/team/TeamApp';
import '@/styles/team.css';
import '@/styles/register.css';

export const metadata: Metadata = { title: 'My Team · Astranova 2K27', robots: { index: false } };

export default function TeamPage() {
  return <TeamApp />;
}
