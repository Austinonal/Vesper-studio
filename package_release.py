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
page = page.replace("script-src 'self'", "script-src 'self' " + " ".join(hashes))
page = page.replace('<link rel="stylesheet" href="style.css">', "<style>" + (root/"style.css").read_text(encoding="utf8") + "</style>")
notices = [p for p in (root/"vendor").rglob("*") if p.is_file() and p.suffix.lower() not in (".js",".mjs")]
credits = "".join("<pre>" + escape(p.read_text(encoding="utf8")) + "</pre>" for p in notices)
page = page.replace("</body>", '<template id="third-party-notices">' + credits + "</template>" + "".join(blocks) + "</body>")
(dest/"Vesper-Studio-Web.html").write_bytes(page.encode())
with ZipFile(dest/"Vesper-Studio-v0.5.zip", "w", ZIP_DEFLATED) as archive:
    for p in sorted(root.rglob("*")):
        if p.is_file() and not set(p.parts).intersection({"__pycache__", ".git", "node_modules"}):
            archive.write(p, p.relative_to(root))
