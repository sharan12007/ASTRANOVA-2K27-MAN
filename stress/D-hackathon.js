/* D: hackathon teams submit (and edit) on the hackathon site. Run 0-seed.js first
   (it opens submissions). Captains (every 4th player) submit; teammates watch the page.
     k6 run -e HACK=... -e STRESS_KEY=... -e USERS=5000 D-hackathon.js */
import exec from 'k6/execution';
import { check, sleep } from 'k6';
import { http, HACK, USERS, stages, rulesFor, as, json, pause, need } from './common.js';
import { report } from './report.js';

export const options = {
  scenarios: { teams: { executor: 'ramping-vus', exec: 'hacker', stages: stages(USERS) } },
  thresholds: rulesFor(['hack/round', 'hack/me'], { 'http_req_duration{name:hack/submission}': [`p(95)<${Number(__ENV.P95_SUBMIT || 2000)}`] })
};

export function setup() {
  need(['HACK', 'STRESS_KEY']);
  const r = json(http.get(HACK + '/api/round'));
  if (!r || r.status !== 'open') throw new Error('hackathon submissions are not open: run 0-seed.js (or OPEN NOW on the test admin page)');
  return { statements: r.statements.map(s => s.id) };
}

export function hacker(data) {
  const n = ((exec.vu.idInTest - 1) % USERS) + 1;
  const round = http.get(HACK + '/api/round', { tags: { name: 'hack/round' } });
  check(round, { 'round 200': r => r.status === 200 });
  const me = http.get(HACK + '/api/me', as(n, { tags: { name: 'hack/me' } }));
  check(me, { 'me 200': r => r.status === 200 });
  const team = ((json(me) || {}).teams || [])[0];
  if (team && n % 4 === 1) {
    const k = Math.ceil(n / 4);
    const body = {
      team_id: team.id,
      statement_id: data.statements[k % data.statements.length],
      project_title: 'Stress project ' + k,
      live_url: `https://stress-${k}.example.com`,
      repo_url: `https://github.com/stress-team-${k}/project`,
      ppt_url: `https://drive.google.com/file/d/stress${k}/view`
    };
    const s = http.put(HACK + '/api/submission', JSON.stringify(body), as(n, { tags: { name: 'hack/submission' } }));
    check(s, { 'submission saved': r => r.status === 200 });
    sleep(pause(20, 40)); // a team edits now and then (the site allows 12 saves a minute)
  } else {
    sleep(pause(30, 60)); // teammates: the page checks again every 30-60 s
  }
}
export default hacker;

export function handleSummary(data) { return report(data, 'D-hackathon'); }
