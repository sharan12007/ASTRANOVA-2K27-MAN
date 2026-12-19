/* B: public data (no sign-in): pass prices and the hackathon round.
     k6 run -e API=... -e HACK=... -e USERS=5000 B-public-api.js */
import { check, sleep } from 'k6';
import { http, API, HACK, USERS, stages, thresholds, pause, need } from './common.js';

export const options = { scenarios: { readers: { executor: 'ramping-vus', exec: 'publicApi', stages: stages(USERS) } }, thresholds };
export function setup() { need(['API', 'HACK']); }

export function publicApi() {
  check(http.get(API + '/api/passes', { tags: { name: 'api/passes' } }), { 'passes 200': r => r.status === 200 });
  sleep(pause(1, 3));
  check(http.get(HACK + '/api/round', { tags: { name: 'hack/round' } }), { 'round 200': r => r.status === 200 });
  sleep(pause(3, 8));
}
export default publicApi;
