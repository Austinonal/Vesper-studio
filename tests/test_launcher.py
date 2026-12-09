import io
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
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
    def request(self, method="GET", path="/", host="127.0.0.1:48731", origin="", data=None, extra=""):
        body = json.dumps(data).encode() if data is not None else b""
        headers = (f"{method} {path} HTTP/1.0\r\nHost: {host}\r\nOrigin: {origin}\r\n{extra}"
                   f"Content-Type: application/json\r\nContent-Length: {len(body)}\r\n\r\n")
        connection = Request(headers.encode() + body)
        with patch.object(Studio, "log_message"):
            Studio(connection, ("127.0.0.1", 10000), SimpleNamespace(server_port=48731))
        return connection.output.getvalue()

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

    def test_sidebar_shows_current_version(self):
        root = Path(launch.__file__).parent
        self.assertIn("v" + (root / "VERSION").read_text().strip() + "</small>", (root / "index.html").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
