"use strict";
// Day page: click a day in Calendar to see it as a clock. Events sit on the outer ring by time, the hand
// shows now, a click opens the event's card (with a photo if you add one), and seven day rings below
// step through the week. The × goes back to the month.
const DAY_NAMES = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const PRIO = {3: "ต้องทำ", 2: "ควรทำ", 1: "ทำก็ได้"};
const dayState = {half: null, pick: null, slide: ""};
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
  calendarDay = date; dayState.pick = pick; dayState.half = null;
  if (project().view.tab !== "calendar") tab("calendar"); else drawCalendar();
}
function closeDay() { calendarDay = null; dayState.pick = null; $("dayPage").hidden = true; drawCalendar(); $("calendar").querySelector(".cal-cell.today button")?.focus(); }

function drawDay(date) {
  const events = dayEvents(date), today = localDay(), now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
  const timed = events.filter(t => t.start != null);
  dayState.half ??= (date === today ? nowMin : timed[0]?.start ?? 540) < 720 ? "am" : "pm";
  const from = dayState.half === "am" ? 0 : 720, day = new Date(date + "T12:00:00");
  // Its own full page over the app, not a dialog: × or Escape returns to the month.
  let page = $("dayPage");
  if (!page) {
    page = el("section", "day-view"); page.id = "dayPage"; page.tabIndex = -1; document.body.append(page);
    page.onkeydown = e => { if (e.key === "Escape" && !$("dialog").open) closeDay(); };
  }
  const opening = page.hidden || !page.childElementCount; page.hidden = false; page.setAttribute("aria-label", "แผนของวัน " + date);

  const head = el("div", "day-head"), badge = el("div", "day-badge"), close = el("button", "day-close", "×");
  badge.append(el("small", "", new Intl.DateTimeFormat("th-TH", {weekday: "long"}).format(day)), el("b", "", String(day.getDate())));
  const titles = el("div", "day-titles");
  titles.append(el("h2", "", new Intl.DateTimeFormat("th-TH", {dateStyle: "long"}).format(day)), el("p", "", events.length ? events.length + " รายการ" : "ยังไม่มีแผนวันนี้"));
  close.setAttribute("aria-label", "ปิด กลับไปปฏิทิน"); close.title = "กลับไปปฏิทิน"; close.onclick = closeDay;
  const add = el("button", "day-add primary", "+ เพิ่มงาน"); add.onclick = () => editEvent(date);
  head.append(badge, titles, segTabs("ช่วงเวลา", [["am", "เช้า 00–12"], ["pm", "บ่าย 12–24"]], dayState.half, h => { dayState.half = h; drawCalendar(); }), add, close);

  // Clock: hour face inside, a track for events outside it.
  const clock = svg("svg", {viewBox: "0 0 640 640", class: "day-clock", role: "img", "aria-label": "นาฬิกาแผนของวัน"});
  const defs = svg("defs"); clock.append(defs,
    svg("circle", {cx: 320, cy: 320, r: 276, class: "track"}),
    svg("circle", {cx: 320, cy: 320, r: 228, class: "face"}));
  for (let i = 0; i < 48; i++) {
    const [x1, y1] = polar(228, i * 7.5), [x2, y2] = polar(i % 4 ? 220 : 210, i * 7.5);
    clock.append(svg("line", {x1, y1, x2, y2, class: i % 4 ? "tick" : "tick hour"}));
  }
  for (let h = 0; h < 12; h++) {
    const [x, y] = polar(180, h * 30), t = svg("text", {x, y, class: "num"}); t.textContent = from / 60 + h; clock.append(t);
  }
  const shown = timed.map(t => ({t, a: Math.max(0, t.start - from) / 2, b: Math.min(720, t.start + t.dur - from) / 2})).filter(x => x.b > x.a);
  shown.forEach(({t, a, b}, i) => {
    const g = svg("g", {class: "slot" + (t.done ? " done" : "") + (dayState.pick === t.id ? " picked" : ""), tabindex: 0, role: "button", "aria-label": `${t.title} ${span(t)}`});
    const end = Math.max(b, a + 1.5), mid = (a + end) / 2, flip = mid > 90 && mid < 270;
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
    const pick = () => { dayState.pick = t.id; drawCalendar(); };
    g.onclick = pick; g.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } };
    clock.append(g);
  });
  if (date === today && nowMin >= from && nowMin < from + 720) {
    const [x, y] = polar(304, (nowMin - from) / 2), [lx, ly] = polar(326, (nowMin - from) / 2), t = svg("text", {x: lx, y: ly, class: "now-label"});
    t.textContent = E.hm(nowMin);
    clock.append(svg("line", {x1: 320, y1: 320, x2: x, y2: y, class: "now-hand"}), svg("circle", {cx: 320, cy: 320, r: 6, class: "now-dot"}), t);
  }
  const off = timed.length - shown.length;
  const stage = el("div", "day-stage"), side = el("aside", "day-side"), clockBox = el("div", "day-clock-box" + (dayState.slide ? " " + dayState.slide : ""));
  clockBox.append(clock);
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
    b.onclick = () => { dayState.pick = t.id; if (t.start != null) dayState.half = t.start < 720 ? "am" : "pm"; drawCalendar(); };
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
  const move = n => { calendarDay = E.addDays(date, n * 7); dayState.pick = null; dayState.half = null; dayState.slide = n < 0 ? "from-left" : "from-right"; drawCalendar(); };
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
    b.onclick = () => { calendarDay = d; dayState.pick = null; dayState.half = null; drawCalendar(); };
    days.append(b);
  }
  strip.append(prev, days, next);
  return strip;
}
