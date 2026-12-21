import { Emblem } from '../shared/SymbolDefs';
import { FooterBackground } from './FooterBackground';
import { FooterMap } from './FooterMap';
import { mailAnchor } from '@/lib/mail';
import { COORDINATORS, QUERIES_EMAIL, telHref } from '@/content/contact';

/** Footer with the big ASTRANOVA word, navigation and contact. */
export function Footer() {
  return (
    <footer id="footer">
      <FooterBackground />
      <div className="wrap">
        <div className="big" id="bigWord" data-fx="big" aria-hidden="true">
          ASTRA<em>NOVA</em>
        </div>
        <div className="foot-grid" data-fx="rows">
          <div>
            <a className="brand" href="#home">
              <Emblem />
              <span>
                ASTRA<em>NOVA</em> 2K27
              </span>
            </a>
            <p style={{ marginTop: '16px', maxWidth: '38ch' }}>
              A two‑day IT technical symposium at Coimbatore Institute of Technology, Coimbatore.{' '}
              <span className="nowrap">8–9 January 2027.</span>
            </p>
          </div>
          <div>
            <h5>NAVIGATE</h5>
            <a href="#events">Events</a>
            <a href="/committee">Committee</a>
            <a href="#arcade">Arcade</a>
            <a href="#schedule">Schedule</a>
            <a href="#faq">FAQ</a>
            <a href="/contact">Contact us</a>
            <a href="/privacy-policy/">Privacy Policy</a>
          </div>
          <div>
            <h5>CONTACT</h5>
            <p className="foot-coord">Student Coordinators</p>
            {COORDINATORS.map((c) => (
              <a key={c.phone} href={telHref(c.phone)}>
                {c.name} · {c.phone}
              </a>
            ))}
            <a {...mailAnchor(QUERIES_EMAIL, 'ASTRANOVA 2K27 query')}>{QUERIES_EMAIL}</a>
            <a href="https://www.instagram.com/astranova_2k27/" target="_blank" rel="noopener noreferrer">
              Instagram
            </a>
          </div>
        </div>
        <FooterMap />
        <div className="copy">
          <span>© 2027 ASTRANOVA. ALL RIGHTS RESERVED.</span>
          <span className="copy-mail">
            QUERIES:{' '}
            <a {...mailAnchor(QUERIES_EMAIL, 'ASTRANOVA 2K27 query')}>{QUERIES_EMAIL}</a>
          </span>
          <span>
            GAME OVER?{' '}
            <a href="#home" id="continueBtn" style={{ color: 'var(--mint)' }}>
              CONTINUE ▲
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
