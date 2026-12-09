"use strict";
// Right-click anywhere for a radial shortcut wheel of the rail's features. Vesper View and Trace also get an outer
// ring: open full, or float it as a small window over whatever you are doing. Shift + right-click, text, links,
// images and anything with its own right-click menu keep the browser's menu.
const RADIAL_FLOAT = new Set(["quickView", "railTrace"]);
const RADIAL_GO = {railHome: () => { openHome(); $("homePrompt").focus(); }};
let radial = null;

function radialItems() {
  return [...document.querySelectorAll(".home-rail button")].map(b => ({
    id: b.id, label: b.childNodes[1]?.textContent.trim() || b.textContent.trim(), icon: b.querySelector("svg"),
    go: RADIAL_GO[b.id] || (() => b.click()), float: RADIAL_FLOAT.has(b.id) && (() => floatOpen(() => b.click()))
  }));
}
// A feature in the shared dialog, shown non-modal in a corner so the page behind stays usable.
function floatOpen(open) {
  const d = $("dialog"); if (d.open) d.close();
  d.classList.add("floating"); d.style.left = d.style.top = ""; open();
}

const RS = 200, IN = 66, MID = 152, OUT = 192;  // centre, inner hole, ring edge, outer ring edge (px)
const rpt = (r, deg) => [RS + r * Math.sin(deg * Math.PI / 180), RS - r * Math.cos(deg * Math.PI / 180)];
function sector(r1, r2, a, b) {
  const [x1, y1] = rpt(r2, a), [x2, y2] = rpt(r2, b), [x3, y3] = rpt(r1, b), [x4, y4] = rpt(r1, a), big = b - a > 180 ? 1 : 0;
  return `M${x1} ${y1}A${r2} ${r2} 0 ${big} 1 ${x2} ${y2}L${x3} ${y3}A${r1} ${r1} 0 ${big} 0 ${x4} ${y4}Z`;
}

