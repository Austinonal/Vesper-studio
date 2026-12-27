"""Build the preview with the Android SDK, JDK and Python standard library."""
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import tempfile
import xml.etree.ElementTree as ET
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = HERE / "build"
MANIFEST = HERE / "AndroidManifest.xml"
VERSION = ET.parse(MANIFEST).getroot().get("{http://schemas.android.com/apk/res/android}versionName")


def stage(dest):
    """Assemble a fresh copy of the shared web UI, without modifying desktop files."""
    page = (ROOT / "index.html").read_text(encoding="utf8")
    if page.count("</head>") != 1:
        raise ValueError("Missing Trela head")
    page = page.replace("<html ", "<html data-android ", 1)
    page = page.replace('<script defer src="hands.js"></script>', "")
    scripts = re.findall(r'<script defer src="([^"]+)"></script>', page)
    for path in [*scripts, "style.css", "logo.svg"]:
        if "/" not in path:
            shutil.copyfile(ROOT / path, dest / path)
    (dest / "vendor").mkdir()
    for path in (ROOT / "vendor").iterdir():
        if path.is_file() and path.suffix in {".js", ".mjs", ".css", ".txt", ".json", ""}:
            shutil.copyfile(path, dest / "vendor" / path.name)
    for path in (HERE / "ui").iterdir():
        shutil.copyfile(path, dest / path.name)
    page = re.sub(r'v\d+\.\d+\.\d+', "v" + VERSION, page, count=1)
    page = page.replace("</head>", '<link rel="stylesheet" href="mobile.css"><script defer src="mobile.js"></script></head>')
    (dest / "index.html").write_text(page, encoding="utf8")
    room = (ROOT / "oshima.html").read_text(encoding="utf8")
    (dest / "oshima.html").write_text(room.replace("<nav>", '<link rel="stylesheet" href="map.css"><nav>', 1), encoding="utf8")
    for path in ["app.js", "mobile.js", "home.js", "enigma.js", *scripts]:
        if not (dest / path).is_file():
            raise FileNotFoundError(path)


def run(*args):
    subprocess.run(args, check=True)


def build():
    jdk = Path(os.environ["JAVA_HOME"]) / "bin"
    sdk = Path(os.environ["ANDROID_HOME"])
    tools = sdk / "build-tools/36.0.0"
    platform = sdk / "platforms/android-37.0/android.jar"
    exe = ".exe" if os.name == "nt" else ""
    java = jdk / ("java" + exe)
    aapt = tools / ("aapt2" + exe)
    align = tools / ("zipalign" + exe)
    signer = [java, "-jar", tools / "lib/apksigner.jar"]
    keys = Path(os.environ.get("TRELA_SIGN_DIR", OUT))
    key, password = keys / "mobile-preview.p12", keys / "signing-local.txt"
    OUT.mkdir(exist_ok=True)
    if not key.exists() and keys == OUT:
        password.write_text(secrets.token_urlsafe(28), encoding="ascii")
        run(jdk / ("keytool" + exe), "-genkeypair", "-alias", "trela", "-keystore", key,
            "-storepass:file", password, "-keyalg", "RSA", "-keysize", "3072",
            "-validity", "10000", "-dname", "CN=Trela Mobile Preview")
    if not key.is_file() or not password.is_file():
        raise FileNotFoundError("Missing preview signing files")
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        work = Path(tmp)
        assets = work / "assets"
        assets.mkdir()
        stage(assets)
        run(aapt, "compile", "--dir", HERE / "res", "-o", work / "res.zip")
        run(aapt, "link", "-o", work / "base.apk", "-I", platform, "--manifest", MANIFEST,
            "-A", assets, work / "res.zip")
        run(jdk / ("javac" + exe), "-encoding", "UTF-8", "--release", "8",
            "-classpath", platform, "-d", work, HERE / "src/MainActivity.java")
        run(java, "-Xmx512m", "-cp", tools / "lib/d8.jar", "com.android.tools.r8.D8",
            "--min-api", "26", "--lib", platform, "--output", work, *work.rglob("*.class"))
        with zipfile.ZipFile(work / "base.apk") as base, zipfile.ZipFile(work / "packed.apk", "w") as dest:
            for entry in base.infolist():
                dest.writestr(entry.filename, base.read(entry), entry.compress_type)
            dest.write(work / "classes.dex", "classes.dex")
        run(align, "-P", "16", "-f", "4", work / "packed.apk", work / "aligned.apk")
        apk = work / f"Trela-Studio-{VERSION}.apk"
        run(*signer, "sign", "--ks", key, "--ks-pass", "file:" + str(password),
            "--out", apk, work / "aligned.apk")
        run(*signer, "verify", "--verbose", apk)
        run(align, "-c", "-P", "16", "4", apk)
        with zipfile.ZipFile(apk) as archive:
            for path in assets.rglob("*"):
                if path.is_file() and archive.read(path.relative_to(work).as_posix()) != path.read_bytes():
                    raise ValueError(f"Asset mismatch: {path.name}")
        print(apk.replace(OUT / apk.name))


if __name__ == "__main__":
    build()
