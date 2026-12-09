"use strict";
// Day page: click a day in Calendar to see it as a clock. Events sit on the outer ring by time, the hand
// shows now, a click opens the event's card (with a photo if you add one), and seven day rings below
// step through the week. The × goes back to the month. The "วงหมุน" view shows all 24 hours as a big dial with
// only its right half on screen and a marker at 3 o'clock pointing at the card: drag, scroll or use the arrow keys to turn
// it, and the time under the marker reads out.
const DAY_NAMES = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const PRIO = {3: "ต้องทำ", 2: "ควรทำ", 1: "ทำก็ได้"};
const dayState = {half: null, pick: null, slide: "", mode: localStorage.getItem("vesper.dayMode") === "wheel" ? "wheel" : "clock", turn: null, shown: null};
const SVG_NS = "http://www.w3.org/2000/svg";
function svg(tag, attrs = {}) { const n = document.createElementNS(SVG_NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; }
const polar = (r, deg) => [320 + r * Math.sin(deg * Math.PI / 180), 320 - r * Math.cos(deg * Math.PI / 180)];
// An arc on radius r from a to b degrees (clockwise from 12 o'clock); reversed so text along it reads upright.
function arcPath(r, a, b, reverse) {
  const [x1, y1] = polar(r, reverse ? b : a), [x2, y2] = polar(r, reverse ? a : b);
  return `M${x1} ${y1}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} ${reverse ? 0 : 1} ${x2} ${y2}`;
}
const dayEvents = date => (project().events || []).filter(t => t.date === date).sort((a, b) => (a.start ?? 1500) - (b.start ?? 1500));
const eventColor = t => t.fixed ? "var(--mint)" : "var(--amber)";
const span = t => t.start == null ? "ยังไม่ลงเวลา" : E.hm(t.start) + "–" + E.hm(t.start + t.dur);

function openDay(date, pick = null) {
  calendarDay = date; dayState.pick = pick; dayState.half = null; dayState.turn = null;
  if (project().view.tab !== "calendar") tab("calendar"); else drawCalendar();
}
function closeDay() { calendarDay = null; dayState.pick = null; $("dayPage").hidden = true; drawCalendar(); $("calendar").querySelector(".cal-cell.today button")?.focus(); }

function drawDay(date) {
  const events = dayEvents(date), today = localDay(), now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
  const timed = events.filter(t => t.start != null);
  const focus = date === today ? nowMin : timed[0]?.start ?? 540, wheel = dayState.mode === "wheel", range = wheel ? 1440 : 720, per = 360 / range;
  dayState.half ??= focus < 720 ? "am" : "pm"; dayState.turn ??= focus;
  const from = wheel ? 0 : dayState.half === "am" ? 0 : 720, day = new Date(date + "T12:00:00");
  // Its own full page over the app, not a dialog: × or Escape returns to the month.
  let page = $("dayPage");
  if (!page) {
    page = el("section", "day-view"); page.id = "dayPage"; page.tabIndex = -1; document.body.append(page);
    page.onkeydown = e => { if (e.key === "Escape" && !$("dialog").matches(":modal")) closeDay(); };
  }
  const opening = page.hidden || !page.childElementCount; page.hidden = false; page.setAttribute("aria-label", "แผนของวัน " + date);

  const head = el("div", "day-head"), badge = el("div", "day-badge"), close = el("button", "day-close", "×");
  badge.append(el("small", "", new Intl.DateTimeFormat("th-TH", {weekday: "long"}).format(day)), el("b", "", String(day.getDate())));
  const titles = el("div", "day-titles");
  titles.append(el("h2", "", new Intl.DateTimeFormat("th-TH", {dateStyle: "long"}).format(day)), el("p", "", events.length ? events.length + " รายการ" : "ยังไม่มีแผนวันนี้"));
  close.setAttribute("aria-label", "ปิด กลับไปปฏิทิน"); close.title = "กลับไปปฏิทิน"; close.onclick = closeDay;
  const add = el("button", "day-add primary", "+ เพิ่มงาน"); add.onclick = () => editEvent(date);
  const look = segTabs("มุมมอง", [["clock", "นาฬิกา"], ["wheel", "วงหมุน"]], dayState.mode, m => { dayState.mode = m; localStorage.setItem("vesper.dayMode", m); drawCalendar(); });
  head.append(badge, titles, look, ...wheel ? [] : [segTabs("ช่วงเวลา", [["am", "เช้า 00–12"], ["pm", "บ่าย 12–24"]], dayState.half, h => { dayState.half = h; drawCalendar(); })], add, close);

  // Clock: hour face inside, a track for events outside it.
  const clock = svg("svg", {viewBox: "0 0 640 640", class: "day-clock", role: "img", "aria-label": "นาฬิกาแผนของวัน"});
  const defs = svg("defs"); clock.append(defs,
    svg("circle", {cx: 320, cy: 320, r: 276, class: "track"}),
    svg("circle", {cx: 320, cy: 320, r: 228, class: "face"}));
  for (let i = 0; i < range / 15; i++) {
    const [x1, y1] = polar(228, i * 15 * per), [x2, y2] = polar(i % 4 ? 220 : 210, i * 15 * per);
    clock.append(svg("line", {x1, y1, x2, y2, class: i % 4 ? "tick" : "tick hour"}));
  }
  for (let h = 0; h < range / 60; h++) {
    const [x, y] = polar(wheel ? 190 : 180, h * 60 * per), t = svg("text", {x, y, class: "num"}); t.textContent = from / 60 + h;
    if (wheel) t.setAttribute("transform", `rotate(${h * 15 - 90} ${x} ${y})`);  // numbers read upright as they pass the marker at 3 o'clock
    clock.append(t);
  }
  const shown = timed.map(t => ({t, a: Math.max(0, t.start - from) * per, b: Math.min(range, t.start + t.dur - from) * per})).filter(x => x.b > x.a);
  shown.forEach(({t, a, b}, i) => {
    const g = svg("g", {class: "slot" + (t.done ? " done" : "") + (dayState.pick === t.id ? " picked" : ""), tabindex: 0, role: "button", "data-id": t.id, "aria-label": `${t.title} ${span(t)}`});
    const end = Math.max(b, a + 1.5), mid = (a + end) / 2, flip = !wheel && mid > 90 && mid < 270;
    g.append(svg("path", {d: arcPath(276, a + .6, end - .6), class: "band", stroke: eventColor(t)}));
    const id = "dayArc" + i; defs.append(svg("path", {id, d: arcPath(276, a, end, flip)}));
    const label = svg("text", {class: "band-label", dy: 5}), path = svg("textPath", {href: "#" + id, startOffset: t.photo && !flip ? "56%" : t.photo ? "44%" : "50%"});  // clear of the photo at the band's start
    path.textContent = (end - a) * 4.8 > t.title.length * 9 + 20 ? t.title : (end - a) > 8 ? t.title.slice(0, Math.floor((end - a) * .5)) + "…" : "";
    label.append(path); g.append(label);
    if (t.photo) {  // the event's photo rides the start of its band, like an avatar
      const [x, y] = polar(276, a + 4), clip = svg("clipPath", {id: id + "c"});
      clip.append(svg("circle", {cx: x, cy: y, r: 17})); defs.append(clip);
      g.append(svg("image", {href: t.photo, x: x - 17, y: y - 17, width: 34, height: 34, "clip-path": `url(#${id}c)`, preserveAspectRatio: "xMidYMid slice"}), svg("circle", {cx: x, cy: y, r: 17, class: "photo-ring"}));
    }
    const pick = () => { dayState.pick = t.id; dayState.turn = t.start + t.dur / 2; drawCalendar(); };
    g.onclick = pick; g.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } };
    clock.append(g);
  });
  if (date === today && nowMin >= from && nowMin < from + range) {
    // On the dial the centre sits on the clipped left edge under the readout, so the hand starts and labels further in.
    const deg = (nowMin - from) * per, [x0, y0] = polar(wheel ? 160 : 0, deg), [x, y] = polar(304, deg), [lx, ly] = polar(wheel ? 140 : 326, deg), t = svg("text", {x: lx, y: ly, class: "now-label"});
    t.textContent = E.hm(nowMin); if (wheel) t.setAttribute("transform", `rotate(${deg - 90} ${lx} ${ly})`);
    clock.append(svg("line", {x1: x0, y1: y0, x2: x, y2: y, class: "now-hand"}), ...wheel ? [] : [svg("circle", {cx: 320, cy: 320, r: 6, class: "now-dot"})], t);
  }
  const off = timed.length - shown.length;
  const stage = el("div", "day-stage"), side = el("aside", "day-side"), clockBox = el("div", "day-clock-box" + (dayState.slide ? " " + dayState.slide : ""));
  clockBox.append(wheel ? dial(clock, timed) : clock);
  if (off) { const more = action(`อีก ${off} รายการช่วง${dayState.half === "am" ? "บ่าย" : "เช้า"} →`, () => { dayState.half = dayState.half === "am" ? "pm" : "am"; drawCalendar(); }); more.classList.add("day-more"); clockBox.append(more); }
  const picked = events.find(t => t.id === dayState.pick);
  side.append(picked ? eventCard(picked, date) : dayList(events));
  stage.append(clockBox, side);
  page.replaceChildren(head, stage, weekStrip(date));
  dayState.slide = "";
  if (opening) page.focus({preventScroll: true});
}