function openRadial(x, y) {
  closeRadial(true);
  const items = radialItems(), step = 360 / items.length, box = el("div", "radial"), svgNode = svg("svg", {viewBox: "0 0 400 400", width: 400, height: 400});
  box.setAttribute("role", "menu"); box.setAttribute("aria-label", "ทางลัด · ลูกศรเลือก Enter เปิด Shift+Enter เปิดซ้อน"); box.tabIndex = -1;
  box.style.left = Math.max(8, Math.min(innerWidth - 408, x - RS)) + "px"; box.style.top = Math.max(8, Math.min(innerHeight - 408, y - RS)) + "px";
  const outer = svg("g", {class: "radial-outer"}), center = el("div", "radial-center"), name = el("b"), hint = el("small");
  center.append(name, hint); svgNode.append(outer);
  items.forEach((it, i) => {
    const c = i * step, g = svg("g", {class: "radial-item", role: "menuitem", id: "radial-" + it.id, "aria-label": it.label + (it.float ? " · เปิดซ้อนได้" : "")});
    g.append(svg("path", {d: sector(IN, MID, c - step / 2 + .8, c + step / 2 - .8), class: "slice"}));
    const [ix, iy] = rpt(109, c);
    // Icons only on the ring, so it stays calm; the name shows in the centre as you aim.
    if (it.icon) { const ic = it.icon.cloneNode(true); ic.setAttribute("x", ix - 15); ic.setAttribute("y", iy - 15); ic.setAttribute("width", 30); ic.setAttribute("height", 30); g.append(ic); }
    else { const t = svg("text", {x: ix, y: iy}); t.textContent = it.label.slice(0, 2); g.append(t); }
    if (it.float) g.append(svg("circle", {cx: rpt(MID - 9, c)[0], cy: rpt(MID - 9, c)[1], r: 2.5, class: "radial-dot"}));  // marks the ones that can float
    svgNode.append(g); it.g = g; it.c = c;
  });
  box.append(svgNode, center); document.body.append(box);
  radial = {box, items, step, outer, name, hint, at: -1, sub: -1, x: x, y: y};
  pickRadial(-1, -1);
  box.onpointermove = e => aimRadial(e);
  box.onclick = e => { aimRadial(e); runRadial(radial.sub === 1); };
  box.onkeydown = e => {
    const n = radial.items.length, move = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[e.key];
    if (move) { e.preventDefault(); pickRadial(((radial.at < 0 ? (move > 0 ? -1 : 0) : radial.at) + move + n) % n, -1); }
    else if (e.key === "Enter") { e.preventDefault(); runRadial(e.shiftKey); }
    else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); closeRadial(); }
  };
  box.focus({preventScroll: true});
}
// Which slice the pointer points at, by angle from the centre; past the ring it picks the outer options.
function aimRadial(e) {
  const r = radial.box.getBoundingClientRect(), dx = e.clientX - r.left - RS, dy = e.clientY - r.top - RS, dist = Math.hypot(dx, dy);
  const deg = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
  if (dist < IN) return pickRadial(-1, -1);
  const cur = radial.items[radial.at], off = cur ? ((deg - cur.c + 540) % 360) - 180 : 999;
  if (dist > MID && cur?.float && Math.abs(off) <= 45) return pickRadial(radial.at, off < 0 ? 0 : 1);
  pickRadial(Math.round(deg / radial.step) % radial.items.length, -1);
}
function pickRadial(at, sub) {
  if (radial.at === at && radial.sub === sub) return;
  const changed = radial.at !== at; radial.at = at; radial.sub = sub;
  radial.items.forEach((it, i) => it.g.classList.toggle("on", i === at));
  const it = radial.items[at];
  if (changed) {
    radial.outer.replaceChildren();
    if (it?.float) for (const [k, text, a, b] of [[0, "เปิดเต็ม", it.c - 45, it.c], [1, "เปิดซ้อน", it.c, it.c + 45]]) {
      const g = svg("g", {class: "radial-sub", "data-sub": k}), [tx, ty] = rpt((MID + OUT) / 2 + 2, (a + b) / 2), t = svg("text", {x: tx, y: ty});
      g.append(svg("path", {d: sector(MID + 4, OUT, a + .8, b - .8), class: "slice"})); t.textContent = text; g.append(t); radial.outer.append(g);
    }
  }
  radial.outer.querySelectorAll(".radial-sub").forEach(g => g.classList.toggle("on", Number(g.dataset.sub) === sub));
  radial.name.textContent = it ? (sub === 1 ? "เปิดซ้อน · " : sub === 0 ? "เปิดเต็ม · " : "") + it.label : "Vesper";
  radial.hint.textContent = it ? (it.float ? "คลิกเปิด · ชี้ออกไปเพื่อเปิดซ้อน" : "คลิกเพื่อไป") : "เลือกทางลัด";
  if (it) radial.box.setAttribute("aria-activedescendant", it.g.id); else radial.box.removeAttribute("aria-activedescendant");
}
function runRadial(floating) {
  const it = radial?.items[radial.at];
  closeRadial(true);
  if (!it) return;
  if (floating && it.float) it.float(); else it.go();
}
function closeRadial(now) {
  if (!radial) return;
  const box = radial.box; radial = null;
  if (now || matchMedia("(prefers-reduced-motion: reduce)").matches) box.remove();
  else { box.classList.add("leaving"); setTimeout(() => box.remove(), 110); }
}

document.addEventListener("contextmenu", e => {
  if (e.target.closest?.(".radial")) { e.preventDefault(); return; }
  if (e.defaultPrevented || e.shiftKey || e.target.closest?.("input,textarea,select,[contenteditable],a[href],img,video,iframe,dialog") || String(getSelection())) return;
  e.preventDefault(); openRadial(e.clientX, e.clientY);
});
document.addEventListener("pointerdown", e => { if (radial && !radial.box.contains(e.target)) closeRadial(); }, true);
addEventListener("resize", () => closeRadial(true));
// The floating window: drag it by its title bar; it goes back to a normal dialog once closed.
// "close" fires a moment later, so skip it when the dialog was already reopened (floatOpen, dialog()).
$("dialog").addEventListener("close", () => { const d = $("dialog"); if (!d.open) { d.classList.remove("floating"); d.style.left = d.style.top = ""; } });
$("dialog").querySelector(".windowhead").addEventListener("pointerdown", e => {
  const d = $("dialog"); if (!d.classList.contains("floating") || e.target.closest("button")) return;
  const r = d.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top, head = e.currentTarget;
  head.setPointerCapture(e.pointerId);
  head.onpointermove = m => { d.style.left = Math.max(0, Math.min(innerWidth - 80, m.clientX - dx)) + "px"; d.style.top = Math.max(0, Math.min(innerHeight - 40, m.clientY - dy)) + "px"; };
  head.onpointerup = head.onpointercancel = () => { head.onpointermove = null; };
});
