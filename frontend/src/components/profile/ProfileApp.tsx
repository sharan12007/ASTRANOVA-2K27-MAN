'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { getClient, getUser, signIn, signOut, staffHome, staffInfo, takeNext } from '@/lib/auth';
import { typePhone, isPhone } from '@/lib/phone';

type View = 'loading' | 'signedOut' | 'profile' | 'broken';

/** ?next=page.html: where to go after sign-in (scanner, admin, passes…). */
const wantedNext = () =>
  typeof location === 'undefined' ? '' : new URLSearchParams(location.search).get('next') || '';
type MsgKind = '' | 'ok' | 'err';
interface Msg {
  text: string;
  kind: MsgKind;
}
interface ProfileRow {
  full_name: string | null;
  college: string | null;
  phone: string | null;
}

const NO_MSG: Msg = { text: '', kind: '' };
const PROFILE_CACHE = 'astra_profile';

/** Google sends errors back in the URL (?error_description=… or #error_description=…). */
function urlError() {
  const q = new URLSearchParams(location.search);
  const h = new URLSearchParams(location.hash.slice(1));
  return q.get('error_description') || h.get('error_description') || '';
}

function Message({ msg, id, role }: { msg: Msg; id: string; role: 'alert' | 'status' }) {
  return (
    <p className={`msg ${msg.kind}`.trim()} id={id} role={role} hidden={!msg.text}>
      {msg.text}
    </p>
  );
}

