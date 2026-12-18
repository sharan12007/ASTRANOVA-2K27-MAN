import { Emblem } from '../shared/SymbolDefs';
import { FooterBackground } from './FooterBackground';
import { mailAnchor } from '@/lib/mail';
import { QUERIES_EMAIL } from '@/content/contact';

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
              A two‑day student technical symposium at Coimbatore Institute of Technology, Coimbatore.{' '}
              <span className="nowrap">8–9 January 2027.</span>
            </p>
          </div>
          <div>
            <h5>NAVIGATE</h5>
            <a href="#events">Events</a>
            <a href="/committee.html">Committee</a>
            <a href="#arcade">Arcade</a>
            <a href="#schedule">Schedule</a>
            <a href="#faq">FAQ</a>
            <a href="/contact.html">Contact us</a>
            <a href="/privacy-policy/">Privacy Policy</a>
          </div>
          <div>
            <h5>CONTACT</h5>
            <p>
              Student Coordinator
              <br />
              +91 00000 00000
            </p>
            <a {...mailAnchor(QUERIES_EMAIL, 'ASTRANOVA 2K27 query')}>{QUERIES_EMAIL}</a>
            <a href="#">Instagram</a>
            <a href="#">LinkedIn</a>
          </div>
        </div>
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
