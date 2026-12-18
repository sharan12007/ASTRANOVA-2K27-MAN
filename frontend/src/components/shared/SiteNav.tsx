import { Emblem } from './SymbolDefs';
import { AuthLink } from './AuthLink';

/**
 * Fixed top navigation used by the home page and the committee page.
 * On the home page section links are in-page anchors; elsewhere they point back to the home page.
 */
export function SiteNav({ page }: { page: 'home' | 'committee' }) {
  const home = page === 'home';
  const sec = (id: string) => (home ? `#${id}` : `/#${id}`);
  return (
    <header className="nav" id="nav">
      <div className="wrap">
        <a className="brand" href={home ? '#home' : '/'} aria-label="Astranova 2K27 home">
          <Emblem />
          <span>
            ASTRA<em>NOVA</em>
          </span>
        </a>
        <nav className="links" id="links">
          <a href="/about.html">ABOUT</a>
          <a href={sec('events')}>EVENTS</a>
          <a href={sec('arcade')}>ARCADE</a>
          <a href={sec('schedule')}>SCHEDULE</a>
          {home ? (
            <a href="/committee.html">CREW</a>
          ) : (
            <a href="/committee.html" className="on" aria-current="page">
              CREW
            </a>
          )}
          <a href={sec('faq')}>FAQ</a>
          <a href="/contact.html">CONTACT</a>
          <a href="/privacy-policy/">PRIVACY</a>
          <AuthLink />
          <a className="pbtn mint" href="/passes.html" style={{ padding: '12px 14px', fontSize: '9.5px' }}>
            REGISTER
          </a>
        </nav>
        <button className="burger" id="burger" aria-label="Open menu" aria-expanded="false" aria-controls="links">
          <i />
        </button>
      </div>
    </header>
  );
}
