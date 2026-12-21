import type { Metadata } from 'next';
import { StaffHeader } from '@/components/staff/StaffHeader';
import { AdminApp } from '@/components/staff/AdminApp';
import '@/styles/admin.css';

export const metadata: Metadata = { title: 'Admin · Astranova 2K27', robots: { index: false } };

export default function AdminPage() {
  return (
    <>
      <StaffHeader page="admin" brand="ADMIN" />
      <main className="wide-main">
        <AdminApp />
      </main>
    </>
  );
}
