import { pageMetadata } from '@/lib/seo';
import { homeStructuredData } from '@/lib/structured-data';
import { JsonLd } from '@/components/shared/JsonLd';
import { SymbolDefs } from '@/components/shared/SymbolDefs';
import { SiteNav } from '@/components/shared/SiteNav';
import { Cosmo } from '@/components/shared/Cosmo';
import { Loader } from '@/components/home/Loader';
import { Hero, Ticker } from '@/components/home/Hero';
import { About } from '@/components/home/About';
import { Events } from '@/components/home/Events';
import { Arcade } from '@/components/home/Arcade';
import { Schedule } from '@/components/home/Schedule';
import { Sponsors } from '@/components/home/Sponsors';
import { Faq } from '@/components/home/Faq';
import { Footer } from '@/components/home/Footer';
import { EventDetailDialog } from '@/components/home/Dialogs';
import { HomeEngine } from '@/components/home/HomeEngine';
import { HomePrompts } from '@/components/home/HomePrompts';

export const metadata = pageMetadata({
  title: 'Astranova 2K27 · National Level Technical Symposium at CIT Coimbatore',
  description:
    'Astranova 2K27 is a two-day national level technical symposium at Coimbatore Institute of Technology (CIT), Coimbatore, on 8–9 January 2027. Hackathon, CTF, coding contests, paper presentation, workshop and games. Register now.',
  path: '/',
  ogTitle: 'Astranova 2K27 · Technical Symposium at CIT Coimbatore',
  ogDescription:
    'Two-day national level technical symposium at Coimbatore Institute of Technology, 8–9 January 2027. Hackathon, CTF, coding contests, workshop and games.',
});

export default function HomePage() {
  return (
    <>
      <JsonLd data={homeStructuredData()} />
      <SymbolDefs />
      <Loader />
      <div className="xp" aria-hidden="true">
        <i id="xp" />
      </div>
      <SiteNav page="home" />
      <main>
        <Hero />
        <Ticker />
        <About />
        <Events />
        <Arcade />
        <Schedule />
        <Sponsors />
        <Faq />
      </main>
      <Footer />
      <Cosmo />
      <EventDetailDialog />
      <HomeEngine />
      <HomePrompts />
    </>
  );
}
