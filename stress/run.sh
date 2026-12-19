#!/bin/sh
# Railway k6 runner. Variables (Railway → this service → Variables):
#   SCRIPTS      which tests, in order (default "0-seed.js all.js"); "none" = do not run, only show reports
#   WEB API HACK STRESS_KEY FORM_SECRET USERS RAMP HOLD DOWN SCANNERS SCAN_FOR RATE P95   (see README.md)
# While a test runs: live dashboard at this service's address. After: the HTML reports at the same address.
PORT="${PORT:-5665}"
mkdir -p /reports
if [ "${SCRIPTS:-}" != "none" ]; then
  for s in ${SCRIPTS:-0-seed.js all.js}; do
    name="${s%.js}"
    echo "=================== $s  ($(date -u +%H:%M) UTC) ==================="
    K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_HOST=0.0.0.0 K6_WEB_DASHBOARD_PORT="$PORT" \
    K6_WEB_DASHBOARD_EXPORT="/reports/$name.html" \
      k6 run --summary-trend-stats="avg,med,p(90),p(95),p(99),max" "/stress/$s"
    echo "=================== $s finished (exit $?) ==================="
  done
fi
{
  echo '<!doctype html><meta charset="utf-8"><title>Stress test reports</title><body style="font:16px sans-serif;padding:24px">'
  echo '<h1>Stress test reports</h1><ul>'
  for f in /reports/*.html; do [ -e "$f" ] && [ "$(basename "$f")" != index.html ] && echo "<li><a href=\"$(basename "$f")\">$(basename "$f")</a></li>"; done
  echo '</ul><p>Full numbers are in this service'"'"'s Deploy Logs.</p></body>'
} > /reports/index.html
echo "ALL DONE. Open this service's address to see the reports."
exec busybox-extras httpd -f -p "$PORT" -h /reports
