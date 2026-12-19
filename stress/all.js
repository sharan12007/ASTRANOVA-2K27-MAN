/* EVENT DAY: everything at the same time (run 0-seed.js first).
   USERS players + visitors + gate scanners + hackathon teams + form responses.
     k6 run -e WEB=... -e API=... -e HACK=... -e STRESS_KEY=... -e FORM_SECRET=... -e USERS=5000 all.js */
import { stages, rulesFor, USERS, need, http, API, HACK, as, json } from './common.js';
export { pages } from './A-pages.js';
export { publicApi } from './B-public-api.js';
export { player, scanner } from './C-signed-in.js';
export { hacker } from './D-hackathon.js';
export { formResponse } from './E-forms.js';
import { report } from './report.js';

const share = f => Math.max(1, Math.round(USERS * f));
export const options = {
  scenarios: {
    visitors: { executor: 'ramping-vus', exec: 'pages', stages: stages(share(0.4)) },
    readers: { executor: 'ramping-vus', exec: 'publicApi', stages: stages(share(0.2)) },
    players: { executor: 'ramping-vus', exec: 'player', stages: stages(share(0.2)) },
    hackers: { executor: 'ramping-vus', exec: 'hacker', stages: stages(share(0.2)) },
    scanners: { executor: 'constant-vus', exec: 'scanner', vus: Number(__ENV.SCANNERS || 20), duration: __ENV.SCAN_FOR || '20m' },
    forms: { executor: 'constant-arrival-rate', exec: 'formResponse', rate: Number(__ENV.RATE || 5), timeUnit: '1s',
             duration: __ENV.HOLD || '10m', preAllocatedVUs: 20, maxVUs: 100, startTime: __ENV.RAMP || '10m' }
  },
  thresholds: rulesFor(['page /', 'api/passes', 'hack/round', 'me/registrations', 'me/teams', 'teams/:id (QR)', 'scan/lookup', 'hack/me', 'forms/submission'],
    { 'http_req_duration{name:hack/submission}': [`p(95)<${Number(__ENV.P95_SUBMIT || 2000)}`] })
};

export function setup() {
  need(['WEB', 'API', 'HACK', 'STRESS_KEY', 'FORM_SECRET']);
  const teams = ((json(http.get(API + '/api/admin/teams', as('admin'))) || {}).teams || []).filter(t => /^STRESS-\d/.test(t.name)).map(t => t.id);
  if (!teams.length) throw new Error('no STRESS- teams: run 0-seed.js first');
  const round = json(http.get(HACK + '/api/round'));
  if (!round || round.status !== 'open') throw new Error('hackathon submissions are not open: run 0-seed.js first');
  return { teams, statements: round.statements.map(s => s.id), run: Date.now().toString(36).toUpperCase() };
}

export function handleSummary(data) { return report(data, 'all'); }
