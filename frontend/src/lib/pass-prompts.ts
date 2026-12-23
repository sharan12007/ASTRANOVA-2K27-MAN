/**
 * What a signed-in pass holder should be asked (src/components/passes/PassPrompts.tsx):
 *  1. "register for your events": an approved pass, and this person plays in none of its events yet;
 *  2. "join your WhatsApp groups": once per group, from the moment the payment is sent.
 * Both are read from the team view of the API (GET /api/teams/:id).
 */
import type { Data } from './api';
import { firstName } from './ui';

export interface RegisterRow {
  /** pass + what is asked, so a changed situation (a member joined) may ask again in the same visit */
  key: string;
  title: string;
  note: string;
  action: string;
  href: string;
}

/** The passes this person holds or whose payment is under review: a per-person pass (Workshop) only for its holders. */
export const myPassIds = (views: Data[], email: string): string[] =>
  views.flatMap((v) =>
    (v.passes as Data[]).filter((p) => !p.individual || p.holders?.includes(email)).map((p) => p.id as string),
  );

/** One row per approved pass of mine with no event registered for me, if something can still be done about it. */
export function registerRows(views: Data[], email: string): RegisterRow[] {
  const rows: RegisterRow[] = [];
  for (const v of views) {
    const t = v.team as Data;
    if (t.locked) continue;
    const captain = t.my_role === 'captain';
    const cap = (v.people as Data[]).find((p) => p.role === 'captain');
    const capName = cap ? firstName(cap.name, cap.email) : 'your captain';
    const team = '/team?team_id=' + encodeURIComponent(t.id);
    for (const p of v.passes as Data[]) {
      if (p.status !== 'paid' || (p.individual && !p.holders?.includes(email))) continue;
      const events = (v.events as Data[]).filter((e) => e.status === 'paid' && e.pass_ids?.includes(p.id));
      if (events.some((e) => (e.entries as Data[]).some((x) => x.members.includes(email)))) continue; // I play in one
      // events I could still be put in: open, seats left, and I am a paid member who is free
      const mine = events.filter(
        (e) =>
          !e.closed && !(e.capacity && e.taken >= e.capacity) && e.entries.length < e.max_entries && e.free_members.includes(email),
      );
      const ready = mine.filter((e) => e.can_register);
      const go = events.length === 1 ? team + '&go=' + encodeURIComponent(events[0].id) : team + '&step=events';
      if (ready.length) {
        const unnamed = !t.name && !t.solo;
        rows.push({
          key: p.id + ':register',
          title: p.title,
          note: !captain
            ? `Ask ${capName} (captain) to register you`
            : unnamed
              ? 'Give your team a name first, then register'
              : 'No event registered yet',
          action: captain ? 'REGISTER' : 'VIEW',
          href: captain && unnamed ? team + '&step=team' : go,
        });
        continue;
      }
      // too few members for any event of this pass (the Hackathon and the Flagship need 3)
      const short = mine.filter((e) => !e.entries.length).map((e) => e.min_size - e.free_members.length);
      if (!short.length || p.individual || t.solo) continue;
      const n = Math.min(...short);
      const need = `${n} more member${n === 1 ? '' : 's'}`;
      rows.push({
        key: p.id + ':members',
        title: p.title,
        note: captain ? `Your team needs ${need} to register` : `Your team needs ${need}. Tell ${capName} (captain)`,
        action: captain ? 'ADD' : 'VIEW',
        href: team + '&step=team',
      });
    }
  }
  return rows;
}

/* ---- "asked in this visit": kept in the tab; 30 quiet minutes make it a new visit ---- */
const VISIT_MS = 30 * 60 * 1000;
const visitKey = (uid: string) => 'astra_reg_asked:' + uid;
export function askedThisVisit(uid: string): string[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(visitKey(uid)) || 'null');
    const keys: string[] = v && Array.isArray(v.keys) && Date.now() - v.t < VISIT_MS ? v.keys : [];
    if (v) sessionStorage.setItem(visitKey(uid), JSON.stringify({ t: Date.now(), keys })); // still here
    return keys;
  } catch {
    return [];
  }
}
export function markAsked(uid: string, keys: string[]) {
  try {
    const all = [...new Set([...askedThisVisit(uid), ...keys])];
    sessionStorage.setItem(visitKey(uid), JSON.stringify({ t: Date.now(), keys: all }));
  } catch {
    /* private mode: asked again on the next page */
  }
}

/* ---- WhatsApp groups already asked for: kept in this browser per Google account ---- */
const seenKey = (uid: string) => 'astra_wa_asked:' + uid;
export function groupsAsked(uid: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(seenKey(uid)) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
export function markGroups(uid: string, urls: string[]) {
  try {
    localStorage.setItem(seenKey(uid), JSON.stringify([...new Set([...groupsAsked(uid), ...urls])]));
  } catch {
    /* private mode: asked again on the next visit */
  }
}