function GoogleIcon() {
  return (
    <svg className="g" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

/** Player profile: Google sign-in through Supabase, then name / college / phone saved to the `profiles` table. */
export function ProfileApp() {
  const [view, setView] = useState<View>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [brokenMsg, setBrokenMsg] = useState('Please try again later.');
  const [outMsg, setOutMsg] = useState<Msg>(NO_MSG);
  const [msg, setMsg] = useState<Msg>(NO_MSG);
  const [signingIn, setSigningIn] = useState(false);
  const [nextPage, setNextPage] = useState('');
  const loadingText = 'LOADING PLAYER…';
  const [staffLink, setStaffLink] = useState<{ href: string; label: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [displayName, setDisplayName] = useState('Player');
  const [avatarOk, setAvatarOk] = useState(false);
  const [complete, setComplete] = useState(false);
  const [form, setForm] = useState({ full_name: '', college: '', phone: '' });
  const [saved, setSaved] = useState({ full_name: '', college: '', phone: '' });
  const [editing, setEditing] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const collegeRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);

  // The profile shows at once from this browser's last copy, then the saved one from the database replaces it.
  const loadProfile = useCallback(async (u: User) => {
    const meta = (u.user_metadata || {}) as Record<string, string | undefined>;
    const googleName = meta.full_name || meta.name || '';
    setUser(u);
    setDisplayName(googleName || 'Player');
    const show = (row: ProfileRow | null, fromDb: boolean) => {
      const f = {
        full_name: (row && row.full_name) || googleName,
        college: (row && row.college) || '',
        phone: typePhone((row && row.phone) || ''),
      };
      const done = !!(row && row.full_name && row.college && isPhone(typePhone(row.phone || '')));
      setForm(f);
      setSaved(f);
      setComplete(done);
      if (fromDb || done) setEditing(!done); // an incomplete profile opens ready to fill in
      if (row && row.full_name) setDisplayName(row.full_name);
    };
    try {
      const cached = JSON.parse(localStorage.getItem(PROFILE_CACHE) || 'null');
      if (cached && cached.id === u.id) show(cached.row, false);
    } catch {
      /* no copy */
    }
    setView('profile');

    const { data, error } = await getClient()!
      .from('profiles')
      .select('full_name, college, phone')
      .eq('id', u.id)
      .maybeSingle<ProfileRow>();
    if (error) return setMsg({ text: 'COULD NOT LOAD YOUR PROFILE: ' + error.message, kind: 'err' });
    show(data || null, true);
    try {
      localStorage.setItem(PROFILE_CACHE, JSON.stringify({ id: u.id, row: data || null }));
    } catch {
      /* private mode */
    }
  }, []);

  useEffect(() => {
    (async () => {
      if (!getClient()) {
        setBrokenMsg('The sign-in service is not configured on this site.');
        setView('broken');
        return;
      }
      const err = urlError();
      const wanted = wantedNext();
      let u: User | null = null;
      try {
        u = await getUser();
      } catch {
        /* treated as signed out */
      }
      if (location.search || location.hash) history.replaceState(null, '', location.pathname);
      if (!u) {
        setNextPage(wanted);
        setView('signedOut');
        if (err) setOutMsg({ text: 'SIGN-IN FAILED: ' + err.toUpperCase(), kind: 'err' });
        return;
      }
      // After sign-in: back to the page that asked for it; staff go to their own pages.
      const next = takeNext(wanted);
      if (next) return location.replace('/' + next);
      // Staff can also be players: they stay here (with their tickets) and get a button to their staff page.
      // The profile loads at the same time (not after the staff check).
      staffInfo().then(
        (s) => s && setStaffLink({ href: staffHome(s), label: s.role === 'admin' ? '▶ OPEN ADMIN' : '▶ OPEN SCANNER' }),
      );
      await loadProfile(u);
    })();
  }, [loadProfile]);

  async function onSignIn() {
    setSigningIn(true);
    try {
      await signIn(nextPage);
    } catch (e) {
      setSigningIn(false);
      setOutMsg({ text: 'COULD NOT START SIGN-IN: ' + ((e as Error).message || e), kind: 'err' });
    }
  }

  async function onSignOut() {
    await signOut();
    try {
      localStorage.removeItem(PROFILE_CACHE);
    } catch {
      /* private mode */
    }
    setMsg(NO_MSG);
    setAvatarOk(false);
    setUser(null);
    setView('signedOut');
  }

  async function onSave(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    const full_name = form.full_name.trim();
    const college = form.college.trim();
    const phone = typePhone(form.phone);
    if (!full_name) return (setMsg({ text: 'ENTER YOUR FULL NAME', kind: 'err' }), nameRef.current?.focus());
    if (!college) return (setMsg({ text: 'ENTER YOUR COLLEGE NAME', kind: 'err' }), collegeRef.current?.focus());
    if (!isPhone(phone))
      return (setMsg({ text: 'PHONE NUMBER MUST BE EXACTLY 10 DIGITS', kind: 'err' }), phoneRef.current?.focus());

    setSaving(true);
    const { error } = await getClient()!
      .from('profiles')
      .upsert({ id: user.id, email: user.email, full_name, college, phone });
    setSaving(false);
    if (error) return setMsg({ text: 'COULD NOT SAVE: ' + error.message, kind: 'err' });
    const row = { full_name, college, phone };
    setForm(row);
    setSaved(row);
    setDisplayName(full_name);
    setComplete(true);
    setEditing(false);
    try {
      localStorage.setItem(PROFILE_CACHE, JSON.stringify({ id: user.id, row }));
    } catch {
      /* private mode */
    }
    setMsg({ text: '✓ PROFILE SAVED', kind: 'ok' });
  }

  function onEdit() {
    setMsg(NO_MSG);
    setEditing(true);
    setTimeout(() => nameRef.current?.focus(), 0);
  }

  function onCancel() {
    setForm(saved);
    setMsg(NO_MSG);
    if (complete) setEditing(false);
    else goBack();
  }

  // Back: to the page the player came from on this site, else the home page.
  function goBack() {
    let sameSite = false;
    try {
      sameSite =
        !!document.referrer &&
        new URL(document.referrer).origin === location.origin &&
        !/\/profile/.test(document.referrer);
    } catch {
      /* no referrer */
    }
    if (sameSite) history.back();
    else window.location.assign('/passes');
  }

  const meta = (user?.user_metadata || {}) as Record<string, string | undefined>;
  const avatar = meta.avatar_url || meta.picture || '';
  const initial = (meta.full_name || meta.name || user?.email || '?').trim().charAt(0).toUpperCase();

  return (
    <>
      <div className="box" id="vLoading" hidden={view !== 'loading'}>
        <p className="loading">{loadingText}</p>
      </div>

      <div className="box" id="vSignedOut" hidden={view !== 'signedOut'}>
        <p className="kicker">{'// PLAYER LOGIN'}</p>
        <h1>Sign in to start your mission</h1>
        <p className="lead">Use your Google account. We only get your name and email address.</p>
        <button className="pbtn mint wide" type="button" id="btnSignIn" onClick={onSignIn} disabled={signingIn}>
          <GoogleIcon />
          SIGN IN WITH GOOGLE
        </button>
        <Message msg={outMsg} id="outMsg" role="alert" />
        <p className="note">
          By signing in you agree to our <a href="/privacy-policy/">privacy policy</a>.
        </p>
      </div>

      <div className="box" id="vProfile" hidden={view !== 'profile'}>
        <p className="kicker">{'// PLAYER PROFILE'}</p>
        <div className="who">
          {avatar && (
            // eslint-disable-next-line @next/next/no-img-element -- Google avatar URL, not a build-time asset
            <img
              id="pAvatar"
              alt=""
              referrerPolicy="no-referrer"
              src={avatar}
              hidden={!avatarOk}
              onLoad={() => setAvatarOk(true)}
            />
          )}
          <div className="ph" id="pInitial" aria-hidden="true" hidden={avatarOk}>
            {user ? initial : '?'}
          </div>
          <div>
            <b id="pName">{displayName}</b>
            <span id="pEmail">{user?.email || ''}</span>
            <br />
            <span className={complete ? 'badge ok' : 'badge'} id="pBadge">
              {complete ? '✓ PROFILE COMPLETE' : 'PROFILE INCOMPLETE'}
            </span>
          </div>
        </div>

        <form id="pForm" noValidate onSubmit={onSave}>
          <label>
            FULL NAME
            <input
              name="full_name"
              id="fName"
              ref={nameRef}
              maxLength={60}
              autoComplete="name"
              required
              readOnly={!editing}
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
          </label>
          <label>
            COLLEGE NAME
            <input
              name="college"
              id="fCollege"
              ref={collegeRef}
              maxLength={90}
              autoComplete="organization"
              required
              readOnly={!editing}
              value={form.college}
              onChange={(e) => setForm({ ...form, college: e.target.value })}
            />
          </label>
          <label>
            PHONE NUMBER
            <input
              name="phone"
              id="fPhone"
              ref={phoneRef}
              type="tel"
              inputMode="numeric"
              pattern="[0-9]{10}"
              autoComplete="tel"
              placeholder="9876543210"
              required
              readOnly={!editing}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: typePhone(e.target.value) })}
            />
            <small className="hint">10-digit mobile number, digits only.</small>
          </label>
          <label>
            GMAIL
            <input id="fEmail" type="email" readOnly value={user?.email || ''} />
            <small className="hint">From your Google account. Sign out to use a different one.</small>
          </label>
          <Message msg={msg} id="pMsg" role="status" />
          <div className="row">
            {editing ? (
              <>
                <button key="save" className="pbtn mint" type="submit" id="btnSave" disabled={saving}>
                  {saving ? 'SAVING…' : 'SAVE PROFILE'}
                </button>
                <button key="cancel" className="pbtn ghost" type="button" id="btnCancel" onClick={onCancel} disabled={saving}>
                  ◀ BACK
                </button>
              </>
            ) : (
              <>
                <button key="edit" className="pbtn mint" type="button" id="btnEdit" onClick={onEdit}>
                  ✎ EDIT PROFILE
                </button>
                <button key="back" className="pbtn ghost" type="button" id="btnBack" onClick={goBack}>
                  ◀ BACK
                </button>
              </>
            )}
            <button className="pbtn ghost" type="button" id="btnSignOut" onClick={onSignOut}>
              SIGN OUT
            </button>
          </div>
        </form>
        <p style={{ margin: '22px 0 0' }}>
          <a className="pbtn wide" href="/passes">
            ▶ GET YOUR PASS / MY TEAMS
          </a>
        </p>
        {staffLink && (
          <p style={{ margin: '14px 0 0' }}>
            <a className="pbtn mint wide" href={staffLink.href}>
              {staffLink.label}
            </a>
          </p>
        )}
      </div>

      <div className="box" id="vBroken" hidden={view !== 'broken'}>
        <p className="kicker">{'// ERROR'}</p>
        <h1>Sign-in is unavailable</h1>
        <p className="lead" id="brokenMsg">
          {brokenMsg}
        </p>
      </div>
    </>
  );
}
