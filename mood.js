// Mood: a small card on Home to log how today feels (5 levels), a week chart you can page back through,
// and a year wheel (right-click the card or press "ทั้งปี"). Kept only in this browser.
const MOOD_NAMES = ["แย่มาก", "แย่", "เฉย ๆ", "ดี", "ดีมาก"];
// The owner's chosen ramps: red → green (same hues, about a fifth less saturated and bright), and five of
// the six steps of a black → white scale.
const MOOD_COLORS = {color: ["#e03434", "#d6bd2d", "#cfe034", "#87cc47", "#358f1f"], mono: ["#000000", "#313131", "#616161", "#c2c2c2", "#f2f2f2"]};
const WEEK_DAYS = ["จ", "อ", "พ", "พฤ", "ศ", "ส", "อา"];
const moodState = {week: 0, year: new Date().getFullYear(), day: ""};

function moodData() {
  try { const d = JSON.parse(localStorage.getItem("vesper.mood")); return {days: d?.days && typeof d.days === "object" ? d.days : {}, palette: d?.palette === "mono" ? "mono" : "color"}; }
  catch { return {days: {}, palette: "color"}; }
}
function storeMood(data) {
  try { localStorage.setItem("vesper.mood", JSON.stringify(data)); return true; } catch { message("บันทึกไม่ได้ · พื้นที่ในเบราว์เซอร์เต็ม"); return false; }
}
const dayKey = d => d.toLocaleDateString("en-CA");  // local calendar day, YYYY-MM-DD
const moodOf = (data, key) => { const v = data.days[key]; return Number.isInteger(v) && v >= 1 && v <= 5 ? v : 0; };
const moodColor = (data, level) => MOOD_COLORS[data.palette][level - 1];
function setMood(key, level) {
  const data = moodData();
  if (key > dayKey(new Date())) return;  // no logging the future
  if (moodOf(data, key) === level || !level) delete data.days[key]; else data.days[key] = level;
  if (storeMood(data)) { paintMood(); if ($("dialog").open && $("dialogBody").querySelector(".mood-year,.mood-day")) moodYear(); }
}
function setPalette(palette) {
  const data = moodData(); data.palette = palette;
  if (storeMood(data)) { paintMood(); if ($("dialog").open && $("dialogBody").querySelector(".mood-year,.mood-day")) moodYear(); }
}
function paletteToggle(data) {
  const b = el("button", "mood-palette", data.palette === "mono" ? "ขาวดำ" : "สี");
  b.title = "สลับสีแดง→เขียว กับ ดำ→ขาว";
  b.setAttribute("aria-label", "โทนสีอารมณ์: " + b.textContent);
  b.style.setProperty("--ramp", "linear-gradient(90deg," + MOOD_COLORS[data.palette].join(",") + ")");
  b.onclick = () => setPalette(data.palette === "mono" ? "color" : "mono");
  return b;
}
function moodPicker(data, key) {
  const row = el("div", "mood-pick"), current = moodOf(data, key);
  row.setAttribute("role", "group"); row.setAttribute("aria-label", "เลือกอารมณ์");
  MOOD_NAMES.forEach((name, i) => {
    const b = el("button", ""), dot = el("i");
    dot.style.background = moodColor(data, i + 1);
    b.append(dot, el("span", "", name));
    b.setAttribute("aria-pressed", String(current === i + 1));
    b.onclick = () => setMood(key, i + 1);
    row.append(b);
  });
  return row;
}

