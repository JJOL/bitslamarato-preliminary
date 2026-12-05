"""Entry point for the shared prototype web service."""

import os
from functools import partial
from http.server import ThreadingHTTPServer
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
ALS_ROOT = ROOT / "als-poc"
spec = spec_from_file_location("als_poc", ALS_ROOT / "app.py")
als = module_from_spec(spec)
spec.loader.exec_module(als)

HOME = b"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>bitsxLaMarato prototypes</title>
  <style>
    body { font: 16px/1.5 system-ui, sans-serif; color: #172e31; background: #edf4f2; margin: 0; }
    main { max-width: 46rem; margin: 3rem auto; padding: 0 1rem; }
    a { color: #10665f; }
  </style>
</head>
<body>
  <main>
    <h1>bitsxLaMarat&oacute; prototypes</h1>
    <ul><li><a href="/als-poc/">ALS longitudinal explorer</a></li></ul>
  </main>
</body>
</html>
"""


class Handler(als.Handler):
    def do_GET(self):
        self.serve_route(send_body=True)

    def do_HEAD(self):
        self.serve_route(send_body=False)

    def serve_route(self, *, send_body):
        path = urlsplit(self.path).path
        if path == "/":
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(HOME)))
            self.end_headers()
            if send_body:
                self.wfile.write(HOME)
        elif path == "/als-poc":
            self.send_response(308)
            self.send_header("Location", "/als-poc/")
            self.send_header("Content-Length", "0")
            self.end_headers()
        elif path == "/healthz" or path.startswith("/als-poc/"):
            self.path = path.removeprefix("/als-poc")
            if send_body:
                super().do_GET()
            else:
                super().do_HEAD()
        else:
            self.send_error(404)


if __name__ == "__main__":
    port = os.environ.get("PORT")
    host = "0.0.0.0" if port else "127.0.0.1"
    handler = partial(Handler, directory=ALS_ROOT / "web")
    with ThreadingHTTPServer((host, int(port) if port else 8765), handler) as server:
        print(f"Prototype service listening on {host}:{server.server_port}", flush=True)
        server.serve_forever()
