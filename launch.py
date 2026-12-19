"""Trela Studio. Run with Python 3.9+ on Windows, macOS or Linux."""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import http.client
import json
import mimetypes
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import webbrowser
from urllib.parse import quote, urlencode, parse_qs, urlsplit
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, Request, build_opener, urlopen
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = Path(__file__).resolve().parent
PUBLIC = {"index.html", "style.css", "app.js", "model.js", "vendor/creative-tools.js", "vendor/fuse.js", "oss.js", "media.js", "copilot.js", "toolbox.js","schedule.js","planner.js","dayview.js","book.js","radial.js","notelab.js","pdf-reader.js","home.js","vendor/pdf.min.mjs","vendor/pdf.worker.min.mjs"}
PORT = 48731
for _ext, _kind in ((".wasm", "application/wasm"), (".task", "application/octet-stream"), (".js", "text/javascript"), (".mjs", "text/javascript"), (".css", "text/css"), (".html", "text/html")):
    mimetypes.add_type(_kind, _ext)  # the Windows registry can map these to text/plain, which nosniff then blocks
PUBLIC.update({"outings.js", "alerts.js", "trace.js", "pantip.js", "pinterest.js", "enigma.js", "keys.js", "incidents.js", "starter-python.js", "mood.js", "vendor/exifr.js", "ink.js", "vendor/perfect-freehand.js", "hands.js"})
# Hand control: fetched by fetch_hands.py at release time, so they can be missing in a checkout.
PUBLIC.update("vendor/mediapipe/" + n for n in ("vision_bundle.mjs", "vision_wasm_internal.js", "vision_wasm_internal.wasm", "gesture_recognizer.task"))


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
        if len(rows) >= 24:
            return
        if isinstance(node, list):
            for child in node:
                visit(child)
        elif isinstance(node, dict):
            video = node.get("videoRenderer", {})
            key = video.get("videoId", "")
            text = lambda name: video.get(name, {}).get("simpleText") or "".join(run.get("text", "") for run in video.get(name, {}).get("runs", []))
            title = text("title")
            if re.fullmatch(r"[\w-]{11}", key, re.ASCII) and title and key not in seen:
                seen.add(key)
                rows.append({"id": key, "title": title, "channel": text("ownerText"), "duration": text("lengthText"),
                             "views": text("shortViewCountText") or text("viewCountText"), "published": text("publishedTimeText")})
            for child in node.values():
                visit(child)
    if "contents" not in data:
        raise ValueError("Search unavailable")
    visit(data["contents"])
    return rows


MEDIA = {}
MEDIA_LOCK = threading.Lock()


def media_source(fmt):
    """Register a googlevideo URL behind an unguessable local path; the browser never sees or chooses upstream URLs."""
    key = secrets.token_urlsafe(16)
    headers = {k: v for k, v in (fmt.get("http_headers") or {}).items() if isinstance(k, str) and isinstance(v, str)}
    with MEDIA_LOCK:
        MEDIA[key] = (fmt["url"], headers)
        while len(MEDIA) > 400:
            MEDIA.pop(next(iter(MEDIA)))
    return "/api/media/" + key


