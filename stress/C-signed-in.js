/* C: signed-in players (team page + QR) and gate scanners. Run 0-seed.js first.
     k6 run -e API=... -e STRESS_KEY=... -e USERS=5000 C-signed-in.js */
import exec from 'k6/execution';
import { check, sleep } from 'k6';
import { http, API, USERS, stages, rulesFor, as, json, pause, need } from './common.js';
import { report } from './report.js';

export const options = {
  scenarios: {
    players: { executor: 'ramping-vus', exec: 'player', stages: stages(USERS) },
    scanners: { executor: 'constant-vus', exec: 'scanner', vus: Number(__ENV.SCANNERS || 20), duration: __ENV.SCAN_FOR || '20m' }
  },
  thresholds: rulesFor(['me/registrations', 'me/teams', 'me/invites', 'teams/:id (QR)', 'scan/lookup'])
};

export function setup() {
  need(['API', 'STRESS_KEY']);
  const r = http.get(API + '/api/admin/teams', as('admin'));
  const teams = ((json(r) || {}).teams || []).filter(t => /^STRESS-/.test(t.name)).map(t => t.id);
  if (!teams.length) throw new Error('no STRESS- teams: run 0-seed.js first');
  return { teams };
}

export function player() {
  const n = ((exec.vu.idInTest - 1) % USERS) + 1;
  const regs = http.get(API + '/api/me/registrations', as(n, { tags: { name: 'me/registrations' } }));
  check(regs, { 'my registrations 200': r => r.status === 200 });
  const t = http.get(API + '/api/me/teams', as(n, { tags: { name: 'me/teams' } }));
  check(t, { 'my teams 200': r => r.status === 200 });
  http.get(API + '/api/me/invites', as(n, { tags: { name: 'me/invites' } }));
  sleep(pause(2, 5));
  const team = ((json(t) || {}).teams || [])[0];
  if (team) {
    // the team page with its QR image
    check(http.get(API + '/api/teams/' + team.id, as(n, { tags: { name: 'teams/:id (QR)' } })), { 'team page 200': r => r.status === 200 });
  }
  sleep(pause(10, 20));
}

export function scanner(data) {
  const id = data.teams[Math.floor(Math.random() * data.teams.length)];
  const r = http.post(API + '/api/scan/lookup', JSON.stringify({ team_id: id, mode: 'gate', day: 'day1' }), as('admin', { tags: { name: 'scan/lookup' } }));
  check(r, { 'scan lookup 200': x => x.status === 200 });
  sleep(pause(2, 4));
}
export default player;

export function handleSummary(data) { return report(data, 'C-signed-in'); }
