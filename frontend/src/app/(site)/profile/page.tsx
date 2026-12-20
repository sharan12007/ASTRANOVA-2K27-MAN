import { pageMetadata } from '@/lib/seo';
import { ProfileApp } from '@/components/profile/ProfileApp';
import { MyTickets } from '@/components/passes/MyTickets';
import { FilledNotice } from '@/components/passes/FilledForm';
import '@/styles/profile.css';

export const metadata = pageMetadata({
  title: 'Player Profile · Astranova 2K27',
  description: 'Sign in with Google and complete your Astranova 2K27 player profile.',
  path: '/profile',
  noindex: true,
});

export default function ProfilePage() {
  return (
    <>
      <header className="top">
        <a className="brand" href="/">
          ASTRA<em>NOVA</em>
        </a>
        <a className="back" href="/">
          ◀ BACK TO SITE
        </a>
      </header>
      <main>
        <FilledNotice />
        <MyTickets />
        <ProfileApp />
      </main>
    </>
  );
}
