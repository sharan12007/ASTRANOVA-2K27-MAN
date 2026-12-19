/* STEP 0: make the test teams (run once before C and D).
   TEAMS = USERS / 4 teams named STRESS-<k>, players t<4k-3>..t<4k>@astra.test.
   Each team: Hackathon Pass; odd teams also a Tech Pass (with a line-up).
   Goes through the real path: Google Form response → admin APPROVE.
   Also opens hackathon submissions (admin page switch OPEN NOW) for test D.
     k6 run -e API=... -e STRESS_KEY=... -e FORM_SECRET=... -e USERS=5000 0-seed.js */
import exec from 'k6/execution';
import { check } from 'k6';
import { http, API, FORM_SECRET, TEAMS, as, json, need } from './common.js';
import { report } from './report.js';

export const options = {
  scenarios: { seed: { executor: 'shared-iterations', vus: Math.min(10, TEAMS), iterations: TEAMS, maxDuration: '60m' } },
  thresholds: { checks: ['rate>0.99'], 'http_req_duration{name:forms/submission}': ['p(95)<60000'], 'http_req_duration{name:admin/approve}': ['p(95)<60000'] }
};

export function setup() {
  need(['API', 'STRESS_KEY', 'FORM_SECRET']);
  const r = http.post(API + '/api/admin/hackathon', JSON.stringify({ action: 'submit_mode', value: 'open' }), as('admin'));
  check(r, { 'hackathon submissions opened': x => x.status === 200 });
}

const form = { headers: { 'Content-Type': 'application/json', 'X-Form-Secret': FORM_SECRET } };

function people(k) {
  return ['Captain', 'Member 2', 'Member 3', 'Member 4'].map((slot, i) => {
    const n = 4 * (k - 1) + i + 1;
    return { slot, name: 'Stress Player ' + n, email: `t${n}@astra.test`, phone: '9' + String(100000000 + n).slice(-9),
             college: 'Stress Test College', reg_no: 'ST' + n };
  });
}

function submitAndApprove(body) {
  const s = http.post(API + '/api/forms/submission', JSON.stringify(body), { ...form, tags: { name: 'forms/submission' } });
  const d = json(s);
  if (!check(s, { 'form saved': x => x.status === 200 }) || !d) return;
  if (d.status !== 'pending') return; // already decided (seed run before)
  const a = http.post(`${API}/api/admin/registrations/${d.id}/approve`, null, as('admin', { tags: { name: 'admin/approve' } }));
  check(a, { 'approved': x => x.status === 200 || x.status === 409 });
}

export default function () {
  const k = exec.scenario.iterationInTest + 1;
  const base = { team_name: 'STRESS-' + k, people: people(k), screenshot_url: 'https://example.com/stress.png', form_email: `t${4 * (k - 1) + 1}@astra.test` };
  submitAndApprove({ ...base, source: 'STRESS_HK#' + k, pass: 'hackathon', form_team_id: 'SHK-' + k, utr: 'STRESSHK' + k, lineup: {} });
  if (k % 2) {
    submitAndApprove({ ...base, source: 'STRESS_TP#' + k, pass: 'tech', form_team_id: 'STP-' + k, existing_team_id: 'SHK-' + k,
      utr: 'STRESSTP' + k, lineup: { 'Paper Presentation': ['Captain', 'Member 2'], 'Comic Code': ['Captain', 'Member 2', 'Member 3'] } });
  }
}

export function handleSummary(data) { return report(data, '0-seed'); }
