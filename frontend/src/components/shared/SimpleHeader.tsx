/** Header used by the About, Passes, Contact and Privacy Policy pages. */
import { InboxBell } from './InboxBell';

type Current = 'about' | 'privacy' | 'contact' | 'passes';

export function SimpleHeader({ current }: { current: Current }) {
  return (
    <header className="top">
      <a className="brand" href="/">
        ASTRA<em>NOVA</em>
      </a>
      <nav>
        <a href="/">HOME</a>
        <a href="/about" aria-current={current === 'about' ? 'page' : undefined}>
          ABOUT
        </a>
        <a href="/#events">EVENTS</a>
        <a href="/passes" aria-current={current === 'passes' ? 'page' : undefined}>
          PASSES
        </a>
        <a href="/committee">CREW</a>
        <a href="/profile">PROFILE</a>
        <InboxBell />
        <a href="/contact" aria-current={current === 'contact' ? 'page' : undefined}>
          CONTACT
        </a>
        <a href="/privacy-policy/" aria-current={current === 'privacy' ? 'page' : undefined}>
          PRIVACY
        </a>
      </nav>
    </header>
  );
}
