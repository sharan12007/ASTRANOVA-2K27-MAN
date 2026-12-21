import type { Metadata } from 'next';
import { StaffHeader } from '@/components/staff/StaffHeader';
import { ResultsApp } from '@/components/staff/ResultsApp';
import '@/styles/results.css';

export const metadata: Metadata = { title: 'Results · Astranova 2K27 Staff', robots: { index: false } };

export default function ResultsPage() {
  return (
    <>
      <StaffHeader page="results" />
      <main className="wide-main">
        <ResultsApp />
      </main>
    </>
  );
}