function dayList(events) {
  const box = el("div", "day-list");
  box.append(el("h3", "", "แผนของวันนี้"));
  if (!events.length) box.append(el("p", "empty", "กด + เพิ่มงาน เพื่อลงแผนให้วันนี้"));
  for (const t of events) {
    const b = el("button", "day-item" + (t.done ? " done" : "")), dot = el("i");
    dot.style.background = eventColor(t);
    b.append(dot, el("span", "", t.title), el("small", "", span(t)));
    b.onclick = () => { dayState.pick = t.id; if (t.start != null) { dayState.half = t.start < 720 ? "am" : "pm"; dayState.turn = t.start + t.dur / 2; } drawCalendar(); };
    box.append(b);
  }
  return box;
}

function eventCard(t, date) {
  const card = el("article", "day-card"), close = el("button", "day-card-close", "×");
  card.style.setProperty("--accent", eventColor(t));
  close.setAttribute("aria-label", "ปิดรายละเอียด"); close.onclick = () => { dayState.pick = null; drawCalendar(); };
  const photo = el("div", "day-photo"), file = el("input");
  file.type = "file"; file.accept = "image/png,image/jpeg,image/webp,image/gif"; file.hidden = true;
  file.onchange = guarded(async () => { if (file.files[0]) savePhoto(t, await shrinkPhoto(file.files[0])); });
  if (t.photo) { const img = el("img"); img.alt = "รูปของ " + t.title; img.src = t.photo; photo.append(img); }
  const pickPhoto = action(t.photo ? "เปลี่ยนรูป" : "+ เพิ่มรูป", () => file.click());
  photo.append(file, pickPhoto);
  if (t.photo) photo.append(action("ลบรูป", () => savePhoto(t, null)));
  const chips = el("div", "day-chips");
  for (const text of [t.fixed ? "นัดตายตัว" : "งานยืดหยุ่น", PRIO[t.prio], t.energy === "hi" ? "ต้องโฟกัส" : "งานเบา", t.deadline != null && "ส่งก่อน " + E.hm(t.deadline)].filter(Boolean)) chips.append(el("span", "", text));
  const done = action(t.done ? "↺ ยังไม่เสร็จ" : "✓ เสร็จแล้ว", () => updateEvent({...t, done: !t.done}));
  const edit = action("แก้ไข", () => editEvent(date, t));
  const actions = el("div", "day-actions"); actions.append(done, edit);
  card.append(close, el("small", "day-time", span(t) + " · " + t.dur + " นาที"), el("h3", "", t.title), chips, photo, actions);
  return card;
}
function updateEvent(next) { calendarCommit((project().events || []).map(e => e.id === next.id ? next : e)); }
function savePhoto(t, photo) { const n = {...t}; if (photo) n.photo = photo; else delete n.photo; updateEvent(n); }
// Photos are shrunk to a 480px JPEG and kept on the event, so backups carry them without the asset store.
async function shrinkPhoto(file) {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 15e6) throw Error("ใช้รูป PNG, JPEG, WebP หรือ GIF ขนาดไม่เกิน 15 MB");
  const img = await createImageBitmap(file), scale = Math.min(1, 480 / Math.max(img.width, img.height)), c = el("canvas");
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const url = c.toDataURL("image/jpeg", .82);
  if (url.length > 300000) throw Error("รูปนี้ใหญ่เกินไป ลองรูปที่เล็กลง");
  return url;
}

