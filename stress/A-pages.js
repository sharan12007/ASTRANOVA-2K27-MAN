/* A: visitors open the website pages.
     k6 run -e WEB=... -e USERS=5000 A-pages.js */
import { check, sleep } from 'k6';
import { http, WEB, USERS, stages, rulesFor, pause, need } from './common.js';
import { report } from './report.js';

export const options = { scenarios: { visitors: { executor: 'ramping-vus', exec: 'pages', stages: stages(USERS) } },
  thresholds: rulesFor(['page /', 'page /passes.html', 'page /about.html', 'page /committee.html', 'page /contact.html']) };
export function setup() { need(['WEB']); }

const PAGES = ['/', '/passes.html', '/about.html', '/committee.html', '/contact.html'];

export function pages() {
  const home = http.get(WEB + '/', { tags: { name: 'page /' } });
  check(home, { 'home 200': r => r.status === 200 });
  sleep(pause(2, 5));
  const p = PAGES[1 + Math.floor(Math.random() * (PAGES.length - 1))];
  check(http.get(WEB + p, { tags: { name: 'page ' + p } }), { 'page 200': r => r.status === 200 });
  sleep(pause(3, 8));
}
export default pages;

export function handleSummary(data) { return report(data, 'A-pages'); }
