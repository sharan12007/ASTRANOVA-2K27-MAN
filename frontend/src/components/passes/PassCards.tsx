'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { getConfig } from '@/lib/config';
import { getClient, onUserChange } from '@/lib/auth';
import { useLive } from '@/lib/live';
import { passPrice, takeOffer, useOffer } from '@/lib/offer';
import { OfferBar, PassPrice } from './Offer';
import { PASSES, PASS_RULES, isWorkshop, type Pass } from '@/content/passes';

const vars = (i: number) => ({ '--i': i }) as CSSProperties;
// the team page opens with this pass ticked
const teamUrl = (id: string, pass: string) => '/team?team_id=' + encodeURIComponent(id) + '&pass=' + encodeURIComponent(pass);

interface Mine {
  teamId: string;
  held: string[];
  members: number;
}

/** Why the signed-in player's team cannot add this pass (it already has it, or a pass that covers it), or ''. */
function heldReason(id: string, held: string[], members: number): string {
  // workshops are per person, one each: a captain with a team may still buy one for the other members
  if (isWorkshop(id)) {
    if (members > 1 || !held.some(isWorkshop)) return '';
    return held.includes(id) ? '✓ YOU HAVE THIS PASS' : 'ONE WORKSHOP PER PERSON: YOU HAVE ONE';
  }
  if (held.includes(id)) return '✓ YOUR TEAM HAS THIS PASS';
  if ((id === 'tech' || id === 'non-tech') && held.includes('tech-non-tech')) return '✓ IN YOUR TECH + NON-TECH PASS';
  if ((id === 'tech' && held.includes('non-tech')) || (id === 'non-tech' && held.includes('tech')))
    return 'NOT WITH YOUR PASS: TAKE TECH + NON-TECH';
  return '';
}

/**
 * The pass tickets. Passes whose sale has closed (from the API) are left out; with none left the desk says so.
 * For a signed-in player in a team, a pass the team already has cannot be chosen again.
 */
export function PassCards() {
  const [open, setOpen] = useState<Set<string> | null>(null); // null: not known yet, show every pass
  const [sizes, setSizes] = useState<Map<string, [number, number]> | null>(null); // the team sizes each pass is open to
  const [mine, setMine] = useState<Mine | null>(null);
  const offers = useOffer();

  const [signedIn, setSignedIn] = useState(false);
  const scrolled = useRef(false);

  const loadPasses = useCallback(async () => {
    try {
      const r = await fetch(getConfig().apiBase + '/api/passes');
      const d = r.ok ? await r.json() : null;
      if (!d || !Array.isArray(d.passes)) return;
      takeOffer(d);
      setSizes(
        new Map(
          (d.passes as { id: string; solo_ok?: boolean; min_team?: number; max_team?: number }[]).map((p) => [
            p.id,
            [p.min_team || (p.solo_ok ? 1 : 2), Math.min(p.max_team || 4, 4)],
          ]),
        ),
      );
      setOpen(
        new Set((d.passes as { id: string; on_sale?: boolean }[]).filter((p) => p.on_sale !== false).map((p) => p.id)),
      );
    } catch {
      /* keep what is shown */
    }
  }, []);

  const loadMine = useCallback(async () => {
    try {
      const s = (await getClient()?.auth.getSession())?.data.session;
      if (!s) return;
      const r = await fetch(getConfig().apiBase + '/api/me/teams', {
        headers: { Authorization: 'Bearer ' + s.access_token },
      });
      const d = await r.json().catch(() => ({}));
      const t = Array.isArray(d.teams) ? d.teams[0] : null;
      setMine(t ? { teamId: t.id, held: t.pass_ids || [], members: Number(t.members) || 1 } : null);
    } catch {
      setMine(null);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the API; state is set after it answers
    loadPasses();
    return onUserChange((u) => {
      setSignedIn(!!u);
      if (!u) return setMine(null);
      loadMine();
    });
  }, [loadPasses, loadMine]);

  // Live: a pass's sale closing, the team buying a pass or growing: the cards follow.
  useLive(['pass_types', 'pass_events', 'events', 'app_settings'], loadPasses);
  useLive(['teams', 'team_people', 'orders', 'payments'], loadMine, undefined, signedIn);

  // REGISTER on an event opens /passes#pass-<id>: tickets above load late and push the card down, so scroll again (once).
  useEffect(() => {
    if (!open || scrolled.current || !location.hash.startsWith('#pass-')) return;
    const t = setTimeout(() => {
      scrolled.current = true;
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' });
    }, 600);
    return () => clearTimeout(t);
  }, [open, mine]);

  const list: Pass[] = open ? PASSES.filter((p) => open.has(p.id)) : PASSES;
  if (!list.length) {
    return (
      <div className="box notes" id="no-passes">
        <b>NO PASSES AVAILABLE</b>
        <p>Registration is closed for every pass right now. Check back later or contact us.</p>
      </div>
    );
  }
  return (
    <>
      <OfferBar />
      <div className="tickets">
        {list.map((p, i) => {
          const [min, max] = sizes?.get(p.id) || [0, 0]; // 0: not known yet
          const short = mine && min > 1 ? min - mine.members : 0;
          const why = mine
            ? heldReason(p.id, mine.held, mine.members) ||
              (short > 0 ? `ADD ${short} MORE: TEAM OF ${min}–${max}` : '')
            : '';
          return (
            <article
              className={'ticket' + (why ? ' held' : '')}
              id={`pass-${p.id}`}
              data-pass={p.id}
              style={vars(i)}
              key={p.id}
            >
              <div className="t-main">
                <div className="t-top">
                  <span>ADMIT ONE TEAM</span>
                  <span>
                    {p.id === 'hackathon' ? '8 JAN 2027' : isWorkshop(p.id) ? '9 JAN 2027' : '8–9 JAN 2027'}
                  </span>
                </div>
                <h2>{p.title}</h2>
                <p className="t-blurb">{p.blurb}</p>
                {min > 0 && (
                  <p className={'t-who' + (min === 1 ? ' ok' : '')}>
                    {min === 1 ? '▶ ALONE OR WITH A TEAM' : `▶ TEAM OF ${min}–${max} ONLY`}
                  </p>
                )}
                <ul className="t-events">
                  {p.events.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
                {passPrice(p.id, offers).was && <span className="eb-tag">{offers.offer?.label}</span>}
                <div className="t-price">
                  <PassPrice id={p.id} />
                  <small>/ {PASS_RULES.per}</small>
                </div>
                {why ? (
                  <span className="pbtn wide" aria-disabled="true">
                    {why}
                  </span>
                ) : (
                  <a className="pbtn mint wide" href={mine ? teamUrl(mine.teamId, p.id) : '?pass=' + p.id + '#inbox'}>
                    {mine ? '▶ BUY IT ON YOUR TEAM PAGE' : '▶ GET IT ON YOUR TEAM PAGE'}
                  </a>
                )}
              </div>
              <div className="t-stub" aria-hidden="true">
                <span>AN27 · {p.code}</span>
                <i />
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
