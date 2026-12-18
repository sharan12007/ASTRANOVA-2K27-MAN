/** Header used by the About, Passes, Contact and Privacy Policy pages. */
type Current = 'about' | 'privacy' | 'contact' | 'passes';

export function SimpleHeader({ current }: { current: Current }) {
  return (
    <header className="top">
      <a className="brand" href="/">
        ASTRA<em>NOVA</em>
      </a>
      <nav>
        <a href="/">HOME</a>
        <a href="/about.html" aria-current={current === 'about' ? 'page' : undefined}>
          ABOUT
        </a>
        <a href="/#events">EVENTS</a>
        <a href="/passes.html" aria-current={current === 'passes' ? 'page' : undefined}>
          PASSES
        </a>
        <a href="/committee.html">CREW</a>
        <a href="/profile.html">PROFILE</a>
        <a href="/contact.html" aria-current={current === 'contact' ? 'page' : undefined}>
          CONTACT
        </a>
        <a href="/privacy-policy/" aria-current={current === 'privacy' ? 'page' : undefined}>
          PRIVACY
        </a>
      </nav>
    </header>
  );
}
