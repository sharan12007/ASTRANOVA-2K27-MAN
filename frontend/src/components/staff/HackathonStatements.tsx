'use client';

import { useRef, useState } from 'react';
import { blob, call, type Data } from '@/lib/api';
import { dateTime, NO_MSG, time, upper, type Msg } from '@/lib/ui';
import { Pager, usePager } from './Pager';
import { MsgLine } from './StaffHeader';

const ACCEPT = '.pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg';
const MAX = 10 * 1024 * 1024;
const PATH = '/api/admin/hackathon/statements';
const WINDOW_MS = 15 * 60 * 1000; // the statements are published within 15 minutes of the start

const readFile = (file: File) =>
  new Promise<string>((ok, bad) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] || '');
    r.onerror = () => bad(new Error('cannot read ' + file.name));
    r.readAsDataURL(file);
  });
/** "smart-parking_v2.pdf" → "smart parking v2" */
const titleOf = (name: string) => name.replace(/\.[a-z]+$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || name;
const sizeText = (n: number) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

/** Problem statements: upload the files early, press PUBLISH on the day. Teams see nothing before that. */
export function HackathonStatements({
  d,
  setD,
  act,
}: {
  d: Data;
  setD: (d: Data) => void;
  act: (action: string, value: unknown, okText: string) => Promise<void>;
}) {
  const [m, setM] = useState<Msg>(NO_MSG);
  const [busy, setBusy] = useState(false);
  const filesRef = useRef<HTMLInputElement>(null);
  const list = (d.statements || []) as Data[];
  const pager = usePager(list);
  const live = d.statements_mode === 'released';
  const start = d.round?.starts_at ? new Date(d.round.starts_at).getTime() : 0;
  const win = start ? time(start) + ' to ' + time(start + WINDOW_MS) + ' on ' + dateTime(start).split(',')[0] : '';

  /** Sends one change; true when it was saved. */
  async function send(path: string, method: string, body?: unknown) {
    const r = await call(path, { method, body, timeoutMs: 120000 });
    if (r.ok) setD(r.data);
    else setM({ text: upper(r.data.error), kind: 'err' });
    return r.ok;
  }

  async function upload() {
    const files = Array.from(filesRef.current?.files || []);
    if (!files.length) return setM({ text: 'CHOOSE ONE OR MORE FILES FIRST', kind: 'err' });
    const big = files.find((f) => f.size > MAX);
    if (big) return setM({ text: upper(big.name) + ': AT MOST 10 MB', kind: 'err' });
    if (live && !confirm('The problem statements are published now: teams will see these files at once. Upload?')) return;
    setBusy(true);
    let done = 0;
    try {
      for (const f of files) {
        setM({ text: `UPLOADING ${done + 1} OF ${files.length}: ${upper(f.name)}` });
        if (!(await send(PATH, 'POST', { file_name: f.name, title: titleOf(f.name), file: await readFile(f) }))) break;
        done++;
      }
      if (done === files.length) setM({ text: `✓ ${done} UPLOADED. Check each title below: teams see it.`, kind: 'ok' });
      else setM((x) => ({ ...x, text: `${x.text} (${done} OF ${files.length} UPLOADED)` }));
    } catch (e) {
      setM({ text: upper((e as Error).message), kind: 'err' });
    } finally {
      setBusy(false);
      if (filesRef.current) filesRef.current.value = '';
    }
  }

  function publish() {
    const early = start && Date.now() < start ? `It is before the release time (${win}). ` : '';
    const what = list.length
      ? `Publish ${list.length} problem statement${list.length === 1 ? '' : 's'}?`
      : "No files are uploaded: teams would see the Google Sheet's statements, or SAMPLE ones. Publish anyway?";
    if (!confirm(`${early}${what} Everyone on the hackathon site will see them.`)) return;
    act('statements_mode', 'released', '✓ PUBLISHED. Teams see the problem statements within a minute.');
  }

  function hide() {
    if (!confirm('Hide the problem statements again? Teams that already opened a file still have it.')) return;
    act('statements_mode', 'hidden', '✓ HIDDEN. The hackathon site follows within a minute.');
  }

  return (
    <div>
      <p className="hint">
        {live
          ? `PUBLISHED ${dateTime(d.statements_mode_at)}: everyone on the hackathon site can see them.`
          : `HIDDEN: teams see nothing until you press PUBLISH. ${win ? 'Publish between ' + win + '. ' : ''}It does not happen by itself.`}
      </p>
      <div className="row">
        <button className={'pbtn' + (live ? '' : ' mint')} type="button" disabled={live || busy} onClick={publish}>
          {live ? '✓ PUBLISHED' : `PUBLISH ${list.length || ''} PROBLEM STATEMENTS`}
        </button>
        {live && (
          <button className="pbtn ghost" type="button" onClick={hide}>
            HIDE AGAIN
          </button>
        )}
      </div>

      <p className="hint" style={{ marginTop: 18 }}>
        Add files: PDF, Word, PowerPoint, PNG or JPG, at most 10 MB each. One file is one problem statement.
      </p>
      <div className="row">
        <input type="file" multiple ref={filesRef} accept={ACCEPT} aria-label="Problem statement files" />
        <button className="pbtn" type="button" disabled={busy} onClick={upload}>
          {busy ? 'UPLOADING…' : 'UPLOAD FILES'}
        </button>
      </div>
      <MsgLine m={m} />
      {list.length ? (
        <div>
          {pager.rows.map((s) => (
            <Statement key={s.id} s={s} live={live} send={send} setM={setM} />
          ))}
        </div>
      ) : (
        <p className="hint">No files uploaded yet.</p>
      )}
      <Pager p={pager} label="Problem statements" />
    </div>
  );
}

function Statement({
  s,
  live,
  send,
  setM,
}: {
  s: Data;
  live: boolean;
  send: (path: string, method: string, body?: unknown) => Promise<boolean>;
  setM: (m: Msg) => void;
}) {
  const [draft, setDraft] = useState<Record<string, string>>({}); // only what was typed and not saved
  const [busy, setBusy] = useState(false);
  const path = PATH + '/' + s.id;
  const val = (k: string) => draft[k] ?? String(s[k] || '');
  const input = (k: string, label: string, max: number) => (
    <input
      type="text"
      value={val(k)}
      maxLength={max}
      placeholder={label}
      aria-label={s.id + ' ' + label}
      onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
    />
  );

  async function save(file?: File) {
    if (file && file.size > MAX) return setM({ text: upper(file.name) + ': AT MOST 10 MB', kind: 'err' });
    setBusy(true);
    try {
      const body = { title: val('title'), theme: val('theme'), sponsor: val('sponsor'), description: val('description') };
      if (await send(path, 'POST', file ? { ...body, file_name: file.name, file: await readFile(file) } : body)) {
        setDraft({});
        setM({ text: `✓ ${s.id} SAVED`, kind: 'ok' });
      }
    } catch (e) {
      setM({ text: upper((e as Error).message), kind: 'err' });
    } finally {
      setBusy(false);
    }
  }

  async function open() {
    try {
      const href = await blob(path + '/file');
      const a = document.createElement('a');
      a.href = href;
      a.download = s.file_name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(href), 2000);
    } catch (e) {
      setM({ text: upper((e as Error).message), kind: 'err' });
    }
  }

  async function remove() {
    if (!confirm(`Delete ${s.id} · ${s.title}?${live ? ' It is published: teams will no longer see it.' : ''}`)) return;
    if (await send(path, 'DELETE')) setM({ text: `✓ ${s.id} DELETED`, kind: 'ok' });
  }

  return (
    <div style={{ borderTop: '1px solid var(--line)', padding: '14px 0' }}>
      <p className="hint" style={{ margin: '0 0 8px', overflowWrap: 'anywhere' }}>
        <b>{s.id}</b> · {s.file_name} · {sizeText(s.file_size)}
      </p>
      <div className="row">{input('title', 'Title', 140)}</div>
      <div className="row" style={{ marginTop: 8 }}>
        {input('theme', 'Domain (optional)', 60)}
        {input('sponsor', 'Sponsor (optional)', 80)}
      </div>
      <div className="seg" style={{ marginTop: 8 }}>
        <button type="button" className={Object.keys(draft).length ? 'on' : ''} disabled={busy} onClick={() => save()}>
          SAVE
        </button>
        <button type="button" onClick={open}>
          DOWNLOAD
        </button>
        <label className="seg-file">
          {busy ? 'SAVING…' : 'REPLACE FILE'}
          <input
            type="file"
            accept={ACCEPT}
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) save(f);
            }}
          />
        </label>
        <button type="button" onClick={remove}>
          DELETE
        </button>
      </div>
    </div>
  );
}
