import { pageMetadata } from '@/lib/seo';
import { SymbolDefs } from '@/components/shared/SymbolDefs';
import { SiteNav } from '@/components/shared/SiteNav';
import { Cosmo } from '@/components/shared/Cosmo';
import { CrewTree } from '@/components/committee/CrewTree';
import { CommitteeEngine } from '@/components/committee/CommitteeEngine';

export const metadata = pageMetadata({
  title: 'Organizing Committee · Astranova 2K27',
  description:
    'Meet the organizing committee of Astranova 2K27, a two-day student technical symposium at Coimbatore Institute of Technology.',
  path: '/committee.html',
  ogDescription: 'A two-day student technical symposium at Coimbatore Institute of Technology, 8–9 January 2027.',
});

export default function CommitteePage() {
  return (
    <>
      <SymbolDefs />
      <div className="xp" aria-hidden="true">
        <i id="xp" />
      </div>
      <SiteNav page="committee" />
      <main>
        <section className="sec crew-page" id="crew">
          <div className="wrap">
            <div className="kicker">GUILD HALL</div>
            <h1 className="h2">
              Organizing <em>committee</em>
            </h1>
            <p className="lead">
              The crew behind Astranova 2K27. Every badge is real: grab one and swing it, or tap it to flip and read the
              student details on the back.
            </p>
            <CrewTree />
          </div>
        </section>
      </main>
      <footer className="mini-foot">
        <div className="wrap">
          <span>© 2027 ASTRANOVA. ALL RIGHTS RESERVED.</span>
          <a href="/">◀ BACK TO THE LAUNCH PAD</a>
        </div>
      </footer>
      <Cosmo />
      <CommitteeEngine />
    </>
  );
}