def pick_streams(info):
    """DASH MP4 video renditions up to 1080p, the best AAC track and a muxed fallback, like NewPipe's separate-stream playback."""
    def usable(f):
        url = urlsplit(f.get("url") or "")
        return f.get("protocol") == "https" and url.scheme == "https" and (url.hostname or "").endswith(".googlevideo.com")
    formats = [f for f in info.get("formats") or [] if usable(f)]
    video = {}
    for f in formats:
        height = f.get("height") or 0
        if f.get("ext") == "mp4" and str(f.get("vcodec")).startswith("avc1") and f.get("acodec") == "none" and 0 < height <= 1080:
            if (f.get("tbr") or 0) >= (video.get(height, {}).get("tbr") or 0):
                video[height] = f
    audio = max((f for f in formats if f.get("ext") == "m4a" and str(f.get("acodec")).startswith("mp4a") and f.get("vcodec") == "none"),
                key=lambda f: (f.get("language_preference") or 0, "drc" not in str(f.get("format_id")), f.get("abr") or 0), default=None)
    muxed = next((f for f in reversed(formats) if f.get("ext") == "mp4" and f.get("vcodec") not in (None, "none") and f.get("acodec") not in (None, "none")), None)
    if not muxed and not (video and audio):
        raise ValueError("No playable stream")
    return {
        "title": info.get("title") or "", "channel": info.get("channel") or info.get("uploader") or "", "duration": info.get("duration"),
        "video": [{"src": media_source(f), "height": h, "fps": f.get("fps"), "type": f'video/mp4; codecs="{f["vcodec"]}"'}
                  for h, f in sorted(video.items(), reverse=True)] if audio else [],
        "audio": audio and {"src": media_source(audio), "type": f'audio/mp4; codecs="{audio["acodec"]}"'},
        "muxed": muxed and media_source(muxed),
    }


def wiki_summary(query, lang):
    """Best-matching Wikipedia article's intro as plain text, or None."""
    url = f"https://{lang}.wikipedia.org/w/api.php?" + urlencode({
        "action": "query", "format": "json", "formatversion": 2, "redirects": 1,
        "generator": "search", "gsrsearch": query, "gsrlimit": 1,
        "prop": "extracts|info", "exintro": 1, "explaintext": 1, "inprop": "url"})
    with urlopen(Request(url, headers={"User-Agent": "TrelaStudio/0.7 (local desktop app)"}), timeout=8) as response:
        pages = json.loads(response.read(1_000_000)).get("query", {}).get("pages", [])
    if not pages:
        return None
    page = pages[0]
    return {"title": page["title"], "extract": page.get("extract", "")[:4000], "url": page["fullurl"]}


# VoiceStudio (OpenAI-compatible /v1/audio/*) on this machine; empty means the browser's own speech APIs.
VOICESTUDIO = ""


def voice_call(path, body=None, content_type="application/json", limit=10_000_000, timeout=60):
    """Call the local VoiceStudio API; returns (bytes, content type)."""
    headers = {"Content-Type": content_type} if body is not None else {}
    with urlopen(Request(VOICESTUDIO + path, data=body, headers=headers), timeout=timeout) as response:
        data = response.read(limit + 1)
        if len(data) > limit:
            raise ValueError("VoiceStudio reply too large")
        return data, response.headers.get("Content-Type", "")


def voice_engines(family):
    """VoiceStudio's active model and each model's availability ("tts" or "asr"); None if it does not say."""
    try:
        data = json.loads(voice_call("/engines/" + family, timeout=5, limit=2_000_000)[0])
        return {"active": data.get("active"), "engines": [
            {"id": e["id"], "name": e.get("display_name") or e["id"], "available": bool(e.get("available")),
             "reason": e.get("reason") or "", "device": e.get("effective_device") or ""} for e in data["backends"]]}
    except (OSError, KeyError, TypeError, ValueError, AttributeError, http.client.HTTPException):
        return None


def multipart(fields, audio, kind):
    """Encode a transcription upload without third-party packages."""
    boundary = secrets.token_hex(16)
    parts = [f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields.items()]
    parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="voice.webm"\r\n'
                 f"Content-Type: {kind}\r\n\r\n".encode() + audio + f"\r\n--{boundary}--\r\n".encode())
    return b"".join(parts), "multipart/form-data; boundary=" + boundary


def fetch_url(url, limit=2_000_000):
    with urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "Accept": "application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.8"}), timeout=10) as response:
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError("Response too large")
    return data