// Seven day rings: each shows that day's events around 24 hours.
function weekStrip(date) {
  const strip = el("nav", "day-week"), today = localDay(), monday = E.addDays(date, -((new Date(date + "T12:00:00").getDay() + 6) % 7));
  strip.setAttribute("aria-label", "สัปดาห์นี้");
  const move = n => { calendarDay = E.addDays(date, n * 7); dayState.pick = null; dayState.half = null; dayState.turn = null; dayState.slide = n < 0 ? "from-left" : "from-right"; drawCalendar(); };
  const prev = el("button", "day-step", "‹"), next = el("button", "day-step", "›");
  prev.setAttribute("aria-label", "สัปดาห์ก่อน"); next.setAttribute("aria-label", "สัปดาห์ถัดไป");
  prev.onclick = () => move(-1); next.onclick = () => move(1);
  const days = el("div", "day-rings");
  for (let i = 0; i < 7; i++) {
    const d = E.addDays(monday, i), b = el("button", "day-ring" + (d === date ? " on" : "") + (d === today ? " today" : "")), ring = svg("svg", {viewBox: "0 0 64 64", "aria-hidden": "true"});
    ring.append(svg("circle", {cx: 32, cy: 32, r: 27, class: "ring-track"}));
    for (const t of dayEvents(d).filter(t => t.start != null)) {
      const a = t.start / 1440 * 360, b2 = Math.min(1440, t.start + Math.max(t.dur, 15)) / 1440 * 360, [x1, y1] = [32 + 27 * Math.sin(a * Math.PI / 180), 32 - 27 * Math.cos(a * Math.PI / 180)], [x2, y2] = [32 + 27 * Math.sin(b2 * Math.PI / 180), 32 - 27 * Math.cos(b2 * Math.PI / 180)];
      ring.append(svg("path", {d: `M${x1} ${y1}A27 27 0 ${b2 - a > 180 ? 1 : 0} 1 ${x2} ${y2}`, stroke: eventColor(t), class: "ring-arc" + (t.done ? " done" : "")}));
    }
    const day = new Date(d + "T12:00:00"), count = dayEvents(d).length;
    b.append(ring, el("small", "", DAY_NAMES[day.getDay()]), el("b", "", String(day.getDate())));
    b.setAttribute("aria-label", new Intl.DateTimeFormat("th-TH", {dateStyle: "full"}).format(day) + (count ? " · " + count + " รายการ" : ""));
    if (d === date) b.setAttribute("aria-current", "date");
    b.onclick = () => { calendarDay = d; dayState.pick = null; dayState.half = null; dayState.turn = null; drawCalendar(); };
    days.append(b);
  }
  strip.append(prev, days, next);
  return strip;
}

