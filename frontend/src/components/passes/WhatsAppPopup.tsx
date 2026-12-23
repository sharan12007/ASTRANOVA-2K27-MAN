'use client';

import { useEffect, useRef, useState } from 'react';
import { getUser } from '@/lib/auth';
import { groupsFor, type Group } from '@/content/passes';
import { GroupRows } from './WhatsAppGroups';

/** The groups this player was already asked to join, kept in this browser per Google account. */
const seenKey = (uid: string) => 'astra_wa_asked:' + uid;
function readSeen(uid: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(seenKey(uid)) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function addSeen(uid: string, groups: Group[]) {
  try {
    localStorage.setItem(seenKey(uid), JSON.stringify([...new Set([...readSeen(uid), ...groups.map((g) => g.url)])]));
  } catch {
    /* private mode: asked again on the next visit */
  }
}

/**
 * Asks a pass holder ONCE to join the WhatsApp groups of their passes. A pass bought later asks once
 * for its own groups only. Afterwards the links stay on the passes page (WhatsAppGroups).
 */
export function WhatsAppPopup({ passIds }: { passIds: string[] }) {
  const box = useRef<HTMLDialogElement>(null);
  const asked = useRef<string[]>([]); // closed on this page, also when the browser cannot store it
  const [ask, setAsk] = useState<{ uid: string; groups: Group[] } | null>(null);
  const ids = [...passIds].sort().join(',');

  useEffect(() => {
    if (!ids) return;
    let gone = false;
    getUser().then(
      (u) => {
        if (gone || !u) return;
        const seen = [...readSeen(u.id), ...asked.current];
        const groups = groupsFor(ids.split(',')).filter((g) => !seen.includes(g.url));
        if (groups.length) setAsk({ uid: u.id, groups });
      },
      () => {},
    );
    return () => {
      gone = true;
    };
  }, [ids]);

  useEffect(() => {
    if (ask && box.current && !box.current.open) box.current.showModal();
  }, [ask]);

  if (!ask) return null;
  const many = ask.groups.length > 1;
  // Esc, the phone's back gesture and the CLOSE button all end here
  const closed = () => {
    asked.current.push(...ask.groups.map((g) => g.url));
    addSeen(ask.uid, ask.groups);
    setAsk(null);
  };
  return (
    <dialog className="wapop no-print" ref={box} aria-labelledby="wapop-title" onClose={closed}>
      <p className="kicker">{'// WHATSAPP'}</p>
      <h2 id="wapop-title">Join your WhatsApp {many ? 'groups' : 'group'}</h2>
      <p className="wapop-text">
        Event updates are shared here. You can also find {many ? 'these groups' : 'this group'} on the Passes page anytime.
      </p>
      <GroupRows groups={ask.groups} onJoin={(g) => addSeen(ask.uid, [g])} />
      <button className="pbtn ghost wide" type="button" onClick={() => box.current?.close()}>
        CLOSE
      </button>
    </dialog>
  );
}
