import type { Metadata } from 'next';
import { StaffHeader } from '@/components/staff/StaffHeader';
import { ScannerApp } from '@/components/staff/ScannerApp';
import '@/styles/scanner.css';

export const metadata: Metadata = { title: 'Scanner · Astranova 2K27 Staff', robots: { index: false } };

export default function ScannerPage() {
  return (
    <>
      <StaffHeader page="scanner" />
      <main>
        <ScannerApp />
      </main>
    </>
  );
}
