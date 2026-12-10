"""Download the hand-control model and runtime (MediaPipe, Apache-2.0) into vendor/mediapipe, pinned by SHA-256.
The release workflow runs this before packaging; the files are not kept in git (about 23 MB)."""
import hashlib
import io
from pathlib import Path
import tarfile
from urllib.request import urlopen

out = Path(__file__).resolve().parent / "vendor" / "mediapipe"
PACKAGE = ("https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-1.3.0.tgz", "3cd0ef3e0e24d772580eb79c021c971d6efa0f8406bd72ae0c5b46acc9209e7a")
MODEL = ("https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task", "97952348cf6a6a4915c2ea1496b4b37ebabc50cbbf80571435643c455f2b0482")
KEEP = {"package/vision_bundle.mjs": "vision_bundle.mjs", "package/wasm/vision_wasm_internal.js": "vision_wasm_internal.js",
        "package/wasm/vision_wasm_internal.wasm": "vision_wasm_internal.wasm", "package/LICENSE": "LICENSE.txt", "package/NOTICE": "NOTICE.txt"}


def fetch(url, digest):
    with urlopen(url, timeout=120) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError("Unexpected download: " + url)
    return data


out.mkdir(parents=True, exist_ok=True)
with tarfile.open(fileobj=io.BytesIO(fetch(*PACKAGE)), mode="r:gz") as tar:
    for name, target in KEEP.items():
        (out / target).write_bytes(tar.extractfile(name).read())
(out / "gesture_recognizer.task").write_bytes(fetch(*MODEL))
print("hand control files in", out)
