"use strict";
// Vesper Deck: the middle mouse button (or a key set in Settings) opens a curved HUD keyboard. The arc runs Vesper
// commands; the keys type what needs Shift or has no key at all into the box you were typing in, or copy it.
const DECK_MODES = [
  ["⇧ EN", "ตัวที่ต้องกด Shift", "~!@#$%^&*()_+{}|:\"<>?`-=[]\\;',./…—•°×÷"],
  ["⇧ ไทย", "ไทยแถว Shift", "๑๒๓๔๕๖๗๘๙๐฿ฯฎฑธณญฐฅฤฆฏฌษศซฉฮฒฬฦโ๊๋็์ํฺ"],
  ["★ SYM", "สัญลักษณ์ที่ไม่มีบนแป้น", "→←↑↓⇒✓✗★☆•…—°±×÷≈≠≤≥∞√πΣΔµ©™€£¥♥♪«»“”§"]
];
// Rings from the centre out. The inner two keep the deck open while you type; the outer two go somewhere and close it.
const DECK_ARC = [
  [["ESC", "ปิด Deck", () => closeDeck()], ["MODE", "สลับชุดตัวอักษร · หรือหมุนล้อเมาส์", () => deckMode(1)], ["BKSP", "ลบตัวก่อนหน้า (Backspace)", () => deckEdit("delete")], ["SPACE", "เว้นวรรค", () => deckType(" ")]],
  [["UNDO", "ย้อนกลับ", () => deckEdit("undo", () => travel(false))], ["REDO", "ทำซ้ำ", () => deckEdit("redo", () => travel(true))], ["COPY", "คัดลอกที่เลือก", () => deckEdit("copy")], ["CUT", "ตัดที่เลือก", () => deckEdit("cut")], ["ALL", "เลือกทั้งหมด", () => deckEdit("selectAll")]],
  [["HOME", "หน้าแรก", () => runKey("home")], ["WORK", "Workspaces", () => runKey("railWorkspaces")], ["CAL", "ปฏิทิน", () => runKey("railCalendar")], ["LIB", "Library", () => runKey("railLibrary")], ["VIEW", "Vesper View", () => runKey("quickView")], ["SOCIAL", "Pantip · Pinterest", () => runKey("railPantip")], ["ENIGMA", "Enigma", () => runKey("railEnigma")], ["SET", "ตั้งค่า", () => runKey("railSettings")]],
  [["NEW", "workspace ใหม่", () => newProject()], ["OPEN", "เปิดไฟล์ workspace (นำเข้า)", () => $("restore").click()], ["ADD", "เพิ่มไฟล์ลง workspace", () => $("file").click()], ["NOTE", "โน้ตใหม่", () => $("add").click()], ["SAVE", "บันทึก workspace เป็นไฟล์ (ส่งออก)", () => $("backup").click()], ["FIND", "ค้นหาคำสั่ง โน้ต และไฟล์", () => palette()]]
];
const DK = {cx: 290, cy: 322, hole: 58, ring: 56, right: 990, top: 34, row: 57};  // layout in the 1000 × 330 drawing
let deck = null, deckModeAt = 0;
const deckEditable = t => !!t && (t.isContentEditable || t.matches?.("input,textarea") && typeof t.selectionStart === "number" && !t.readOnly && !t.disabled);

