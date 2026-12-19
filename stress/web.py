#!/usr/bin/env python3
"""One web server for the k6 service address. It always answers, so Railway never shows a 502.
  /            the reports page (index.html, written by run.sh)
  /ui, /events the live k6 dashboard while a test runs (passed through from k6 on 127.0.0.1:5666)
  other paths  files from the reports folder
"""
import http.client, os, sys
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial

PORT = int(os.environ.get("PORT") or 5665)
DIR = os.environ.get("REPORT_DIR") or "/reports"
K6 = ("127.0.0.1", int(os.environ.get("K6_DASH_PORT") or 5666))
LIVE = ("/ui", "/events", "/report")

WAIT = b"""<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="5">
<body style="font:18px system-ui;padding:40px">The live dashboard is starting (or no test is running now).
This page tries again every 5 seconds. <a href="/">Back to the reports</a></body>"""


class H(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        if self.path.startswith(LIVE):
            return self.proxy()
        if self.path.split("?")[0] == "/live":
            self.send_response(302)
            self.send_header("Location", "/ui/?endpoint=/")
            self.end_headers()
            return
        return super().do_GET()

    def proxy(self):
        try:
            c = http.client.HTTPConnection(*K6, timeout=3600)
            c.request("GET", self.path, headers={"Accept": self.headers.get("Accept", "*/*")})
            r = c.getresponse()
        except OSError:
            self.send_response(503)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(WAIT)))
            self.end_headers()
            self.wfile.write(WAIT)
            return
        self.send_response(r.status)
        for k, v in r.getheaders():
            if k.lower() not in ("transfer-encoding", "connection", "content-length", "cache-control"):
                self.send_header(k, v)
        self.send_header("Connection", "close")
        self.end_headers()
        try:
            while True:
                chunk = r.read1(65536)
                if not chunk:
                    break
                self.wfile.write(chunk)
                self.wfile.flush()
        except OSError:
            pass
        finally:
            c.close()


if __name__ == "__main__":
    os.makedirs(DIR, exist_ok=True)
    srv = ThreadingHTTPServer(("0.0.0.0", PORT), partial(H, directory=DIR))
    srv.daemon_threads = True
    print(f"[web] reports + live dashboard on port {PORT}", flush=True)
    srv.serve_forever()
