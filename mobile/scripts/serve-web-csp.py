#!/usr/bin/env python3
"""Serve dist/ like public/.htaccess does, for local checks: SPA fallback to index.html plus the same
Content-Security-Policy and security headers (Python cannot read .htaccess, so they are parsed from it).
Usage: python3 scripts/serve-web-csp.py [port] [dist dir]"""
import http.server, os, re, sys

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8090
root = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else 'dist')
htaccess = open(os.path.join(os.path.dirname(__file__), '..', 'public', '.htaccess')).read()
HEADERS = re.findall(r'Header always set ([\w-]+) "([^"]*)"', htaccess)

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=root, **k)

    def translate_path(self, path):
        full = super().translate_path(path)
        return full if os.path.isfile(full) else os.path.join(root, 'index.html')

    def end_headers(self):
        for name, value in HEADERS:
            if name != 'Strict-Transport-Security':
                self.send_header(name, value)
        super().end_headers()

    def guess_type(self, path):
        return 'application/json' if path.endswith(('.widths', '.outlines')) else super().guess_type(path)

http.server.ThreadingHTTPServer(('127.0.0.1', port), Handler).serve_forever()
