'use client';

import { useEffect, useState } from 'react';
import { getConfig } from '@/lib/config';
import { getClient, onUserChange } from '@/lib/auth';
import { WhatsAppGroups } from './WhatsAppGroups';
import '@/styles/tickets.css';

/**
 * The signed-in player's tickets: one card per approved team, with the team QR right on the page.
 * Every member sees it when they sign in with the Gmail that was on the form (no emails are sent).
 * Used on the profile page and the passes page.
 */
interface Person {
  email: string;
  role: string;
  status: string;
  name: string | null;
}
interface TeamView {
  team: {
    id: string;
    form_team_id: string | null;
    name: string;
    my_role: string;
    qr: string | null;
    qrs?: { pass_id: string | null; title: string; qr: string }[];
  };
  people: Person[];
  passes: { id: string; title: string }[];
}

async function call(path: string) {
  const s = (await getClient()?.auth.getSession())?.data.session;
  if (!s) return null;
  const res = await fetch(getConfig().apiBase + path, { headers: { Authorization: 'Bearer ' + s.access_token } });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data)
    throw new Error((data && data.error) || 'could not load your tickets (HTTP ' + res.status + ')');
  return data;
}

export function MyTickets({ title = 'MY TICKETS' }: { title?: string }) {
  const [list, setList] = useState<TeamView[] | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [err, setErr] = useState('');

  useEffect(
    () =>
      onUserChange(async (u) => {
        setSignedIn(!!u);
        if (!u) return setList(null);
        try {
          const mine = await call('/api/me/teams');
          const views = await Promise.all(
            ((mine?.teams || []) as { id: string }[]).map((t) => call('/api/teams/' + encodeURIComponent(t.id))),
          );
          // a ticket = a team with an approved payment (one QR per pass); teams still under review are on the pass desk
          setList((views.filter(Boolean) as TeamView[]).filter((v) => (v.team.qrs || []).length || v.team.qr));
          setErr('');
        } catch (e) {
          setErr(String((e as Error).message || e).toUpperCase());
        }
      }),
    [],
  );

  if (!signedIn) return null;
  return (
    <section className="tickets-mine" aria-label="My tickets">
      <p className="kicker">{'// ' + title}</p>
      {err && <p className="msg err">{err}</p>}
      {!list && !err && <p className="note">LOADING YOUR TICKETS…</p>}
      {list && !list.length && (
        <p className="note">
          No ticket yet. Your ticket and team QR appear here once the organisers approve your team&apos;s payment
          (payments are checked on 7 January).
        </p>
      )}
      {list?.map((v) => (
        <article className="tk" key={v.team.id}>
          <div className="tk-info">
            <span className="tk-ok">✓ PAYMENT APPROVED</span>
            <h2>{v.team.name}</h2>
            <p className="tk-id">
              TEAM ID {v.team.form_team_id ? v.team.form_team_id + ' · ' : ''}
              {v.team.id}
            </p>
            <p className="tk-pass">{v.passes.map((p) => p.title).join(' + ') || 'NO PASS'}</p>
            <ul>
              {v.people
                .filter((p) => p.status === 'accepted')
                .map((p) => (
                  <li key={p.email}>
                    {p.name || p.email}
                    {p.role === 'captain' ? ' ★' : ''}
                  </li>
                ))}
            </ul>
            <WhatsAppGroups passIds={v.passes.map((p) => p.id)} />
            <a className="pbtn mint" href={'/team?team_id=' + encodeURIComponent(v.team.id)}>
              ▶ OPEN TEAM PAGE
            </a>
          </div>
          <div className="tk-qrs">
            {(v.team.qrs && v.team.qrs.length
              ? v.team.qrs
              : [{ pass_id: null, title: 'TEAM QR', qr: v.team.qr as string }]
            ).map((q) => (
              <div className="tk-qr" key={q.pass_id || 'team'}>
                {/* eslint-disable-next-line @next/next/no-img-element -- QR data URL from the API */}
                <img src={q.qr} alt={'Team QR for ' + v.team.name + ', ' + q.title} width={220} height={220} />
                <small>
                  <b>{q.title}</b> · show it at the gate and at this pass&apos;s event desks, with your college ID.
                </small>
              </div>
            ))}
          </div>
        </article>
      ))}
    </section>
  );
}
