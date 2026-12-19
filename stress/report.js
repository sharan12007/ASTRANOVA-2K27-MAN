// Builds the result page of a run (handleSummary): <name>-result.html and <name>-summary.json.
// In Railway they go to REPORT_DIR (/reports) and appear on this service's address.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ms = v => (v == null || isNaN(v)) ? '–' : v >= 1000 ? (v / 1000).toFixed(2) + ' s' : Math.round(v) + ' ms';
const pct = v => (v == null || isNaN(v)) ? '–' : (v * 100).toFixed(2) + '%';

function allChecks(g, out) {
  (g.checks || []).forEach(c => out.push(c));
  (g.groups || []).forEach(x => allChecks(x, out));
  return out;
}

export function report(data, name) {
  const m = data.metrics;
  const v = k => (m[k] && m[k].values) || {};
  const tOk = x => !x.thresholds || Object.values(x.thresholds).every(t => t.ok);
  const passed = Object.values(m).every(tOk);
  const dur = v('http_req_duration'), reqs = v('http_reqs');
  const checks = allChecks(data.root_group || {}, []);
  const chk = checks.reduce((a, c) => ({ p: a.p + c.passes, f: a.f + c.fails }), { p: 0, f: 0 });
  const secs = (data.state && data.state.testRunDurationMs || 0) / 1000;
  const env = ['USERS', 'RAMP', 'HOLD', 'DOWN', 'SCANNERS', 'RATE', 'P95'].map(k => `${k}=${__ENV[k] || 'default'}`).join(' · ');

  const rows = Object.keys(m).filter(k => /^http_req_duration\{name:/.test(k)).map(k => {
    const x = m[k], val = x.values || {};
    const label = k.replace(/^http_req_duration\{name:(.*)\}$/, '$1');
    const ok = tOk(x);
    return `<tr><td>${esc(label)}</td><td>${ms(val.med)}</td><td>${ms(val['p(95)'])}</td><td>${ms(val.max)}</td><td class="${ok ? 'ok' : 'bad'}">${ok ? '✓ OK' : '✗ SLOW'}</td></tr>`;
  }).join('');

  const thr = Object.entries(m).filter(([, x]) => x.thresholds).map(([k, x]) =>
    Object.entries(x.thresholds).map(([t, r]) => `<tr><td>${esc(k)}</td><td>${esc(t)}</td><td class="${r.ok ? 'ok' : 'bad'}">${r.ok ? '✓ PASS' : '✗ FAIL'}</td></tr>`).join('')).join('');

  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(name)} · ${passed ? 'PASSED' : 'FAILED'}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:0;padding:24px;max-width:1100px;color:#111}h1{margin:0 0 6px}
.v{display:inline-block;padding:10px 16px;font-weight:700;color:#fff;border-radius:6px;background:${passed ? '#0a7a4a' : '#b3261e'}}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:18px 0}
.cards div{border:1px solid #ddd;border-radius:8px;padding:12px}.cards b{display:block;font-size:24px}
table{border-collapse:collapse;width:100%;margin:8px 0 22px}td,th{border-bottom:1px solid #eee;padding:7px 8px;text-align:left}
.ok{color:#0a7a4a;font-weight:700}.bad{color:#b3261e;font-weight:700}small{color:#666}a{color:#0b57d0}</style>
<p><a href="./">◀ all reports</a></p>
<h1>${esc(name)}</h1><p><span class="v">${passed ? '✓ PASSED' : '✗ FAILED'}</span> <small>${esc(new Date().toISOString().slice(0, 16).replace('T', ' '))} UTC · ${esc(env)}</small></p>
<div class="cards">
<div><b>${v('vus_max').max != null ? v('vus_max').max : '–'}</b>users at the peak</div>
<div><b>${reqs.count != null ? reqs.count : '–'}</b>requests (${reqs.rate != null ? reqs.rate.toFixed(1) : '–'}/s)</div>
<div><b class="${(v('http_req_failed').rate || 0) < 0.01 ? 'ok' : 'bad'}">${pct(v('http_req_failed').rate)}</b>failed requests (goal under 1%)</div>
<div><b>${ms(dur['p(95)'])}</b>95% faster than (goal ${ms(Number(__ENV.P95 || 1000))})</div>
<div><b>${ms(dur.med)}</b>typical (median)</div>
<div><b class="${chk.f === 0 ? 'ok' : 'bad'}">${chk.p + chk.f ? pct(chk.p / (chk.p + chk.f)) : '–'}</b>checks right (${chk.f} wrong)</div>
<div><b>${Math.round(secs / 60)} min</b>test length</div>
</div>
<h2>Each request</h2><table><tr><th>Request</th><th>Typical</th><th>95%</th><th>Slowest</th><th></th></tr>${rows}</table>
<h2>Checks</h2><table><tr><th>Check</th><th>Right</th><th>Wrong</th></tr>${checks.map(c => `<tr><td>${esc(c.name)}</td><td>${c.passes}</td><td class="${c.fails ? 'bad' : ''}">${c.fails}</td></tr>`).join('')}</table>
<h2>Pass rules</h2><table><tr><th>Metric</th><th>Rule</th><th></th></tr>${thr}</table>
<p><small>Charts: <a href="${esc(name)}-charts.html">${esc(name)}-charts.html</a> · Raw numbers: <a href="${esc(name)}-summary.json">${esc(name)}-summary.json</a> · Log: <a href="${esc(name)}-log.txt">${esc(name)}-log.txt</a></small></p>`;

  const dir = String(__ENV.REPORT_DIR || '.').replace(/\/+$/, '');
  return {
    [`${dir}/${name}-result.html`]: html,
    [`${dir}/${name}-summary.json`]: JSON.stringify(data, null, 1),
    stdout: `\n${name}: ${passed ? 'PASSED' : 'FAILED'} · failed ${pct(v('http_req_failed').rate)} · p95 ${ms(dur['p(95)'])} · requests ${reqs.count} · report ${dir}/${name}-result.html\n`
  };
}