def youtube_feed(channel):
    """Latest uploads (Atom) of a channel id, or of an @handle looked up on its channel page."""
    if not re.fullmatch(r"UC[\w-]{22}", channel):
        page = fetch_url("https://www.youtube.com/" + quote(channel, safe="@"), 5_000_000).decode("utf-8", "replace")
        found = re.search(r'<link rel="canonical" href="https://www\.youtube\.com/channel/(UC[\w-]{22})"', page)
        if not found:
            raise LookupError(channel)
        channel = found[1]
    return fetch_url("https://www.youtube.com/feeds/videos.xml?channel_id=" + channel)


class KeepRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None  # judge the site's first answer, as Sherlock does for its response_url sites


NO_REDIRECT = build_opener(KeepRedirect)
# Sherlock's fingerprints of bot-check pages (Cloudflare, AWS WAF, PerimeterX): such answers prove nothing.
WAF_MARKS = ("body.no-js .challenge-running{display:none}", '<span id="challenge-error-text">',
             "AwsWafIntegration.forceRefreshToken", '"perimeterxIdentifiers"')


def trace_sites(username):
    """Sherlock's site list (vendor/sherlock-data.json) without adult sites and sites that refuse this name."""
    sites = json.loads((ROOT / "vendor" / "sherlock-data.json").read_text(encoding="utf-8"))
    return {name: site for name, site in sites.items() if isinstance(site, dict) and not site.get("isNSFW")
            and not (site.get("regexCheck") and re.search(site["regexCheck"], username) is None)}


def fill(value, username):
    """Sherlock's interpolate_string: put the username into every string of a URL or payload."""
    if isinstance(value, str):
        return value.replace("{}", username)
    if isinstance(value, dict):
        return {key: fill(item, username) for key, item in value.items()}
    return [fill(item, username) for item in value] if isinstance(value, list) else value


def trace_site(site, username):
    """One site check with Sherlock's rules (sherlock_project/sherlock.py), stdlib only: found, absent or error."""
    kinds = site["errorType"] if isinstance(site["errorType"], list) else [site["errorType"]]
    method = site.get("request_method") or ("HEAD" if kinds == ["status_code"] else "GET")
    body = json.dumps(fill(site["request_payload"], username)).encode() if "request_payload" in site else None
    headers = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64; rv:129.0) Gecko/20100101 Firefox/129.0",
               **({"Content-Type": "application/json"} if body else {}), **site.get("headers", {})}
    request = Request(fill(site.get("urlProbe") or site["url"], username), data=body, headers=headers, method=method)
    try:
        with (NO_REDIRECT.open if "response_url" in kinds else urlopen)(request, timeout=10) as response:
            status, text = response.status, response.read(1_000_000).decode("utf-8", "replace")
    except HTTPError as error:
        status, text = error.code, error.read(1_000_000).decode("utf-8", "replace")
    except (OSError, ValueError, http.client.HTTPException):
        return "error"
    if any(mark in text for mark in WAF_MARKS):
        return "error"
    errors = site.get("errorMsg") or []
    if "message" in kinds and any(e in text for e in ([errors] if isinstance(errors, str) else errors)):
        return "absent"
    codes = site.get("errorCode") or []
    if "status_code" in kinds and (status in ([codes] if isinstance(codes, int) else codes) or not 200 <= status < 300):
        return "absent"
    if "response_url" in kinds and not 200 <= status < 300:
        return "absent"
    return "found"