// The 24-hour dial: only its right half shows. The pointer turns it 1:1 by angle, a flick carries on and settles on
// a quarter hour, and grabbing it mid-spin stops it where it is. dayState.turn is the minute under the marker at 3 o'clock.
function dial(clock, timed) {
  const box = el("div", "day-dial"), win = el("div", "day-dial-win"), read = el("button", "day-dial-read"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  box.tabIndex = 0; box.setAttribute("role", "slider"); box.setAttribute("aria-label", "หมุนวงเวลา"); box.setAttribute("aria-valuemin", 0); box.setAttribute("aria-valuemax", 1439);
  read.append(el("b"), el("span"));
  win.append(clock); box.append(win, el("i", "day-dial-mark"), read);
  const minute = () => ((Math.round(dayState.turn / 5) * 5) % 1440 + 1440) % 1440, under = () => timed.find(t => minute() >= t.start && minute() < t.start + t.dur);
  const set = (turn, how) => {  // how: "hold" follows the finger, "step" for wheel and keys, "settle" after a flick
    dayState.turn = dayState.shown = turn;
    clock.style.transition = how === "hold" ? "none" : how === "step" ? "transform 180ms var(--ease-out)" : "";
    clock.style.transform = `rotate(${90 - turn * .25}deg)`;
    const m = minute(), hit = under();
    read.querySelector("b").textContent = E.hm(m); read.querySelector("span").textContent = hit ? hit.title : "ว่าง";
    read.disabled = !hit; box.setAttribute("aria-valuenow", m); box.setAttribute("aria-valuetext", E.hm(m) + (hit ? " " + hit.title : ""));
    for (const g of clock.querySelectorAll(".slot")) g.classList.toggle("at-mark", g.dataset.id === hit?.id);
  };
  const open = () => { const hit = under(); if (hit) { dayState.pick = hit.id; drawCalendar(); } };
  read.onclick = open;
  // Arriving from another turn (a picked event, another day), spin over from where it was, the short way round.
  const was = dayState.shown, to = dayState.turn;
  set(to, "hold");
  if (was != null && was !== to && !still) clock.animate([{transform: `rotate(${90 - (to + ((was - to) % 1440 + 2160) % 1440 - 720) * .25}deg)`}, {transform: `rotate(${90 - to * .25}deg)`}], {duration: 520, easing: "cubic-bezier(.23,1,.32,1)"});
  const angle = e => { const r = clock.getBoundingClientRect(); return Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) * 180 / Math.PI; };
  let drag = null;
  box.onpointerdown = e => {
    if (e.button) return;
    const m = new DOMMatrix(getComputedStyle(clock).transform), seen = (90 - Math.atan2(m.b, m.a) * 180 / Math.PI) / .25;  // where it is now, mid-spin or not
    drag = {x: e.clientX, y: e.clientY, at: angle(e), turn: dayState.turn + (((seen - dayState.turn) % 1440 + 2160) % 1440 - 720), moved: false, trail: []};
    clock.getAnimations().forEach(a => a.cancel()); set(drag.turn, "hold");  // grabbing it mid-spin stops it where it is
  };
  box.onpointermove = e => {
    if (!drag) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;  // a tap still reaches the event it lands on
      drag.moved = true; box.setPointerCapture(e.pointerId); box.classList.add("grabbing");
    }
    const a = angle(e), d = ((a - drag.at) % 360 + 540) % 360 - 180;
    drag.at = a; drag.turn -= d / .25; set(drag.turn, "hold");
    drag.trail = [...drag.trail.filter(p => e.timeStamp - p[0] < 90), [e.timeStamp, drag.turn]];
  };
  box.onpointerup = box.onpointercancel = e => {
    if (drag?.moved) {
      const [t0, turn0] = drag.trail[0] || [e.timeStamp, drag.turn], v = (drag.turn - turn0) / Math.max(16, e.timeStamp - t0);  // minutes per ms
      set(Math.round((drag.turn + (still ? 0 : v * 260)) / 15) * 15, "settle");
      box.classList.remove("grabbing");
    }
    drag = null;
  };
  box.onclick = e => { if (e.target === box) box.focus(); };
  box.addEventListener("wheel", e => { e.preventDefault(); set(dayState.turn + (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * .15, "step"); }, {passive: false});
  box.onkeydown = e => {
    const by = {ArrowRight: 15, ArrowDown: 15, ArrowLeft: -15, ArrowUp: -15, PageDown: 60, PageUp: -60}[e.key];
    if (by) { e.preventDefault(); set(Math.round(dayState.turn / 15) * 15 + by, "step"); }
    else if (e.key === "Home") { e.preventDefault(); const n = new Date(); set(n.getHours() * 60 + n.getMinutes(), "settle"); }
    else if (e.key === "Enter") { e.preventDefault(); open(); }
  };
  return box;
}
