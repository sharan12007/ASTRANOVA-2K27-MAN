'use client';

import { useEffect, useState } from 'react';
import { getUser, signIn, signOut, staffInfo } from '@/lib/auth';
import { keepStaffSignedIn, onSessionEnded } from '@/lib/api';

type Page = 'scanner' | 'results' | 'admin';

/** "ASTRANOVA STAFF" header: SCANNER · RESULTS (judges) · ADMIN (admins) · SIGN OUT. Keeps the sign-in alive. */
export function StaffHeader({ page, brand = 'STAFF' }: { page: Page; brand?: string }) {
  const [signedIn, setSignedIn] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [judge, setJudge] = useState(false);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    getUser().then((u) => setSignedIn(!!u), () => {});
    staffInfo().then((st) => {
      setAdmin(!!st && st.role === 'admin');
      setJudge(!!st && (st.role === 'admin' || (st.events || []).some((e) => e.can_judge)));
    });
    const stop = keepStaffSignedIn();
    const off = onSessionEnded(setEnded);
    return () => {
      stop();
      off();
    };
  }, []);

  return (
    <>
      {ended && (
        <div
          id="astraSessionBar"
          role="alert"
          style={{
            position: 'fixed', left: 0, right: 0, top: 0, zIndex: 9999, display: 'flex', gap: 12, alignItems: 'center',
            justifyContent: 'center', flexWrap: 'wrap', padding: '10px 14px', background: '#3a1414',
            borderBottom: '3px solid #ff6b6b', color: '#fff', font: '18px VT323,monospace',
          }}
        >
          <span>YOUR SIGN-IN HAS ENDED. SIGN IN AGAIN TO KEEP WORKING (YOU COME BACK TO THIS PAGE).</span>
          <button
            type="button"
            className="pbtn mint"
            onClick={() => signIn(page + '.html').catch(() => location.assign('/profile?next=' + page + '.html'))}
          >
            ▶ SIGN IN AGAIN
          </button>
        </div>
      )}
      <header className="top">
        <a className="brand" href="/">
          ASTRA<em>NOVA</em> {brand}
        </a>
        <nav className="back staffnav">
          <a href="/scanner">SCANNER</a>
          {judge && <a href="/results">RESULTS</a>}
          {admin && <a href="/admin">ADMIN</a>}
          {signedIn && (
            <a
              href="#"
              onClick={async (e) => {
                e.preventDefault();
                await signOut();
                location.href = '/profile?next=' + page + '.html';
              }}
            >
              SIGN OUT
            </a>
          )}
        </nav>
      </header>
    </>
  );
}

/** "Signed in as … on astranova2k27.com." + USE ANOTHER GOOGLE ACCOUNT, for the no-access boxes. */
export function SignedAs({ page }: { page: Page }) {
  const [text, setText] = useState('');
  useEffect(() => {
    getUser().then(
      (u) => setText(u ? 'Signed in as ' + u.email + ' on ' + location.host + '.' : 'Not signed in on ' + location.host + '.'),
      () => {},
    );
  }, []);
  return (
    <>
      <p className="hint">{text}</p>
      <div className="row">
        <button
          className="pbtn"
          type="button"
          onClick={async () => {
            await signOut();
            location.href = '/profile?next=' + page + '.html';
          }}
        >
          USE ANOTHER GOOGLE ACCOUNT
        </button>
      </div>
    </>
  );
}

/** A status line (hidden when empty). */
export function MsgLine({ m, className = '', id }: { m: { text: string; kind?: string }; className?: string; id?: string }) {
  if (!m.text) return null;
  return (
    <p className={('msg ' + (m.kind || '') + ' ' + className).trim()} role="status" id={id}>
      {m.text}
    </p>
  );
}
