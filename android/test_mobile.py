"""Run with Python Playwright and Chromium or set TRELA_BROWSER to a browser executable."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import tempfile
from threading import Thread

from playwright.sync_api import sync_playwright
from build import stage


def check(browser, origin):
    page = browser.new_page(viewport={"width": 390, "height": 800}, is_mobile=True, has_touch=True)
    page.set_default_timeout(8000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin + "/") else r.abort())
    voice_calls = []
    page.on("request", lambda r: voice_calls.append(r.url) if "/api/voice" in r.url else None)
    page.goto(origin)
    page.locator("body.at-home").wait_for()
    page.tap("#mobileDock button:last-child")
    page.get_by_role("button", name="ตั้งค่า", exact=True).tap()
    settings = page.locator("#dialogBody").text_content()
    assert "เสียงพูดตอบ" not in settings and "ควบคุมด้วยมือ" not in settings
    assert page.evaluate("typeof handsToggle === 'undefined'")
    assert page.evaluate("mobileBack()")
    page.tap("#mobileTop button:first-child")
    commands = page.locator("#dialogBody").text_content()
    assert "Voices and models" not in commands and "Hand control" not in commands
    assert page.evaluate("mobileBack()")
    assert not page.evaluate("voiceStudio()")
    assert not voice_calls
    page.tap("#mobileDock button:nth-child(3)")
    room = page.frame_locator('iframe[title="Oshima Land"]')
    room.locator(".pinRow").first.wait_for()
    assert room.locator(".pinRow").count() == 109
    page.context.grant_permissions(["geolocation"])
    page.context.set_geolocation({"latitude": 13.890754, "longitude": 100.694619, "accuracy": 5})
    room.locator("#proximity summary").tap()
    room.locator("#watch").tap()
    room.locator("#nearCard").wait_for()
    room.locator("#nearClose").tap()
    room.locator("#openFilter").tap()
    assert page.evaluate("mobileBack()")
    assert not room.locator("dialog[open]").count()
    room.locator("#openFilter").tap()
    room.locator("#withNote").check()
    room.locator("#apply").tap()
    assert room.locator(".pinRow").count() == 24
    page.tap("#mobileDock button:nth-child(2)")
    assert page.locator("#enigmaPage").evaluate("e => e.hidden")
    assert room.locator("#watch").get_attribute("aria-pressed") == "false"
    page.tap("#mobileDock button:first-child")
    page.tap("#quickNote")
    page.locator("#dialog input").first.fill("Mobile QA")
    page.get_by_role("button", name="Create note").tap()
    page.locator("#editor:not([hidden])").wait_for()
    for _ in range(60):
        if page.evaluate("async () => !pending && (await read('state','recovery'))?.rev === state.rev"):
            break
        page.wait_for_timeout(100)
    else:
        raise AssertionError("The new note was not backed up")
    page.evaluate("""() => new Promise((resolve, reject) => {
        const tx = db.transaction('state','readwrite')
        tx.objectStore('state').delete('desktop')
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
    })""")
    page.once("dialog", lambda d: d.accept() if d.type == "confirm" else d.dismiss())
    page.reload()
    page.locator("body.at-home").wait_for()
    assert page.evaluate("project().objects.some(o => o.title === 'Mobile QA')")
    assert page.evaluate("async () => (await read('state','desktop')).rev === state.rev")
    assert not page.locator("main").is_visible()
    page.tap("#quickCalendar")
    assert page.locator(".cal-grid").evaluate("e => e.getBoundingClientRect().right <= innerWidth")
    # A rejected write must not strand a new file in the mobile workspace.
    page.tap("#canvasTab")
    page.evaluate("async () => {await tail; db.close()}")
    page.set_input_files("#file", {"name": "recover.txt", "mimeType": "text/plain", "buffer": b"recover"})
    page.locator("#status", has_text="Save failed").wait_for(state="attached")
    page.tap("#mobileDock button:last-child")
    with page.expect_download() as download:
        page.get_by_role("button", name="ส่งออกพื้นที่งาน").tap()
    backup = json.loads(download.value.path().read_bytes())
    assert backup["files"][0]["data"] == "cmVjb3Zlcg=="
    assert not errors, errors


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as dest, sync_playwright() as pw:
        stage(Path(dest))
        handler = partial(SimpleHTTPRequestHandler, directory=dest)
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            browser = pw.chromium.launch(executable_path=os.environ.get("TRELA_BROWSER"))
            try:
                check(browser, f"http://127.0.0.1:{server.server_port}")
            finally:
                browser.close()
                server.shutdown()
