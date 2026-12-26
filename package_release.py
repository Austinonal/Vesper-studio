"""Build a portable HTML and source archive from the same application."""
import base64
import hashlib
from html import escape
from pathlib import Path
import re
import sys
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parent
dest = Path(sys.argv[1]).resolve()
dest.mkdir(parents=True, exist_ok=True)
page = (root / "index.html").read_text(encoding="utf8")
blocks, hashes = [], []
def inline(match):
    js = (root / match[1]).read_text(encoding="utf8")
    if match[1] == "enigma.js":
        # srcdoc inherits the app CSP. Authorize only the two bundled scripts by hash.
        room = (root / "oshima.html").read_text(encoding="utf8")
        css = (root / "vendor/leaflet.css").read_text(encoding="utf8")
        leaflet = (root / "vendor/leaflet.js").read_text(encoding="utf8")
        room = room.replace('<link rel="stylesheet" href="vendor/leaflet.css">', "<style>" + css + "</style>")
        room = room.replace('<script src="vendor/leaflet.js"></script>', "<script>" + leaflet + "</script>")
        for script in re.findall(r"<script>(.*?)</script>", room, re.S):
            hashes.append("'sha256-" + base64.b64encode(hashlib.sha256(script.encode()).digest()).decode() + "'")
        encoded = base64.b64encode(room.encode()).decode()
        js = js.replace('frame.src = "oshima.html";', 'frame.srcdoc = new TextDecoder().decode(Uint8Array.from(atob("' + encoded + '"), c => c.charCodeAt(0)));')
    if match[1] == "pdf-reader.js":
        for name in ("pdf.min.mjs","pdf.worker.min.mjs"):
            encoded = base64.b64encode((root/"vendor"/name).read_bytes()).decode()
            js = js.replace('"vendor/' + name + '"', 'pdfModuleURL("' + encoded + '")')
    js = re.sub(r"</script", lambda _: r"<\/script", js, flags=re.I)
    digest = base64.b64encode(hashlib.sha256(js.encode()).digest()).decode()
    hashes.append("'sha256-" + digest + "'")
    blocks.append("<script>" + js + "</script>")
    return ""

page = re.sub(r'<script defer src="([^"]+)"></script>', inline, page)
page = page.replace("img-src 'self'", "img-src 'self' https://tile.openstreetmap.org")
page = page.replace("script-src 'self'", "script-src 'self' " + " ".join(hashes))
page = page.replace('<link rel="stylesheet" href="style.css">', "<style>" + (root/"style.css").read_text(encoding="utf8") + "</style>")
# vendor/mediapipe (hand control) only works through the launcher, so its notices ship as files in the ZIP, not in the web page.
notices = [p for p in (root/"vendor").rglob("*") if p.is_file() and p.suffix.lower() not in (".js",".mjs",".json") and "mediapipe" not in p.parts]
credits = "".join("<pre>" + escape(p.read_text(encoding="utf8")) + "</pre>" for p in notices)
page = page.replace("</body>", '<template id="third-party-notices">' + credits + "</template>" + "".join(blocks) + "</body>")
(dest/"Trela-Studio-Web.html").write_bytes(page.encode())
version = (root / "VERSION").read_text().strip()
portable = len(sys.argv) > 2
suffix = "-Windows-x64" if portable else ""
with ZipFile(dest/f"Trela-Studio-v{version}{suffix}.zip", "w", ZIP_DEFLATED) as archive:
    if portable:
        runtime = Path(sys.argv[2]).read_bytes()
        if hashlib.sha256(runtime).hexdigest() != "91d828c2da3a029b41699e918674a0cb379c02cf20dab9c501306885f837402a":
            raise ValueError("Expected the official CPython 3.13.9 embeddable x64 ZIP")
        with ZipFile(sys.argv[2]) as embedded:
            for name in embedded.namelist():
                data = embedded.read(name)
                if name.endswith("._pth"):
                    data += b"\n..\n../yt-dlp-runtime.whl\n"
                archive.writestr("runtime/" + name, data)
    for p in sorted(root.rglob("*")):
        if p.relative_to(root).parts[0] == "android":
            continue
        if p.is_file() and not set(p.parts).intersection({"__pycache__", ".git", "node_modules"}):
            archive.write(p, p.relative_to(root))
