"use strict";
// Hand control: the webcam and MediaPipe's gesture model, run on this machine (no picture leaves it), steer a cursor.
// Point with the index finger to move · pinch thumb and index to click · pinch and move up/down to scroll ·
// hold an open palm to open the command palette · hold a fist to close the open window.
const HAND_DIR = "vendor/mediapipe/", HAND_PINCH_ON = 0.3, HAND_PINCH_OFF = 0.42, HAND_HOLD_MS = 900, HAND_DRAG_PX = 24;
const HAND_BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];

const handDist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// Thumb tip to index tip over the palm (wrist to middle knuckle), so a pinch reads the same near or far from the camera.
const handPinch = lm => handDist(lm[4], lm[8]) / Math.max(1e-6, handDist(lm[0], lm[9]));
// The middle 70% of the picture covers the whole screen, mirrored so moving right moves right.
const handToScreen = (p, w, h) => [Math.min(1, Math.max(0, (0.85 - p.x) / 0.7)) * w, Math.min(1, Math.max(0, (p.y - 0.15) / 0.7)) * h];

// One video frame in, what to do out: ["move", x, y], ["down"], ["up"], ["click", x, y], ["scroll", dy], ["palette"], ["close"].
function handStep(s, hand, now, w, h) {
  if (!hand) { Object.assign(s, {pinched: false, g: "", fired: false}); return []; }
  const out = [], fist = hand.gesture === "Closed_Fist";
  if (!fist) {  // a fist curls the index finger away, so the cursor stays put
    const [tx, ty] = handToScreen(hand.lm[8], w, h);
    s.x = s.x == null ? tx : s.x + (tx - s.x) * 0.45; s.y = s.y == null ? ty : s.y + (ty - s.y) * 0.45;
  }
  if (s.x == null) return out;
  out.push(["move", s.x, s.y]);
  const p = handPinch(hand.lm);
  if (!s.pinched && !fist && p < HAND_PINCH_ON) { Object.assign(s, {pinched: true, from: [s.x, s.y], lastY: s.y, dragged: false}); out.push(["down"]); }
  else if (s.pinched && p > HAND_PINCH_OFF) { s.pinched = false; out.push(["up"]); if (!s.dragged) out.push(["click", ...s.from]); }
  else if (s.pinched) {
    if (Math.abs(s.y - s.from[1]) > HAND_DRAG_PX) s.dragged = true;
    if (s.dragged && s.y !== s.lastY) out.push(["scroll", s.lastY - s.y]);
    s.lastY = s.y;
  }
  const g = !s.pinched && (hand.gesture === "Open_Palm" || fist) ? hand.gesture : "";
  if (g !== s.g) Object.assign(s, {g, since: now, fired: false});
  else if (g && !s.fired && now - s.since >= HAND_HOLD_MS) { s.fired = true; out.push([g === "Open_Palm" ? "palette" : "close"]); }
  return out;
}