NEWS_FEEDS = {  # keep in step with `sources` in home.js: api/news/<tab><index>
    'api/news/th0': 'https://www.thairath.co.th/rss/news',
    'api/news/th1': 'https://www.matichon.co.th/region/feed',
    'api/news/world0': 'https://feeds.bbci.co.uk/news/world/rss.xml',
    'api/news/world1': 'https://www.theguardian.com/world/rss',
    'api/news/world2': 'https://www.aljazeera.com/xml/rss/all.xml',
    'api/news/world3': 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en',
    'api/news/kr0': 'https://en.yna.co.kr/RSS/national.xml',
    'api/news/kr1': 'https://www.koreatimes.co.kr/www/rss/nation.xml',
    'api/news/kr2': 'https://world.kbs.co.kr/rss/rss_news.htm?lang=e',
    'api/news/jp0': 'https://japantoday.com/feed',
    'api/news/jp1': 'https://www.japantimes.co.jp/feed/',
    'api/news/jp2': 'https://english.kyodonews.net/rss/all.xml',
    'api/news/fin0': 'https://www.cnbc.com/id/100003114/device/rss/rss.html',
    'api/news/fin1': 'https://feeds.content.dowjones.io/public/rss/mw_topstories',
    'api/news/fin2': 'https://finance.yahoo.com/news/rssindex',
    'api/news/fin3': 'https://www.theguardian.com/uk/business/rss',
    'api/news/fin4': 'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-US&gl=US&ceid=US:en',
    'api/news/nj0': 'https://news.google.com/rss/search?q=NewJeans&hl=en-US&gl=US&ceid=US:en',
    'api/news/nj1': 'https://news.google.com/rss/search?q=NewJeans&hl=th&gl=TH&ceid=TH:th',
    'api/news/nj2': 'https://news.google.com/rss/search?q=%EB%89%B4%EC%A7%84%EC%8A%A4&hl=ko&gl=KR&ceid=KR:ko',
    'api/news/nj3': 'https://news.google.com/rss/search?q=NewJeans&hl=ja&gl=JP&ceid=JP:ja',
    # เหตุด่วน: keep in step with INC_DIRECT in incidents.js
    'api/news/inc0': 'https://news.google.com/rss/search?q=' + quote('อุบัติเหตุ OR อาชญากรรม OR คนร้าย OR รวบตัว') + '&hl=th&gl=TH&ceid=TH:th',
    'api/news/inc1': 'https://news.google.com/rss/search?q=' + quote('น้ำท่วม OR ไฟไหม้ OR แผ่นดินไหว OR ดินถล่ม OR พายุ') + '&hl=th&gl=TH&ceid=TH:th',
    'api/news/inc2': 'https://news.google.com/rss/search?q=' + quote('ประกาศจับ OR รางวัลนำจับ OR ประกาศตามตัว OR ช่วยตามหา OR ประกาศตามหา') + '&hl=th&gl=TH&ceid=TH:th',
    'api/news/quake': 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson',
    'api/news/gdacs': 'https://www.gdacs.org/xml/rss.xml',
}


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
        if self.valid_host() and clip and self.headers.get("X-Trela") == "view":
            try:
                result = subprocess.run(
                    [sys.executable, "-m", "yt_dlp", "--ignore-config", "--no-playlist",
                     "--no-warnings", "--age-limit", "13", "--socket-timeout", "8", "-J",
                     "https://www.youtube.com/watch?v=" + clip[1]],
                    env={**os.environ, "PYTHONPATH": str(ROOT / "yt-dlp-runtime.whl")},
                    capture_output=True, text=True, timeout=30, check=True)
                self.send_bytes(200, json.dumps(pick_streams(json.loads(result.stdout))).encode(), "application/json")
            except (ValueError, TypeError, AttributeError, OSError, subprocess.SubprocessError):
                self.send_error(502, "Direct video unavailable")
            return
        media = re.fullmatch(r"api/media/([\w-]{22})", name)
        if self.valid_host() and media:
            self.proxy_media(media[1])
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
        if self.valid_host() and urlsplit(self.path).path == "/api/wiki" and self.headers.get("X-Trela") == "wiki":
            query = parse_qs(urlsplit(self.path).query)
            text, lang = query.get("q", [""])[0].strip(), query.get("lang", ["en"])[0]
            if not 0 < len(text) <= 200 or lang not in ("th", "en"):
                self.send_error(400)
                return
            try:
                result = wiki_summary(text, lang)
            except (OSError, ValueError, KeyError, TypeError, AttributeError, http.client.HTTPException):
                self.send_error(502, "Wikipedia unavailable")
                return
            if result is None:
                self.send_error(404, "No article found")
                return
            self.send_bytes(200, json.dumps(result).encode(), "application/json")
            return
        if self.valid_host() and name == "api/voice":
            try:
                ready = bool(VOICESTUDIO) and voice_call("/health", timeout=2) is not None
            except (OSError, ValueError, http.client.HTTPException):
                ready = False
            self.send_bytes(200, json.dumps({"voicestudio": ready}).encode(), "application/json")
            return
        if self.valid_host() and name == "api/voice/voices" and VOICESTUDIO:
            try:
                listed = json.loads(voice_call("/v1/audio/voices", timeout=5, limit=1_000_000)[0])["voices"]
                profiles = [{"id": v["voice_id"], "name": v["name"], "language": v.get("language") or ""}
                            for v in listed if v.get("type") == "profile"]
                info = {"voices": profiles, "tts": voice_engines("tts"), "asr": voice_engines("asr")}
                self.send_bytes(200, json.dumps(info).encode(), "application/json")
            except (OSError, KeyError, TypeError, ValueError, AttributeError, http.client.HTTPException):
                self.send_error(502, "VoiceStudio unavailable")
            return
        if self.valid_host() and name in NEWS_FEEDS:
            try:
                self.send_bytes(200, fetch_url(NEWS_FEEDS[name]), "application/xml")
            except (OSError, ValueError, http.client.HTTPException):
                self.send_error(502, "Feed unavailable")
            return
        if not self.valid_host() or name not in PUBLIC or not (ROOT / name).is_file():
            self.send_error(404)
            return
        self.send_bytes(200, (ROOT / name).read_bytes(), mimetypes.guess_type(name)[0] or "text/javascript")

    def proxy_media(self, key):
        """Forward byte ranges from googlevideo so one <video> can stream video and audio through MediaSource."""
        with MEDIA_LOCK:
            source = MEDIA.get(key)
        span = self.headers.get("Range")
        if not source or (span and not re.fullmatch(r"bytes=\d+-\d*", span)):
            self.send_error(404 if not source else 416)
            return
        url, headers = source
        try:
            upstream = urlopen(Request(url, headers={**headers, **({"Range": span} if span else {})}), timeout=20)
        except (OSError, http.client.HTTPException):
            self.send_error(502, "Stream unavailable")
            return
        with upstream:
            self.send_response(upstream.status)
            kind = upstream.headers.get("Content-Type", "")
            self.send_header("Content-Type", kind if kind.startswith(("video/", "audio/")) else "application/octet-stream")
            for header in ("Content-Length", "Content-Range", "Accept-Ranges"):
                if upstream.headers.get(header):
                    self.send_header(header, upstream.headers[header])
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            try:
                shutil.copyfileobj(upstream, self.wfile, 256 * 1024)
            except (OSError, http.client.HTTPException):
                pass  # the player aborted this range after a seek or quality change

    def do_POST(self):
        origin = f"http://127.0.0.1:{self.server.server_port}"
        if not self.valid_host() or self.headers.get("Origin") != origin:
            self.send_error(403)
            return
        if self.path == "/api/karakeep":
            return self.bookmark()
        if self.path.startswith("/api/pdf2zh/"):
            return self.translate_pdf()
        if self.path == "/api/open":
            self.open_link()
            return
        if self.path in ("/api/voice/speech", "/api/voice/transcribe"):
            self.voice(self.path.rsplit("/", 1)[1])
            return
        if self.path == "/api/trace/username":
            self.trace()
            return
        if self.path in ("/api/alerts/youtube", "/api/alerts/calendar"):
            self.alerts(self.path.rsplit("/", 1)[1])
            return
        if self.path == "/api/launch-key":
            self.launch_key()
            return
        if self.path == "/api/pin-window":
            self.pin_window()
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

    def bookmark(self):
        base = os.getenv("KARAKEEP_URL", "").strip().rstrip("/")
        key = os.getenv("KARAKEEP_API_KEY", "").strip()
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 8192 or self.headers.get_content_type() != "application/json":
                raise ValueError
            data = json.loads(self.rfile.read(size))
            url = data.get("url") if isinstance(data, dict) else None
            if not isinstance(url, str) or not url.startswith("https://") or "\\" in url or any(c.isspace() for c in url):
                raise ValueError
            link = urlsplit(url)
            if not link.hostname or link.username is not None:
                raise ValueError
        except ValueError:
            return self.send_error(400)
        try:
            server = urlsplit(base)
            local = server.scheme == "http" and server.hostname in ("127.0.0.1", "localhost", "::1")
            if not key or not server.hostname or server.username is not None or server.query or server.fragment or (
                    server.scheme != "https" and not local):
                return self.send_error(503)
            request = Request(base + "/api/v1/bookmarks", json.dumps({"type": "link", "url": url}).encode(),
                              {"Authorization": "Bearer " + key, "Content-Type": "application/json"})
            with NO_REDIRECT.open(request, timeout=15) as response:
                result = json.loads(response.read(1_000_000))
                if not isinstance(result, dict) or not result.get("id"):
                    raise ValueError
        except (OSError, ValueError, http.client.HTTPException):
            return self.send_error(502)
        self.send_bytes(200, b"{}", "application/json")

    def translate_pdf(self):
        langs = {"en", "th", "ja", "zh", "fr", "de", "es"}
        parts = self.path.split("/")[3:]
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if len(parts) != 2 or len(set(parts)) != 2 or not set(parts) <= langs:
                raise ValueError
            if not 0 < size <= 32 * 1024**2 or self.headers.get_content_type() != "application/pdf":
                raise ValueError
            data = self.rfile.read(size)
            if len(data) != size or not data.startswith(b"%PDF-"):
                raise ValueError
        except ValueError:
            return self.send_error(400)
        cli = shutil.which("pdf2zh")
        if not cli:
            return self.send_error(503)
        try:
            with tempfile.TemporaryDirectory() as folder:
                path = Path(folder) / "source.pdf"
                path.write_bytes(data)
                subprocess.run([cli, str(path), "-li", parts[0], "-lo", parts[1], "-s", "google", "-o", folder],
                               cwd=folder, check=True, timeout=900, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                output = path.with_name("source-mono.pdf")
                if output.stat().st_size > 96 * 1024**2:
                    raise ValueError
                result = output.read_bytes()
                if not result.startswith(b"%PDF-"):
                    raise ValueError
        except (OSError, ValueError, subprocess.SubprocessError):
            return self.send_error(502)
        self.send_bytes(200, result, "application/pdf")

    def open_link(self):
        """Open a web or YouTube link in the system browser, outside the studio window."""
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 4096 or self.headers.get_content_type() != "application/json":
                raise ValueError()
            url = json.loads(self.rfile.read(size))["url"]
            if not isinstance(url, str) or len(url) > 2048:
                raise ValueError()
            parts = urlsplit(url)
            if parts.scheme not in ("http", "https") or not parts.hostname:
                raise ValueError()
        except (KeyError, TypeError, ValueError):
            self.send_error(400)
            return
        webbrowser.open(url)
        self.send_bytes(200, b'{"opened":true}', "application/json")

    def launch_key(self):
        """Ctrl+Alt+key starts Trela from anywhere in Windows: a Start Menu shortcut with that hotkey (or none)."""
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 100 or self.headers.get_content_type() != "application/json":
                raise ValueError()
            key = json.loads(self.rfile.read(size))["key"]
            if not isinstance(key, str) or not re.fullmatch(r"[A-Z0-9]?", key):
                raise ValueError()
        except (KeyError, TypeError, ValueError):
            self.send_error(400)
            return
        vbs = ROOT / "Trela Studio.vbs"
        if sys.platform != "win32" or not vbs.is_file():
            self.send_error(501, "Windows release only")
            return
        lnk = Path(os.environ.get("APPDATA", "")) / "Microsoft/Windows/Start Menu/Programs/Trela Studio.lnk"
        try:
            lnk.with_name("Vesper Studio.lnk").unlink(missing_ok=True)  # the shortcut from before the rename would hold the same hotkey
            if not key:
                lnk.unlink(missing_ok=True)
            else:
                # Values go in through the environment so a folder name can never become PowerShell code.
                script = ("$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:TRELA_LNK);$s.TargetPath=$env:TRELA_WSCRIPT;"
                          "$s.Arguments='\"'+$env:TRELA_VBS+'\"';$s.WorkingDirectory=$env:TRELA_ROOT;$s.Hotkey=$env:TRELA_HOTKEY;$s.Save()")
                subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", script], check=True, timeout=30,
                               creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                               env={**os.environ, "TRELA_LNK": str(lnk), "TRELA_VBS": str(vbs), "TRELA_ROOT": str(ROOT),
                                    "TRELA_WSCRIPT": str(Path(os.environ.get("SystemRoot", r"C:\Windows")) / "System32/wscript.exe"),
                                    "TRELA_HOTKEY": "CTRL+ALT+" + key})
        except (OSError, subprocess.SubprocessError):
            self.send_error(502, "Shortcut not saved")
            return
        self.send_bytes(200, json.dumps({"key": key}).encode(), "application/json")

    def pin_window(self):
        """A small Chrome app window on Pinterest: search results for q, or your home feed when q is empty."""
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 1024 or self.headers.get_content_type() != "application/json":
                raise ValueError()
            q = json.loads(self.rfile.read(size))["q"]
            if not isinstance(q, str) or len(q) > 200:
                raise ValueError()
        except (KeyError, TypeError, ValueError):
            self.send_error(400)
            return
        q = q.strip()
        url = "https://www.pinterest.com/search/pins/?q=" + quote(q, safe="") if q else "https://www.pinterest.com/"
        for root in ("ProgramFiles", "ProgramFiles(x86)", "LocalAppData"):
            exe = Path(os.environ.get(root) or "/nonexistent") / "Google/Chrome/Application/chrome.exe"
            if exe.is_file():
                # Chrome's own default profile, so the window shares your Pinterest login in Chrome.
                subprocess.Popen([str(exe), "--app=" + url, "--window-size=480,820"])
                self.send_bytes(200, b'{"opened":true}', "application/json")
                return
        self.send_error(501, "Chrome not found")

    def trace(self):
        """Stream one JSON line per site as each check finishes, so the page shows progress live."""
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 1024 or self.headers.get_content_type() != "application/json":
                raise ValueError()
            username = json.loads(self.rfile.read(size))["username"]
            if not isinstance(username, str) or not re.fullmatch(r"[A-Za-z0-9._-]{1,50}", username):
                raise ValueError()
        except (KeyError, TypeError, ValueError):
            self.send_error(400)
            return
        sites = trace_sites(username)
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        send = lambda row: (self.wfile.write((json.dumps(row) + "\n").encode()), self.wfile.flush())
        with ThreadPoolExecutor(max_workers=20) as pool:
            jobs = {pool.submit(trace_site, site, username): name for name, site in sites.items()}
            try:
                send({"total": len(jobs)})
                for job in as_completed(jobs):
                    name = jobs[job]
                    send({"site": name, "url": sites[name]["url"].replace("{}", username), "status": job.result()})
            except OSError:
                pool.shutdown(cancel_futures=True)  # the page stopped the scan

    def alerts(self, kind):
        """Alert sources fetched for the app: a YouTube channel feed or a Google Calendar secret iCal address.
        POST keeps the calendar's secret address out of the request log."""
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 4096 or self.headers.get_content_type() != "application/json":
                raise ValueError()
            data = json.loads(self.rfile.read(size))
            if kind == "youtube":
                channel = data["channel"]
                if not isinstance(channel, str) or not re.fullmatch(r"UC[\w-]{22}|@[^\s/?#&%\\]{3,100}", channel):
                    raise ValueError()
            else:
                url = data["url"]
                parts = urlsplit(url) if isinstance(url, str) and len(url) <= 2048 else None
                if not parts or parts.scheme != "https" or parts.netloc != "calendar.google.com" \
                        or not parts.path.startswith("/calendar/ical/") or not parts.path.endswith(".ics"):
                    raise ValueError()
        except (KeyError, TypeError, ValueError, AttributeError):
            self.send_error(400)
            return
        try:
            if kind == "youtube":
                self.send_bytes(200, youtube_feed(channel), "application/xml")
            else:
                self.send_bytes(200, fetch_url(url, 5_000_000), "text/calendar; charset=utf-8")
        except LookupError:
            self.send_error(404, "Channel not found")
        except (OSError, ValueError, http.client.HTTPException):
            self.send_error(502, "Source unavailable")

    def voice(self, task):
        """Speech through VoiceStudio: text -> audio (speech) or recorded audio -> text (transcribe)."""
        try:
            size = int(self.headers.get("Content-Length", "0"))
            kind = self.headers.get_content_type()
            if not VOICESTUDIO or not 0 < size <= 10_000_000:
                raise ValueError()
            if task == "speech":
                data = json.loads(self.rfile.read(size)) if kind == "application/json" and size <= 20000 else {}
                text, voice = data["text"], data.get("voice") or "default"
                if not isinstance(text, str) or not 0 < len(text) <= 4096 or not isinstance(voice, str) or len(voice) > 100:
                    raise ValueError()
                lang = "th" if re.search("[\u0e00-\u0e7f]", text) else "en"
                request = json.dumps({"model": "tts-1", "input": text, "voice": voice, "response_format": "mp3", "language": lang}).encode()
            else:
                if not kind.startswith("audio/"):
                    raise ValueError()
                request, upload = multipart({"model": "whisper-1", "response_format": "json"}, self.rfile.read(size), kind)
        except (KeyError, TypeError, ValueError, AttributeError):
            self.send_error(400)
            return
        try:
            if task == "speech":
                audio, _ = voice_call("/v1/audio/speech", request)
                self.send_bytes(200, audio, "audio/mpeg")
            else:
                reply, _ = voice_call("/v1/audio/transcriptions", request, upload, limit=1_000_000)
                text = json.loads(reply)["text"]
                if not isinstance(text, str):
                    raise ValueError()
                self.send_bytes(200, json.dumps({"text": text.strip()}).encode(), "application/json")
        except (OSError, KeyError, TypeError, ValueError, http.client.HTTPException):
            self.send_error(502, "VoiceStudio unavailable")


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
    parser.add_argument("--voicestudio", default=os.environ.get("VOICESTUDIO_URL", ""),
                        help="VoiceStudio API on this machine, e.g. http://127.0.0.1:PORT")
    args = parser.parse_args()
    if args.voicestudio:
        parts = urlsplit(args.voicestudio)
        if parts.scheme != "http" or parts.hostname not in ("127.0.0.1", "localhost") or not parts.port:
            raise SystemExit("--voicestudio must be http://127.0.0.1:PORT (VoiceStudio skips authentication only on loopback)")
        VOICESTUDIO = args.voicestudio.rstrip("/")
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Studio)
    except OSError as exc:
        if not args.no_open:
            try:
                with urlopen(f"http://127.0.0.1:{PORT}/", timeout=2) as page:
                    if b"<title>Trela Studio</title>" in page.read(8192):
                        open_window(f"http://127.0.0.1:{PORT}/")
                        sys.exit(0)
            except OSError:
                pass
        raise SystemExit(f"Cannot open port {PORT}. Close the previous launcher and retry. {exc}")
    with server:
        address = f"http://127.0.0.1:{PORT}"
        print(f"Trela Studio · {address}  (Ctrl+C to stop)", flush=True)
        if not args.no_open:
            open_window(address)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