function openDeck() {
  closeDeck(true);
  const back = document.activeElement, box = el("div", "deck"), read = el("div", "deck-read"), mode = el("b"), name = el("span"), say = el("small");
  const drawing = svg("svg", {viewBox: "0 0 1000 330"}), arc = svg("g", {transform: `translate(${DK.cx - RS} ${DK.cy - RS})`}), modeText = svg("text", {x: DK.cx, y: DK.cy - 24, class: "deck-hole"});
  const keys = [], rows = [];
  box.tabIndex = -1; box.setAttribute("role", "toolbar"); box.setAttribute("aria-label", "Vesper Deck · ลูกศรเลือก Enter กด ล้อเมาส์หรือ PageUp/PageDown สลับชุด Esc ปิด");
  say.setAttribute("role", "status");
  const add = (parent, g, shape, label, more) => {
    const t = svg("text", label.at); t.textContent = label.text || "";
    g.id = "deck-k" + keys.length; g.setAttribute("role", "button"); g.classList.add("k"); g.append(shape, t); parent.append(g);
    keys.push({g, ...more}); return keys.length - 1;
  };
  DECK_ARC.forEach((ring, i) => {  // half rings around the bottom-left centre, drawn with the radial menu's sector()
    const r1 = DK.hole + i * DK.ring, r2 = r1 + DK.ring - 4, step = 180 / ring.length;
    rows.push(ring.map(([text, desc, run], j) => {
      const a = -90 + j * step, mid = a + step / 2, [x, y] = rpt((r1 + r2) / 2, mid), g = svg("g");
      g.setAttribute("aria-label", text + " · " + desc);
      return add(arc, g, svg("path", {d: sector(r1, r2, a + .6, a + step - .6)}), {text, at: {x, y, transform: `rotate(${mid} ${x} ${y})`}}, {label: text, desc, run, keep: i < 2 && text !== "ESC"});
    }));
  });
  // Key rows hug the arc: each row starts where the outer ring ends at that height.
  const R = DK.hole + DK.ring * DECK_ARC.length, edge = y => DK.cx + Math.sqrt(Math.max(0, R * R - (DK.cy - y) ** 2)) + 12;
  for (let r = 0, k = 0; r < 5; r++) {
    const yt = DK.top + r * DK.row, yb = yt + DK.row - 6, xt = edge(yt), xb = edge(yb), n = Math.round((DK.right - xb) / 60), w = (DK.right - xb) / n, row = [];
    for (let j = 0; j < n; j++, k++) {
      const x1 = xb + j * w, x2 = x1 + w - 6, left = j ? [x1, x1] : [Math.max(xt, xb - 60), xb];  // the top row starts above the arc: cap its slant
      row.push(add(drawing, svg("g", {class: "kb"}), svg("polygon", {points: `${left[0]},${yt} ${x2},${yt} ${x2},${yb} ${left[1]},${yb}`}), {at: {x: (x1 + x2) / 2, y: (yt + yb) / 2}}, {kb: k}));
    }
    rows.push(row);
  }
  drawing.append(arc, modeText);
  read.append(mode, name, say); box.append(read, drawing);
  ($("dialog").matches(":modal") ? $("dialog") : document.body).append(box);  // inside a modal dialog, or it would be inert
  deck = {box, keys, rows, mode, name, say, modeText, back, target: deckEditable(back) ? back : null, sel: null, at: -1, wheel: 0};
  if (deck.target) deckSaveSel();
  say.textContent = deck.target ? "พิมพ์ลง: " + (deck.target.getAttribute("aria-label") || deck.target.placeholder || deck.target.closest("label")?.firstChild?.textContent || "ช่องที่เลือกไว้") : "ไม่มีช่องพิมพ์ · กดตัวอักษรจะคัดลอกไว้ให้วาง";
  paintDeck(); pickDeck(-1);
  const keyOf = e => keys.findIndex(k => k.g === e.target.closest?.(".k"));
  box.onpointerdown = e => { if (e.button !== 1) e.preventDefault(); };  // keep the caret where it is
  box.onpointermove = e => { const i = keyOf(e); if (i >= 0) pickDeck(i); };
  box.onclick = e => runDeck(keyOf(e));
  box.addEventListener("wheel", e => {  // a mouse notch or a two-finger swipe on the touchpad changes the set
    e.preventDefault(); deck.wheel += e.deltaY;
    if (Math.abs(deck.wheel) >= 60) { deckMode(Math.sign(deck.wheel)); deck.wheel = 0; }
  }, {passive: false});
  box.onkeydown = e => {
    const move = {ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0]}[e.key], page = {PageDown: 1, PageUp: -1}[e.key];
    if (move) pickDeck(deckMove(...move));
    else if (page) deckMode(page);
    else if (e.key === "Enter" || e.key === " ") runDeck(deck.at, true);
    else if (e.key === "Escape" || e.key === "Tab") closeDeck();
    else return;
    e.preventDefault();
  };
  box.focus({preventScroll: true});
}
function deckMove(dr, dc) {
  const {rows, at} = deck;
  if (at < 0) return rows[0][0];
  const r = rows.findIndex(row => row.includes(at)), c = rows[r].indexOf(at);
  if (dc) return rows[r][(c + dc + rows[r].length) % rows[r].length];
  const to = rows[(r + dr + rows.length) % rows.length];  // same place along the next row
  return to[Math.round(c / Math.max(1, rows[r].length - 1) * (to.length - 1))];
}
const deckChars = () => [...DECK_MODES[deckModeAt][2]];
function paintDeck() {
  const [label, desc] = DECK_MODES[deckModeAt], chars = deckChars();
  deck.mode.textContent = label + " · " + desc; deck.modeText.textContent = label;
  for (const k of deck.keys) if (k.kb != null) {
    const c = chars[k.kb] || "";
    k.g.lastChild.textContent = /\p{M}/u.test(c) ? "◌" + c : c;  // a Thai tone mark alone needs a base to show
    k.g.classList.toggle("off", !c); k.g.setAttribute("aria-label", c || "ว่าง");
  }
}
function pickDeck(at) {
  deck.at = at; deck.keys.forEach((k, i) => k.g.classList.toggle("on", i === at));
  const k = deck.keys[at], c = k?.kb != null && deckChars()[k.kb];
  deck.name.textContent = !k ? "ชี้หรือใช้ลูกศรเพื่อเลือก" : k.kb == null ? k.label + " · " + k.desc : c ? (deck.target ? "พิมพ์ " : "คัดลอก ") + c : "ว่าง";
  if (k) deck.box.setAttribute("aria-activedescendant", k.g.id); else deck.box.removeAttribute("aria-activedescendant");
}
function runDeck(i, byKey) {
  const k = deck?.keys[i];
  if (!k) return;
  if (byKey) { k.g.classList.add("hit"); setTimeout(() => k.g.classList.remove("hit"), 140); }
  if (k.kb != null) { const c = deckChars()[k.kb]; if (c) deckType(c); return; }
  if (!k.keep) closeDeck(true);
  k.run();
}
function deckMode(d) {
  deckModeAt = (deckModeAt + d + DECK_MODES.length) % DECK_MODES.length;
  paintDeck(); pickDeck(deck.at);
}
// Put focus and the caret back in the text box, act there, remember the caret, and come back to the deck.
function deckFocus() {
  const t = deck.target;
  if (!t?.isConnected) return null;
  t.focus({preventScroll: true});
  if (Array.isArray(deck.sel)) t.setSelectionRange(...deck.sel);
  else if (deck.sel) { getSelection().removeAllRanges(); getSelection().addRange(deck.sel); }
  return t;
}
function deckSaveSel() {
  const t = deck.target;
  deck.sel = typeof t.selectionStart === "number" ? [t.selectionStart, t.selectionEnd] : getSelection().rangeCount ? getSelection().getRangeAt(0).cloneRange() : null;
}
function deckType(c) {
  if (deckFocus()) { document.execCommand("insertText", false, c); deckSaveSel(); deck.box.focus({preventScroll: true}); return; }  // execCommand keeps the box's own undo
  const d = deck;
  navigator.clipboard.writeText(c).then(() => { d.say.textContent = "คัดลอก " + c + " แล้ว · วางด้วย Ctrl+V"; }, () => { d.say.textContent = "คัดลอกไม่ได้"; });
}
function deckEdit(cmd, fallback) {
  if (deckFocus()) { document.execCommand(cmd); deckSaveSel(); deck.box.focus({preventScroll: true}); }
  else if (fallback) fallback();
  else deck.say.textContent = "ยังไม่มีช่องพิมพ์ · คลิกช่องพิมพ์ก่อน แล้วค่อยเปิด Deck";
}
function toggleDeck() { if (deck) closeDeck(); else openDeck(); }
function closeDeck(now) {
  if (!deck) return;
  const {box, back} = deck;
  deck = null;
  if (box.contains(document.activeElement) && back?.isConnected) back.focus({preventScroll: true});
  if (now || matchMedia("(prefers-reduced-motion: reduce)").matches) box.remove();
  else { box.classList.add("leaving"); setTimeout(() => box.remove(), 120); }
}

// The middle button anywhere but a link (links keep "open in new tab"); preventing it also stops autoscroll.
document.addEventListener("mousedown", e => {
  if (e.button !== 1 || !state || e.target.closest?.("a[href]")) return;
  e.preventDefault(); toggleDeck();
});
document.addEventListener("pointerdown", e => { if (deck && e.button !== 1 && !deck.box.contains(e.target)) closeDeck(); }, true);
