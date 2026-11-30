#!/usr/bin/env python3
"""Local web server for the speaking coach. Run: python3 server.py  ->  http://localhost:8765"""
import json
import os
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

APP = Path(__file__).resolve().parent

# load .env (KEY=VALUE lines) before importing coach, so ANTHROPIC_API_KEY is visible
env = APP / ".env"
if env.exists():
    for line in env.read_text().splitlines():
        if "=" in line and not line.strip().startswith("#"):
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))

import coach  # noqa: E402

PORT = int(os.environ.get("COACH_PORT", "8765"))


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(APP / "static"), **kw)

    def log_message(self, fmt, *args):
        if "/api/" in (args[0] if args else ""):
            super().log_message(fmt, *args)

    def send_json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(n) or b"{}")

    def route(self, method):
        path = urlparse(self.path).path
        try:
            if method == "GET" and path == "/api/today":
                return self.send_json(coach.today_plan())
            if method == "GET" and path == "/api/history":
                return self.send_json(coach.history())
            if method == "GET" and path.startswith("/api/session/"):
                return self.send_json(coach.session_detail(path.rsplit("/", 1)[1]))
            if method == "POST":
                b = self.body()
                if path == "/api/start":
                    return self.send_json(coach.start(b.get("scenario_id"), bool(b.get("short"))))
                if path == "/api/turn":
                    return self.send_json(coach.turn(b["session_id"], b.get("text", "")))
                if path == "/api/hint":
                    return self.send_json(coach.hint(b["session_id"]))
                if path == "/api/end":
                    return self.send_json(coach.finish(b["session_id"], float(b.get("minutes", 0))))
            if path.startswith("/api/"):
                return self.send_json({"error": "bilinmeyen adres"}, 404)
        except coach.CoachError as e:
            return self.send_json({"error": str(e)}, 400)
        except Exception as e:  # keep the app alive, show the error in the UI
            return self.send_json({"error": f"Sunucu hatası: {e}"}, 500)
        return super().do_GET()

    def do_GET(self):
        self.route("GET")

    def do_POST(self):
        self.route("POST")


if __name__ == "__main__":
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    url = f"http://localhost:{PORT}"
    print(f"Speaking Coach çalışıyor: {url}  (durdurmak için Ctrl+C)")
    if os.environ.get("COACH_NO_BROWSER") != "1":
        webbrowser.open(url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nGörüşürüz! See you tomorrow.")
