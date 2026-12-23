'use client';

import { useEffect, useRef, useState } from 'react';
import { getUser } from '@/lib/auth';
import type { Data } from '@/lib/api';
import { askedThisVisit, groupsAsked, markAsked, markGroups, myPassIds, registerRows, type RegisterRow } from '@/lib/pass-prompts';
import { groupsFor, type Group } from '@/content/passes';
import { GroupRows } from './WhatsAppGroups';
import '@/styles/whatsapp-popup.css';

type Ask = { uid: string } & ({ kind: 'register'; rows: RegisterRow[] } | { kind: 'groups'; groups: Group[] });

/**
 * The popups for pass holders, one after the other, never two at once:
 *  1. REGISTER FOR YOUR EVENTS: once in every visit until this person plays in an event of the pass;
 *  2. JOIN YOUR WHATSAPP GROUPS: once per group. Afterwards the groups stay on the passes page.
 * views: this person's team views, or null while they load.
 */
export function PassPrompts({ views }: { views: Data[] | null }) {
  const box = useRef<HTMLDialogElement>(null);
  const done = useRef<string[]>([]); // closed on this page, also when the browser cannot store it
  const [ask, setAsk] = useState<Ask | null>(null);
  const open = !!ask;

  useEffect(() => {
    if (!views?.length || open) return; // the next one waits until this one is closed
    let gone = false;
    getUser().then(
      (u) => {
        if (gone || !u) return;
        const email = String(u.email || '').toLowerCase();
        const asked = [...askedThisVisit(u.id), ...done.current];
        const rows = registerRows(views, email).filter((r) => !asked.includes(r.key));
        if (rows.length) return setAsk({ uid: u.id, kind: 'register', rows });
        const seen = [...groupsAsked(u.id), ...done.current];
        const groups = groupsFor(myPassIds(views, email)).filter((g) => !seen.includes(g.url));
        if (groups.length) setAsk({ uid: u.id, kind: 'groups', groups });
      },
      () => {},
    );
    return () => {
      gone = true;
    };
  }, [views, open]);

  useEffect(() => {
    if (ask && box.current && !box.current.open) box.current.showModal();
  }, [ask]);

  if (!ask) return null;
  // Esc, the phone's back gesture and the button all end here
  const closed = () => {
    const keys = ask.kind === 'register' ? ask.rows.map((r) => r.key) : ask.groups.map((g) => g.url);
    done.current.push(...keys);
    if (ask.kind === 'register') markAsked(ask.uid, keys);
    else markGroups(ask.uid, keys);
    setAsk(null);
  };
  const many = ask.kind === 'groups' && ask.groups.length > 1;
  return (
    <dialog className="wapop no-print" ref={box} aria-labelledby="wapop-title" onClose={closed}>
      {ask.kind === 'register' ? (
        <>
          <p className="kicker">{'// NEXT STEP'}</p>
          <h2 id="wapop-title">Register for your events</h2>
          <p className="wapop-text">
            Your {ask.rows.length > 1 ? 'passes are' : 'pass is'} approved, but you are not registered for any event in{' '}
            {ask.rows.length > 1 ? 'them' : 'it'} yet.
          </p>
          <ul className="wagroups">
            {ask.rows.map((r) => (
              <li key={r.key}>
                <span>
                  {r.title}
                  <small>{r.note}</small>
                </span>
                <a
                  className="pbtn mint"
                  href={r.href}
                  aria-label={r.action + ': ' + r.title}
                  onClick={() => markAsked(ask.uid, ask.rows.map((x) => x.key))}
                >
                  {r.action}
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <p className="kicker">{'// WHATSAPP'}</p>
          <h2 id="wapop-title">Join your WhatsApp {many ? 'groups' : 'group'}</h2>
          <p className="wapop-text">
            Event updates are shared here. You can also find {many ? 'these groups' : 'this group'} on the Passes page anytime.
          </p>
          <GroupRows groups={ask.groups} onJoin={(g) => markGroups(ask.uid, [g.url])} />
        </>
      )}
      <button className="pbtn ghost wide" type="button" onClick={() => box.current?.close()}>
        {ask.kind === 'register' ? 'LATER' : 'CLOSE'}
      </button>
    </dialog>
  );
}
