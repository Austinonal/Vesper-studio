"""Vesper Studio. Run with Python 3.9+ on Windows, macOS or Linux."""
import argparse
import http.client
import json
import mimetypes
import os
from pathlib import Path
import re
import subprocess
import sys
import webbrowser
from urllib.parse import urlencode, parse_qs, urlsplit
from urllib.request import Request, urlopen
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = Path(__file__).resolve().parent
PUBLIC = {"index.html", "style.css", "app.js", "model.js", "vendor/creative-tools.js", "oss.js", "media.js", "copilot.js", "toolbox.js","schedule.js","planner.js","notelab.js","pdf-reader.js","home.js","vendor/pdf.min.mjs","vendor/pdf.worker.min.mjs"}
PORT = 48731
PUBLIC.add("outings.js")


def video_results(query):
    url = "https://www.youtube.com/results?" + urlencode({"search_query": query, "hl": "th"})
    with urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0", "Cookie": "PREF=f2=8000000"}), timeout=10) as response:
        html = response.read(5_000_000).decode("utf-8")
    match = re.search(r"var ytInitialData\s*=\s*", html)
    if not match:
        raise ValueError("Search unavailable")
    data, _ = json.JSONDecoder().raw_decode(html, match.end())
    rows = []
    seen = set()
    def visit(node):
        if len(rows) >= 12:
            return
        if isinstance(node, list):
            for child in node:
                visit(child)
        elif isinstance(node, dict):
            video = node.get("videoRenderer", {})
            key = video.get("videoId", "")
            title = "".join(run.get("text", "") for run in video.get("title", {}).get("runs", []))
            if re.fullmatch(r"[\w-]{11}", key, re.ASCII) and title and key not in seen:
                seen.add(key)
                rows.append({"id": key, "title": title})
            for child in node.values():
                visit(child)
    if "contents" not in data:
        raise ValueError("Search unavailable")
    visit(data["contents"])
    return rows


NEWS_FEEDS = {'api/news/th': 'https://www.matichon.co.th/region/feed', 'api/news/world': 'https://feeds.bbci.co.uk/news/world/rss.xml', 'api/news/kr': 'https://en.yna.co.kr/RSS/national.xml', 'api/news/jp': 'https://japantoday.com/feed'}


class Studio(BaseHTTPRequestHandler):
    def send_bytes(self, status, data, mime):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.end_headers()
        self.wfile.write(data)

    def valid_host(self):
        return self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}"

    def do_GET(self):
        name = self.path[1:] or "index.html"
        clip = re.fullmatch(r"api/clip/([a-zA-Z0-9_-]{11})", name)
        if self.valid_host() and clip and self.headers.get("X-Vesper") == "view":
            try:
                result = subprocess.run(
                    [sys.executable, "-m", "yt_dlp", "--ignore-config", "--no-playlist",
                     "--no-warnings", "--age-limit", "13", "--socket-timeout", "8",
                     "-f", "best[ext=mp4][protocol=https]/bv[ext=mp4][vcodec^=avc1][height<=720][protocol=https]+ba[ext=m4a][protocol=https]", "--get-url",
                     "https://www.youtube.com/watch?v=" + clip[1]],
                    env={**os.environ, "PYTHONPATH": str(ROOT / "yt-dlp-runtime.whl")},
                    capture_output=True, text=True, timeout=30, check=True)
                urls = result.stdout.strip().splitlines()
                if len(urls) not in (1, 2) or any(urlsplit(url).scheme != "https" or not (urlsplit(url).hostname or "").endswith(".googlevideo.com") for url in urls):
                    raise ValueError()
                self.send_bytes(200, json.dumps({"url": urls[0], "audio": next(iter(urls[1:]), None)}).encode(), "application/json")
            except (ValueError, OSError, subprocess.SubprocessError):
                self.send_error(502, "Direct video unavailable")
            return
        if self.valid_host() and urlsplit(self.path).path == "/api/video-search":
            query = parse_qs(urlsplit(self.path).query).get("q", [""])[0].strip()
            if not 0 < len(query) <= 200:
                self.send_error(400)
                return
            try:
                rows = video_results(query)
                self.send_bytes(200, json.dumps(rows).encode(), "application/json")
            except (OSError, ValueError, TypeError, AttributeError, http.client.HTTPException):
                self.send_error(502, "YouTube search unavailable")
            return
        if self.valid_host() and name in NEWS_FEEDS:
            from urllib.request import Request, urlopen
            feed = NEWS_FEEDS[name]
            try:
                with urlopen(Request(feed, headers={"User-Agent": "Vesper RSS reader/0.5"}), timeout=8) as response:
                    data = response.read(2_000_001)
                if len(data) > 2_000_000:
                    raise ValueError("Feed too large")
                self.send_bytes(200, data, "application/xml")
            except (OSError, ValueError, http.client.HTTPException):
                self.send_error(502, "Feed unavailable")
            return
        if not self.valid_host() or name not in PUBLIC:
            self.send_error(404)
            return
        self.send_bytes(200, (ROOT / name).read_bytes(), mimetypes.guess_type(name)[0] or "text/javascript")

    def do_POST(self):
        origin = f"http://127.0.0.1:{self.server.server_port}"
        if not self.valid_host() or self.headers.get("Origin") != origin:
            self.send_error(403)
            return
        if self.path != "/api/local-draft":
            self.send_error(404)
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 100000 or self.headers.get_content_type() != "application/json":
                raise ValueError()
            data = json.loads(self.rfile.read(size))
            model, prompt = data["model"], data["prompt"]
            if not re.fullmatch(r"[\w./:-]{1,80}", model) or not isinstance(prompt, str) or not 0 < len(prompt) <= 16000:
                raise ValueError()
        except (KeyError, TypeError, ValueError):
            self.send_error(400)
            return
        client = http.client.HTTPConnection("127.0.0.1", 11434, timeout=90)
        try:
            payload = json.dumps({"model": model, "prompt": prompt, "stream": False, "options": {"num_predict": 800}})
            client.request("POST", "/api/generate", payload, {"Content-Type": "application/json"})
            response = client.getresponse()
            if response.status != 200:
                raise ValueError()
            result = json.loads(response.read(256000))["response"]
            if not isinstance(result, str):
                raise ValueError()
            self.send_bytes(200, json.dumps({"text": result}).encode(), "application/json")
        except (OSError, http.client.HTTPException, KeyError, ValueError, TypeError):
            self.send_error(502, "Local model unavailable")
        finally:
            client.close()


def open_window(url):
    if os.name == "nt":
        for root in ("ProgramFiles(x86)", "ProgramFiles", "LocalAppData"):
            for app in ("Microsoft/Edge/Application/msedge.exe", "Google/Chrome/Application/chrome.exe"):
                exe = Path(os.environ.get(root, "")) / app
                if exe.is_file():
                    subprocess.Popen([str(exe), "--app=" + url])
                    return
    webbrowser.open(url)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--no-open", action="store_true")
    args = parser.parse_args()
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Studio)
    except OSError as exc:
        if not args.no_open:
            try:
                with urlopen(f"http://127.0.0.1:{PORT}/", timeout=2) as page:
                    if b"<title>Vesper Studio</title>" in page.read(8192):
                        open_window(f"http://127.0.0.1:{PORT}/")
                        sys.exit(0)
            except OSError:
                pass
        raise SystemExit(f"Cannot open port {PORT}. Close the previous launcher and retry. {exc}")
    with server:
        address = f"http://127.0.0.1:{PORT}"
        print(f"Vesper Studio · {address}  (Ctrl+C to stop)", flush=True)
        if not args.no_open:
            open_window(address)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
