import io
import tempfile
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
import unittest.mock
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import launch
from launch import Studio, pick_streams, MEDIA


class Request:
    def __init__(self, data):
        self.input = io.BytesIO(data)
        self.output = io.BytesIO()

    def makefile(self, *args):
        return self.input

    def sendall(self, data):
        self.output.write(data)


class LauncherTest(unittest.TestCase):
    def request(self, method="GET", path="/", host="127.0.0.1:48731", origin="", data=None, extra="", mime="application/json", raw=None):
        body = raw if raw is not None else json.dumps(data).encode() if data is not None else b""
        headers = (f"{method} {path} HTTP/1.0\r\nHost: {host}\r\nOrigin: {origin}\r\n{extra}"
                   f"Content-Type: {mime}\r\nContent-Length: {len(body)}\r\n\r\n")
        connection = Request(headers.encode() + body)
        with patch.object(Studio, "log_message"):
            Studio(connection, ("127.0.0.1", 10000), SimpleNamespace(server_port=48731))
        return connection.output.getvalue()

    @patch.dict(launch.os.environ, KARAKEEP_URL="https://keep.example", KARAKEEP_API_KEY="test-key")
    @patch.object(launch.NO_REDIRECT, "open")
    def test_karakeep(self, send):
        def post(url):
            return self.request("POST", "/api/karakeep", origin="http://127.0.0.1:48731", data={"url": url})
        self.assertIn(b"400", post("file:///secret").splitlines()[0])
        send.assert_not_called()
        send.return_value = io.BytesIO(b'{"id":"123"}')
        self.assertIn(b"200 OK", post("https://example.org/"))
        req = send.call_args.args[0]
        self.assertEqual(req.full_url, "https://keep.example/api/v1/bookmarks")
        self.assertEqual(req.get_header("Authorization"), "Bearer test-key")
        self.assertEqual(json.loads(req.data), {"type": "link", "url": "https://example.org/"})

    @patch("launch.shutil.which", return_value="pdf2zh")
    @patch("launch.subprocess.run")
    def test_pdf2zh(self, run, which):
        def translate(args, **kwargs):
            self.assertEqual(args[2:8], ["-li", "en", "-lo", "th", "-s", "google"])
            path = Path(args[1])
            self.assertEqual(path.read_bytes(), b"%PDF-test")
            path.with_name("source-mono.pdf").write_bytes(b"%PDF-translated")
        run.side_effect = translate
        def post(pair):
            return self.request("POST", "/api/pdf2zh/" + pair, origin="http://127.0.0.1:48731",
                                mime="application/pdf", raw=b"%PDF-test")
        self.assertIn(b"400", post("en/--debug").splitlines()[0])
        run.assert_not_called()
        self.assertTrue(post("en/th").endswith(b"%PDF-translated"))
        self.assertFalse(Path(run.call_args.kwargs["cwd"]).exists())

    def test_serves_only_app_assets(self):
        for path in ["/", "/app.js", "/model.js", "/style.css"]:
            self.assertIn(b"200 OK", self.request(path=path).splitlines()[0])
        self.assertIn(b"Content-Type: text/javascript", self.request(path="/app.js"))
        self.assertIn(b"Content-Type: text/javascript", self.request(path="/vendor/pdf.min.mjs"))
        for path in ["/../launch.py", "/.git/config"]:
            self.assertIn(b"404", self.request(path=path).splitlines()[0])
        self.assertIn(b"404", self.request(host="unknown.example").splitlines()[0])

    @patch("launch.http.client.HTTPConnection")
    def test_model_boundary(self, client):
        args = dict(method="POST", path="/api/local-draft", data={"model":"sample", "prompt":"Make a plan."})
        self.assertIn(b"403", self.request(origin="https://unknown.example", **args).splitlines()[0])
        client.assert_not_called()
        args["origin"] = "http://127.0.0.1:48731"
        reply = client.return_value.getresponse.return_value
        reply.status = 200
        reply.read.return_value = b'{"response":"First draft"}'
        self.assertIn(b'{"text": "First draft"}', self.request(**args))
        client.assert_called_with("127.0.0.1", 11434, timeout=90)
        args["data"]["model"] = "bad name!"
        self.assertIn(b"400", self.request(**args).splitlines()[0])

    def test_pick_streams_prefers_dash_mp4(self):
        g = "https://rr1---sn.googlevideo.com/videoplayback?itag="
        fmt = lambda i, **kw: {"format_id": i, "url": g + i, "protocol": "https", "http_headers": {"User-Agent": "client " + i}, **kw}
        video = lambda i, h, tbr, **kw: fmt(i, ext="mp4", vcodec="avc1.640028", acodec="none", height=h, tbr=tbr, fps=30, **kw)
        audio = lambda i, abr: fmt(i, ext="m4a", vcodec="none", acodec="mp4a.40.2", abr=abr)
        info = {"title": "Clip", "channel": "Ch", "duration": 40, "formats": [
            fmt("18", ext="mp4", vcodec="avc1.42001E", acodec="mp4a.40.2", height=360),
            video("136", 720, 1500), video("137", 1080, 2500), video("137b", 1080, 4000), video("264", 1440, 9000),
            fmt("248", ext="webm", vcodec="vp9", acodec="none", height=1080),
            dict(video("299", 1080, 9999), url="https://evil.example/v"), dict(video("300", 720, 9999), protocol="m3u8_native"),
            audio("140", 129), audio("140-drc", 130)]}
        out = pick_streams(info)
        self.assertEqual([v["height"] for v in out["video"]], [1080, 720])
        self.assertEqual(out["video"][0]["type"], 'video/mp4; codecs="avc1.640028"')
        key = lambda src: src.rsplit("/", 1)[1]
        self.assertEqual(MEDIA[key(out["video"][0]["src"])], (g + "137b", {"User-Agent": "client 137b"}))
        self.assertEqual(MEDIA[key(out["audio"]["src"])][0], g + "140")
        self.assertEqual(MEDIA[key(out["muxed"])][0], g + "18")
        self.assertEqual((out["title"], out["channel"], out["duration"]), ("Clip", "Ch", 40))
        with self.assertRaises(ValueError):
            pick_streams({"formats": [audio("140", 129)]})

    @patch("launch.urlopen")
    def test_media_proxy_forwards_ranges_only_for_known_keys(self, urlopen):
        src = launch.media_source({"url": "https://rr1---sn.googlevideo.com/videoplayback", "http_headers": {"User-Agent": "yt"}})
        self.assertIn(b"404", self.request(path="/api/media/" + "x" * 22).splitlines()[0])
        self.assertIn(b"416", self.request(path=src, extra="Range: bytes=5-2,9-\r\n").splitlines()[0])
        urlopen.assert_not_called()
        upstream = urlopen.return_value.__enter__.return_value = urlopen.return_value
        upstream.status = 206
        upstream.headers = {"Content-Type": "video/mp4", "Content-Range": "bytes 0-3/10", "Content-Length": "4"}
        upstream.read.side_effect = [b"abcd", b""]
        reply = self.request(path=src, extra="Range: bytes=0-3\r\n")
        self.assertIn(b"206", reply.splitlines()[0])
        self.assertIn(b"Content-Range: bytes 0-3/10", reply)
        self.assertTrue(reply.endswith(b"\r\n\r\nabcd"))
        sent = urlopen.call_args[0][0]
        self.assertEqual((sent.full_url, sent.get_header("Range"), sent.get_header("User-agent")),
                         ("https://rr1---sn.googlevideo.com/videoplayback", "bytes=0-3", "yt"))

    @patch("launch.urlopen")
    def test_wiki_summary_endpoint(self, urlopen):
        wiki = "X-Trela: wiki\r\n"
        self.assertIn(b"404", self.request(path="/api/wiki?q=cat&lang=en").splitlines()[0])
        self.assertIn(b"400", self.request(path="/api/wiki?q=cat&lang=fr", extra=wiki).splitlines()[0])
        urlopen.assert_not_called()
        page = urlopen.return_value.__enter__.return_value
        page.read.return_value = json.dumps({"query": {"pages": [{"title": "แมว", "extract": "แมวเป็นสัตว์เลี้ยง",
                                                                  "fullurl": "https://th.wikipedia.org/wiki/แมว"}]}}).encode()
        reply = self.request(path="/api/wiki?q=%E0%B9%81%E0%B8%A1%E0%B8%A7&lang=th", extra=wiki)
        self.assertEqual(json.loads(reply.split(b"\r\n\r\n", 1)[1])["title"], "แมว")
        self.assertTrue(urlopen.call_args[0][0].full_url.startswith("https://th.wikipedia.org/w/api.php?"))
        page.read.return_value = b'{"batchcomplete": true}'
        self.assertIn(b"404", self.request(path="/api/wiki?q=zzz&lang=en", extra=wiki).splitlines()[0])

    @patch("launch.webbrowser.open")
    def test_open_link_only_for_web_urls_from_the_app(self, opener):
        args = dict(method="POST", path="/api/open", origin="http://127.0.0.1:48731")
        self.assertIn(b"403", self.request(**{**args, "origin": "https://evil.example"}, data={"url": "https://a.example"}).splitlines()[0])
        for url in ["file:///etc/passwd", "javascript:alert(1)", 5, "https://"]:
            self.assertIn(b"400", self.request(**args, data={"url": url}).splitlines()[0])
        opener.assert_not_called()
        self.assertIn(b"200", self.request(**args, data={"url": "https://www.youtube.com/watch?v=abc"}).splitlines()[0])
        opener.assert_called_once_with("https://www.youtube.com/watch?v=abc")

    @patch("launch.urlopen")
    def test_alert_sources_fetch_only_youtube_feeds_and_google_ical(self, urlopen):
        args = dict(method="POST", origin="http://127.0.0.1:48731")
        page = urlopen.return_value.__enter__.return_value
        self.assertIn(b"403", self.request(**{**args, "origin": ""}, path="/api/alerts/youtube", data={"channel": "@abc"}).splitlines()[0])
        for channel in ["../x", "@a", "UC123", "@a/b", 5]:
            self.assertIn(b"400", self.request(**args, path="/api/alerts/youtube", data={"channel": channel}).splitlines()[0])
        for url in ["http://calendar.google.com/calendar/ical/a/basic.ics", "https://evil.example/calendar/ical/a/basic.ics",
                    "https://calendar.google.com.evil.example/calendar/ical/a/basic.ics", "https://calendar.google.com/x.ics",
                    "https://calendar.google.com:444/calendar/ical/a/basic.ics", None]:
            self.assertIn(b"400", self.request(**args, path="/api/alerts/calendar", data={"url": url}).splitlines()[0])
        urlopen.assert_not_called()
        page.read.return_value = b"<feed/>"
        reply = self.request(**args, path="/api/alerts/youtube", data={"channel": "UC" + "a" * 22})
        self.assertTrue(reply.endswith(b"<feed/>"))
        self.assertEqual(urlopen.call_args[0][0].full_url, "https://www.youtube.com/feeds/videos.xml?channel_id=UC" + "a" * 22)
        # A handle is looked up on its channel page first; no channel id there means 404.
        page.read.side_effect = [b'<link rel="canonical" href="https://www.youtube.com/channel/UC' + b"b" * 22 + b'">', b"<feed/>"]
        self.request(**args, path="/api/alerts/youtube", data={"channel": "@ช่อง"})
        self.assertEqual([c[0][0].full_url for c in urlopen.call_args_list[-2:]],
                         ["https://www.youtube.com/@%E0%B8%8A%E0%B9%88%E0%B8%AD%E0%B8%87", "https://www.youtube.com/feeds/videos.xml?channel_id=UC" + "b" * 22])
        page.read.side_effect = [b"<html></html>"]
        self.assertIn(b"404", self.request(**args, path="/api/alerts/youtube", data={"channel": "@nobody"}).splitlines()[0])
        page.read.side_effect = None
        page.read.return_value = b"BEGIN:VCALENDAR"
        url = "https://calendar.google.com/calendar/ical/me%40gmail.com/private-abc/basic.ics"
        reply = self.request(**args, path="/api/alerts/calendar", data={"url": url})
        self.assertIn(b"text/calendar", reply)
        self.assertEqual(urlopen.call_args[0][0].full_url, url)

    def test_trace_site_follows_sherlock_rules(self):
        def answer(status, text=""):
            page = launch.HTTPError("https://x.example", status, "", {}, io.BytesIO(text.encode())) if status >= 300 else None
            if page:
                return patch("launch.urlopen", side_effect=page), patch.object(launch.NO_REDIRECT, "open", side_effect=page)
            ok = SimpleNamespace(status=status, read=lambda n: text.encode())
            context = unittest.mock.MagicMock()
            context.__enter__.return_value = ok
            return patch("launch.urlopen", return_value=context), patch.object(launch.NO_REDIRECT, "open", return_value=context)
        cases = [
            ({"errorType": "status_code", "url": "https://a.example/{}"}, 200, "", "found"),
            ({"errorType": "status_code", "url": "https://a.example/{}"}, 404, "", "absent"),
            ({"errorType": "status_code", "errorCode": 202, "url": "https://a.example/{}"}, 202, "", "absent"),
            ({"errorType": "message", "errorMsg": ["Not Found", "Gone"], "url": "https://a.example/{}"}, 200, "<h1>Gone</h1>", "absent"),
            ({"errorType": "message", "errorMsg": "Not Found", "url": "https://a.example/{}"}, 404, "profile", "found"),
            ({"errorType": "response_url", "url": "https://a.example/{}"}, 302, "", "absent"),
            ({"errorType": "response_url", "url": "https://a.example/{}"}, 200, "", "found"),
            ({"errorType": "status_code", "url": "https://a.example/{}"}, 200, '<span id="challenge-error-text">', "error"),
        ]
        for site, status, text, verdict in cases:
            first, second = answer(status, text)
            with first as opened, second as kept:
                self.assertEqual(launch.trace_site(site, "jo.doe"), verdict, (site, status))
                sent = (kept if site["errorType"] == "response_url" else opened).call_args[0][0]
                self.assertEqual(sent.full_url, "https://a.example/jo.doe")
                self.assertEqual(sent.get_method(), "HEAD" if site["errorType"] == "status_code" else "GET")
        with patch("launch.urlopen", side_effect=OSError("down")):
            self.assertEqual(launch.trace_site(cases[0][0], "jo"), "error")
        # POST payloads: only strings get the name; an empty object stays an object.
        site = {"errorType": "message", "errorMsg": "x", "url": "https://a.example/{}", "urlProbe": "https://api.a.example/q",
                "request_method": "POST", "request_payload": {"name": "{}", "vars": {}}}
        first, _ = answer(200, "ok")
        with first as opened:
            launch.trace_site(site, "jo")
        self.assertEqual(json.loads(opened.call_args[0][0].data), {"name": "jo", "vars": {}})
        names = launch.trace_sites("jo.doe")
        self.assertGreater(len(names), 300)
        self.assertFalse(any(site.get("isNSFW") for site in names.values()))

    def test_trace_endpoint_streams_one_line_per_site(self):
        args = dict(method="POST", path="/api/trace/username", origin="http://127.0.0.1:48731")
        self.assertIn(b"403", self.request(**{**args, "origin": ""}, data={"username": "jo"}).splitlines()[0])
        for name in ["", "a b", "x" * 51, "../etc", 5]:
            self.assertIn(b"400", self.request(**args, data={"username": name}).splitlines()[0])
        sites = {"GitHub": {"url": "https://github.com/{}"}, "Reddit": {"url": "https://www.reddit.com/user/{}"}}
        with patch("launch.trace_sites", return_value=sites), \
                patch("launch.trace_site", side_effect=lambda site, name: "found" if "github" in site["url"] else "absent"):
            reply = self.request(**args, data={"username": "jo.doe"})
        head, body = reply.split(b"\r\n\r\n", 1)
        self.assertIn(b"application/x-ndjson", head)
        rows = [json.loads(line) for line in body.decode().splitlines()]
        self.assertEqual(rows[0], {"total": 2})
        self.assertIn({"site": "GitHub", "url": "https://github.com/jo.doe", "status": "found"}, rows)
        self.assertIn({"site": "Reddit", "url": "https://www.reddit.com/user/jo.doe", "status": "absent"}, rows)

    @patch("launch.urlopen")
    def test_voice_endpoints_proxy_voicestudio(self, urlopen):
        app = dict(method="POST", origin="http://127.0.0.1:48731")
        self.assertIn(b'"voicestudio": false', self.request(path="/api/voice"))
        self.assertIn(b"400", self.request(path="/api/voice/speech", data={"text": "hi"}, **app).splitlines()[0])
        urlopen.assert_not_called()
        reply = urlopen.return_value.__enter__.return_value
        reply.headers = {"Content-Type": "audio/mpeg"}
        with patch.object(launch, "VOICESTUDIO", "http://127.0.0.1:9000"):
            reply.read.return_value = b"ID3audio"
            spoken = self.request(path="/api/voice/speech", data={"text": "บันทึกแล้ว"}, **app)
            self.assertTrue(spoken.endswith(b"ID3audio"))
            sent = urlopen.call_args[0][0]
            self.assertEqual(sent.full_url, "http://127.0.0.1:9000/v1/audio/speech")
            self.assertEqual(json.loads(sent.data)["language"], "th")
            self.assertIn(b"400", self.request(path="/api/voice/speech", data={"text": ""}, **app).splitlines()[0])
            self.assertEqual(json.loads(sent.data)["voice"], "default")
            self.request(path="/api/voice/speech", data={"text": "hi", "voice": "Nara"}, **app)
            self.assertEqual(json.loads(urlopen.call_args[0][0].data)["voice"], "Nara")
            reply.read.side_effect = [json.dumps({"voices": [
                {"voice_id": "alloy", "name": "Alloy", "type": "openai_alias"},
                {"voice_id": "p1", "name": "Hanni (Korea)", "type": "profile", "language": "ko"}]}).encode(),
                json.dumps({"active": "omnivoice", "backends": [
                    {"id": "omnivoice", "display_name": "OmniVoice", "available": True, "effective_device": "cuda"},
                    {"id": "voxcpm2", "display_name": "VoxCPM2", "available": False, "reason": "Not installed"}]}).encode(),
                b"not json"]
            listed = json.loads(self.request(path="/api/voice/voices").split(b"\r\n\r\n", 1)[1])
            self.assertEqual(listed["voices"], [{"id": "p1", "name": "Hanni (Korea)", "language": "ko"}])
            self.assertEqual(listed["tts"], {"active": "omnivoice", "engines": [
                {"id": "omnivoice", "name": "OmniVoice", "available": True, "reason": "", "device": "cuda"},
                {"id": "voxcpm2", "name": "VoxCPM2", "available": False, "reason": "Not installed", "device": ""}]})
            self.assertIsNone(listed["asr"])  # a model list VoiceStudio cannot give does not hide the voices
            self.assertEqual([c[0][0].full_url.rsplit("/", 2)[-2:] for c in urlopen.call_args_list[-3:]],
                             [["audio", "voices"], ["engines", "tts"], ["engines", "asr"]])
            reply.read.side_effect = None
            self.assertIn(b"400", self.request(path="/api/voice/speech", data=["text"], **app).splitlines()[0])
            reply.read.return_value = b'{"text": " note hello "}'
            audio = b"\x1aE\xdf\xa3webm"
            head = (f"POST /api/voice/transcribe HTTP/1.0\r\nHost: 127.0.0.1:48731\r\nOrigin: http://127.0.0.1:48731\r\n"
                    f"Content-Type: audio/webm\r\nContent-Length: {len(audio)}\r\n\r\n").encode()
            connection = Request(head + audio)
            with patch.object(Studio, "log_message"):
                Studio(connection, ("127.0.0.1", 10000), SimpleNamespace(server_port=48731))
            self.assertTrue(connection.output.getvalue().endswith(b'{"text": "note hello"}'))
            sent = urlopen.call_args[0][0]
            self.assertTrue(sent.get_header("Content-type").startswith("multipart/form-data; boundary="))
            self.assertIn(audio, sent.data)
            self.assertIn(b'name="model"\r\n\r\nwhisper-1', sent.data)
            self.assertIn(b"400", self.request(path="/api/voice/transcribe", data={"x": 1}, **app).splitlines()[0])

    def test_sidebar_shows_current_version(self):
        root = Path(launch.__file__).parent
        self.assertIn("v" + (root / "VERSION").read_text().strip() + "</small>", (root / "index.html").read_text(encoding="utf-8"))

    def test_launch_key_writes_a_start_menu_hotkey_on_windows_only(self):
        origin = "http://127.0.0.1:48731"
        for bad in ({"key": "ctrl"}, {"key": "VV"}, {"key": 5}, {}):
            self.assertIn(b"400", self.request("POST", "/api/launch-key", origin=origin, data=bad).splitlines()[0])
        with patch.object(launch.sys, "platform", "linux"):
            self.assertIn(b"501", self.request("POST", "/api/launch-key", origin=origin, data={"key": "V"}).splitlines()[0])
        with patch.object(launch.sys, "platform", "win32"), patch.object(launch.subprocess, "run") as run:
            self.assertIn(b"200", self.request("POST", "/api/launch-key", origin=origin, data={"key": "V"}).splitlines()[0])
            env = run.call_args.kwargs["env"]
            self.assertEqual(env["TRELA_HOTKEY"], "CTRL+ALT+V")
            self.assertTrue(env["TRELA_VBS"].endswith("Trela Studio.vbs"))
            self.assertNotIn(env["TRELA_VBS"], run.call_args.args[0][-1], "paths reach PowerShell only through the environment")
        with patch.object(launch.sys, "platform", "win32"), patch.object(launch.Path, "unlink") as unlink, patch.object(launch.subprocess, "run") as run:
            self.assertIn(b"200", self.request("POST", "/api/launch-key", origin=origin, data={"key": ""}).splitlines()[0])
            unlink.assert_called_with(missing_ok=True)  # the new shortcut, and the one from before the rename
            run.assert_not_called()
        self.assertIn(b"403", self.request("POST", "/api/launch-key", origin="https://evil.example", data={"key": "V"}).splitlines()[0])

    def test_pin_window_opens_chrome_only(self):
        origin = "http://127.0.0.1:48731"
        for bad in ({"q": 5}, {"q": "x" * 201}, {}):
            self.assertIn(b"400", self.request("POST", "/api/pin-window", origin=origin, data=bad).splitlines()[0])
        with tempfile.TemporaryDirectory() as home, patch.dict(launch.os.environ, {"LocalAppData": home, "ProgramFiles": "", "ProgramFiles(x86)": ""}), \
                patch.object(launch.subprocess, "Popen") as popen:
            self.assertIn(b"501", self.request("POST", "/api/pin-window", origin=origin, data={"q": ""}).splitlines()[0])
            chrome = Path(home, "Google/Chrome/Application/chrome.exe")
            chrome.parent.mkdir(parents=True)
            chrome.touch()
            self.assertIn(b"200", self.request("POST", "/api/pin-window", origin=origin, data={"q": " a/b & c "}).splitlines()[0])
            self.assertEqual(popen.call_args.args[0][:2], [str(chrome), "--app=https://www.pinterest.com/search/pins/?q=a%2Fb%20%26%20c"])
            self.request("POST", "/api/pin-window", origin=origin, data={"q": "  "})
            self.assertEqual(popen.call_args.args[0][1], "--app=https://www.pinterest.com/")
        self.assertIn(b"403", self.request("POST", "/api/pin-window", origin="https://evil.example", data={"q": ""}).splitlines()[0])


if __name__ == "__main__":
    unittest.main()
