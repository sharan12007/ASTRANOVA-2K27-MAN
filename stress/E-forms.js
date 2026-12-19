/* E: Google Form responses arriving at the backend (as the sheet's Apps Script sends them).
   They stay PENDING (not approved). RATE = responses per second at the peak (default 20).
     k6 run -e API=... -e FORM_SECRET=... -e RATE=20 E-forms.js */
import exec from 'k6/execution';
import { check } from 'k6';
import { http, API, FORM_SECRET, rulesFor, need } from './common.js';
import { report } from './report.js';

const RATE = Number(__ENV.RATE || 20);
export const options = {
  scenarios: {
    forms: {
      executor: 'ramping-arrival-rate', exec: 'formResponse', startRate: 1, timeUnit: '1s',
      preAllocatedVUs: Math.max(20, RATE * 3), maxVUs: Math.max(100, RATE * 10),
      stages: [{ duration: __ENV.RAMP || '5m', target: RATE }, { duration: __ENV.HOLD || '10m', target: RATE }, { duration: '1m', target: 0 }]
    }
  },
  thresholds: rulesFor(['forms/submission'])
};
export function setup() { need(['API', 'FORM_SECRET']); return { run: Date.now().toString(36).toUpperCase() }; }

export function formResponse(data) {
  const i = exec.scenario.iterationInTest + 1;
  const tag = data.run + '-' + i;
  const p = (slot, j) => ({ slot, name: 'Form Player ' + tag + '-' + j, email: `f${tag.toLowerCase()}-${j}@astra.test`,
    phone: '9876543210', college: 'Stress Test College', reg_no: 'FR' + j });
  const body = {
    source: 'STRESS_E_' + data.run + '#' + (i % 900000), // tab#row, like the sheet sends
    pass: ['tech', 'non-tech', 'hackathon'][i % 3],
    form_team_id: 'SE-' + tag.slice(-12),
    team_name: 'STRESS-E-' + tag,
    people: [p('Captain', 1), p('Member 2', 2), p('Member 3', 3)],
    lineup: {}, utr: 'STRESSE' + tag.replace(/-/g, ''), screenshot_url: 'https://example.com/stress.png',
    form_email: `f${tag.toLowerCase()}-1@astra.test`
  };
  const r = http.post(API + '/api/forms/submission', JSON.stringify(body),
    { headers: { 'Content-Type': 'application/json', 'X-Form-Secret': FORM_SECRET }, tags: { name: 'forms/submission' } });
  check(r, { 'form saved': x => x.status === 200 });
}
export default formResponse;

export function handleSummary(data) { return report(data, 'E-forms'); }