// ---- In the page ----
const hand = {on: false, state: {}};
async function handLoad() {
  const {GestureRecognizer} = await import("./" + HAND_DIR + "vision_bundle.mjs");
  const files = {wasmLoaderPath: HAND_DIR + "vision_wasm_internal.js", wasmBinaryPath: HAND_DIR + "vision_wasm_internal.wasm"};
  const make = delegate => GestureRecognizer.createFromOptions(files, {baseOptions: {modelAssetPath: HAND_DIR + "gesture_recognizer.task", delegate}, runningMode: "VIDEO", numHands: 1});
  return make("GPU").catch(() => make("CPU"));
}
function handHud() {
  const hud = el("section", "hand-hud"), head = el("div", "hand-head"), view = el("div", "hand-view"), say = el("p", "hand-say", "กำลังเปิดกล้อง…"), help = el("ul", "hand-help");
  hud.id = "handHud"; hud.popover = "manual"; hud.setAttribute("aria-label", "ควบคุมด้วยมือ");
  say.setAttribute("role", "status");
  hand.video = el("video"); hand.video.muted = true; hand.video.playsInline = true;
  hand.canvas = el("canvas"); hand.canvas.width = 320; hand.canvas.height = 240;
  view.append(hand.video, hand.canvas);
  head.append(el("span", "hand-live", "กล้องเปิด"), el("b", "", "ควบคุมด้วยมือ"), Object.assign(action("ปิด", () => handsToggle(false)), {type: "button"}));
  for (const [k, v] of [["ชี้", "เลื่อนเคอร์เซอร์"], ["จีบนิ้ว", "คลิก"], ["จีบแล้วลาก", "เลื่อนหน้า"], ["แบมือค้าง", "แถบคำสั่ง"], ["กำมือค้าง", "ปิดหน้าต่าง"]]) {
    const li = el("li"); li.dataset.k = k; li.append(el("kbd", "", k), el("span", "", v)); help.append(li);
  }
  hud.append(head, view, say, help);
  hand.cursor = el("div", "hand-cursor"); hand.cursor.id = "handCursor"; hand.cursor.popover = "manual"; hand.cursor.setAttribute("aria-hidden", "true");
  hand.say = say; hand.help = help; hand.hud = hud;
  document.body.append(hud, hand.cursor);
}
// Popovers sit in the top layer; showing them again puts them above a window that opened after them.
function handRaise() { for (const n of [hand.hud, hand.cursor]) { if (n.matches(":popover-open")) n.hidePopover(); n.showPopover(); } }
function handTell(text, tone = "") { hand.say.textContent = text; hand.say.dataset.tone = tone; }

// The on/off button for Settings; handsToggle keeps every such button in step.
function handsButton() {
  const b = action(hand.on ? "ปิดกล้อง" : "เปิดกล้อง", () => handsToggle());
  b.type = "button"; b.dataset.hands = ""; b.setAttribute("aria-pressed", String(hand.on));
  return b;
}
async function handsToggle(on = !hand.on) {
  if (on === hand.on) return;
  hand.on = on;
  for (const b of document.querySelectorAll("[data-hands]")) { b.setAttribute("aria-pressed", String(on)); b.textContent = on ? "ปิดกล้อง" : "เปิดกล้อง"; }
  if (!on) {
    cancelAnimationFrame(hand.raf);
    hand.stream?.getTracks().forEach(t => t.stop()); hand.stream = null;
    hand.hud?.hidePopover(); hand.cursor?.hidePopover();
    return;
  }
  if (!hand.hud) handHud();
  hand.state = {}; hand.cursor.className = "hand-cursor"; hand.hud.classList.remove("failed"); handTell("กำลังเปิดกล้อง…"); handRaise();
  try {
    hand.stream = await navigator.mediaDevices.getUserMedia({video: {width: 640, height: 480, facingMode: "user"}, audio: false});
    if (!hand.on) return hand.stream.getTracks().forEach(t => t.stop());
    hand.video.srcObject = hand.stream; await hand.video.play();
    handTell("กำลังโหลดโมเดลมือ…");
    hand.model ||= await handLoad();
    if (!hand.on) return;
    handTell("ยกมือให้กล้องเห็น");
    hand.modal = $("dialog").open; hand.raf = requestAnimationFrame(handLoop);
  } catch (e) {
    hand.stream?.getTracks().forEach(t => t.stop()); hand.stream = null; hand.hud.classList.add("failed");
    handTell(e?.name === "NotAllowedError" ? "ไม่ได้อนุญาตใช้กล้อง · กดไอคอนกล้องที่แถบที่อยู่แล้วเลือกอนุญาต"
      : e?.name === "NotFoundError" || e?.name === "OverconstrainedError" ? "ไม่พบกล้องในเครื่อง"
      : e?.name === "NotReadableError" ? "กล้องถูกโปรแกรมอื่นใช้อยู่"
      : "โหลดโมเดลมือไม่ได้ · ใช้ได้เมื่อเปิดผ่าน Start Vesper.cmd จาก zip รุ่นล่าสุด", "err");
    hand.on = false;
    for (const b of document.querySelectorAll("[data-hands]")) { b.setAttribute("aria-pressed", "false"); b.textContent = "เปิดกล้อง"; }
    hand.cursor.hidePopover();
  }
}

