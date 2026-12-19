#!/bin/sh
# Railway k6 runner (TEST project only). Everything shows on this service's address:
#   while a test runs: the live k6 dashboard (real charts, updates every 5 s);
#   between and after tests: a results page per test, saved charts, raw numbers and the log.
# Variables (Railway → this service → Variables):
#   SCRIPTS      tests in order (default "0-seed.js all.js"); "none" = run nothing, only show reports
#   WEB API HACK STRESS_KEY FORM_SECRET USERS RAMP HOLD DOWN SCANNERS SCAN_FOR RATE P95   (see README.md)
PORT="${PORT:-5665}"
R="${REPORT_DIR:-/reports}"
mkdir -p "$R"
export REPORT_DIR="$R"
LIST="${SCRIPTS:-0-seed.js all.js}"
[ "$LIST" = "none" ] && LIST=""
rm -f /tmp/runner-done

esc() { sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }

write_index() {
  running=""
  for _s in $LIST; do _n="${_s%.js}"; [ "$(cat "$R/.$_n.status" 2>/dev/null)" = "running" ] && running="$_n"; done
  {
    echo '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    [ -n "$running" ] && echo '<meta http-equiv="refresh" content="5">'
    echo '<title>Stress test reports</title>'
    echo '<style>body{font:16px/1.5 system-ui,sans-serif;margin:0;padding:24px;max-width:1100px;color:#111}'
    echo 'table{border-collapse:collapse;width:100%;margin:10px 0 24px}td,th{border-bottom:1px solid #eee;padding:9px;text-align:left}'
    echo '.b{display:inline-block;padding:4px 10px;border-radius:5px;color:#fff;font-weight:700}.passed{background:#0a7a4a}.failed{background:#b3261e}'
    echo '.error{background:#7a4a00}.running{background:#0b57d0}.waiting{background:#888}pre{background:#111;color:#eee;padding:14px;overflow:auto;font-size:13px;border-radius:6px;white-space:pre-wrap}'
    echo 'a{color:#0b57d0}small{color:#666}</style>'
    echo '<h1>Stress test reports</h1>'
    echo "<p><small>Users: ${USERS:-5000} · ramp ${RAMP:-10m} · hold ${HOLD:-10m} · down ${DOWN:-2m} · goal: 95% under ${P95:-1000} ms and under 1% failed · updated $(date -u +%H:%M:%S) UTC"
    [ -n "$running" ] && echo ' · this page refreshes every 15 s'
    echo '</small></p>'
    if [ -z "$LIST" ]; then echo '<p>SCRIPTS is <b>none</b>: no test runs. Reports from earlier runs are kept only until the next deploy.</p>'; fi
    echo '<table><tr><th>Test</th><th>Result</th><th>Started</th><th>Finished</th><th>Open</th></tr>'
    for _s in $LIST; do
      _n="${_s%.js}"
      _st="$(cat "$R/.$_n.status" 2>/dev/null || echo waiting)"
      _label="$(echo "$_st" | tr a-z A-Z)"
      [ "$_st" = "passed" ] && _label="✓ PASSED"
      [ "$_st" = "failed" ] && _label="✗ FAILED (too slow or too many errors)"
      [ "$_st" = "error" ] && _label="⚠ ERROR (did not run properly, see the log)"
      [ "$_st" = "running" ] && _label="▶ RUNNING…"
      _links=""
      [ -e "$R/$_n-result.html" ] && _links="$_links <a href=\"$_n-result.html\">RESULT</a> ·"
      [ -e "$R/$_n-charts.html" ] && _links="$_links <a href=\"$_n-charts.html\">CHARTS</a> ·"
      [ -e "$R/$_n-log.txt" ] && _links="$_links <a href=\"$_n-log.txt\">LOG</a>"
      echo "<tr><td><b>$_n</b></td><td><span class=\"b $_st\">$_label</span></td><td>$(cat "$R/.$_n.start" 2>/dev/null)</td><td>$(cat "$R/.$_n.end" 2>/dev/null)</td><td>$_links</td></tr>"
    done
    echo '</table>'
    if [ -n "$running" ]; then
      echo "<h2>Live log: $running</h2><pre>"; tail -n 40 "$R/$running-log.txt" 2>/dev/null | esc; echo '</pre>'
    fi
    for _s in $LIST; do
      _n="${_s%.js}"
      if [ "$(cat "$R/.$_n.status" 2>/dev/null)" = "error" ]; then
        echo "<h2>What went wrong in $_n</h2><pre>"; grep -iE "error|missing|wrong|refuse|not open|no STRESS|looks like|unauthor|ERRO" "$R/$_n-log.txt" 2>/dev/null | head -n 15 | esc
        echo; echo '--- end of the log ---'; tail -n 25 "$R/$_n-log.txt" 2>/dev/null | esc; echo '</pre>'
      fi
    done
    [ -z "$running" ] && [ -n "$LIST" ] && [ -e /tmp/runner-done ] && echo '<p><b>ALL DONE.</b> Set SCRIPTS to <b>none</b> in Railway so a redeploy does not run the tests again.</p>'
    true
  } > "$R/index.$$.$1.tmp"
  mv -f "$R/index.$$.$1.tmp" "$R/index.html"
}

for s in $LIST; do echo waiting > "$R/.${s%.js}.status"; done

# One public address: the results page (httpd) when no test runs,
# the live k6 dashboard (real charts) while a test runs.
web_on()  { busybox-extras httpd -f -p "$PORT" -h "$R" & HTTPD=$!; }
web_off() { [ -n "$HTTPD" ] && kill "$HTTPD" 2>/dev/null; wait "$HTTPD" 2>/dev/null; HTTPD=""; sleep 2; }

write_index
web_on
sleep 3

for s in $LIST; do
  n="${s%.js}"
  echo running > "$R/.$n.status"
  date -u +%H:%M:%S > "$R/.$n.start"
  write_index
  web_off
  echo "=================== $s (live dashboard on this service's address) ==================="
  ( K6_NO_USAGE_REPORT=true K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_HOST=0.0.0.0 K6_WEB_DASHBOARD_PORT="$PORT" \
    K6_WEB_DASHBOARD_PERIOD=5s K6_WEB_DASHBOARD_EXPORT="$R/$n-charts.html" \
    k6 run --summary-trend-stats="avg,med,p(90),p(95),p(99),max" "/stress/$s"; echo $? > "/tmp/$n.code" ) 2>&1 | tee "$R/$n-log.txt"
  code="$(cat "/tmp/$n.code" 2>/dev/null || echo 1)"
  if [ "$code" = "0" ]; then st=passed; elif [ "$code" = "99" ]; then st=failed; else st=error; fi
  echo "$st" > "$R/.$n.status"
  date -u +%H:%M:%S > "$R/.$n.end"
  echo "=================== $s: $st (exit $code) ==================="
  write_index
  web_on
  sleep 20   # results of this test stay on the address for a moment before the next test starts
done

touch /tmp/runner-done
write_index
echo "ALL DONE. Open this service's address to see the reports."
wait "$HTTPD"
