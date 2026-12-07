import io
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from launch import Studio


class Request:
    def __init__(self, data):
        self.input = io.BytesIO(data)
        self.output = io.BytesIO()

    def makefile(self, *args):
        return self.input

    def sendall(self, data):
        self.output.write(data)


class LauncherTest(unittest.TestCase):
    def request(self, method="GET", path="/", host="127.0.0.1:48731", origin="", data=None):
        body = json.dumps(data).encode() if data is not None else b""
        headers = (f"{method} {path} HTTP/1.0\r\nHost: {host}\r\nOrigin: {origin}\r\n"
                   f"Content-Type: application/json\r\nContent-Length: {len(body)}\r\n\r\n")
        connection = Request(headers.encode() + body)
        with patch.object(Studio, "log_message"):
            Studio(connection, ("127.0.0.1", 10000), SimpleNamespace(server_port=48731))
        return connection.output.getvalue()

    def test_serves_only_app_assets(self):
        for path in ["/", "/app.js", "/model.js", "/style.css"]:
            self.assertIn(b"200 OK", self.request(path=path).splitlines()[0])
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


if __name__ == "__main__":
    unittest.main()