function handLoop() {
  if (!hand.on) return;
  const v = hand.video;
  if (v.readyState >= 2 && !document.hidden && v.currentTime !== hand.last) {
    hand.last = v.currentTime;
    const r = hand.model.recognizeForVideo(v, performance.now()), lm = r.landmarks?.[0];
    const seen = lm && {lm, gesture: r.gestures?.[0]?.[0]?.categoryName || ""};
    if ($("dialog").open !== hand.modal) { hand.modal = $("dialog").open; handRaise(); }
    handDraw(lm);
    for (const [type, ...a] of handStep(hand.state, seen, performance.now(), innerWidth, innerHeight)) handDo(type, a);
    const s = hand.state, held = s.g && !s.fired ? Math.min(1, (performance.now() - s.since) / HAND_HOLD_MS) : 0;
    hand.cursor.hidden = !seen;
    hand.cursor.classList.toggle("down", !!s.pinched);
    hand.cursor.style.setProperty("--hold", held);
    const now = !seen ? "" : s.pinched ? (s.dragged ? "จีบแล้วลาก" : "จีบนิ้ว") : s.g === "Open_Palm" ? "แบมือค้าง" : s.g === "Closed_Fist" ? "กำมือค้าง" : "ชี้";
    for (const li of hand.help.children) li.classList.toggle("now", li.dataset.k === now);
    if (!seen !== hand.lost) { hand.lost = !seen; handTell(seen ? "เห็นมือแล้ว" : "ยกมือให้กล้องเห็น"); }
  }
  hand.raf = requestAnimationFrame(handLoop);
}
function handDraw(lm) {
  const c = hand.canvas.getContext("2d"), W = hand.canvas.width, H = hand.canvas.height;
  c.clearRect(0, 0, W, H);
  if (!lm) return;
  const css = getComputedStyle(document.documentElement), mint = css.getPropertyValue("--mint").trim() || "#5ad1e8";
  c.strokeStyle = mint; c.lineWidth = 2; c.globalAlpha = .75;
  for (const bone of HAND_BONES) { c.beginPath(); bone.forEach((i, n) => c[n ? "lineTo" : "moveTo"](lm[i].x * W, lm[i].y * H)); c.stroke(); }
  c.globalAlpha = 1;
  for (const [i, p] of lm.entries()) { c.fillStyle = i === 4 || i === 8 ? (hand.state.pinched ? "#ff5d5d" : "#fff") : mint; c.beginPath(); c.arc(p.x * W, p.y * H, i === 4 || i === 8 ? 4.5 : 2.5, 0, 7); c.fill(); }
}
const HAND_CLICKABLE = "button,a[href],input,select,textarea,summary,label,[role=button],[role=tab],[tabindex]:not([tabindex='-1'])";
function handDo(type, [x, y]) {  // for "scroll", x is the distance
  const cur = hand.cursor;
  if (type === "move") {
    cur.style.transform = `translate(${x}px,${y}px)`;
    cur.classList.toggle("over", !!document.elementFromPoint(x, y)?.closest(HAND_CLICKABLE));
  } else if (type === "click") {
    const t = document.elementFromPoint(x, y), c = t?.closest(HAND_CLICKABLE) || t;
    cur.classList.remove("tap"); void cur.offsetWidth; cur.classList.add("tap");
    if (c?.matches("input:not([type=button],[type=checkbox],[type=radio]),textarea,select")) c.focus(); else c?.click();
  } else if (type === "scroll") {
    const [sx, sy] = [hand.state.x, hand.state.y];
    for (let n = document.elementFromPoint(sx, sy); n; n = n.parentElement)
      if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return n.scrollBy(0, x * 2);
    document.scrollingElement.scrollBy(0, x * 2);
  } else if (type === "palette") palette();
  else if (type === "close") { const d = $("dialog"); if (d.open) d.close(); }
}

if (typeof module !== "undefined") module.exports = {handStep, handPinch, handToScreen};
