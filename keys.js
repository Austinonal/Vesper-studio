// Keys: shortcuts set in Settings (press once, twice or hold) that open a part of Trela, and the Windows key that starts Trela.
const KEY_ACTIONS = [["home", "หน้าแรก"], ["railWorkspaces", "Workspaces"], ["railCalendar", "ปฏิทิน"], ["railLibrary", "Library"], ["railTools", "Tools"], ["quickView", "Trela View"], ["railTrace", "Trace"], ["railPantip", "Social (Pantip · Pinterest)"], ["railEnigma", "Enigma"], ["railAlerts", "แจ้งเตือน"], ["railSettings", "ตั้งค่า"], ["palette", "Command palette"]];
if (!androidApp) KEY_ACTIONS.push(["hands", "ควบคุมด้วยมือ (เปิด/ปิด)"]);
const KEY_MODES = [["once", "กดครั้งเดียว"], ["double", "กด 2 ครั้ง"], ["hold", "กดค้าง"]];
// Keys the app, the browser or typing already use.
const KEY_RESERVED = new Set(["Escape", "Tab", "Enter", "Space", "Backspace", "Delete", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "F5", "Alt+F4", "Ctrl+KeyK", "Ctrl+KeyZ", "Ctrl+KeyY", "Ctrl+Shift+KeyZ", "Ctrl+KeyS", "Ctrl+KeyC", "Ctrl+KeyV", "Ctrl+KeyD", "Ctrl+KeyW", "Ctrl+KeyR", "Ctrl+KeyT", "Ctrl+KeyN"]);
const KEY_DOUBLE_MS = 350, KEY_HOLD_MS = 500;
// The physical key (e.code), so a Thai or English layout gives the same shortcut.
const comboOf = e => !e.code || /^(Control|Alt|Shift|Meta|OS)/.test(e.code) ? "" : [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Meta", e.code].filter(Boolean).join("+");
const keyCaps = combo => combo.split("+").map(k => k.replace(/^(Key|Digit)/, "").replace(/^Numpad/, "Num "));
function keyCapRow(combo) { const r = el("span", "keycaps"); r.append(...keyCaps(combo).map(k => el("kbd", "", k))); return r; }
function keysStore() {
  try { return (JSON.parse(localStorage.getItem("vesper.keys")) || []).filter(k => typeof k?.combo === "string" && k.combo && !KEY_RESERVED.has(k.combo) && KEY_MODES.some(([m]) => m === k.mode) && KEY_ACTIONS.some(([a]) => a === k.action)); } catch { return []; }
}
function keysSave(list) {
  try { localStorage.setItem("vesper.keys", JSON.stringify(list)); return true; } catch { message("บันทึกไม่ได้ · พื้นที่ในเบราว์เซอร์เต็ม"); return false; }
}
function runKey(action) {
  if (action === "home") return openHome();
  if (action === "palette") return palette();
  if (action === "hands") return androidApp ? undefined : handsToggle();
  if (action === "railPantip" || action === "railEnigma") { openHome(); if ($("homePage").hidden) return; }  // those pages live on Home
  $(action).click();
}

// One press is told apart by what the key does next: released, pressed again within 350 ms, or held for 500 ms.
const keyDown = {}, keyPress = {};
// Plain and Shift keys are typing inside a text box; with Ctrl, Alt or Meta they still work there (Pantip focuses its search box).
const keyBlocked = (e, combo) => !state || $("dialog").matches(":modal") || !/^(Ctrl|Alt|Meta)\+/.test(combo) && e.target.closest?.("input,textarea,select,[contenteditable=true]");
document.addEventListener("keydown", e => {
  const combo = comboOf(e), mine = combo ? keysStore().filter(k => k.combo === combo) : [];
  if (!mine.length || keyBlocked(e, combo)) return;
  e.preventDefault();
  if (e.repeat) return;
  const p = keyPress[combo] ||= {}, hold = mine.find(k => k.mode === "hold");
  keyDown[e.code] = combo; p.used = false; clearTimeout(p.hold);
  if (hold) p.hold = setTimeout(() => { p.used = true; p.last = 0; runKey(hold.action); }, KEY_HOLD_MS);
});
document.addEventListener("keyup", e => {
  const combo = keyDown[e.code], p = keyPress[combo];
  delete keyDown[e.code];
  if (!p) return;
  clearTimeout(p.hold);
  if (p.used) return;
  const mine = keysStore().filter(k => k.combo === combo), once = mine.find(k => k.mode === "once"), double = mine.find(k => k.mode === "double");
  if (double && p.last && e.timeStamp - p.last < KEY_DOUBLE_MS) { clearTimeout(p.once); p.last = 0; return runKey(double.action); }
  if (!double) return once && runKey(once.action);
  p.last = e.timeStamp;
  if (once) { clearTimeout(p.once); p.once = setTimeout(() => { p.last = 0; runKey(once.action); }, KEY_DOUBLE_MS); }
});

// Settings section, built with Settings' own row and seg so it looks like the rest.
function keysSettings(row, seg) {
  const say = (note, text, tone = "") => { note.textContent = text; note.dataset.tone = tone; };

  const launch = el("select"), launchNote = el("small", "", "Windows · ใช้ได้แม้ Trela ปิดอยู่ · ถ้าเปิดอยู่จะเรียกหน้าต่างขึ้นมา");
  launch.setAttribute("aria-label", "ปุ่มเปิด Trela: Ctrl + Alt +");
  for (const k of ["", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"]) { const o = el("option", "", k ? "Ctrl + Alt + " + k : "ไม่ใช้"); o.value = k; launch.append(o); }
  launch.value = localStorage.getItem("vesper.launchKey") || "";
  launch.onchange = async () => {
    const was = localStorage.getItem("vesper.launchKey") || "", key = launch.value;
    launch.disabled = true; say(launchNote, "กำลังตั้งค่า…");
    const r = await fetch("/api/launch-key", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({key}), signal: AbortSignal.timeout(40000)}).catch(() => null);
    launch.disabled = false;
    if (!r?.ok) { launch.value = was; return say(launchNote, r?.status === 502 ? "Windows ไม่ยอมสร้างทางลัด · ลองใหม่อีกครั้ง" : "ใช้ได้เฉพาะตอนเปิด Trela จาก Trela Studio.vbs บน Windows", "err"); }
    try { localStorage.setItem("vesper.launchKey", key); } catch {}
    say(launchNote, key ? "กด Ctrl + Alt + " + key + " ที่ไหนก็ได้ใน Windows เพื่อเปิด Trela" : "ปิดปุ่มเปิด Trela แล้ว", "ok");
  };
  const launchRow = row("ปุ่มเปิด Trela", null, launch); launchRow.firstChild.append(launchNote);

  let combo = "", mode = "once";
  const list = el("ul", "key-list"), note = el("small", "", "กดตอนอยู่ใน Trela เพื่อเปิดส่วนที่เลือก · ปุ่มเดี่ยวไม่ทำงานตอนพิมพ์ ปุ่มที่มี Ctrl หรือ Alt ใช้ได้ทุกที่");
  note.setAttribute("role", "status");
  const record = el("button", "command key-record", "ตั้งปุ่ม"), what = el("select"), add = action("เพิ่ม", () => {
    if (!combo) { say(note, "กด ตั้งปุ่ม แล้วกดปุ่มที่ต้องการก่อน", "err"); return record.focus(); }
    const next = [...keysStore().filter(k => !(k.combo === combo && k.mode === mode)), {combo, mode, action: what.value}];
    if (!keysSave(next)) return;
    say(note, keyCaps(combo).join(" + ") + " · " + KEY_MODES.find(([m]) => m === mode)[1] + " → " + what.selectedOptions[0].text, "ok");
    combo = ""; record.replaceChildren("ตั้งปุ่ม"); paint();
  });
  record.type = "button"; record.setAttribute("aria-label", "ตั้งปุ่ม: กดแล้วกดปุ่มที่ต้องการบนคีย์บอร์ด");
  what.setAttribute("aria-label", "เปิดอะไร");
  for (const [a, text] of KEY_ACTIONS) { const o = el("option", "", text); o.value = a; what.append(o); }
  record.onclick = () => { record.classList.add("listening"); record.replaceChildren("กดปุ่ม…"); say(note, "กดปุ่มหรือปุ่มผสม เช่น Alt + P · Esc เพื่อยกเลิก"); };
  record.onblur = () => { if (record.classList.contains("listening")) { record.classList.remove("listening"); record.replaceChildren(combo ? keyCapRow(combo) : "ตั้งปุ่ม"); } };
  record.onkeydown = e => {
    if (!record.classList.contains("listening") || e.code === "Tab") return;
    e.preventDefault(); e.stopPropagation();  // keep Esc from closing Settings while listening
    const c = comboOf(e);
    if (e.code === "Escape") { record.classList.remove("listening"); record.replaceChildren(combo ? keyCapRow(combo) : "ตั้งปุ่ม"); return say(note, "ยกเลิกแล้ว"); }
    if (!c) return;
    if (KEY_RESERVED.has(c)) return say(note, keyCaps(c).join(" + ") + " ใช้กับงานอื่นอยู่แล้ว · ลองปุ่มอื่น", "err");
    combo = c; record.classList.remove("listening"); record.replaceChildren(keyCapRow(c));
    say(note, "เลือกวิธีกดกับสิ่งที่จะเปิด แล้วกด เพิ่ม");
  };
  const modes = seg("วิธีกด", KEY_MODES, mode, m => { mode = m; });
  const paint = () => {
    const keys = keysStore();
    list.replaceChildren(...keys.map(k => {
      const li = el("li"), drop = action("ลบ", () => { keysSave(keysStore().filter(x => !(x.combo === k.combo && x.mode === k.mode))); paint(); say(note, "ลบแล้ว"); });
      drop.classList.add("set-drop"); drop.setAttribute("aria-label", "ลบ " + keyCaps(k.combo).join(" + ") + " " + KEY_MODES.find(([m]) => m === k.mode)[1]);
      li.append(keyCapRow(k.combo), el("span", "key-mode", KEY_MODES.find(([m]) => m === k.mode)[1]), el("span", "key-to", "→ " + KEY_ACTIONS.find(([a]) => a === k.action)[1]), drop);
      return li;
    }));
    list.hidden = !keys.length;
  };
  paint();
  const addRow = row("ปุ่มลัดในแอป", null, record, modes, what, add); addRow.classList.add("set-wide", "key-add"); addRow.firstChild.append(note);
  return [el("h4", "", "ปุ่มลัด"), ...(androidApp ? [] : [launchRow]), addRow, list];
}