// Monday-first week, `offset` weeks back from this one.
function weekDays(offset) {
  const start = new Date(); start.setHours(12, 0, 0, 0);
  start.setDate(start.getDate() - (start.getDay() + 6) % 7 - offset * 7);
  return Array.from({length: 7}, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
}
function weekChart(data, days) {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), today = dayKey(new Date());
  const make = (tag, attrs) => { const n = document.createElementNS(ns, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  svg.setAttribute("viewBox", "0 0 280 112"); svg.setAttribute("class", "mood-chart");
  const x = i => 20 + i * 40, y = level => 96 - (level - 1) * 20, defs = make("defs", {});
  svg.append(defs);
  for (let level = 1; level <= 5; level++) svg.append(make("line", {x1: 6, x2: 274, y1: y(level), y2: y(level), class: "grid"}));
  const points = days.map((d, i) => ({i, level: moodOf(data, dayKey(d))})).filter(p => p.level);
  // Smooth curve between logged days; each segment fades from one day's colour to the next, skipping empty days.
  points.slice(1).forEach((p, n) => {
    const q = points[n], id = "moodSeg" + p.i, mid = (x(q.i) + x(p.i)) / 2, g = make("linearGradient", {id, gradientUnits: "userSpaceOnUse", x1: x(q.i), x2: x(p.i), y1: 0, y2: 0});
    g.append(make("stop", {offset: 0, "stop-color": moodColor(data, q.level)}), make("stop", {offset: 1, "stop-color": moodColor(data, p.level)}));
    defs.append(g);
    svg.append(make("path", {d: `M${x(q.i)} ${y(q.level)}C${mid} ${y(q.level)} ${mid} ${y(p.level)} ${x(p.i)} ${y(p.level)}`, stroke: `url(#${id})`, class: "seg"}));
  });
  for (const p of points) {
    const c = make("circle", {cx: x(p.i), cy: y(p.level), r: 8, fill: moodColor(data, p.level), class: "dot"});
    const t = make("title", {}); t.textContent = WEEK_DAYS[p.i] + " · " + MOOD_NAMES[p.level - 1]; c.append(t); svg.append(c);
  }
  const labels = el("div", "mood-days");
  days.forEach((d, i) => { const s = el("span", dayKey(d) === today ? "now" : dayKey(d) > today ? "later" : "", WEEK_DAYS[i]); labels.append(s); });
  const box = el("div", "mood-week-chart"); box.append(svg, labels);
  return box;
}

function paintMood() {
  const card = $("moodCard"); if (!card) return;
  const data = moodData(), key = dayKey(new Date()), days = weekDays(moodState.week), fmt = new Intl.DateTimeFormat("th-TH", {day: "numeric", month: "short"});
  const head = el("div", "mood-head"), title = el("h2", "", "อารมณ์วันนี้");
  title.id = "moodTitle"; head.append(title, paletteToggle(data));
  const nav = el("div", "mood-nav"), prev = el("button", "", "‹"), next = el("button", "", "›");
  prev.setAttribute("aria-label", "สัปดาห์ก่อน"); next.setAttribute("aria-label", "สัปดาห์ถัดไป");
  prev.onclick = () => { moodState.week++; moodState.slide = "from-left"; paintMood(); }; next.onclick = () => { moodState.week--; moodState.slide = "from-right"; paintMood(); };
  next.disabled = moodState.week === 0;
  const range = el("strong", "", moodState.week ? fmt.format(days[0]) + " – " + fmt.format(days[6]) : "สัปดาห์นี้");
  range.setAttribute("aria-live", "polite"); nav.append(range, prev, next);
  const open = el("button", "mood-open", "ทั้งปี ↗"); open.onclick = () => moodYear();
  const foot = el("div", "mood-foot"); foot.append(el("small", "", "คลิกขวาที่กรอบเพื่อดูทั้งปี"), open);
  const chart = weekChart(data, days);
  if (moodState.slide) { chart.classList.add(moodState.slide); moodState.slide = ""; }  // the week slides in from the side it came from
  card.replaceChildren(head, moodPicker(data, key), nav, chart, foot);
}

// Year wheel: each week is a spoke of seven days fanned around a centre below the frame, like a dial.
// fit() sizes the fan to the frame so it fills it edge to edge. Drag, scroll or use the arrows to turn it.
function moodYear() {
  const data = moodData(), year = moodState.year, today = dayKey(new Date());
  if (moodState.day) return moodDay(data, moodState.day);
  const first = new Date(year, 0, 1, 12), lead = (first.getDay() + 6) % 7, wheel = el("div", "mood-wheel"), frame = el("div", "mood-year");
  const months = new Intl.DateTimeFormat("th-TH", {month: "short"}), full = new Intl.DateTimeFormat("th-TH", {dateStyle: "long"});
  for (let w = 0; w < 53; w++) {
    const spoke = el("div", "mood-spoke");
    spoke.style.setProperty("--w", w);
    for (let d = 0; d < 7; d++) {
      const date = new Date(year, 0, 1 + w * 7 + d - lead, 12);
      if (date.getFullYear() !== year) continue;
      const key = dayKey(date), level = moodOf(data, key), b = el("button", "mood-dot" + (key === today ? " now" : "") + (key > today ? " later" : ""), String(date.getDate()));
      b.style.setProperty("--d", d);
      if (level) { b.style.background = moodColor(data, level); b.classList.add(level > (data.palette === "mono" ? 3 : 1) ? "ink-dark" : "ink-light"); }
      b.setAttribute("aria-label", full.format(date) + (level ? " · " + MOOD_NAMES[level - 1] : ""));
      b.onclick = () => { moodState.day = key; moodYear(); };
      if (date.getDate() === 1) spoke.append(el("span", "mood-month", months.format(date)));
      spoke.append(b);
    }
    wheel.append(spoke);
  }
  frame.append(wheel);
  frame.tabIndex = 0; frame.setAttribute("aria-label", "วงล้ออารมณ์ทั้งปี · ใช้ลูกศรซ้ายขวาเพื่อหมุน");
  const thisWeek = year === new Date().getFullYear() ? Math.floor(((new Date() - first) / 864e5 + lead) / 7) : 0;
  let spoke = 5, perPixel = .05, edge = 0, turn = 0, settle;
  moodState.turn ??= thisWeek;
  const show = animate => { wheel.classList.toggle("settling", animate); wheel.style.transform = `rotate(${turn}deg)`; };
  // The wheel stops where January or December reaches the frame's edge, so no side is left empty.
  const clamp = n => Math.min(52 - edge, Math.max(edge, n));
  const go = n => { moodState.turn = clamp(n); turn = -moodState.turn * spoke; show(true); };
  // Seven rows fill the height above a strip for the month tags; the centre sits far below so the arc spans the width.
  const fit = () => {
    if (!frame.isConnected) return sizer.disconnect();
    const W = frame.clientWidth, H = frame.clientHeight; if (!H) return;
    const step = (H - 50) / 6.72, dot = Math.min(76, step * .72), ring = W * .8, mid = ring + 3 * step + dot / 2;
    spoke = step * .95 / mid * 180 / Math.PI; perPixel = 180 / (Math.PI * mid);  // 1:1 with the pointer mid-spoke
    for (const [k, v] of Object.entries({ring, step, dot})) frame.style.setProperty("--" + k, v + "px");
    frame.style.setProperty("--spoke", spoke + "deg");
    edge = Math.min(26, Math.floor(Math.asin(Math.min(1, W / 2 / mid)) * 180 / Math.PI / spoke));
    moodState.turn = clamp(moodState.turn); turn = -moodState.turn * spoke; show(false);
  };
  const sizer = new ResizeObserver(fit); sizer.observe(frame);
  const snap = () => go(Math.round(-turn / spoke));
  frame.onwheel = e => { e.preventDefault(); turn -= (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * perPixel; turn = Math.min(-(edge - 1) * spoke, Math.max(-(53 - edge) * spoke, turn)); show(false); clearTimeout(settle); settle = setTimeout(snap, 140); };
  frame.onpointerdown = e => {
    if (e.button) return;
    const start = e.clientX, from = turn; let moved = false;
    frame.onpointermove = m => { if (Math.abs(m.clientX - start) > 4 && !moved) { moved = true; frame.setPointerCapture(e.pointerId); } if (moved) { turn = from + (m.clientX - start) * perPixel; show(false); } };
    frame.onpointerup = frame.onpointercancel = () => { frame.onpointermove = null; if (moved) snap(); };  // after a drag the capture sends the click to the frame, so no day opens
  };
  frame.onkeydown = e => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); go(moodState.turn + (e.key === "ArrowLeft" ? -1 : 1)); } };
  const icon = (text, name, fn) => { const b = el("button", "mood-icon", text); b.setAttribute("aria-label", name); b.title = name; b.onclick = fn; return b; };
  const nextYear = icon("›", "ปีถัดไป", () => { moodState.year++; moodState.turn = null; moodYear(); });
  nextYear.disabled = year >= new Date().getFullYear();
  const bar = el("div", "mood-year-bar"), yearNav = el("div", "mood-nav-group"), weekNav = el("div", "mood-nav-group");
  yearNav.append(icon("‹", "ปีก่อน", () => { moodState.year--; moodState.turn = null; moodYear(); }), el("strong", "", new Intl.DateTimeFormat("th-TH", {year: "numeric"}).format(first)), nextYear);
  weekNav.append(icon("‹", "สัปดาห์ก่อน", () => go(moodState.turn - 1)), el("span", "", "สัปดาห์"), icon("›", "สัปดาห์ถัดไป", () => go(moodState.turn + 1)));
  bar.append(yearNav, weekNav, legend(data), paletteToggle(data));
  dialog("อารมณ์ทั้งปี", bar, frame);
  frame.focus({preventScroll: true});
}
function legend(data) {
  const row = el("div", "mood-legend");
  MOOD_NAMES.forEach((name, i) => { const s = el("span", "", name), dot = el("i"); dot.style.background = moodColor(data, i + 1); s.prepend(dot); row.append(s); });
  return row;
}
function moodDay(data, key) {
  const date = new Date(key + "T12:00:00"), level = moodOf(data, key), view = el("div", "mood-day"), ring = el("div", "mood-ring");
  ring.style.setProperty("--ring", level ? moodColor(data, level) : "var(--edge)");
  ring.append(el("b", "", String(date.getDate())), el("small", "", level ? MOOD_NAMES[level - 1] : "ยังไม่ได้บันทึก"));
  const back = el("button", "", "‹ กลับไปทั้งปี"); back.onclick = () => { moodState.day = ""; moodYear(); };
  const picker = moodPicker(data, key);
  if (key > dayKey(new Date())) picker.querySelectorAll("button").forEach(b => b.disabled = true);
  const clear = action("ลบที่บันทึก", () => setMood(key, 0)); clear.disabled = !level;
  view.append(ring, el("p", "", new Intl.DateTimeFormat("th-TH", {dateStyle: "full"}).format(date)), picker);
  dialog("อารมณ์ทั้งปี", back, view, foot(clear, action("ทั้งปี", () => { moodState.day = ""; moodYear(); })));
}

document.addEventListener("DOMContentLoaded", () => {
  const card = $("moodCard"); if (!card) return;
  card.oncontextmenu = e => { e.preventDefault(); moodState.day = ""; moodYear(); };
  paintMood();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) paintMood(); });  // a new day while the app stayed open
});
